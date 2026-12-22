package com.sachi.tvlauncher

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent

/**
 * Opens TV Launcher after boot when the Home redirect is enabled.
 * Note: Fire OS / Android 10+ background-start limits may prevent this on
 * some builds — the accessibility Home redirect still applies once the
 * Amazon launcher appears.
 */
class BootReceiver : BroadcastReceiver() {
    override fun onReceive(context: Context, intent: Intent) {
        val prefs = Prefs(context)
        if (!prefs.redirectEnabled) return
        val launch = Intent(context, MainActivity::class.java).apply {
            addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP)
        }
        try {
            context.startActivity(launch)
        } catch (e: Exception) {
            // Blocked by background-start policy; user can open the app or
            // press Home (accessibility redirect) instead.
        }
    }
}
