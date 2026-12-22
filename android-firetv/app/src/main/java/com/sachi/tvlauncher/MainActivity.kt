package com.sachi.tvlauncher

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.Drawable
import android.os.Build
import android.os.Bundle
import android.provider.Settings
import android.text.TextUtils
import android.util.Base64
import android.view.KeyEvent
import android.view.View
import android.webkit.JavascriptInterface
import android.webkit.WebResourceRequest
import android.webkit.WebResourceResponse
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.webkit.WebViewAssetLoader
import org.json.JSONArray
import org.json.JSONObject
import java.io.ByteArrayOutputStream

class MainActivity : Activity() {
    private lateinit var webView: WebView
    private lateinit var assetLoader: WebViewAssetLoader

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enterImmersiveMode()

        assetLoader = WebViewAssetLoader.Builder()
            .addPathHandler("/assets/", WebViewAssetLoader.AssetsPathHandler(this))
            .build()

        webView = WebView(this).apply {
            setBackgroundColor(0xFF05060A.toInt())
            isFocusable = true
            isFocusableInTouchMode = true
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.databaseEnabled = true
            settings.mediaPlaybackRequiresUserGesture = false
            settings.allowFileAccess = false
            settings.allowContentAccess = true
            settings.cacheMode = WebSettings.LOAD_DEFAULT
            settings.mixedContentMode = WebSettings.MIXED_CONTENT_COMPATIBILITY_MODE
            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                importantForAutofill = View.IMPORTANT_FOR_AUTOFILL_NO
            }
            addJavascriptInterface(FireTvBridge(this@MainActivity), "FireTVBridge")
            webViewClient = object : WebViewClient() {
                override fun shouldInterceptRequest(
                    view: WebView,
                    request: WebResourceRequest
                ): WebResourceResponse? {
                    val response = assetLoader.shouldInterceptRequest(request.url) ?: return null
                    val path = request.url.path?.lowercase().orEmpty()
                    val mime = when {
                        path.endsWith(".js") || path.endsWith(".mjs") -> "application/javascript"
                        path.endsWith(".css") -> "text/css"
                        path.endsWith(".html") -> "text/html"
                        path.endsWith(".json") -> "application/json"
                        path.endsWith(".svg") -> "image/svg+xml"
                        path.endsWith(".png") -> "image/png"
                        path.endsWith(".jpg") || path.endsWith(".jpeg") -> "image/jpeg"
                        path.endsWith(".webp") -> "image/webp"
                        path.endsWith(".woff2") -> "font/woff2"
                        path.endsWith(".mp4") -> "video/mp4"
                        else -> response.mimeType
                    }
                    response.mimeType = mime
                    return response
                }
            }
        }

        setContentView(webView)
        webView.loadUrl("https://appassets.androidplatform.net/assets/web/index.html")
        webView.requestFocus()
    }

    override fun onResume() {
        super.onResume()
        enterImmersiveMode()
        if (::webView.isInitialized) webView.onResume()
    }

    override fun onPause() {
        if (::webView.isInitialized) webView.onPause()
        super.onPause()
    }

    override fun onNewIntent(intent: Intent?) {
        super.onNewIntent(intent)
        // Single-task Home press brings launcher back to top cleanly
        if (::webView.isInitialized) {
            webView.evaluateJavascript(
                "window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', keyCode: 3, bubbles: true }));",
                null
            )
        }
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.action == KeyEvent.ACTION_DOWN) {
            when (event.keyCode) {
                KeyEvent.KEYCODE_BACK -> {
                    webView.evaluateJavascript(
                        "window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', keyCode: 4, bubbles: true }));",
                        null
                    )
                    return true
                }
                KeyEvent.KEYCODE_MENU -> {
                    webView.evaluateJavascript(
                        "window.dispatchEvent(new KeyboardEvent('keydown', { key: 'm', bubbles: true }));",
                        null
                    )
                    return true
                }
                KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE -> {
                    webView.evaluateJavascript(
                        "window.dispatchEvent(new KeyboardEvent('keydown', { key: 'c', bubbles: true }));",
                        null
                    )
                    return true
                }
                KeyEvent.KEYCODE_DPAD_CENTER -> {
                    webView.evaluateJavascript(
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
        window.decorView.systemUiVisibility = (
            View.SYSTEM_UI_FLAG_FULLSCREEN
                or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN
                or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
        )
    }
}

class FireTvBridge(private val context: Context) {
    private val prefs = context.getSharedPreferences("firetv_launcher_native", Context.MODE_PRIVATE)

    @JavascriptInterface
    fun isFireTvNative(): Boolean = true

    @JavascriptInterface
    fun getInstalledApps(): String {
        val pm = context.packageManager
        val selfPkg = context.packageName
        val seen = HashSet<String>()
        val result = JSONArray()

        val categories = listOf(Intent.CATEGORY_LEANBACK_LAUNCHER, Intent.CATEGORY_LAUNCHER)
        for (cat in categories) {
            val intent = Intent(Intent.ACTION_MAIN).addCategory(cat)
            val resolved = pm.queryIntentActivities(intent, 0)
            for (info in resolved) {
                val pkg = info.activityInfo.packageName
                if (pkg == selfPkg || !seen.add(pkg)) continue
                val label = info.loadLabel(pm)?.toString()?.trim().orEmpty()
                if (label.isEmpty()) continue
                val version = try {
                    pm.getPackageInfo(pkg, 0).versionName ?: "1.0"
                } catch (_: PackageManager.NameNotFoundException) {
                    "1.0"
                }
                val iconDrawable = try {
                    info.activityInfo.loadBanner(pm) ?: info.loadIcon(pm)
                } catch (_: Exception) {
                    null
                }
                val iconDataUrl = iconDrawable?.let { drawableToDataUrl(it) }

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
        } catch (_: Exception) {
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
        } catch (_: Exception) {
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
        return JSONObject().apply {
            put("manufacturer", Build.MANUFACTURER)
            put("model", Build.MODEL)
            put("androidVersion", Build.VERSION.RELEASE)
            put("sdkInt", Build.VERSION.SDK_INT)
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

    private fun drawableToDataUrl(drawable: Drawable): String? {
        return try {
            val bitmap = if (drawable is BitmapDrawable && drawable.bitmap != null) {
                drawable.bitmap
            } else {
                val w = drawable.intrinsicWidth.coerceIn(64, 320)
                val h = drawable.intrinsicHeight.coerceIn(64, 180)
                Bitmap.createBitmap(w, h, Bitmap.Config.ARGB_8888).also { bmp ->
                    val canvas = Canvas(bmp)
                    drawable.setBounds(0, 0, canvas.width, canvas.height)
                    drawable.draw(canvas)
                }
            }
            if (bitmap.width <= 0 || bitmap.height <= 0) return null
            val maxW = 320f
            val maxH = 180f
            val ratio = minOf(1f, maxW / bitmap.width, maxH / bitmap.height)
            val tw = (bitmap.width * ratio).toInt().coerceAtLeast(1)
            val th = (bitmap.height * ratio).toInt().coerceAtLeast(1)
            val scaled = if (tw == bitmap.width && th == bitmap.height) {
                bitmap
            } else {
                Bitmap.createScaledBitmap(bitmap, tw, th, true)
            }
            val out = ByteArrayOutputStream()
            scaled.compress(Bitmap.CompressFormat.PNG, 90, out)
            "data:image/png;base64," + Base64.encodeToString(out.toByteArray(), Base64.NO_WRAP)
        } catch (_: Exception) {
            null
        }
    }
}
