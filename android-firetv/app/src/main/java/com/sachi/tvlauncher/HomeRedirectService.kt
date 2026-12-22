package com.sachi.tvlauncher

import android.accessibilityservice.AccessibilityService
import android.content.Context
import android.content.Intent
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
            "com.amazon.firehomestarter"
        )

        @Volatile
        private var lastExternalLaunchMs: Long = 0L

        fun markExternalAppLaunched() {
            lastExternalLaunchMs = System.currentTimeMillis()
        }
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event?.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
        val pkg = event.packageName?.toString() ?: return
        if (!FIRE_HOME_PACKAGES.contains(pkg)) return
        if (!isRedirectEnabled()) return
        if (System.currentTimeMillis() - lastExternalLaunchMs < 800L) return
        bringLauncherHome()
    }

    override fun onKeyEvent(event: KeyEvent): Boolean {
        if (event.keyCode == KeyEvent.KEYCODE_HOME && event.action == KeyEvent.ACTION_DOWN) {
            if (isRedirectEnabled()) {
                bringLauncherHome()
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
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_SINGLE_TOP or Intent.FLAG_ACTIVITY_CLEAR_TOP)
            }
            startActivity(intent)
        } catch (_: Exception) {
            // Ignore transient Fire OS background start restrictions
        }
    }
}
