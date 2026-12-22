# Keep JavaScript bridge interface exposed in release builds
-keepattributes JavascriptInterface
-keepclassmembers class com.sachi.tvlauncher.FireTvBridge {
    @android.webkit.JavascriptInterface <methods>;
}

# Keep Android entry components & FileProvider
-keep class com.sachi.tvlauncher.MainActivity { *; }
-keep class com.sachi.tvlauncher.AirDropServer { *; }
-keep class com.sachi.tvlauncher.HomeRedirectService { *; }
-keep class com.sachi.tvlauncher.BootReceiver { *; }
-keep class androidx.core.content.FileProvider { *; }
