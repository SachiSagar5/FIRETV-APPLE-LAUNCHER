# Keep JavaScript bridge interface exposed in release builds
-keepattributes JavascriptInterface
-keepclassmembers class com.sachi.tvlauncher.FireTvBridge {
    @android.webkit.JavascriptInterface <methods>;
}
