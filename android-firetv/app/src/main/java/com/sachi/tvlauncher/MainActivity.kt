package com.sachi.tvlauncher

import android.Manifest
import android.annotation.SuppressLint
import android.app.Activity
import android.app.ActivityManager
import android.content.Context
import android.content.Intent
import android.content.pm.ApplicationInfo
import android.content.pm.PackageManager
import android.content.pm.ResolveInfo
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.media.AudioManager
import android.media.tv.TvContract
import android.media.tv.TvInputInfo
import android.media.tv.TvInputManager
import android.net.ConnectivityManager
import android.net.NetworkCapabilities
import android.net.Uri
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.os.StatFs
import android.os.SystemClock
import android.provider.Settings
import android.text.TextUtils
import android.util.Base64
import android.util.Log
import android.util.TypedValue
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.ViewGroup
import android.webkit.ConsoleMessage
import android.webkit.JavascriptInterface
import android.webkit.MimeTypeMap
import android.webkit.RenderProcessGoneDetail
import android.webkit.WebChromeClient
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.FileProvider
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedInputStream
import java.io.ByteArrayOutputStream
import java.io.File
import java.io.FileInputStream
import java.io.FileOutputStream
import java.io.IOException
import java.net.HttpURLConnection
import java.net.Inet4Address
import java.net.NetworkInterface
import java.net.URL
import java.security.MessageDigest
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.atomic.AtomicBoolean

class MainActivity : Activity() {
    companion object {
        private const val TAG = "FireTVLauncher"
        private const val APP_ORIGIN = "appassets.androidplatform.net"
        private const val LAUNCHER_BASE_URL = "file:///android_asset/web/"
        private const val LAUNCHER_URL = "${LAUNCHER_BASE_URL}index.html"
        const val REQ_STORAGE_PERMISSION = 4102
    }

    private lateinit var rootContainer: FrameLayout
    private var webView: WebView? = null
    private var errorOverlay: LinearLayout? = null
    private var errorText: TextView? = null
    private var triedBaseUrlFallback = false
    private var airDropServer: AirDropServer? = null
    private var fireTvBridge: FireTvBridge? = null

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        rootContainer = FrameLayout(this).apply {
            setBackgroundColor(0xFF05060A.toInt())
            layoutParams = ViewGroup.LayoutParams(
                ViewGroup.LayoutParams.MATCH_PARENT,
                ViewGroup.LayoutParams.MATCH_PARENT
            )
        }
        setContentView(rootContainer)
        enterImmersiveMode()

        initWebView()
    }

    @SuppressLint("SetJavaScriptEnabled")
    private fun initWebView() {
        try {
            // Remove any previous WebView or error view on retry
            webView?.let { old ->
                rootContainer.removeView(old)
                try {
                    old.destroy()
                } catch (_: Throwable) {
                }
            }
            errorOverlay?.visibility = View.GONE
            triedBaseUrlFallback = false

            val isDebuggable = (applicationInfo.flags and ApplicationInfo.FLAG_DEBUGGABLE) != 0
            WebView.setWebContentsDebuggingEnabled(isDebuggable)

            val wv = WebView(this).apply {
                layoutParams = FrameLayout.LayoutParams(
                    FrameLayout.LayoutParams.MATCH_PARENT,
                    FrameLayout.LayoutParams.MATCH_PARENT
                )
                setBackgroundColor(0xFF05060A.toInt())
                isFocusable = true
                isFocusableInTouchMode = true
                overScrollMode = View.OVER_SCROLL_NEVER

                settings.apply {
                    javaScriptEnabled = true
                    domStorageEnabled = true
                    databaseEnabled = true
                    mediaPlaybackRequiresUserGesture = false
                    useWideViewPort = true
                    loadWithOverviewMode = true
                    textZoom = 100
                    allowFileAccess = true
                    @Suppress("DEPRECATION")
                    allowFileAccessFromFileURLs = true
                    allowContentAccess = true
                    cacheMode = WebSettings.LOAD_DEFAULT
                    mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
                    setSupportZoom(false)
                    builtInZoomControls = false
                    displayZoomControls = false
                }

                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                    importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_NO
                }

                val server = airDropServer ?: AirDropServer(applicationContext) { event ->
                    dispatchAirDropEvent(event.toString())
                }.also { airDropServer = it }

                val bridge = FireTvBridge(
                    activity = this@MainActivity,
                    airDropServer = server,
                    onAppsLoaded = { json -> dispatchAppsToWebView(json) },
                    onApkEvent = { json -> dispatchApkEvent(json) },
                    onSpeedTestEvent = { json -> dispatchSpeedTestEvent(json) },
                    onClearWebViewCache = {
                        runOnUiThread {
                            try {
                                webView?.clearCache(false)
                            } catch (_: Throwable) {
                            }
                        }
                    }
                )
                fireTvBridge = bridge
                addJavascriptInterface(bridge, "FireTVBridge")

                webChromeClient = object : WebChromeClient() {
                    override fun onConsoleMessage(consoleMessage: ConsoleMessage?): Boolean {
                        if (consoleMessage != null) {
                            val msg = "${consoleMessage.message()} (${consoleMessage.sourceId()}:${consoleMessage.lineNumber()})"
                            if (consoleMessage.messageLevel() == ConsoleMessage.MessageLevel.ERROR) {
                                Log.e(TAG, "WebView ERROR: $msg")
                            } else {
                                Log.d(TAG, "WebView [${consoleMessage.messageLevel()}]: $msg")
                            }
                        }
                        return true
                    }
                }

                webViewClient = object : WebViewClient() {
                    override fun shouldInterceptRequest(
                        view: WebView,
                        request: WebResourceRequest
                    ): WebResourceResponse? {
                        return handleAssetRequest(request.url)
                    }

                    @Suppress("DEPRECATION", "OVERRIDE_DEPRECATION")
                    override fun shouldInterceptRequest(
                        view: WebView,
                        url: String?
                    ): WebResourceResponse? {
                        val parsed = url?.let { runCatching { Uri.parse(it) }.getOrNull() } ?: return null
                        return handleAssetRequest(parsed)
                    }

                    override fun shouldOverrideUrlLoading(
                        view: WebView,
                        request: WebResourceRequest
                    ): Boolean {
                        val uri = request.url ?: return false
                        if (uri.scheme.equals("file", ignoreCase = true)) return false
                        val host = uri.host ?: return false
                        return !host.equals(APP_ORIGIN, ignoreCase = true)
                    }

                    override fun onReceivedError(
                        view: WebView,
                        request: WebResourceRequest,
                        error: WebResourceError
                    ) {
                        if (request.isForMainFrame) {
                            if (!triedBaseUrlFallback && tryLoadHtmlFromAssets(view)) {
                                return
                            }
                            val desc = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                                "${error.errorCode}: ${error.description}"
                            } else {
                                "Main frame load error"
                            }
                            Log.e(TAG, "onReceivedError: $desc url=${request.url}")
                            showErrorOverlay("Failed to load launcher UI.\n$desc\nURL: ${request.url}")
                        }
                    }

                    override fun onReceivedHttpError(
                        view: WebView,
                        request: WebResourceRequest,
                        errorResponse: WebResourceResponse
                    ) {
                        if (request.isForMainFrame) {
                            Log.e(TAG, "onReceivedHttpError: ${errorResponse.statusCode} ${request.url}")
                            showErrorOverlay("HTTP ${errorResponse.statusCode} loading ${request.url}")
                        }
                    }

                    override fun onRenderProcessGone(
                        view: WebView,
                        detail: RenderProcessGoneDetail
                    ): Boolean {
                        Log.e(TAG, "WebView render process gone (didCrash=${detail.didCrash()})")
                        showErrorOverlay(
                            "Fire TV WebView renderer stopped (crash=${detail.didCrash()}).\n" +
                                "Try Retry or update Amazon System WebView."
                        )
                        return true
                    }

                    override fun onPageFinished(view: WebView, url: String?) {
                        Log.i(TAG, "onPageFinished: $url")
                        super.onPageFinished(view, url)
                    }
                }
            }

            webView = wv
            rootContainer.addView(wv, 0)
            wv.loadUrl(LAUNCHER_URL)
            wv.requestFocus()
        } catch (t: Throwable) {
            Log.e(TAG, "Failed to initialize WebView", t)
            showErrorOverlay("Could not start WebView:\n${t.javaClass.simpleName}: ${t.message}")
        }
    }

    private fun tryLoadHtmlFromAssets(view: WebView): Boolean {
        triedBaseUrlFallback = true
        return try {
            val html = assets.open("web/index.html").bufferedReader(Charsets.UTF_8).use { it.readText() }
            Log.w(TAG, "Falling back to loadDataWithBaseURL from APK assets")
            view.loadDataWithBaseURL(LAUNCHER_BASE_URL, html, "text/html", "UTF-8", null)
            true
        } catch (t: Throwable) {
            Log.e(TAG, "Failed to read web/index.html fallback", t)
            false
        }
    }

    private fun handleAssetRequest(uri: Uri): WebResourceResponse? {
        if (!APP_ORIGIN.equals(uri.host, ignoreCase = true)) {
            return null
        }

        val rawPath = uri.path.orEmpty()
        if (!rawPath.startsWith("/assets/")) {
            return null
        }

        var assetPath = rawPath.removePrefix("/assets/").trimStart('/')
        if (assetPath.isEmpty() || assetPath == "web" || assetPath == "web/") {
            assetPath = "web/index.html"
        } else if (assetPath.endsWith("/")) {
            assetPath += "index.html"
        }

        val lower = assetPath.lowercase()
        val mime = when {
            lower.endsWith(".html") || lower.endsWith(".htm") -> "text/html"
            lower.endsWith(".js") || lower.endsWith(".mjs") -> "text/javascript"
            lower.endsWith(".css") -> "text/css"
            lower.endsWith(".json") -> "application/json"
            lower.endsWith(".svg") -> "image/svg+xml"
            lower.endsWith(".png") -> "image/png"
            lower.endsWith(".jpg") || lower.endsWith(".jpeg") -> "image/jpeg"
            lower.endsWith(".webp") -> "image/webp"
            lower.endsWith(".gif") -> "image/gif"
            lower.endsWith(".woff2") -> "font/woff2"
            lower.endsWith(".woff") -> "font/woff"
            lower.endsWith(".ttf") -> "font/ttf"
            lower.endsWith(".mp4") -> "video/mp4"
            else -> "application/octet-stream"
        }

        val encoding = if (
            mime.startsWith("text/") ||
            mime == "application/json" ||
            mime == "image/svg+xml"
        ) "UTF-8" else null

        return try {
            val stream = assets.open(assetPath)
            val headers = mapOf(
                "Access-Control-Allow-Origin" to "*",
                "Cache-Control" to "no-cache",
                "X-Content-Type-Options" to "nosniff"
            )
            WebResourceResponse(mime, encoding, 200, "OK", headers, stream)
        } catch (e: IOException) {
            Log.e(TAG, "Missing bundled asset: $assetPath", e)
            val body = "Asset not found: $assetPath".toByteArray(Charsets.UTF_8).inputStream()
            WebResourceResponse(
                "text/plain",
                "UTF-8",
                404,
                "Not Found",
                mapOf("Access-Control-Allow-Origin" to "*"),
                body
            )
        }
    }

    private fun dispatchAppsToWebView(json: String) {
        runOnUiThread {
            if (isFinishing || isDestroyed) return@runOnUiThread
            val wv = webView ?: return@runOnUiThread
            val quoted = JSONObject.quote(json)
            wv.evaluateJavascript(
                "try{if(window.__onFireTvAppsLoaded){window.__onFireTvAppsLoaded($quoted);}}catch(e){console.error(e);}",
                null
            )
        }
    }

    private fun dispatchAirDropEvent(json: String) {
        runOnUiThread {
            if (isFinishing || isDestroyed) return@runOnUiThread
            val wv = webView ?: return@runOnUiThread
            val quoted = JSONObject.quote(json)
            wv.evaluateJavascript(
                "try{if(window.__onFireTvAirDropEvent){window.__onFireTvAirDropEvent($quoted);}}catch(e){console.error(e);}",
                null
            )
        }
    }

    private fun dispatchApkEvent(json: String) {
        runOnUiThread {
            if (isFinishing || isDestroyed) return@runOnUiThread
            val wv = webView ?: return@runOnUiThread
            val quoted = JSONObject.quote(json)
            wv.evaluateJavascript(
                "try{if(window.__onFireTvApkEvent){window.__onFireTvApkEvent($quoted);}}catch(e){console.error(e);}",
                null
            )
        }
    }

    private fun dispatchSpeedTestEvent(json: String) {
        runOnUiThread {
            if (isFinishing || isDestroyed) return@runOnUiThread
            val wv = webView ?: return@runOnUiThread
            val quoted = JSONObject.quote(json)
            wv.evaluateJavascript(
                "try{if(window.__onFireTvSpeedTestEvent){window.__onFireTvSpeedTestEvent($quoted);}}catch(e){console.error(e);}",
                null
            )
        }
    }

    private fun getWebViewVersionString(): String {
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val pkg = WebView.getCurrentWebViewPackage()
                if (pkg != null) "${pkg.packageName} ${pkg.versionName}" else "unknown"
            } else {
                "legacy (<API 26)"
            }
        } catch (_: Throwable) {
            "unknown"
        }
    }

    private fun showErrorOverlay(details: String) {
        runOnUiThread {
            if (isFinishing || isDestroyed) return@runOnUiThread
            if (errorOverlay == null) {
                val title = TextView(this).apply {
                    text = "TV Launcher failed to load"
                    setTextColor(Color.WHITE)
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 24f)
                    gravity = Gravity.CENTER
                }
                val body = TextView(this).apply {
                    setTextColor(0xCCFFFFFF.toInt())
                    setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
                    gravity = Gravity.CENTER
                    setPadding(0, 24, 0, 36)
                }
                val retryBtn = Button(this).apply {
                    text = "Retry"
                    setTextColor(Color.BLACK)
                    setBackgroundColor(Color.WHITE)
                    setPadding(64, 24, 64, 24)
                    isFocusable = true
                    isFocusableInTouchMode = true
                    setOnClickListener { initWebView() }
                }
                errorText = body
                errorOverlay = LinearLayout(this).apply {
                    orientation = LinearLayout.VERTICAL
                    gravity = Gravity.CENTER
                    setBackgroundColor(0xF205060A.toInt())
                    setPadding(72, 48, 72, 48)
                    layoutParams = FrameLayout.LayoutParams(
                        FrameLayout.LayoutParams.MATCH_PARENT,
                        FrameLayout.LayoutParams.MATCH_PARENT
                    )
                    addView(title)
                    addView(body)
                    addView(retryBtn)
                }
                rootContainer.addView(errorOverlay)
            }
            errorText?.text = "$details\n\nDevice: ${Build.MANUFACTURER} ${Build.MODEL}\nAndroid: ${Build.VERSION.RELEASE} (SDK ${Build.VERSION.SDK_INT})\nWebView: ${getWebViewVersionString()}"
            errorOverlay?.visibility = View.VISIBLE
            errorOverlay?.getChildAt(2)?.requestFocus()
        }
    }

    override fun onResume() {
        super.onResume()
        enterImmersiveMode()
        webView?.onResume()
        if (getSharedPreferences("firetv_launcher_native", Context.MODE_PRIVATE).getBoolean("redirect_enabled", true)) {
            HomeRedirectService.clearAllowDefaultHome()
        }
        notifyStoragePermissionChanged()
        fireTvBridge?.onHostResume()
    }

    override fun onRequestPermissionsResult(
        requestCode: Int,
        permissions: Array<out String>,
        grantResults: IntArray
    ) {
        super.onRequestPermissionsResult(requestCode, permissions, grantResults)
        if (requestCode == REQ_STORAGE_PERMISSION) {
            notifyStoragePermissionChanged()
        }
    }

    private fun notifyStoragePermissionChanged() {
        val wv = webView ?: return
        wv.evaluateJavascript(
            "try{if(window.__onFireTvStoragePermissionChanged){window.__onFireTvStoragePermissionChanged();}}catch(e){}",
            null
        )
    }

    override fun onPause() {
        webView?.onPause()
        super.onPause()
    }

    override fun onUserLeaveHint() {
        super.onUserLeaveHint()
        val redirectEnabled = getSharedPreferences("firetv_launcher_native", Context.MODE_PRIVATE)
            .getBoolean("redirect_enabled", true)
        if (redirectEnabled && !HomeRedirectService.isWithinExternalGrace()) {
            try {
                val intent = Intent(this, MainActivity::class.java).apply {
                    addFlags(
                        Intent.FLAG_ACTIVITY_NEW_TASK or
                            Intent.FLAG_ACTIVITY_SINGLE_TOP or
                            Intent.FLAG_ACTIVITY_CLEAR_TOP or
                            Intent.FLAG_ACTIVITY_REORDER_TO_FRONT
                    )
                }
                startActivity(intent)
            } catch (_: Throwable) {
            }
        }
    }

    @Suppress("OVERRIDE_DEPRECATION", "DEPRECATION")
    override fun onBackPressed() {
        val wv = webView
        if (wv != null && errorOverlay?.visibility != View.VISIBLE) {
            dispatchKeyToWeb(wv, "Escape", 27)
            return
        }
        // Stay on launcher rather than exiting
    }

    override fun onDestroy() {
        airDropServer?.stop()
        airDropServer = null
        webView?.let { wv ->
            rootContainer.removeView(wv)
            try {
                wv.destroy()
            } catch (_: Throwable) {
            }
        }
        webView = null
        super.onDestroy()
    }

    override fun onNewIntent(intent: Intent?) {
        super.onNewIntent(intent)
        webView?.let { dispatchKeyToWeb(it, "Home", 3) }
    }

    private fun dispatchKeyToWeb(wv: WebView, key: String, keyCode: Int) {
        val keyLiteral = JSONObject.quote(key)
        val js = "(function(){var el=document.activeElement;if(!el||el===document.body||el===document.documentElement){el=document.body||document;}var e=new KeyboardEvent('keydown',{key:$keyLiteral,keyCode:$keyCode,which:$keyCode,bubbles:true,cancelable:true});el.dispatchEvent(e);})();"
        wv.evaluateJavascript(js, null)
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val wv = webView
        if (wv == null || errorOverlay?.visibility == View.VISIBLE) {
            return super.dispatchKeyEvent(event)
        }

        val isDown = event.action == KeyEvent.ACTION_DOWN
        val redirectEnabled = getSharedPreferences("firetv_launcher_native", Context.MODE_PRIVATE)
            .getBoolean("redirect_enabled", true)

        when (event.keyCode) {
            KeyEvent.KEYCODE_DPAD_UP -> {
                if (isDown) dispatchKeyToWeb(wv, "ArrowUp", 38)
                return true
            }
            KeyEvent.KEYCODE_DPAD_DOWN -> {
                if (isDown) dispatchKeyToWeb(wv, "ArrowDown", 40)
                return true
            }
            KeyEvent.KEYCODE_DPAD_LEFT -> {
                if (isDown) dispatchKeyToWeb(wv, "ArrowLeft", 37)
                return true
            }
            KeyEvent.KEYCODE_DPAD_RIGHT -> {
                if (isDown) dispatchKeyToWeb(wv, "ArrowRight", 39)
                return true
            }
            KeyEvent.KEYCODE_DPAD_CENTER,
            KeyEvent.KEYCODE_ENTER,
            KeyEvent.KEYCODE_NUMPAD_ENTER -> {
                if (isDown) {
                    val js = "(function(){" +
                        "var a=document.activeElement;" +
                        "if(a&&a!==document.body&&a!==document.documentElement){" +
                        "if(a.tagName==='INPUT'||a.tagName==='TEXTAREA'){" +
                        "var ev=new KeyboardEvent('keydown',{key:'Enter',keyCode:13,which:13,bubbles:true,cancelable:true});" +
                        "a.dispatchEvent(ev);" +
                        "if(a.type==='range'){a.focus();}" +
                        "}else{a.click();}" +
                        "}else{" +
                        "var scope=document.querySelector('[role=\"menu\"],[data-remote-scope=\"true\"],[role=\"dialog\"]');" +
                        "var target=scope?scope.querySelector('button,input,[tabindex=\"0\"]'):document.getElementById('dock-tile-0');" +
                        "if(target)target.focus();" +
                        "}" +
                        "})();"
                    wv.evaluateJavascript(js, null)
                }
                return true
            }
            KeyEvent.KEYCODE_BACK -> {
                if (isDown) dispatchKeyToWeb(wv, "Escape", 27)
                return true
            }
            KeyEvent.KEYCODE_HOME -> {
                if (redirectEnabled && !HomeRedirectService.isWithinExternalGrace()) {
                    if (isDown) dispatchKeyToWeb(wv, "Home", 3)
                    return true
                }
                return super.dispatchKeyEvent(event)
            }
            KeyEvent.KEYCODE_MENU -> {
                if (isDown) dispatchKeyToWeb(wv, "m", 82)
                return true
            }
            KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE -> {
                if (isDown) dispatchKeyToWeb(wv, "MediaPlayPause", 85)
                return true
            }
            KeyEvent.KEYCODE_MEDIA_PLAY -> {
                if (isDown) dispatchKeyToWeb(wv, "MediaPlay", 126)
                return true
            }
            KeyEvent.KEYCODE_MEDIA_PAUSE -> {
                if (isDown) dispatchKeyToWeb(wv, "MediaPause", 127)
                return true
            }
            KeyEvent.KEYCODE_MEDIA_REWIND -> {
                if (isDown) dispatchKeyToWeb(wv, "MediaRewind", 89)
                return true
            }
            KeyEvent.KEYCODE_MEDIA_FAST_FORWARD -> {
                if (isDown) dispatchKeyToWeb(wv, "MediaFastForward", 90)
                return true
            }
            KeyEvent.KEYCODE_MEDIA_STOP -> {
                if (isDown) dispatchKeyToWeb(wv, "MediaStop", 86)
                return true
            }
            KeyEvent.KEYCODE_SEARCH -> {
                if (isDown) dispatchKeyToWeb(wv, "/", 191)
                return true
            }
            KeyEvent.KEYCODE_PAGE_UP,
            KeyEvent.KEYCODE_CHANNEL_UP -> {
                if (isDown) dispatchKeyToWeb(wv, "PageUp", 33)
                return true
            }
            KeyEvent.KEYCODE_PAGE_DOWN,
            KeyEvent.KEYCODE_CHANNEL_DOWN -> {
                if (isDown) dispatchKeyToWeb(wv, "PageDown", 34)
                return true
            }
            KeyEvent.KEYCODE_VOLUME_UP -> {
                if (isDown) dispatchKeyToWeb(wv, "VolumeUp", 24)
                return false
            }
            KeyEvent.KEYCODE_VOLUME_DOWN -> {
                if (isDown) dispatchKeyToWeb(wv, "VolumeDown", 25)
                return false
            }
            KeyEvent.KEYCODE_VOLUME_MUTE -> {
                if (isDown) dispatchKeyToWeb(wv, "AudioVolumeMute", 164)
                return false
            }
        }
        return super.dispatchKeyEvent(event)
    }

    @Suppress("DEPRECATION")
    private fun enterImmersiveMode() {
        try {
            window.decorView.systemUiVisibility = (
                View.SYSTEM_UI_FLAG_FULLSCREEN
                    or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                    or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                    or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                    or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                    or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                )
        } catch (_: Throwable) {
        }
    }
}

class FireTvBridge(
    private val activity: Activity,
    private val airDropServer: AirDropServer,
    private val onAppsLoaded: (String) -> Unit,
    private val onApkEvent: (String) -> Unit,
    private val onSpeedTestEvent: (String) -> Unit,
    private val onClearWebViewCache: () -> Unit
) {
    private val context: Context = activity.applicationContext
    private val prefs = context.getSharedPreferences("firetv_launcher_native", Context.MODE_PRIVATE)
    private val loading = AtomicBoolean(false)
    private val speedTestCancel = AtomicBoolean(false)
    private val speedTestRunning = AtomicBoolean(false)
    private val activeApkCancels = ConcurrentHashMap<String, AtomicBoolean>()
    private val activeApkProgress = ConcurrentHashMap<String, Int>()

    @Volatile
    private var pendingInstallPackage: String? = null

    @Volatile
    private var cachedAppsJson: String? = null

    @JavascriptInterface
    fun isFireTvNative(): Boolean = true

    /**
     * Returns immediately without blocking the WebView UI thread on icon decoding.
     * Prefer requestInstalledAppsAsync() which computes icons on a background thread.
     */
    @JavascriptInterface
    fun getInstalledApps(): String {
        cachedAppsJson?.let { return it }
        return try {
            val resolved = collectResolvedApps()
            buildAppsJson(resolved, includeIcons = false)
        } catch (_: Throwable) {
            "[]"
        }
    }

    @JavascriptInterface
    fun requestInstalledAppsAsync() {
        if (!loading.compareAndSet(false, true)) return
        Thread {
            try {
                // Query PackageManager once instead of twice
                val resolved = collectResolvedApps()

                // First send fast text list so real Fire TV apps appear quickly
                val fastJson = buildAppsJson(resolved, includeIcons = false)
                onAppsLoaded(fastJson)

                // Then enrich with compact resized icons off the UI thread
                val withIconsJson = buildAppsJson(resolved, includeIcons = true)
                cachedAppsJson = withIconsJson
                onAppsLoaded(withIconsJson)
            } catch (t: Throwable) {
                Log.e("FireTVLauncher", "Failed to load installed apps", t)
                cachedAppsJson?.let { onAppsLoaded(it) }
            } finally {
                loading.set(false)
            }
        }.start()
    }

    private data class ResolvedAppItem(
        val info: ResolveInfo,
        val pkg: String,
        val label: String,
        val version: String
    )

    private fun collectResolvedApps(): List<ResolvedAppItem> {
        val pm = context.packageManager
        val selfPkg = context.packageName
        val seen = HashSet<String>()
        val items = ArrayList<ResolvedAppItem>()
        val categories = listOf(Intent.CATEGORY_LEANBACK_LAUNCHER, Intent.CATEGORY_LAUNCHER)

        for (cat in categories) {
            val intent = Intent(Intent.ACTION_MAIN).addCategory(cat)
            val resolved = try {
                pm.queryIntentActivities(intent, 0)
            } catch (_: Throwable) {
                emptyList()
            }
            for (info in resolved) {
                val pkg = info.activityInfo?.packageName ?: continue
                if (pkg == selfPkg || !seen.add(pkg)) continue
                val label = try {
                    info.loadLabel(pm)?.toString()?.trim().orEmpty()
                } catch (_: Throwable) {
                    ""
                }
                if (label.isEmpty()) continue
                val version = try {
                    pm.getPackageInfo(pkg, 0).versionName ?: "1.0"
                } catch (_: Throwable) {
                    "1.0"
                }
                items.add(ResolvedAppItem(info, pkg, label, version))
            }
        }
        return items
    }

    private fun buildAppsJson(items: List<ResolvedAppItem>, includeIcons: Boolean): String {
        val pm = context.packageManager
        val result = JSONArray()
        var iconCount = 0
        val maxIcons = 64

        for (item in items) {
            val iconDataUrl = if (includeIcons && iconCount < maxIcons) {
                try {
                    val banner = item.info.activityInfo.loadBanner(pm)
                    val drawable = banner ?: item.info.loadIcon(pm)
                    drawable?.let {
                        val isBanner = banner != null
                        drawableToDataUrl(it, isBanner).also { url ->
                            if (!url.isNullOrEmpty()) iconCount++
                        }
                    }
                } catch (_: Throwable) {
                    null
                }
            } else null

            val obj = JSONObject().apply {
                put("label", item.label)
                put("packageName", item.pkg)
                put("category", guessCategory(item.pkg, item.label))
                put("version", item.version)
                if (!iconDataUrl.isNullOrEmpty()) put("iconDataUrl", iconDataUrl)
            }
            result.put(obj)
        }
        return result.toString()
    }

    @JavascriptInterface
    fun launchApp(packageName: String): Boolean {
        return try {
            val pm = context.packageManager
            val intent = pm.getLeanbackLaunchIntentForPackage(packageName)
                ?: pm.getLaunchIntentForPackage(packageName)
                ?: return false
            intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            HomeRedirectService.markExternalAppLaunched()
            context.startActivity(intent)
            true
        } catch (_: Throwable) {
            false
        }
    }

    @JavascriptInterface
    fun openSystemSettings(section: String): Boolean {
        val action = when (section.lowercase()) {
            "wifi", "network", "connection" -> Settings.ACTION_WIFI_SETTINGS
            "display", "picture" -> Settings.ACTION_DISPLAY_SETTINGS
            "sound" -> Settings.ACTION_SOUND_SETTINGS
            "bluetooth", "remote" -> Settings.ACTION_BLUETOOTH_SETTINGS
            "accessibility" -> Settings.ACTION_ACCESSIBILITY_SETTINGS
            "apps" -> Settings.ACTION_APPLICATION_SETTINGS
            else -> Settings.ACTION_SETTINGS
        }
        return try {
            HomeRedirectService.markExternalAppLaunched()
            val intent = Intent(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
            true
        } catch (_: Throwable) {
            false
        }
    }

    @JavascriptInterface
    fun switchToFireTvLauncher(): Boolean {
        return try {
            // Pause Home redirect so the user actually lands and stays on default Fire TV launcher
            HomeRedirectService.allowDefaultHome(120_000L)
            prefs.edit().putBoolean("redirect_enabled", false).apply()

            val pm = context.packageManager
            val preferredPackages = listOf(
                "com.amazon.tv.launcher",
                "com.amazon.firehomestarter",
                "com.google.android.tvlauncher",
                "com.google.android.apps.tv.launcherx"
            )
            for (pkg in preferredPackages) {
                val intent = pm.getLeanbackLaunchIntentForPackage(pkg)
                    ?: pm.getLaunchIntentForPackage(pkg)
                    ?: Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME).setPackage(pkg)
                if (intent.resolveActivity(pm) != null) {
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                    context.startActivity(intent)
                    return true
                }
            }

            // Fallback: pick any other HOME activity installed on the device
            val homeIntent = Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_HOME)
            val candidates = pm.queryIntentActivities(homeIntent, 0)
            for (info in candidates) {
                val pkg = info.activityInfo?.packageName ?: continue
                if (pkg == context.packageName) continue
                val launch = Intent(Intent.ACTION_MAIN)
                    .addCategory(Intent.CATEGORY_HOME)
                    .setClassName(pkg, info.activityInfo.name)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
                context.startActivity(launch)
                return true
            }
            false
        } catch (t: Throwable) {
            Log.e("FireTVLauncher", "switchToFireTvLauncher failed", t)
            false
        }
    }

    @JavascriptInterface
    fun getTvInputs(): String {
        val result = JSONArray()
        return try {
            val tvManager = context.getSystemService(Context.TV_INPUT_SERVICE) as? TvInputManager
                ?: return "[]"
            for (input in tvManager.tvInputList) {
                if (input.isPassthroughInput) {
                    val label = input.loadLabel(context)?.toString()?.trim().orEmpty()
                    result.put(
                        JSONObject().apply {
                            put("id", input.id)
                            put("label", if (label.isNotEmpty()) label else input.id)
                            put("type", input.type)
                        }
                    )
                }
            }
            result.toString()
        } catch (_: Throwable) {
            "[]"
        }
    }

    @JavascriptInterface
    fun switchTvInput(portId: String, label: String): Boolean {
        return try {
            HomeRedirectService.markExternalAppLaunched()
            val normPort = portId.lowercase()
            val normLabel = label.lowercase()

            // 1. Try real Android TV / Fire TV Edition hardware TvInputManager passthrough input
            val tvManager = context.getSystemService(Context.TV_INPUT_SERVICE) as? TvInputManager
            if (tvManager != null) {
                val inputs = tvManager.tvInputList.filter { it.isPassthroughInput }
                val match = inputs.firstOrNull { info ->
                    val infoLabel = info.loadLabel(context)?.toString()?.lowercase().orEmpty()
                    val infoId = info.id.lowercase()
                    when {
                        normPort.startsWith("hdmi-1") -> infoLabel.contains("hdmi 1") || infoLabel.contains("hdmi1") || infoId.contains("hw5") || infoId.contains("hdmi1")
                        normPort.startsWith("hdmi-2") -> infoLabel.contains("hdmi 2") || infoLabel.contains("hdmi2") || infoId.contains("hw6") || infoId.contains("hdmi2")
                        normPort.startsWith("hdmi-3") -> infoLabel.contains("hdmi 3") || infoLabel.contains("hdmi3") || infoId.contains("hw7") || infoId.contains("hdmi3")
                        normPort.startsWith("hdmi-4") -> infoLabel.contains("hdmi 4") || infoLabel.contains("hdmi4") || infoId.contains("hw8") || infoId.contains("hdmi4")
                        normPort == "vga" -> info.type == TvInputInfo.TYPE_VGA || infoLabel.contains("vga") || infoLabel.contains("pc")
                        normPort == "av" -> info.type == TvInputInfo.TYPE_COMPOSITE || infoLabel.contains("av") || infoLabel.contains("composite")
                        normPort == "component" -> info.type == TvInputInfo.TYPE_COMPONENT || infoLabel.contains("component")
                        normPort == "live-tv" -> info.type == TvInputInfo.TYPE_TUNER || infoLabel.contains("tv") || infoLabel.contains("antenna")
                        else -> infoLabel.contains(normLabel)
                    }
                }
                if (match != null) {
                    val uri = TvContract.buildChannelUriForPassthroughInput(match.id)
                    val viewIntent = Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    if (viewIntent.resolveActivity(context.packageManager) != null) {
                        context.startActivity(viewIntent)
                        return true
                    }
                }
            }

            // 2. Fallback to Fire TV / Android TV system input picker intents
            val fallbackActions = listOf(
                "com.amazon.tv.inputpreference.ACTION_INPUT_SWITCHER",
                "android.media.tv.action.SETUP_INPUTS",
                Settings.ACTION_DISPLAY_SETTINGS
            )
            for (action in fallbackActions) {
                val intent = Intent(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                if (intent.resolveActivity(context.packageManager) != null) {
                    context.startActivity(intent)
                    return true
                }
            }
            false
        } catch (_: Throwable) {
            false
        }
    }

    @JavascriptInterface
    fun setRedirectEnabled(enabled: Boolean) {
        prefs.edit().putBoolean("redirect_enabled", enabled).apply()
        if (enabled) {
            HomeRedirectService.clearAllowDefaultHome()
        }
    }

    @JavascriptInterface
    fun isAccessibilityEnabled(): Boolean {
        val expected = "${context.packageName}/${HomeRedirectService::class.java.canonicalName}"
        val enabledServices = Settings.Secure.getString(
            context.contentResolver,
            Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
        ) ?: return false
        val splitter = TextUtils.SimpleStringSplitter(':')
        splitter.setString(enabledServices)
        while (splitter.hasNext()) {
            if (splitter.next().equals(expected, ignoreCase = true)) return true
        }
        return false
    }

    @JavascriptInterface
    fun openAccessibilitySettings(): Boolean = openSystemSettings("accessibility")

    // ── Native TV Storage / Default File Manager Bridge ──

    @JavascriptInterface
    fun hasStoragePermission(): Boolean {
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                Environment.isExternalStorageManager()
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                context.checkSelfPermission(Manifest.permission.WRITE_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED &&
                    context.checkSelfPermission(Manifest.permission.READ_EXTERNAL_STORAGE) == PackageManager.PERMISSION_GRANTED
            } else {
                true
            }
        } catch (_: Throwable) {
            false
        }
    }

    @JavascriptInterface
    fun requestStoragePermission(): Boolean {
        return try {
            HomeRedirectService.markExternalAppLaunched()
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                val actions = listOf(
                    Intent(Settings.ACTION_MANAGE_APP_ALL_FILES_ACCESS_PERMISSION, Uri.parse("package:${context.packageName}")),
                    Intent(Settings.ACTION_MANAGE_ALL_FILES_ACCESS_PERMISSION),
                    Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:${context.packageName}"))
                )
                for (intent in actions) {
                    intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                    if (intent.resolveActivity(context.packageManager) != null) {
                        context.startActivity(intent)
                        return true
                    }
                }
                false
            } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                activity.runOnUiThread {
                    activity.requestPermissions(
                        arrayOf(
                            Manifest.permission.READ_EXTERNAL_STORAGE,
                            Manifest.permission.WRITE_EXTERNAL_STORAGE
                        ),
                        MainActivity.REQ_STORAGE_PERMISSION
                    )
                }
                true
            } else {
                true
            }
        } catch (t: Throwable) {
            Log.e("FireTVLauncher", "requestStoragePermission failed", t)
            false
        }
    }

    private fun getAllowedStorageRoots(): List<File> {
        val roots = ArrayList<File>()
        val seen = HashSet<String>()

        fun addRoot(dir: File?) {
            if (dir == null) return
            val canonical = try {
                dir.canonicalFile
            } catch (_: Throwable) {
                return
            }
            if (canonical.exists() && canonical.isDirectory && seen.add(canonical.absolutePath)) {
                roots.add(canonical)
            }
        }

        @Suppress("DEPRECATION")
        addRoot(Environment.getExternalStorageDirectory())

        // Detect removable USB / SD card volumes mounted under /storage/*
        try {
            val storageDir = File("/storage")
            val children = storageDir.listFiles()
            if (children != null) {
                for (child in children) {
                    val name = child.name.lowercase()
                    if (name == "self" || name == "emulated" || name == "knox-emulated") continue
                    if (child.isDirectory && child.canRead()) {
                        addRoot(child)
                    }
                }
            }
        } catch (_: Throwable) {
        }

        // Also check app-reported external volumes to catch Fire TV USB paths
        try {
            val extDirs = context.getExternalFilesDirs(null)
            for (d in extDirs) {
                if (d == null) continue
                val marker = "/Android/data/"
                val idx = d.absolutePath.indexOf(marker)
                if (idx > 0) {
                    val volRoot = File(d.absolutePath.substring(0, idx))
                    if (volRoot.canRead()) addRoot(volRoot)
                }
            }
        } catch (_: Throwable) {
        }

        return roots
    }

    private fun resolveAllowedFile(rawPath: String): File? {
        if (rawPath.isBlank()) return null
        return try {
            val target = File(rawPath).canonicalFile
            val targetPath = target.absolutePath
            val allowed = getAllowedStorageRoots().any { root ->
                val rootPath = root.absolutePath
                targetPath == rootPath || targetPath.startsWith("$rootPath/")
            }
            if (allowed) target else null
        } catch (_: Throwable) {
            null
        }
    }

    private fun sanitizeEntryName(name: String): String? {
        val trimmed = name.trim()
        if (trimmed.isEmpty() || trimmed == "." || trimmed == "..") return null
        if (trimmed.contains('/') || trimmed.contains('\\') || trimmed.contains('\u0000')) return null
        return trimmed
    }

    private fun guessMimeType(file: File): String {
        val ext = file.extension.lowercase()
        if (ext == "apk") return "application/vnd.android.package-archive"
        val mapped = MimeTypeMap.getSingleton().getMimeTypeFromExtension(ext)
        if (!mapped.isNullOrEmpty()) return mapped
        return when (ext) {
            "mkv" -> "video/x-matroska"
            "mov" -> "video/quicktime"
            "avi" -> "video/x-msvideo"
            "flac" -> "audio/flac"
            "md", "log", "srt", "ini", "cfg", "xml", "json", "csv", "txt" -> "text/plain"
            else -> "application/octet-stream"
        }
    }

    private fun jsonError(message: String): String {
        return JSONObject().apply {
            put("ok", false)
            put("error", message)
        }.toString()
    }

    private fun jsonOk(extraPath: String? = null): String {
        return JSONObject().apply {
            put("ok", true)
            if (extraPath != null) put("path", extraPath)
        }.toString()
    }

    @JavascriptInterface
    fun getStorageRoots(): String {
        val arr = JSONArray()
        return try {
            val roots = getAllowedStorageRoots()
            @Suppress("DEPRECATION")
            val primaryPath = try {
                Environment.getExternalStorageDirectory().canonicalPath
            } catch (_: Throwable) {
                ""
            }
            roots.forEachIndexed { idx, root ->
                var total = 0L
                var free = 0L
                try {
                    val stat = StatFs(root.absolutePath)
                    total = stat.totalBytes
                    free = stat.availableBytes
                } catch (_: Throwable) {
                }
                val isPrimary = root.absolutePath == primaryPath || idx == 0
                val label = if (isPrimary) "Internal Storage" else "USB (${root.name})"
                arr.put(
                    JSONObject().apply {
                        put("name", label)
                        put("path", root.absolutePath)
                        put("totalBytes", total)
                        put("freeBytes", free)
                        put("isPrimary", isPrimary)
                    }
                )
            }
            arr.toString()
        } catch (_: Throwable) {
            "[]"
        }
    }

    @JavascriptInterface
    fun listStorageDir(dirPath: String): String {
        return try {
            val dir = resolveAllowedFile(dirPath) ?: return jsonError("Access denied")
            if (!dir.exists() || !dir.isDirectory) return jsonError("Folder not found")
            val children = dir.listFiles() ?: return jsonError("Permission denied or unreadable folder")

            val entries = ArrayList<JSONObject>(children.size)
            for (f in children) {
                val isDir = f.isDirectory
                entries.add(
                    JSONObject().apply {
                        put("name", f.name)
                        put("path", f.absolutePath)
                        put("isDirectory", isDir)
                        put("sizeBytes", if (isDir) 0L else f.length())
                        put("updatedAt", f.lastModified())
                        put("mime", if (isDir) "inode/directory" else guessMimeType(f))
                        put("childCount", if (isDir) (f.list()?.size ?: 0) else 0)
                        put("canWrite", f.canWrite())
                    }
                )
            }

            entries.sortWith(
                compareByDescending<JSONObject> { it.optBoolean("isDirectory") }
                    .thenBy { it.optString("name").lowercase() }
            )

            val arr = JSONArray()
            entries.forEach { arr.put(it) }
            JSONObject().apply {
                put("ok", true)
                put("path", dir.absolutePath)
                put("entries", arr)
            }.toString()
        } catch (t: Throwable) {
            jsonError(t.message ?: "Could not read folder")
        }
    }

    @JavascriptInterface
    fun createStorageFolder(parentPath: String, name: String): String {
        return try {
            val parent = resolveAllowedFile(parentPath) ?: return jsonError("Invalid location")
            val clean = sanitizeEntryName(name) ?: return jsonError("Invalid folder name")
            val target = File(parent, clean)
            if (target.exists()) return jsonError("Already exists")
            if (target.mkdir()) jsonOk(target.absolutePath) else jsonError("Could not create folder (grant storage access)")
        } catch (t: Throwable) {
            jsonError(t.message ?: "Failed to create folder")
        }
    }

    @JavascriptInterface
    fun createTextFile(parentPath: String, name: String, content: String): String {
        return try {
            val parent = resolveAllowedFile(parentPath) ?: return jsonError("Invalid location")
            val clean = sanitizeEntryName(name) ?: return jsonError("Invalid file name")
            val target = File(parent, clean)
            if (target.exists()) return jsonError("File already exists")
            target.writeText(content, Charsets.UTF_8)
            jsonOk(target.absolutePath)
        } catch (t: Throwable) {
            jsonError(t.message ?: "Failed to create file")
        }
    }

    @JavascriptInterface
    fun readTextFile(filePath: String): String {
        return try {
            val file = resolveAllowedFile(filePath) ?: return jsonError("Access denied")
            if (!file.exists() || !file.isFile) return jsonError("File not found")
            val maxBytes = 512 * 1024L
            if (file.length() > maxBytes) {
                return jsonError("File is larger than 512 KB. Open externally to view.")
            }
            val text = file.readText(Charsets.UTF_8)
            JSONObject().apply {
                put("ok", true)
                put("path", file.absolutePath)
                put("content", text)
            }.toString()
        } catch (t: Throwable) {
            jsonError(t.message ?: "Failed to read file")
        }
    }

    @JavascriptInterface
    fun writeTextFile(filePath: String, content: String): String {
        return try {
            val file = resolveAllowedFile(filePath) ?: return jsonError("Access denied")
            if (file.exists() && file.isDirectory) return jsonError("Target is a folder")
            file.writeText(content, Charsets.UTF_8)
            jsonOk(file.absolutePath)
        } catch (t: Throwable) {
            jsonError(t.message ?: "Failed to save file")
        }
    }

    @JavascriptInterface
    fun renameStorageEntry(path: String, newName: String): String {
        return try {
            val src = resolveAllowedFile(path) ?: return jsonError("Access denied")
            if (!src.exists()) return jsonError("Item not found")
            if (getAllowedStorageRoots().any { it.absolutePath == src.absolutePath }) {
                return jsonError("Cannot rename a storage root")
            }
            val clean = sanitizeEntryName(newName) ?: return jsonError("Invalid name")
            val parent = src.parentFile ?: return jsonError("Invalid parent folder")
            val dest = File(parent, clean)
            if (dest.exists()) return jsonError("An item with that name already exists")
            if (src.renameTo(dest)) jsonOk(dest.absolutePath) else jsonError("Rename failed")
        } catch (t: Throwable) {
            jsonError(t.message ?: "Rename failed")
        }
    }

    @JavascriptInterface
    fun deleteStorageEntry(path: String): String {
        return try {
            val target = resolveAllowedFile(path) ?: return jsonError("Access denied")
            if (!target.exists()) return jsonError("Item not found")
            if (getAllowedStorageRoots().any { it.absolutePath == target.absolutePath }) {
                return jsonError("Cannot delete a storage root")
            }
            val ok = if (target.isDirectory) target.deleteRecursively() else target.delete()
            if (ok) jsonOk() else jsonError("Delete failed (check storage access)")
        } catch (t: Throwable) {
            jsonError(t.message ?: "Delete failed")
        }
    }

    @JavascriptInterface
    fun copyOrMoveStorageEntry(srcPath: String, destDirPath: String, move: Boolean): String {
        return try {
            val src = resolveAllowedFile(srcPath) ?: return jsonError("Invalid source")
            val destDir = resolveAllowedFile(destDirPath) ?: return jsonError("Invalid destination")
            if (!src.exists()) return jsonError("Source not found")
            if (!destDir.exists() || !destDir.isDirectory) return jsonError("Destination folder not found")
            if (getAllowedStorageRoots().any { it.absolutePath == src.absolutePath }) {
                return jsonError("Cannot move or copy a storage root")
            }
            if (src.isDirectory && (destDir.absolutePath == src.absolutePath || destDir.absolutePath.startsWith("${src.absolutePath}/"))) {
                return jsonError("Cannot place a folder inside itself")
            }
            var dest = File(destDir, src.name)
            if (dest.absolutePath == src.absolutePath) {
                if (move) return jsonOk(dest.absolutePath)
                val base = src.nameWithoutExtension
                val ext = if (src.extension.isNotEmpty() && !src.isDirectory) ".${src.extension}" else ""
                var idx = 1
                while (dest.exists()) {
                    dest = File(destDir, "$base copy $idx$ext")
                    idx++
                }
            } else if (dest.exists()) {
                return jsonError("An item named \"${dest.name}\" already exists here")
            }

            if (move && src.renameTo(dest)) {
                return jsonOk(dest.absolutePath)
            }

            val copied = if (src.isDirectory) {
                src.copyRecursively(dest, overwrite = false)
            } else {
                src.copyTo(dest, overwrite = false)
                true
            }
            if (!copied) return jsonError("Copy failed")
            if (move) {
                val deleted = if (src.isDirectory) src.deleteRecursively() else src.delete()
                if (!deleted) return jsonError("Copied, but failed to remove original")
            }
            jsonOk(dest.absolutePath)
        } catch (t: Throwable) {
            jsonError(t.message ?: if (move) "Move failed" else "Copy failed")
        }
    }

    @JavascriptInterface
    fun getStoragePreviewUrl(filePath: String): String {
        val file = resolveAllowedFile(filePath) ?: return ""
        if (!file.exists() || !file.isFile) return ""
        return Uri.fromFile(file).toString()
    }

    @JavascriptInterface
    fun openStorageFile(filePath: String): Boolean {
        return try {
            val file = resolveAllowedFile(filePath) ?: return false
            if (!file.exists() || !file.isFile) return false
            val mime = guessMimeType(file)
            val uri = FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", file)
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, mime)
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            if (intent.resolveActivity(context.packageManager) != null) {
                HomeRedirectService.markExternalAppLaunched()
                context.startActivity(intent)
                true
            } else {
                false
            }
        } catch (t: Throwable) {
            Log.e("FireTVLauncher", "openStorageFile failed", t)
            false
        }
    }

    // ── Native Wi-Fi AirDrop Bridge ──

    @JavascriptInterface
    fun getAirDropStatus(): String {
        return try {
            airDropServer.getStatusJson().toString()
        } catch (_: Throwable) {
            "{\"type\":\"status\",\"running\":false,\"files\":[]}"
        }
    }

    @JavascriptInterface
    fun startAirDropServer(requirePin: Boolean): String {
        return try {
            airDropServer.start(requirePin).toString()
        } catch (t: Throwable) {
            jsonError(t.message ?: "Could not start AirDrop receiver")
        }
    }

    @JavascriptInterface
    fun stopAirDropServer(): Boolean {
        return try {
            airDropServer.stop()
            true
        } catch (_: Throwable) {
            false
        }
    }

    @JavascriptInterface
    fun setAirDropPinRequired(requirePin: Boolean): String {
        return try {
            airDropServer.setPinRequired(requirePin).toString()
        } catch (_: Throwable) {
            getAirDropStatus()
        }
    }

    @JavascriptInterface
    fun regenerateAirDropPin(): String {
        return try {
            airDropServer.regeneratePin().toString()
        } catch (_: Throwable) {
            getAirDropStatus()
        }
    }

    @JavascriptInterface
    fun openExternalUrl(url: String): Boolean {
        return try {
            val uri = Uri.parse(url.trim())
            val scheme = uri.scheme?.lowercase().orEmpty()
            if (scheme != "http" && scheme != "https") return false
            val intent = Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            if (intent.resolveActivity(context.packageManager) != null) {
                HomeRedirectService.markExternalAppLaunched()
                context.startActivity(intent)
                true
            } else {
                false
            }
        } catch (_: Throwable) {
            false
        }
    }

    // ── Native in-launcher APK download & install bridge ──

    fun onHostResume() {
        val pkg = pendingInstallPackage ?: return
        val installed = isAppInstalled(pkg)
        if (installed) {
            pendingInstallPackage = null
            cachedAppsJson = null
            requestInstalledAppsAsync()
        }
        val payload = JSONObject().apply {
            put("type", "resume")
            put("packageName", pkg)
            put("installed", installed)
        }
        onApkEvent(payload.toString())
    }

    private fun apkCacheDir(): File {
        return File(context.cacheDir, "apk_installers").apply { mkdirs() }
    }

    private fun sanitizeApkFileName(raw: String): String? {
        val trimmed = raw.trim()
        if (!Regex("^[A-Za-z0-9._-]+\\.apk$").matches(trimmed)) return null
        if (trimmed.contains("..")) return null
        return trimmed
    }

    private fun sha256OfFile(file: File): String {
        val md = MessageDigest.getInstance("SHA-256")
        val buf = ByteArray(32 * 1024)
        FileInputStream(file).use { input ->
            while (true) {
                val read = input.read(buf)
                if (read <= 0) break
                md.update(buf, 0, read)
            }
        }
        return md.digest().joinToString("") { "%02x".format(it) }
    }

    private fun canInstallUnknownApps(): Boolean {
        return if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            try {
                context.packageManager.canRequestPackageInstalls()
            } catch (_: Throwable) {
                true
            }
        } else {
            true
        }
    }

    private fun launchInstallerForFile(packageName: String, apkFile: File): Boolean {
        return try {
            if (!apkFile.exists() || !apkFile.isFile) return false
            pendingInstallPackage = packageName
            if (!canInstallUnknownApps()) {
                val event = JSONObject().apply {
                    put("type", "permission_needed")
                    put("packageName", packageName)
                }
                onApkEvent(event.toString())
                openUnknownSourcesSettings()
                return false
            }
            val uri = FileProvider.getUriForFile(
                context,
                "${context.packageName}.fileprovider",
                apkFile
            )
            val intent = Intent(Intent.ACTION_VIEW).apply {
                setDataAndType(uri, "application/vnd.android.package-archive")
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_GRANT_READ_URI_PERMISSION)
            }
            HomeRedirectService.markExternalAppLaunched()
            context.startActivity(intent)
            val event = JSONObject().apply {
                put("type", "installing")
                put("packageName", packageName)
            }
            onApkEvent(event.toString())
            true
        } catch (t: Throwable) {
            Log.e("FireTVLauncher", "launchInstallerForFile failed", t)
            val event = JSONObject().apply {
                put("type", "error")
                put("packageName", packageName)
                put("message", t.message ?: "Could not open Android installer")
            }
            onApkEvent(event.toString())
            false
        }
    }

    private fun emitApkError(packageName: String, message: String) {
        val event = JSONObject().apply {
            put("type", "error")
            put("packageName", packageName)
            put("message", message)
        }
        onApkEvent(event.toString())
    }

    @JavascriptInterface
    fun isAppInstalled(packageName: String): Boolean {
        return try {
            val pm = context.packageManager
            pm.getLeanbackLaunchIntentForPackage(packageName) != null ||
                pm.getLaunchIntentForPackage(packageName) != null
        } catch (_: Throwable) {
            false
        }
    }

    @JavascriptInterface
    fun getApkInstallState(
        packageName: String,
        apkFileName: String,
        expectedSha256: String
    ): String {
        val safeName = sanitizeApkFileName(apkFileName)
        val file = safeName?.let { File(apkCacheDir(), it) }
        val exists = file != null && file.exists() && file.isFile && file.length() > 100_000L
        val verified = exists && (
            expectedSha256.isBlank() ||
                try {
                    sha256OfFile(file!!).equals(expectedSha256.trim(), ignoreCase = true)
                } catch (_: Throwable) {
                    false
                }
            )
        val downloading = activeApkCancels.containsKey(packageName)
        return JSONObject().apply {
            put("installed", isAppInstalled(packageName))
            put("downloaded", verified)
            put("sizeBytes", if (verified) file!!.length() else 0L)
            put("canRequestInstalls", canInstallUnknownApps())
            put("downloading", downloading)
            put("progressPercent", activeApkProgress[packageName] ?: 0)
        }.toString()
    }

    @JavascriptInterface
    fun openUnknownSourcesSettings(): Boolean {
        return try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                val intent = Intent(
                    Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                    Uri.parse("package:${context.packageName}")
                ).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                HomeRedirectService.markExternalAppLaunched()
                context.startActivity(intent)
                true
            } else {
                true
            }
        } catch (t: Throwable) {
            Log.e("FireTVLauncher", "openUnknownSourcesSettings failed", t)
            false
        }
    }

    @JavascriptInterface
    fun installDownloadedApk(packageName: String, apkFileName: String): Boolean {
        val safeName = sanitizeApkFileName(apkFileName) ?: return false
        val file = File(apkCacheDir(), safeName)
        return launchInstallerForFile(packageName, file)
    }

    @JavascriptInterface
    fun cancelApkDownload(packageName: String): Boolean {
        val flag = activeApkCancels[packageName] ?: return false
        flag.set(true)
        return true
    }

    @JavascriptInterface
    fun downloadAndInstallApk(
        packageName: String,
        url: String,
        apkFileName: String,
        expectedSha256: String
    ): Boolean {
        if (isAppInstalled(packageName)) {
            if (launchApp(packageName)) {
                onApkEvent(
                    JSONObject().apply {
                        put("type", "launched")
                        put("packageName", packageName)
                    }.toString()
                )
                return true
            }
        }

        val safeName = sanitizeApkFileName(apkFileName)
        if (safeName == null) {
            emitApkError(packageName, "Invalid APK filename")
            return false
        }
        val trimmedUrl = url.trim()
        if (!trimmedUrl.startsWith("https://", ignoreCase = true)) {
            emitApkError(packageName, "Only HTTPS APK downloads are allowed")
            return false
        }

        val cancelFlag = AtomicBoolean(false)
        if (activeApkCancels.putIfAbsent(packageName, cancelFlag) != null) {
            return true
        }
        activeApkProgress[packageName] = 0

        Thread {
            var conn: HttpURLConnection? = null
            val destFile = File(apkCacheDir(), safeName)
            val partFile = File(apkCacheDir(), "$safeName.part")
            try {
                // Skip download if a verified copy is already cached
                if (destFile.exists() && destFile.isFile && destFile.length() > 100_000L) {
                    val hashOk = expectedSha256.isBlank() ||
                        sha256OfFile(destFile).equals(expectedSha256.trim(), ignoreCase = true)
                    if (hashOk) {
                        onApkEvent(
                            JSONObject().apply {
                                put("type", "downloaded")
                                put("packageName", packageName)
                                put("sizeBytes", destFile.length())
                            }.toString()
                        )
                        launchInstallerForFile(packageName, destFile)
                        return@Thread
                    } else {
                        destFile.delete()
                    }
                }

                onApkEvent(
                    JSONObject().apply {
                        put("type", "started")
                        put("packageName", packageName)
                    }.toString()
                )

                var currentUrl = trimmedUrl
                var redirects = 0
                while (true) {
                    if (cancelFlag.get()) {
                        onApkEvent(
                            JSONObject().apply {
                                put("type", "cancelled")
                                put("packageName", packageName)
                            }.toString()
                        )
                        return@Thread
                    }
                    val parsed = URL(currentUrl)
                    if (!parsed.protocol.equals("https", ignoreCase = true)) {
                        throw IOException("Blocked non-HTTPS redirect")
                    }
                    conn = (parsed.openConnection() as HttpURLConnection).apply {
                        instanceFollowRedirects = false
                        connectTimeout = 15_000
                        readTimeout = 30_000
                        requestMethod = "GET"
                        setRequestProperty("User-Agent", "FireTV-Apple-Launcher/2.1")
                        setRequestProperty("Accept", "application/vnd.android.package-archive,*/*")
                    }
                    conn!!.connect()
                    val code = conn!!.responseCode
                    if (code in listOf(301, 302, 303, 307, 308)) {
                        val loc = conn!!.getHeaderField("Location")
                            ?: throw IOException("Redirect without location header")
                        val nextUrl = URL(parsed, loc).toString()
                        conn!!.disconnect()
                        conn = null
                        redirects++
                        if (redirects > 8) throw IOException("Too many redirects")
                        currentUrl = nextUrl
                        continue
                    }
                    if (code !in 200..299) {
                        throw IOException("Download failed (HTTP $code)")
                    }
                    break
                }

                val activeConn = conn ?: throw IOException("No active download connection")
                val totalBytes = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                    activeConn.contentLengthLong
                } else {
                    activeConn.contentLength.toLong()
                }

                if (partFile.exists()) partFile.delete()
                val md = MessageDigest.getInstance("SHA-256")
                val buffer = ByteArray(32 * 1024)
                var downloaded = 0L
                var lastEmitMs = 0L

                BufferedInputStream(activeConn.inputStream).use { input ->
                    FileOutputStream(partFile).use { output ->
                        while (true) {
                            if (cancelFlag.get()) {
                                partFile.delete()
                                onApkEvent(
                                    JSONObject().apply {
                                        put("type", "cancelled")
                                        put("packageName", packageName)
                                    }.toString()
                                )
                                return@Thread
                            }
                            val read = input.read(buffer)
                            if (read <= 0) break
                            output.write(buffer, 0, read)
                            md.update(buffer, 0, read)
                            downloaded += read
                            val now = System.currentTimeMillis()
                            if (now - lastEmitMs >= 150L || (totalBytes > 0 && downloaded >= totalBytes)) {
                                lastEmitMs = now
                                val pct = if (totalBytes > 0) {
                                    ((downloaded * 100L) / totalBytes).toInt().coerceIn(0, 100)
                                } else {
                                    -1
                                }
                                if (pct >= 0) activeApkProgress[packageName] = pct
                                onApkEvent(
                                    JSONObject().apply {
                                        put("type", "progress")
                                        put("packageName", packageName)
                                        put("downloadedBytes", downloaded)
                                        put("totalBytes", totalBytes)
                                        put("percent", pct)
                                    }.toString()
                                )
                            }
                        }
                        output.flush()
                    }
                }

                val digest = md.digest().joinToString("") { "%02x".format(it) }
                if (expectedSha256.isNotBlank() && !digest.equals(expectedSha256.trim(), ignoreCase = true)) {
                    partFile.delete()
                    emitApkError(packageName, "Downloaded APK failed integrity check. Please retry.")
                    return@Thread
                }

                if (destFile.exists()) destFile.delete()
                if (!partFile.renameTo(destFile)) {
                    partFile.copyTo(destFile, overwrite = true)
                    partFile.delete()
                }

                onApkEvent(
                    JSONObject().apply {
                        put("type", "downloaded")
                        put("packageName", packageName)
                        put("sizeBytes", destFile.length())
                    }.toString()
                )
                launchInstallerForFile(packageName, destFile)
            } catch (t: Throwable) {
                Log.e("FireTVLauncher", "downloadAndInstallApk failed", t)
                try {
                    if (partFile.exists()) partFile.delete()
                } catch (_: Throwable) {
                }
                emitApkError(packageName, t.message ?: "Failed to download APK")
            } finally {
                try {
                    conn?.disconnect()
                } catch (_: Throwable) {
                }
                activeApkCancels.remove(packageName)
                activeApkProgress.remove(packageName)
            }
        }.start()
        return true
    }

    // ── Native System Optimizer / RAM & Cache Cleaner ──

    private fun computeDirSize(dir: File?, excludeChildName: String? = null): Long {
        if (dir == null || !dir.exists()) return 0L
        if (dir.isFile) return dir.length()
        var total = 0L
        val children = dir.listFiles() ?: return 0L
        for (child in children) {
            if (excludeChildName != null && child.name == excludeChildName) continue
            total += if (child.isDirectory) {
                computeDirSize(child, null)
            } else {
                child.length()
            }
        }
        return total
    }

    private fun clearDirContents(dir: File?, excludeChildName: String? = null): Long {
        if (dir == null || !dir.exists()) return 0L
        val children = dir.listFiles() ?: return 0L
        var freed = 0L
        for (child in children) {
            if (excludeChildName != null && child.name == excludeChildName) continue
            val size = if (child.isDirectory) computeDirSize(child, null) else child.length()
            val deleted = try {
                if (child.isDirectory) child.deleteRecursively() else child.delete()
            } catch (_: Throwable) {
                false
            }
            if (deleted) freed += size
        }
        return freed
    }

    private fun getLocalIpAddress(): String {
        return try {
            val interfaces = NetworkInterface.getNetworkInterfaces() ?: return ""
            var fallback = ""
            while (interfaces.hasMoreElements()) {
                val iface = interfaces.nextElement()
                if (!iface.isUp || iface.isLoopback) continue
                val addrs = iface.inetAddresses
                while (addrs.hasMoreElements()) {
                    val addr = addrs.nextElement()
                    if (addr is Inet4Address && !addr.isLoopbackAddress) {
                        val ip = addr.hostAddress.orEmpty()
                        val name = iface.name.orEmpty().lowercase()
                        if (name.startsWith("wlan") || name.startsWith("eth")) {
                            return ip
                        }
                        if (fallback.isEmpty()) fallback = ip
                    }
                }
            }
            fallback
        } catch (_: Throwable) {
            ""
        }
    }

    @Suppress("DEPRECATION")
    private fun getNetworkSummary(): Triple<String, Int, String> {
        var type = "Offline"
        var signalPct = -1
        try {
            val cm = context.getSystemService(Context.CONNECTIVITY_SERVICE) as? ConnectivityManager
            if (cm != null) {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
                    val net = cm.activeNetwork
                    val caps = net?.let { cm.getNetworkCapabilities(it) }
                    type = when {
                        caps == null -> "Offline"
                        caps.hasTransport(NetworkCapabilities.TRANSPORT_ETHERNET) -> "Ethernet"
                        caps.hasTransport(NetworkCapabilities.TRANSPORT_WIFI) -> "Wi-Fi"
                        else -> "Connected"
                    }
                } else {
                    val info = cm.activeNetworkInfo
                    type = when {
                        info == null || !info.isConnected -> "Offline"
                        info.type == ConnectivityManager.TYPE_ETHERNET -> "Ethernet"
                        info.type == ConnectivityManager.TYPE_WIFI -> "Wi-Fi"
                        else -> "Connected"
                    }
                }
            }
            if (type == "Wi-Fi") {
                val wm = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
                val rssi = wm?.connectionInfo?.rssi ?: -127
                if (rssi > -127 && rssi < 0) {
                    signalPct = WifiManager.calculateSignalLevel(rssi, 100).coerceIn(0, 100)
                }
            } else if (type == "Ethernet") {
                signalPct = 100
            }
        } catch (_: Throwable) {
        }
        return Triple(type, signalPct, if (type == "Offline") "" else getLocalIpAddress())
    }

    private fun buildSystemStatsObject(): JSONObject {
        val am = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
        val memInfo = ActivityManager.MemoryInfo()
        try {
            am?.getMemoryInfo(memInfo)
        } catch (_: Throwable) {
        }
        val ramTotal = memInfo.totalMem.coerceAtLeast(1L)
        val ramAvail = memInfo.availMem.coerceIn(0L, ramTotal)
        val ramUsed = (ramTotal - ramAvail).coerceAtLeast(0L)
        val ramPct = ((ramUsed * 100L) / ramTotal).toInt().coerceIn(0, 100)

        var storageTotal = 0L
        var storageFree = 0L
        try {
            val stat = StatFs(Environment.getDataDirectory().path)
            storageTotal = stat.blockCountLong * stat.blockSizeLong
            storageFree = stat.availableBlocksLong * stat.blockSizeLong
        } catch (_: Throwable) {
        }
        val storageUsed = (storageTotal - storageFree).coerceAtLeast(0L)
        val storagePct = if (storageTotal > 0L) {
            ((storageUsed * 100L) / storageTotal).toInt().coerceIn(0, 100)
        } else {
            0
        }

        val apkCacheDir = File(context.cacheDir, "apk_installers")
        val apkCacheBytes = computeDirSize(apkCacheDir, null)
        val internalCacheBytes = computeDirSize(context.cacheDir, "apk_installers")
        val externalCacheBytes = computeDirSize(context.externalCacheDir, null)
        val cacheBytes = internalCacheBytes + externalCacheBytes

        val (netType, wifiSignalPct, ipAddress) = getNetworkSummary()
        val uptimeMinutes = (SystemClock.elapsedRealtime() / 60_000L).toInt().coerceAtLeast(0)

        return JSONObject().apply {
            put("ramTotalBytes", ramTotal)
            put("ramUsedBytes", ramUsed)
            put("ramAvailBytes", ramAvail)
            put("ramPercent", ramPct)
            put("lowMemory", memInfo.lowMemory)
            put("storageTotalBytes", storageTotal)
            put("storageUsedBytes", storageUsed)
            put("storageFreeBytes", storageFree)
            put("storagePercent", storagePct)
            put("cacheBytes", cacheBytes)
            put("apkCacheBytes", apkCacheBytes)
            put("networkType", netType)
            put("wifiSignalPercent", wifiSignalPct)
            put("ipAddress", ipAddress)
            put("uptimeMinutes", uptimeMinutes)
        }
    }

    @JavascriptInterface
    fun getSystemStats(): String {
        return try {
            buildSystemStatsObject().toString()
        } catch (t: Throwable) {
            Log.e("FireTVLauncher", "getSystemStats failed", t)
            "{}"
        }
    }

    @JavascriptInterface
    fun optimizeSystem(includeDownloadedApks: Boolean): String {
        return try {
            val am = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
            val beforeMem = ActivityManager.MemoryInfo()
            try {
                am?.getMemoryInfo(beforeMem)
            } catch (_: Throwable) {
            }

            // Always remove stale partial APK downloads; clear full APK cache only if requested
            val apkDir = File(context.cacheDir, "apk_installers")
            var freedCache = 0L
            if (includeDownloadedApks) {
                freedCache += clearDirContents(apkDir, null)
            } else if (apkDir.exists()) {
                apkDir.listFiles()?.forEach { f ->
                    if (f.name.endsWith(".part")) {
                        val sz = f.length()
                        if (f.delete()) freedCache += sz
                    }
                }
            }

            freedCache += clearDirContents(context.cacheDir, "apk_installers")
            freedCache += clearDirContents(context.externalCacheDir, null)

            onClearWebViewCache()
            System.gc()

            try {
                Thread.sleep(160L)
            } catch (_: InterruptedException) {
            }

            val afterMem = ActivityManager.MemoryInfo()
            try {
                am?.getMemoryInfo(afterMem)
            } catch (_: Throwable) {
            }
            val ramFreed = (afterMem.availMem - beforeMem.availMem).coerceAtLeast(0L)
            val stats = buildSystemStatsObject()

            JSONObject().apply {
                put("ok", true)
                put("freedCacheBytes", freedCache)
                put("ramBeforeAvailBytes", beforeMem.availMem)
                put("ramAfterAvailBytes", afterMem.availMem)
                put("ramFreedBytes", ramFreed)
                put("stats", stats)
            }.toString()
        } catch (t: Throwable) {
            Log.e("FireTVLauncher", "optimizeSystem failed", t)
            JSONObject().apply {
                put("ok", false)
                put("error", t.message ?: "Optimization failed")
            }.toString()
        }
    }

    // ── Native Network Speed Test & Media Transport Controls ──

    @JavascriptInterface
    fun cancelSpeedTest(): Boolean {
        speedTestCancel.set(true)
        return true
    }

    @JavascriptInterface
    fun startSpeedTest(): Boolean {
        if (!speedTestRunning.compareAndSet(false, true)) return true
        speedTestCancel.set(false)
        Thread {
            try {
                // Phase 1: Ping / latency (3 fast round-trips)
                onSpeedTestEvent(JSONObject().put("type", "phase").put("phase", "ping").toString())
                val samples = ArrayList<Double>()
                val pingEndpoints = listOf(
                    "https://speed.cloudflare.com/__down?bytes=0",
                    "https://www.google.com/generate_204"
                )
                for (i in 0 until 3) {
                    if (speedTestCancel.get()) {
                        onSpeedTestEvent(JSONObject().put("type", "cancelled").toString())
                        return@Thread
                    }
                    var measured = -1.0
                    for (endpoint in pingEndpoints) {
                        var conn: HttpURLConnection? = null
                        try {
                            val t0 = System.nanoTime()
                            conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
                                connectTimeout = 5_000
                                readTimeout = 5_000
                                requestMethod = "GET"
                                useCaches = false
                                setRequestProperty("Cache-Control", "no-store")
                            }
                            conn.connect()
                            conn.responseCode
                            measured = (System.nanoTime() - t0) / 1_000_000.0
                            break
                        } catch (_: Throwable) {
                        } finally {
                            try {
                                conn?.disconnect()
                            } catch (_: Throwable) {
                            }
                        }
                    }
                    if (measured >= 0.0) {
                        samples.add(measured)
                        val avg = samples.average()
                        onSpeedTestEvent(
                            JSONObject().apply {
                                put("type", "ping")
                                put("pingMs", Math.round(avg))
                                put("minMs", Math.round(samples.minOrNull() ?: avg))
                            }.toString()
                        )
                    }
                }

                val pingMs = if (samples.isNotEmpty()) Math.round(samples.average()) else -1L
                val jitterMs = if (samples.size >= 2) {
                    val diffs = ArrayList<Double>()
                    for (i in 1 until samples.size) {
                        diffs.add(Math.abs(samples[i] - samples[i - 1]))
                    }
                    Math.round(diffs.average())
                } else 0L

                // Phase 2: Download throughput (10 MB stream)
                onSpeedTestEvent(
                    JSONObject().apply {
                        put("type", "phase")
                        put("phase", "download")
                        put("pingMs", pingMs)
                        put("jitterMs", jitterMs)
                    }.toString()
                )

                val dlEndpoints = listOf(
                    "https://speed.cloudflare.com/__down?bytes=10000000",
                    "https://proof.ovh.net/files/10Mb.dat"
                )
                var completed = false
                var peakMbps = 0.0
                var finalMbps = 0.0
                var totalRead = 0L

                for (endpoint in dlEndpoints) {
                    if (speedTestCancel.get()) {
                        onSpeedTestEvent(JSONObject().put("type", "cancelled").toString())
                        return@Thread
                    }
                    var conn: HttpURLConnection? = null
                    try {
                        conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
                            instanceFollowRedirects = true
                            connectTimeout = 8_000
                            readTimeout = 15_000
                            requestMethod = "GET"
                            useCaches = false
                            setRequestProperty("Cache-Control", "no-store")
                            setRequestProperty("User-Agent", "FireTV-Apple-Launcher/2.1")
                        }
                        conn.connect()
                        if (conn.responseCode !in 200..299) {
                            continue
                        }
                        val expectedBytes = (if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.N) {
                            conn.contentLengthLong
                        } else {
                            conn.contentLength.toLong()
                        }).let { if (it > 0L) it else 10_000_000L }

                        val buf = ByteArray(32 * 1024)
                        val startNs = System.nanoTime()
                        var lastEmitMs = 0L
                        totalRead = 0L
                        peakMbps = 0.0

                        BufferedInputStream(conn.inputStream).use { input ->
                            while (true) {
                                if (speedTestCancel.get()) {
                                    onSpeedTestEvent(JSONObject().put("type", "cancelled").toString())
                                    return@Thread
                                }
                                val read = input.read(buf)
                                if (read <= 0) break
                                totalRead += read
                                val elapsedSec = ((System.nanoTime() - startNs) / 1_000_000_000.0).coerceAtLeast(0.05)
                                val mbps = (totalRead * 8.0) / (elapsedSec * 1_000_000.0)
                                if (elapsedSec >= 0.25 && mbps > peakMbps) peakMbps = mbps
                                finalMbps = mbps

                                val now = System.currentTimeMillis()
                                if (now - lastEmitMs >= 140L) {
                                    lastEmitMs = now
                                    val progress = ((totalRead * 100L) / expectedBytes).toInt().coerceIn(0, 100)
                                    onSpeedTestEvent(
                                        JSONObject().apply {
                                            put("type", "progress")
                                            put("mbps", Math.round(mbps * 10.0) / 10.0)
                                            put("peakMbps", Math.round(peakMbps * 10.0) / 10.0)
                                            put("progress", progress)
                                            put("bytes", totalRead)
                                        }.toString()
                                    )
                                }
                                // Cap duration at 12 seconds on very slow networks
                                if (elapsedSec >= 12.0 && totalRead >= 256_000L) break
                            }
                        }
                        if (totalRead > 64_000L) {
                            completed = true
                            break
                        }
                    } catch (t: Throwable) {
                        Log.w("FireTVLauncher", "Speed test endpoint failed: $endpoint", t)
                    } finally {
                        try {
                            conn?.disconnect()
                        } catch (_: Throwable) {
                        }
                    }
                }

                if (!completed) {
                    onSpeedTestEvent(
                        JSONObject().apply {
                            put("type", "error")
                            put("message", "Could not reach speed test server. Check your Wi-Fi connection.")
                        }.toString()
                    )
                } else {
                    onSpeedTestEvent(
                        JSONObject().apply {
                            put("type", "done")
                            put("downloadMbps", Math.round(finalMbps * 10.0) / 10.0)
                            put("peakMbps", Math.round(Math.max(peakMbps, finalMbps) * 10.0) / 10.0)
                            put("pingMs", pingMs)
                            put("jitterMs", jitterMs)
                            put("bytes", totalRead)
                        }.toString()
                    )
                }
            } catch (t: Throwable) {
                onSpeedTestEvent(
                    JSONObject().apply {
                        put("type", "error")
                        put("message", t.message ?: "Speed test failed")
                    }.toString()
                )
            } finally {
                speedTestRunning.set(false)
            }
        }.start()
        return true
    }

    @JavascriptInterface
    fun sendMediaCommand(command: String): Boolean {
        val keyCode = when (command.lowercase()) {
            "play_pause", "toggle" -> KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE
            "play" -> KeyEvent.KEYCODE_MEDIA_PLAY
            "pause" -> KeyEvent.KEYCODE_MEDIA_PAUSE
            "next" -> KeyEvent.KEYCODE_MEDIA_NEXT
            "prev", "previous" -> KeyEvent.KEYCODE_MEDIA_PREVIOUS
            "stop" -> KeyEvent.KEYCODE_MEDIA_STOP
            else -> return false
        }
        return try {
            val audio = context.getSystemService(Context.AUDIO_SERVICE) as? AudioManager ?: return false
            val now = SystemClock.uptimeMillis()
            audio.dispatchMediaKeyEvent(KeyEvent(now, now, KeyEvent.ACTION_DOWN, keyCode, 0))
            audio.dispatchMediaKeyEvent(KeyEvent(now, now + 20, KeyEvent.ACTION_UP, keyCode, 0))
            true
        } catch (t: Throwable) {
            Log.e("FireTVLauncher", "sendMediaCommand failed", t)
            false
        }
    }

    @JavascriptInterface
    fun getDeviceInfo(): String {
        val wvVersion = try {
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                WebView.getCurrentWebViewPackage()?.versionName ?: "unknown"
            } else {
                "legacy"
            }
        } catch (_: Throwable) {
            "unknown"
        }
        return JSONObject().apply {
            put("manufacturer", Build.MANUFACTURER)
            put("model", Build.MODEL)
            put("androidVersion", Build.VERSION.RELEASE)
            put("sdkInt", Build.VERSION.SDK_INT)
            put("webViewVersion", wvVersion)
        }.toString()
    }

    private fun guessCategory(pkg: String, label: String): String {
        val s = "$pkg $label".lowercase()
        return when {
            s.contains("music") || s.contains("spotify") || s.contains("sound") -> "Music"
            s.contains("game") || s.contains("retro") || s.contains("twitch") || s.contains("steam") -> "Gaming"
            s.contains("sport") || s.contains("espn") || s.contains("nba") -> "Sports"
            s.contains("browser") || s.contains("cloud9") || s.contains("silk") || s.contains("chrome") -> "Browser"
            s.contains("file") || s.contains("vlc") || s.contains("setting") || s.contains("downloader") -> "Utility"
            else -> "Streaming"
        }
    }

    private fun drawableToDataUrl(drawable: Drawable, isBanner: Boolean): String? {
        var createdBmp: Bitmap? = null
        var scaledBmp: Bitmap? = null
        return try {
            val targetMaxW = if (isBanner) 240 else 96
            val targetMaxH = if (isBanner) 135 else 96

            val source = if (drawable is BitmapDrawable && drawable.bitmap != null && !drawable.bitmap.isRecycled) {
                drawable.bitmap
            } else {
                val w = drawable.intrinsicWidth.coerceIn(48, targetMaxW)
                val h = drawable.intrinsicHeight.coerceIn(48, targetMaxH)
                Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888).also { bmp ->
                    createdBmp = bmp
                    val canvas = Canvas(bmp)
                    drawable.setBounds(0, 0, canvas.width, canvas.height)
                    drawable.draw(canvas)
                }
            }

            if (source.width <= 0 || source.height <= 0) return null
            val ratio = minOf(1f, targetMaxW.toFloat() / source.width, targetMaxH.toFloat() / source.height)
            val tw = (source.width * ratio).toInt().coerceAtLeast(1)
            val th = (source.height * ratio).toInt().coerceAtLeast(1)

            val outputBmp = if (tw == source.width && th == source.height) {
                source
            } else {
                Bitmap.createScaledBitmap(source, tw, th, true).also { scaledBmp = it }
            }

            val out = ByteArrayOutputStream()
            if (isBanner) {
                outputBmp.compress(Bitmap.CompressFormat.JPEG, 76, out)
                "data:image/jpeg;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
            } else {
                outputBmp.compress(Bitmap.CompressFormat.PNG, 85, out)
                "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
            }
        } catch (_: Throwable) {
            null
        } finally {
            if (scaledBmp != null && scaledBmp !== createdBmp) {
                scaledBmp?.recycle()
            }
            createdBmp?.recycle()
        }
    }
}
