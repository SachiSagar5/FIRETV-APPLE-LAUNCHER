package com.sachi.tvlauncher

import android.accessibilityservice.AccessibilityService
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.os.Build
import android.view.accessibility.AccessibilityEvent

/**
 * Home-button redirect for Fire TV.
 *
 * Fire OS always opens the Amazon launcher when Home is pressed and offers no
 * "default home app" choice. This service watches foreground-window changes:
 * the moment the Amazon launcher appears, it relaunches TV Launcher — unless
 * the user has switched back to the Fire TV launcher in Settings
 * ([Prefs.redirectEnabled] == false) or is inside the short grace window set
 * by that switch action.
 *
 * It never reads screen content (canRetrieveWindowContent=false), collects
 * nothing and makes no network calls.
 */
class HomeRedirectService : AccessibilityService() {

    private lateinit var prefs: Prefs
    private var lastLaunchAt = 0L
    private var lastAmazonForegroundAt = 0L
    private val sleepHandler = android.os.Handler(android.os.Looper.getMainLooper())
    private val sleepRunnable = Runnable { lockScreen() }
    private var homePressedReceiver: BroadcastReceiver? = null

    override fun onServiceConnected() {
        super.onServiceConnected()
        prefs = Prefs(this)
        instance = this
        registerHomePressedReceiver()
        scheduleSleepTimer()
    }

    /** Lock the screen (Sleep in Control Center / sleep timer). API 28+. */
    fun lockScreen(): Boolean {
        return try {
            if (android.os.Build.VERSION.SDK_INT >= 28) {
                performGlobalAction(GLOBAL_ACTION_LOCK_SCREEN)
            } else false
        } catch (e: Exception) { false }
    }

    /** Arm the sleep timer from prefs (called on connect + when set). */
    fun scheduleSleepTimer() {
        sleepHandler.removeCallbacks(sleepRunnable)
        if (!::prefs.isInitialized) prefs = Prefs(this)
        val at = prefs.sleepAtMillis
        if (at > System.currentTimeMillis()) {
            sleepHandler.postDelayed(sleepRunnable, at - System.currentTimeMillis())
        }
    }

    override fun onAccessibilityEvent(event: AccessibilityEvent?) {
        if (event == null) return
        if (event.eventType != AccessibilityEvent.TYPE_WINDOW_STATE_CHANGED) return
        val pkg = event.packageName?.toString() ?: return
        if (pkg == AppRepository.AMAZON_LAUNCHER_PACKAGE) {
            val now = System.currentTimeMillis()
            // Best-effort double-Home: two Amazon-home foreground events in
            // quick succession open the app switcher instead of plain home.
            val doubleHome = now - lastAmazonForegroundAt in 350..1_600
            lastAmazonForegroundAt = now
            maybeRelaunch(openSwitcher = doubleHome)
        }
    }

    override fun onInterrupt() {
        // Nothing to interrupt: we only react to window changes.
    }

    override fun onDestroy() {
        homePressedReceiver?.let {
            try {
                unregisterReceiver(it)
            } catch (e: Exception) {
                // already unregistered
            }
        }
        homePressedReceiver = null
        sleepHandler.removeCallbacks(sleepRunnable)
        if (instance === this) instance = null
        super.onDestroy()
    }

    private fun maybeRelaunch(openSwitcher: Boolean = false) {
        if (!::prefs.isInitialized) prefs = Prefs(this)
        if (!prefs.redirectEnabled) return
        val now = System.currentTimeMillis()
        if (now < prefs.redirectGraceUntil) return
        if (now - lastLaunchAt < DEBOUNCE_MS) return
        lastLaunchAt = now
        launchLauncher(openSwitcher)
    }

    private fun launchLauncher(openSwitcher: Boolean = false) {
        val intent = Intent(this, MainActivity::class.java).apply {
            addFlags(
                Intent.FLAG_ACTIVITY_NEW_TASK or
                    Intent.FLAG_ACTIVITY_CLEAR_TOP or
                    Intent.FLAG_ACTIVITY_SINGLE_TOP or
                    Intent.FLAG_ACTIVITY_NO_ANIMATION
            )
            putExtra(MainActivity.EXTRA_FROM_HOME_REDIRECT, true)
            if (openSwitcher) putExtra(MainActivity.EXTRA_OPEN_SWITCHER, true)
        }
        try {
            startActivity(intent)
        } catch (e: Exception) {
            // Background-start restrictions on some builds; the next Home
            // press / window event will retry.
        }
    }

    /**
     * Fire OS also broadcasts a Home-press intent on some versions; listening
     * for it makes the redirect feel instant. Harmless if never sent.
     */
    private fun registerHomePressedReceiver() {
        if (homePressedReceiver != null) return
        val receiver = object : BroadcastReceiver() {
            override fun onReceive(context: Context, intent: Intent) {
                maybeRelaunch()
            }
        }
        val filter = IntentFilter().apply {
            addAction(ACTION_AMAZON_HOME_PRESSED)
            addAction(ACTION_AMAZON_HOME_PRESSED_ALT)
        }
        try {
            if (Build.VERSION.SDK_INT >= 33) {
                registerReceiver(receiver, filter, Context.RECEIVER_EXPORTED)
            } else {
                @Suppress("UnspecifiedRegisterReceiverFlag")
                registerReceiver(receiver, filter)
            }
            homePressedReceiver = receiver
        } catch (e: Exception) {
            // Broadcast not available on this build; window events still work.
        }
    }

    companion object {
        @Volatile var instance: HomeRedirectService? = null
            private set
        private const val DEBOUNCE_MS = 700L
        private const val ACTION_AMAZON_HOME_PRESSED = "com.amazon.tv.launcher.HOME_PRESSED"
        private const val ACTION_AMAZON_HOME_PRESSED_ALT = "com.amazon.firehomestarter.HOME_PRESSED"

        /** True when this service is enabled in system accessibility settings. */
        fun isEnabled(context: Context): Boolean {
            val expected = "${context.packageName}/${HomeRedirectService::class.java.name}"
            val setting = try {
                android.provider.Settings.Secure.getString(
                    context.contentResolver,
                    android.provider.Settings.Secure.ENABLED_ACCESSIBILITY_SERVICES
                )
            } catch (e: Exception) {
                null
            } ?: return false
            return setting.split(':').any { it.equals(expected, ignoreCase = true) }
        }
    }
}
