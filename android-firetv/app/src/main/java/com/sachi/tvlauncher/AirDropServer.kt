package com.sachi.tvlauncher

import android.content.Context
import android.net.nsd.NsdManager
import android.net.nsd.NsdServiceInfo
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Environment
import android.util.Log
import android.webkit.MimeTypeMap
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.BufferedOutputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.net.Inet4Address
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.net.URLDecoder
import java.security.SecureRandom
import java.util.Collections
import java.util.Locale
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

class AirDropServer(
    private val context: Context,
    private val onEvent: (JSONObject) -> Unit
) {
    companion object {
        private const val TAG = "FireTVAirDrop"
        private const val MAX_HEADER_BYTES = 16 * 1024
        private const val MAX_FILE_BYTES = 4L * 1024L * 1024L * 1024L // 4 GB safety cap
        private const val BASE_PORT = 8787
        private const val MAX_PORT = 8795
    }

    private val running = AtomicBoolean(false)
    private var serverSocket: ServerSocket? = null
    private var acceptThread: Thread? = null
    private val clientPool = Executors.newCachedThreadPool()
    private val random = SecureRandom()

    @Volatile
    private var currentPort: Int = BASE_PORT

    @Volatile
    private var currentIp: String = "0.0.0.0"

    @Volatile
    private var currentPin: String = generatePin()

    @Volatile
    private var requirePin: Boolean = true

    private var nsdManager: NsdManager? = null
    private var nsdListener: NsdManager.RegistrationListener? = null

    private val receivedHistory = Collections.synchronizedList(ArrayList<JSONObject>())

    private fun generatePin(): String = String.format(Locale.US, "%04d", random.nextInt(10000))

    fun getSaveDirectory(): File {
        try {
            @Suppress("DEPRECATION")
            val downloads = Environment.getExternalStoragePublicDirectory(Environment.DIRECTORY_DOWNLOADS)
            val airDropDir = File(downloads, "AirDrop")
            if (airDropDir.exists() || airDropDir.mkdirs()) {
                if (airDropDir.canWrite()) return airDropDir
            }
        } catch (_: Throwable) {
        }

        val appDownloads = context.getExternalFilesDir(Environment.DIRECTORY_DOWNLOADS)
        if (appDownloads != null) {
            val dir = File(appDownloads, "AirDrop")
            if (dir.exists() || dir.mkdirs()) return dir
        }

        val fallback = File(context.filesDir, "AirDrop")
        fallback.mkdirs()
        return fallback
    }

    fun getStatusJson(): JSONObject {
        val isRun = running.get()
        val ip = if (isRun) currentIp else findLocalIpAddress()
        val url = if (isRun && ip != "0.0.0.0") {
            val suffix = if (requirePin) "?pin=$currentPin" else ""
            "http://$ip:$currentPort/$suffix"
        } else {
            ""
        }
        val baseUrl = if (isRun && ip != "0.0.0.0") "http://$ip:$currentPort" else ""
        return JSONObject().apply {
            put("type", "status")
            put("running", isRun)
            put("ip", ip)
            put("port", currentPort)
            put("baseUrl", baseUrl)
            put("url", url)
            put("pin", currentPin)
            put("requirePin", requirePin)
            put("saveDir", getSaveDirectory().absolutePath)
            put("deviceName", getDeviceLabel())
            put("files", getFilesJsonArray())
        }
    }

    fun setPinRequired(required: Boolean): JSONObject {
        requirePin = required
        val status = getStatusJson()
        emit(status)
        return status
    }

    fun regeneratePin(): JSONObject {
        currentPin = generatePin()
        val status = getStatusJson()
        emit(status)
        return status
    }

    fun getFilesJsonArray(): JSONArray {
        val arr = JSONArray()
        return try {
            val dir = getSaveDirectory()
            val files = dir.listFiles()?.filter { it.isFile }?.sortedByDescending { it.lastModified() }.orEmpty()
            for (f in files.take(60)) {
                arr.put(
                    JSONObject().apply {
                        put("name", f.name)
                        put("path", f.absolutePath)
                        put("sizeBytes", f.length())
                        put("mime", guessMime(f))
                        put("receivedAt", f.lastModified())
                    }
                )
            }
            arr
        } catch (_: Throwable) {
            arr
        }
    }

    @Synchronized
    fun start(pinRequired: Boolean = requirePin): JSONObject {
        requirePin = pinRequired
        if (running.get()) {
            val status = getStatusJson()
            emit(status)
            return status
        }

        currentIp = findLocalIpAddress()
        if (currentIp == "0.0.0.0") {
            val err = JSONObject().apply {
                put("type", "error")
                put("message", "No Wi-Fi or Ethernet IP address found. Connect your Fire TV to a network.")
            }
            emit(err)
            return getStatusJson()
        }

        currentPin = generatePin()
        var boundSocket: ServerSocket? = null
        var boundPort = BASE_PORT
        for (port in BASE_PORT..MAX_PORT) {
            try {
                boundSocket = ServerSocket(port, 32)
                boundPort = port
                break
            } catch (_: Throwable) {
            }
        }

        if (boundSocket == null) {
            emit(JSONObject().apply {
                put("type", "error")
                put("message", "Could not open a local transfer port ($BASE_PORT–$MAX_PORT).")
            })
            return getStatusJson()
        }

        serverSocket = boundSocket
        currentPort = boundPort
        running.set(true)

        acceptThread = Thread({
            Log.i(TAG, "AirDrop receiver listening on http://$currentIp:$currentPort")
            while (running.get()) {
                try {
                    val client = boundSocket.accept()
                    clientPool.execute { handleClient(client) }
                } catch (_: Throwable) {
                    if (!running.get()) break
                }
            }
        }, "FireTVAirDropAccept").apply {
            isDaemon = true
            start()
        }

        registerNsdService(boundPort)

        val status = getStatusJson()
        emit(status)
        return status
    }

    @Synchronized
    fun stop() {
        unregisterNsdService()
        if (!running.getAndSet(false)) {
            emit(getStatusJson())
            return
        }
        try {
            serverSocket?.close()
        } catch (_: Throwable) {
        }
        serverSocket = null
        acceptThread = null
        emit(getStatusJson())
    }

    private fun registerNsdService(port: Int) {
        try {
            val mgr = context.getSystemService(Context.NSD_SERVICE) as? NsdManager ?: return
            val info = NsdServiceInfo().apply {
                serviceName = "Fire TV AirDrop"
                serviceType = "_http._tcp."
                setPort(port)
            }
            val listener = object : NsdManager.RegistrationListener {
                override fun onServiceRegistered(serviceInfo: NsdServiceInfo?) {
                    Log.i(TAG, "Bonjour/mDNS registered: ${serviceInfo?.serviceName}")
                }
                override fun onRegistrationFailed(serviceInfo: NsdServiceInfo?, errorCode: Int) {
                    Log.w(TAG, "Bonjour/mDNS registration failed: $errorCode")
                }
                override fun onServiceUnregistered(serviceInfo: NsdServiceInfo?) {}
                override fun onUnregistrationFailed(serviceInfo: NsdServiceInfo?, errorCode: Int) {}
            }
            mgr.registerService(info, NsdManager.PROTOCOL_DNS_SD, listener)
            nsdManager = mgr
            nsdListener = listener
        } catch (t: Throwable) {
            Log.w(TAG, "Could not register NSD service: ${t.message}")
        }
    }

    private fun unregisterNsdService() {
        val mgr = nsdManager
        val listener = nsdListener
        nsdManager = null
        nsdListener = null
        if (mgr != null && listener != null) {
            try {
                mgr.unregisterService(listener)
            } catch (_: Throwable) {
            }
        }
    }

    private fun emit(obj: JSONObject) {
        try {
            onEvent(obj)
        } catch (_: Throwable) {
        }
    }

    private fun handleClient(socket: Socket) {
        try {
            socket.soTimeout = 30_000
            val senderIp = socket.inetAddress?.hostAddress ?: "unknown"
            val input = BufferedInputStream(socket.getInputStream())
            val output = BufferedOutputStream(socket.getOutputStream())

            val headerBytes = readHeaders(input) ?: return
            val headerText = headerBytes.toString(Charsets.ISO_8859_1)
            val lines = headerText.split("\r\n")
            if (lines.isEmpty()) return

            val requestParts = lines[0].split(" ")
            if (requestParts.size < 2) return
            val method = requestParts[0].uppercase(Locale.US)
            val fullTarget = requestParts[1]
            val qIdx = fullTarget.indexOf('?')
            val path = if (qIdx >= 0) fullTarget.substring(0, qIdx) else fullTarget
            val queryParams = if (qIdx >= 0) parseQuery(fullTarget.substring(qIdx + 1)) else emptyMap()

            val headers = HashMap<String, String>()
            for (i in 1 until lines.size) {
                val line = lines[i]
                val colon = line.indexOf(':')
                if (colon > 0) {
                    headers[line.substring(0, colon).trim().lowercase(Locale.US)] =
                        line.substring(colon + 1).trim()
                }
            }

            when {
                method == "GET" && (path == "/" || path == "/index.html") -> {
                    val html = buildMobilePageHtml().toByteArray(Charsets.UTF_8)
                    writeResponse(output, 200, "OK", "text/html; charset=utf-8", html)
                }
                method == "GET" && path == "/ping" -> {
                    val body = JSONObject().apply {
                        put("ok", true)
                        put("device", getDeviceLabel())
                        put("pinRequired", requirePin)
                    }.toString().toByteArray(Charsets.UTF_8)
                    writeResponse(output, 200, "OK", "application/json; charset=utf-8", body)
                }
                method == "GET" && path == "/files" -> {
                    if (!isPinValid(queryParams["pin"])) {
                        writeJsonError(output, 403, "Invalid or missing PIN")
                        return
                    }
                    val body = JSONObject().apply {
                        put("ok", true)
                        put("files", getFilesJsonArray())
                    }.toString().toByteArray(Charsets.UTF_8)
                    writeResponse(output, 200, "OK", "application/json; charset=utf-8", body)
                }
                method == "GET" && path == "/download" -> {
                    if (!isPinValid(queryParams["pin"])) {
                        writeJsonError(output, 403, "Invalid or missing PIN")
                        return
                    }
                    handleDownload(output, queryParams["name"].orEmpty())
                }
                method == "POST" && path == "/upload" -> {
                    if (!isPinValid(queryParams["pin"] ?: headers["x-airdrop-pin"])) {
                        writeJsonError(output, 403, "Invalid or missing PIN")
                        return
                    }
                    if (headers["expect"]?.equals("100-continue", ignoreCase = true) == true) {
                        output.write("HTTP/1.1 100 Continue\r\n\r\n".toByteArray(Charsets.ISO_8859_1))
                        output.flush()
                    }
                    val rawName = queryParams["name"] ?: headers["x-file-name"] ?: "airdrop_file"
                    val isChunked = headers["transfer-encoding"]?.contains("chunked", ignoreCase = true) == true
                    val contentLength = headers["content-length"]?.toLongOrNull() ?: -1L
                    val hintTotal = headers["x-file-size"]?.toLongOrNull() ?: contentLength
                    handleUpload(input, output, rawName, contentLength, hintTotal, isChunked, senderIp)
                }
                else -> {
                    writeJsonError(output, 404, "Not found")
                }
            }
        } catch (t: Throwable) {
            Log.d(TAG, "Client handler error: ${t.message}")
        } finally {
            try {
                socket.close()
            } catch (_: Throwable) {
            }
        }
    }

    private fun readLineAscii(input: BufferedInputStream): String? {
        val baos = ByteArrayOutputStream()
        while (baos.size() < 2048) {
            val b = input.read()
            if (b == -1) return if (baos.size() == 0) null else baos.toString("ISO-8859-1")
            if (b == '\n'.code) break
            if (b != '\r'.code) baos.write(b)
        }
        return baos.toString("ISO-8859-1")
    }

    private fun handleUpload(
        input: BufferedInputStream,
        output: BufferedOutputStream,
        rawName: String,
        contentLength: Long,
        hintTotal: Long,
        isChunked: Boolean,
        senderIp: String
    ) {
        if (!isChunked && contentLength <= 0L) {
            writeJsonError(output, 400, "Empty upload or missing Content-Length")
            return
        }
        if (contentLength > MAX_FILE_BYTES) {
            writeJsonError(output, 413, "File exceeds 4 GB limit")
            return
        }

        val saveDir = getSaveDirectory()
        val cleanName = sanitizeFilename(rawName)
        val target = uniqueTargetFile(saveDir, cleanName)
        val safeRoot = saveDir.canonicalPath
        if (!target.canonicalPath.startsWith("$safeRoot${File.separator}")) {
            writeJsonError(output, 400, "Invalid destination path")
            return
        }

        val buffer = ByteArray(16 * 1024)
        var received = 0L
        var lastEmit = 0L
        var completed = false

        try {
            FileOutputStream(target).use { fos ->
                if (isChunked) {
                    while (true) {
                        val sizeLine = readLineAscii(input)?.trim() ?: break
                        val semi = sizeLine.indexOf(';')
                        val hex = (if (semi >= 0) sizeLine.substring(0, semi) else sizeLine).trim()
                        val chunkSize = hex.toLongOrNull(16) ?: break
                        if (chunkSize == 0L) break
                        if (received + chunkSize > MAX_FILE_BYTES) {
                            throw IllegalStateException("File exceeds 4 GB limit")
                        }
                        var left = chunkSize
                        while (left > 0L) {
                            val toRead = minOf(buffer.size.toLong(), left).toInt()
                            val n = input.read(buffer, 0, toRead)
                            if (n <= 0) throw IllegalStateException("Transfer interrupted")
                            fos.write(buffer, 0, n)
                            left -= n
                            received += n
                            val now = System.currentTimeMillis()
                            if (now - lastEmit >= 180L) {
                                lastEmit = now
                                emit(JSONObject().apply {
                                    put("type", "progress")
                                    put("name", target.name)
                                    put("receivedBytes", received)
                                    put("totalBytes", maxOf(hintTotal, received))
                                    put("senderIp", senderIp)
                                })
                            }
                        }
                        // Consume trailing CRLF after chunk body
                        readLineAscii(input)
                    }
                } else {
                    var remaining = contentLength
                    while (remaining > 0L) {
                        val toRead = minOf(buffer.size.toLong(), remaining).toInt()
                        val n = input.read(buffer, 0, toRead)
                        if (n <= 0) break
                        fos.write(buffer, 0, n)
                        remaining -= n
                        received += n

                        val now = System.currentTimeMillis()
                        if (now - lastEmit >= 180L || remaining == 0L) {
                            lastEmit = now
                            emit(JSONObject().apply {
                                put("type", "progress")
                                put("name", target.name)
                                put("receivedBytes", received)
                                put("totalBytes", contentLength)
                                put("senderIp", senderIp)
                            })
                        }
                    }
                    if (remaining > 0L) {
                        throw IllegalStateException("Transfer interrupted")
                    }
                }
                fos.flush()
            }

            if (received <= 0L) {
                target.delete()
                writeJsonError(output, 400, "No file data received")
                return
            }

            completed = true
            val entry = JSONObject().apply {
                put("type", "received")
                put("name", target.name)
                put("path", target.absolutePath)
                put("sizeBytes", target.length())
                put("mime", guessMime(target))
                put("senderIp", senderIp)
                put("receivedAt", System.currentTimeMillis())
            }
            receivedHistory.add(0, entry)
            if (receivedHistory.size > 50) receivedHistory.removeAt(receivedHistory.size - 1)
            emit(entry)

            val resp = JSONObject().apply {
                put("ok", true)
                put("name", target.name)
                put("sizeBytes", target.length())
            }.toString().toByteArray(Charsets.UTF_8)
            writeResponse(output, 200, "OK", "application/json; charset=utf-8", resp)
        } catch (t: Throwable) {
            if (!completed) target.delete()
            writeJsonError(output, 500, t.message ?: "Failed to save file")
        }
    }

    private fun handleDownload(output: BufferedOutputStream, rawName: String) {
        val saveDir = getSaveDirectory()
        val cleanName = sanitizeFilename(rawName)
        val file = File(saveDir, cleanName)
        val safeRoot = saveDir.canonicalPath
        if (!file.exists() || !file.isFile || !file.canonicalPath.startsWith("$safeRoot${File.separator}")) {
            writeJsonError(output, 404, "File not found")
            return
        }

        val mime = guessMime(file)
        val header = StringBuilder()
            .append("HTTP/1.1 200 OK\r\n")
            .append("Content-Type: $mime\r\n")
            .append("Content-Length: ${file.length()}\r\n")
            .append("Content-Disposition: attachment; filename=\"${file.name.replace("\"", "")}\"\r\n")
            .append("Connection: close\r\n\r\n")
            .toString()
            .toByteArray(Charsets.ISO_8859_1)

        output.write(header)
        val buf = ByteArray(16 * 1024)
        FileInputStream(file).use { fis ->
            while (true) {
                val n = fis.read(buf)
                if (n <= 0) break
                output.write(buf, 0, n)
            }
        }
        output.flush()
    }

    private fun readHeaders(input: BufferedInputStream): ByteArray? {
        val baos = ByteArrayOutputStream()
        var matched = 0
        while (baos.size() < MAX_HEADER_BYTES) {
            val b = input.read()
            if (b == -1) return null
            baos.write(b)
            matched = when {
                (matched == 0 || matched == 2) && b == '\r'.code -> matched + 1
                (matched == 1 || matched == 3) && b == '\n'.code -> matched + 1
                b == '\r'.code -> 1
                else -> 0
            }
            if (matched == 4) return baos.toByteArray()
        }
        return null
    }

    private fun parseQuery(query: String): Map<String, String> {
        val map = HashMap<String, String>()
        if (query.isEmpty()) return map
        for (pair in query.split('&')) {
            val idx = pair.indexOf('=')
            val k = if (idx >= 0) pair.substring(0, idx) else pair
            val v = if (idx >= 0) pair.substring(idx + 1) else ""
            try {
                map[URLDecoder.decode(k, "UTF-8")] = URLDecoder.decode(v, "UTF-8")
            } catch (_: Throwable) {
            }
        }
        return map
    }

    private fun isPinValid(candidate: String?): Boolean {
        if (!requirePin) return true
        return candidate != null && candidate.trim() == currentPin
    }

    private fun sanitizeFilename(raw: String): String {
        val stripped = raw.replace('\\', '/').substringAfterLast('/')
        val cleaned = stripped
            .replace(Regex("[\\u0000-\\u001f<>:\"/|?*]"), "_")
            .replace("..", "_")
            .trim()
            .trim('.')
        return if (cleaned.isEmpty()) "airdrop_file" else cleaned.take(140)
    }

    private fun uniqueTargetFile(dir: File, name: String): File {
        var candidate = File(dir, name)
        if (!candidate.exists()) return candidate
        val dot = name.lastIndexOf('.')
        val base = if (dot > 0) name.substring(0, dot) else name
        val ext = if (dot > 0) name.substring(dot) else ""
        var i = 1
        while (candidate.exists() && i < 1000) {
            candidate = File(dir, "$base ($i)$ext")
            i++
        }
        return candidate
    }

    private fun guessMime(file: File): String {
        val ext = file.extension.lowercase(Locale.US)
        if (ext == "apk") return "application/vnd.android.package-archive"
        return MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext) ?: "application/octet-stream"
    }

    private fun writeResponse(
        output: BufferedOutputStream,
        status: Int,
        reason: String,
        contentType: String,
        body: ByteArray
    ) {
        val head = (
            "HTTP/1.1 $status $reason\r\n" +
                "Content-Type: $contentType\r\n" +
                "Content-Length: ${body.size}\r\n" +
                "Cache-Control: no-store\r\n" +
                "Connection: close\r\n\r\n"
            ).toByteArray(Charsets.ISO_8859_1)
        output.write(head)
        output.write(body)
        output.flush()
    }

    private fun writeJsonError(output: BufferedOutputStream, status: Int, message: String) {
        val body = JSONObject().apply {
            put("ok", false)
            put("error", message)
        }.toString().toByteArray(Charsets.UTF_8)
        val reason = when (status) {
            400 -> "Bad Request"
            403 -> "Forbidden"
            404 -> "Not Found"
            413 -> "Payload Too Large"
            else -> "Server Error"
        }
        writeResponse(output, status, reason, "application/json; charset=utf-8", body)
    }

    private fun findLocalIpAddress(): String {
        // 1. Prefer real Wi-Fi / Ethernet IPv4 (skip VPN, cellular, and P2P interfaces)
        try {
            val interfaces = Collections.list(NetworkInterface.getNetworkInterfaces())
            var fallbackIp: String? = null
            for (intf in interfaces) {
                if (!intf.isUp || intf.isLoopback) continue
                val ifName = intf.name.lowercase(Locale.US)
                if (ifName.startsWith("tun") || ifName.startsWith("ppp") || ifName.startsWith("rmnet") || ifName.startsWith("dummy")) {
                    continue
                }
                val addrs = Collections.list(intf.inetAddresses)
                for (addr in addrs) {
                    if (addr is Inet4Address && !addr.isLoopbackAddress) {
                        val ip = addr.hostAddress ?: continue
                        if (ip.startsWith("169.254.")) continue
                        if (ifName.startsWith("wlan") || ifName.startsWith("eth")) {
                            return ip
                        }
                        if (fallbackIp == null) fallbackIp = ip
                    }
                }
            }
            if (fallbackIp != null) return fallbackIp
        } catch (_: Throwable) {
        }

        // 2. Fallback to WifiManager integer IP
        try {
            @Suppress("DEPRECATION")
            val wm = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
            @Suppress("DEPRECATION")
            val ipInt = wm?.connectionInfo?.ipAddress ?: 0
            if (ipInt != 0) {
                return String.format(
                    Locale.US,
                    "%d.%d.%d.%d",
                    ipInt and 0xff,
                    ipInt shr 8 and 0xff,
                    ipInt shr 16 and 0xff,
                    ipInt shr 24 and 0xff
                )
            }
        } catch (_: Throwable) {
        }
        return "0.0.0.0"
    }

    private fun getDeviceLabel(): String {
        val model = Build.MODEL?.trim().orEmpty()
        return if (model.isNotEmpty()) "Fire TV ($model)" else "Fire TV"
    }

    private fun escapeHtml(text: String): String {
        return text
            .replace("&", "&amp;")
            .replace("<", "&lt;")
            .replace(">", "&gt;")
            .replace("\"", "&quot;")
    }

    private fun buildMobilePageHtml(): String {
        val dev = escapeHtml(getDeviceLabel())
        val pinRequiredJs = if (requirePin) "true" else "false"
        return """<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"/>
<meta name="apple-mobile-web-app-capable" content="yes"/>
<meta name="apple-mobile-web-app-title" content="TV Drop"/>
<title>Send to $dev</title>
<style>
  *{box-sizing:border-box;-webkit-tap-highlight-color:transparent;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif}
  body{margin:0;min-height:100vh;background:linear-gradient(155deg,#08152B 0%,#050912 100%);color:#fff;display:flex;justify-content:center;padding:24px 16px 40px}
  .wrap{width:100%;max-width:460px}
  .card{background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.16);backdrop-filter:blur(18px);-webkit-backdrop-filter:blur(18px);border-radius:24px;padding:22px;margin-bottom:16px;box-shadow:0 20px 50px rgba(0,0,0,.4)}
  h1{margin:0 0 4px;font-size:24px;letter-spacing:-.02em}
  .sub{margin:0 0 16px;font-size:13px;color:rgba(255,255,255,.68);line-height:1.4}
  .actions{display:grid;grid-template-columns:1fr 1fr;gap:10px}
  .btn{border:0;border-radius:16px;padding:15px 12px;font-weight:600;font-size:14px;cursor:pointer;text-align:center;color:#fff;background:#0A84FF}
  .btn.alt{background:rgba(255,255,255,.14);border:1px solid rgba(255,255,255,.22)}
  .drop{margin-top:12px;border:1.5px dashed rgba(255,255,255,.28);border-radius:16px;padding:14px;text-align:center;font-size:12px;color:rgba(255,255,255,.62)}
  .drop.over{border-color:#0A84FF;background:rgba(10,132,255,.16);color:#fff}
  .pin{width:100%;margin-bottom:14px;padding:12px 14px;border-radius:12px;border:1px solid rgba(255,255,255,.25);background:rgba(0,0,0,.3);color:#fff;font-size:18px;letter-spacing:.25em;text-align:center}
  .item{background:rgba(255,255,255,.06);border-radius:12px;padding:10px 12px;margin-top:10px;font-size:13px}
  .row{display:flex;justify-content:space-between;gap:8px;align-items:center}
  .bar{height:5px;background:rgba(255,255,255,.14);border-radius:99px;overflow:hidden;margin-top:7px}
  .fill{height:100%;background:#0A84FF;width:0%;transition:width .12s}
  a.dl{color:#60A5FA;text-decoration:none;font-weight:600;font-size:12px;white-space:nowrap}
  .err{color:#FCA5A5;font-size:12px;margin-top:6px}
  .ok{color:#86EFAC;font-size:12px;margin-top:6px}
  .tip{margin-top:12px;font-size:11.5px;color:rgba(255,255,255,.55);line-height:1.45}
</style>
</head>
<body>
<div class="wrap">
  <div class="card">
    <h1>Send to TV</h1>
    <p class="sub">Wi-Fi file drop to <strong>$dev</strong>. Works on iPhone Safari, Android, Mac, and PC.</p>
    <input id="pin" class="pin" inputmode="numeric" maxlength="6" placeholder="4-digit PIN" style="display:none"/>
    <div class="actions">
      <button type="button" class="btn" id="photoBtn">Photos &amp; Videos</button>
      <button type="button" class="btn alt" id="fileBtn">Browse Files</button>
    </div>
    <input id="photoPicker" type="file" accept="image/*,video/*" multiple style="display:none"/>
    <input id="filePicker" type="file" multiple style="display:none"/>
    <div id="drop" class="drop">On a computer, drag &amp; drop files here</div>
    <div class="tip">Tip on iPhone: tap <strong>Share → Add to Home Screen</strong> in Safari to send files to your TV anytime.</div>
    <div id="queue"></div>
  </div>
  <div class="card">
    <div class="row"><strong style="font-size:15px">Files on TV</strong><button type="button" id="refreshBtn" style="background:none;border:0;color:#60A5FA;font-weight:600;cursor:pointer">Refresh</button></div>
    <div id="tvFiles" style="margin-top:8px;font-size:13px;color:rgba(255,255,255,.7)">Loading…</div>
  </div>
</div>
<script>
(function(){
  var needPin = $pinRequiredJs;
  var params = new URLSearchParams(location.search);
  var pinEl = document.getElementById('pin');
  if (params.get('pin')) pinEl.value = params.get('pin');
  if (needPin && !pinEl.value) pinEl.style.display = 'block';

  var photoPicker = document.getElementById('photoPicker');
  var filePicker = document.getElementById('filePicker');
  var drop = document.getElementById('drop');
  var queue = document.getElementById('queue');
  var tvFiles = document.getElementById('tvFiles');

  function fmt(b){if(!b)return'0 B';var u=['B','KB','MB','GB'];var i=0;while(b>=1024&&i<3){b/=1024;i++;}return b.toFixed(i?1:0)+' '+u[i];}
  function esc(s){return String(s).replace(/[&<>"]/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c];});}

  function loadFiles(){
    var q = pinEl.value ? '?pin='+encodeURIComponent(pinEl.value.trim()) : '';
    fetch('/files'+q).then(function(r){return r.json();}).then(function(d){
      if(!d.ok){tvFiles.innerHTML='<span class="err">'+esc(d.error||'Enter PIN above to view files')+'</span>';return;}
      if(!d.files||!d.files.length){tvFiles.textContent='No files in AirDrop folder yet.';return;}
      tvFiles.innerHTML = d.files.map(function(f){
        var dl='/download?name='+encodeURIComponent(f.name)+(pinEl.value?'&pin='+encodeURIComponent(pinEl.value.trim()):'');
        return '<div class="item row"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(f.name)+' <small style="opacity:.55">('+fmt(f.sizeBytes)+')</small></span><a class="dl" href="'+dl+'">Save</a></div>';
      }).join('');
    }).catch(function(){tvFiles.textContent='Could not load TV files.';});
  }

  function uploadFile(file){
    var el = document.createElement('div');
    el.className='item';
    el.innerHTML='<div class="row"><span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+esc(file.name||'file')+'</span><span class="pct">0%</span></div><div class="bar"><div class="fill"></div></div><div class="st"></div>';
    queue.prepend(el);
    var fill = el.querySelector('.fill'), pct = el.querySelector('.pct'), st = el.querySelector('.st');
    var xhr = new XMLHttpRequest();
    var fname = file.name || ('photo_' + Date.now() + '.jpg');
    var q = '?name='+encodeURIComponent(fname)+(pinEl.value?'&pin='+encodeURIComponent(pinEl.value.trim()):'');
    xhr.open('POST', '/upload'+q, true);
    if (file.size > 0) xhr.setRequestHeader('X-File-Size', String(file.size));
    xhr.upload.onprogress = function(e){
      if(e.lengthComputable){var p=Math.round(e.loaded/e.total*100);fill.style.width=p+'%';pct.textContent=p+'%';}
    };
    xhr.onload = function(){
      try{
        var d = JSON.parse(xhr.responseText||'{}');
        if(xhr.status===200&&d.ok){fill.style.width='100%';pct.textContent='Done';st.innerHTML='<div class="ok">Sent to TV</div>';loadFiles();}
        else{st.innerHTML='<div class="err">'+esc(d.error||'Upload failed')+'</div>';if(xhr.status===403)pinEl.style.display='block';}
      }catch(_){st.innerHTML='<div class="err">Upload failed</div>';}
    };
    xhr.onerror = function(){st.innerHTML='<div class="err">Network error — confirm iPhone &amp; TV are on the same Wi-Fi</div>';};
    xhr.send(file);
  }

  document.getElementById('photoBtn').onclick = function(){photoPicker.click();};
  document.getElementById('fileBtn').onclick = function(){filePicker.click();};
  photoPicker.onchange = function(){Array.prototype.forEach.call(photoPicker.files,uploadFile);photoPicker.value='';};
  filePicker.onchange = function(){Array.prototype.forEach.call(filePicker.files,uploadFile);filePicker.value='';};
  drop.ondragover = function(e){e.preventDefault();drop.classList.add('over');};
  drop.ondragleave = function(){drop.classList.remove('over');};
  drop.ondrop = function(e){e.preventDefault();drop.classList.remove('over');Array.prototype.forEach.call(e.dataTransfer.files,uploadFile);};
  document.getElementById('refreshBtn').onclick = loadFiles;
  pinEl.onchange = loadFiles;
  loadFiles();
})();
</script>
</body>
</html>"""
    }
}
