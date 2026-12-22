package com.sachi.tvlauncher

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.content.Intent
import android.os.Handler
import android.os.Looper
import android.view.KeyEvent
import android.view.accessibility.AccessibilityEvent

/**
 * Keeps the user on Apple TV Launcher when pressing the physical Fire TV Home button.
 * Works without root via Android Accessibility Service (enabled once in Fire TV Settings).
 */
class HomeRedirectService : AccessibilityService() {

    companion object {
        private val FIRE_HOME_PACKAGES = setOf(
            "com.amazon.tv.launcher",
            "com.amazon.tv.launcher.ui",
            "com.amazon.firehomestarter",
            "com.google.android.tvlauncher",
            "com.google.android.apps.tv.launcherx"
        )

        @Volatile
        private var lastExternalLaunchMs: Long = 0L

        @Volatile
        private var allowDefaultHomeUntilMs: Long = 0L

        fun markExternalAppLaunched() {
            lastExternalLaunchMs = System.currentTimeMillis()
        }

        fun allowDefaultHome(durationMs: Long = 60_000L) {
            allowDefaultHomeUntilMs = System.currentTimeMillis() + durationMs
        }

        fun clearAllowDefaultHome() {
            allowDefaultHomeUntilMs = 0L
        }

        fun isWithinExternalGrace(): Boolean {
            val now = System.currentTimeMillis()
            return (now - lastExternalLaunchMs < 2_000L) || (now < allowDefaultHomeUntilMs)
        }
    }

    private val handler = Handler(Looper.getMainLooper())

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        val type = event?.eventType ?: return
        if (
            type != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED &&
            type != AccessibilityEvent.TYPE_WINDOWS_CHANGED
        ) return

        val pkg = event.packageName?.toString() ?: return
        if (!FIRE_HOME_PACKAGES.contains(pkg)) return
        if (!isRedirectEnabled()) return
        if (isWithinExternalGrace()) return

        bringLauncherHome()
        // Follow-up snap-back in case Fire OS finishes drawing the stock launcher right after
        handler.postDelayed({
            if (isRedirectEnabled() && !isWithinExternalGrace()) {
                bringLauncherHome()
            }
        }, 120L)
    }

    override fun onKeyEvent(event: KeyEvent): Boolean {
        if (event.keyCode == KeyEvent.KEYCODE_HOME) {
            if (isRedirectEnabled() && System.currentTimeMillis() >= allowDefaultHomeUntilMs) {
                if (event.action == KeyEvent.ACTION_DOWN) {
                    bringLauncherHome()
                }
                return true
            }
        }
        return super.onKeyEvent(event)
    }

    override fun onInterrupt() {
        // No-op
    }

    private fun isRedirectEnabled(): Boolean {
        return getSharedPreferences("firetv_launcher_native", Context.MODE_PRIVATE)
            .getBoolean("redirect_enabled", true)
    }

    private fun bringLauncherHome() {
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
            // Ignore transient Fire OS background start restrictions
        }
    }
}
