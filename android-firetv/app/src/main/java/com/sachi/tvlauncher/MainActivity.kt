package com.sachi.tvlauncher

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.net.Uri
import android.os.Build
import android.os.Bundle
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
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream
import java.io.IOException
import java.util.concurrent.atomic.AtomicBoolean

class MainActivity : Activity() {
    companion object {
        private const val TAG = "FireTVLauncher"
        private const val APP_ORIGIN = "appassets.androidplatform.net"
        private const val LAUNCHER_BASE_URL = "file:///android_asset/web/"
        private const val LAUNCHER_URL = "${LAUNCHER_BASE_URL}index.html"
    }

    private lateinit var rootContainer: FrameLayout
    private var webView: WebView? = null
    private var errorOverlay: LinearLayout? = null
    private var errorText: TextView? = null
    private var triedBaseUrlFallback = false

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

            WebView.setWebContentsDebuggingEnabled(true)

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

                addJavascriptInterface(FireTvBridge(this@MainActivity) { json ->
                    dispatchAppsToWebView(json)
                }, "FireTVBridge")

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
    }

    override fun onPause() {
        webView?.onPause()
        super.onPause()
    }

    override fun onDestroy() {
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
        webView?.evaluateJavascript(
            "window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', keyCode: 3, bubbles: true }));",
            null
        )
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        val wv = webView
        if (wv != null && errorOverlay?.visibility != View.VISIBLE && event.action == KeyEvent.ACTION_DOWN) {
            when (event.keyCode) {
                KeyEvent.KEYCODE_BACK -> {
                    wv.evaluateJavascript(
                        "window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 4, bubbles: true }));",
                        null
                    )
                    return true
                }
                KeyEvent.KEYCODE_MENU -> {
                    wv.evaluateJavascript(
                        "window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true }));",
                        null
                    )
                    return true
                }
                KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE -> {
                    wv.evaluateJavascript(
                        "window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', bubbles: true }));",
                        null
                    )
                    return true
                }
                KeyEvent.KEYCODE_DPAD_CENTER -> {
                    wv.evaluateJavascript(
                        "(function(){var a=document.activeElement;if(a&&a!==document.body){a.click();}else{var t=document.getElementById('dock-tile-0');if(t)t.focus();}})();",
                        null
                    )
                    return true
                }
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
    private val context: Context,
    private val onAppsLoaded: (String) -> Unit
) {
    private val prefs = context.getSharedPreferences("firetv_launcher_native", Context.MODE_PRIVATE)
    private val loading = AtomicBoolean(false)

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
            queryApps(includeIcons = false)
        } catch (_: Throwable) {
            "[]"
        }
    }

    @JavascriptInterface
    fun requestInstalledAppsAsync() {
        if (!loading.compareAndSet(false, true)) return
        Thread {
            try {
                // First send fast text list so real Fire TV apps appear quickly
                val fastJson = queryApps(includeIcons = false)
                onAppsLoaded(fastJson)

                // Then enrich with compact resized icons off the UI thread
                val withIconsJson = queryApps(includeIcons = true)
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

    private fun queryApps(includeIcons: Boolean): String {
        val pm = context.packageManager
        val selfPkg = context.packageName
        val seen = HashSet<String>()
        val result = JSONArray()

        val categories = listOf(Intent.CATEGORY_LEANBACK_LAUNCHER, Intent.CATEGORY_LAUNCHER)
        var iconCount = 0
        val maxIcons = 64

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

                val iconDataUrl = if (includeIcons && iconCount < maxIcons) {
                    try {
                        val banner = info.activityInfo.loadBanner(pm)
                        val drawable = banner ?: info.loadIcon(pm)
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
                    put("label", label)
                    put("packageName", pkg)
                    put("category", guessCategory(pkg, label))
                    put("version", version)
                    if (!iconDataUrl.isNullOrEmpty()) put("iconDataUrl", iconDataUrl)
                }
                result.put(obj)
            }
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
    fun setRedirectEnabled(enabled: Boolean) {
        prefs.edit().putBoolean("redirect_enabled", enabled).apply()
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
