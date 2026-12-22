package com.sachi.tvlauncher

import android.app.Activity
import android.app.AlertDialog
import android.content.Intent
import android.graphics.Color
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.provider.Settings
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import android.widget.Toast

/**
 * Apple TV-style Settings: blue gradient, huge gear on the left,
 * pill rows on the right (focused = white/black, others translucent
 * with chevron). Categories open sub-screens in the same style.
 */
class SettingsActivity : Activity() {

    private lateinit var prefs: Prefs
    private lateinit var root: FrameLayout
    private var currentCategory: String? = null

    private fun dp(v: Float): Int = Ui.dp(this, v)
    private fun dpF(v: Float): Float = Ui.dpF(this, v)
    private fun toast(msg: String) = Toast.makeText(this, msg, Toast.LENGTH_SHORT).show()

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = Prefs(this)
        root = FrameLayout(this)
        setContentView(root)
        showCategories()
    }

    override fun onResume() {
        super.onResume()
        // Refresh statuses (accessibility, redirect) after returning
        if (currentCategory == null) showCategories() else showCategory(currentCategory!!)
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent): Boolean {
        if (keyCode == KeyEvent.KEYCODE_BACK && currentCategory != null) {
            currentCategory = null
            showCategories()
            return true
        }
        return super.onKeyDown(keyCode, event)
    }

    // ------------------------------------------------------------- scaffolding
    private fun scaffold(title: String, caption: String, icon: Icon = Icon.GEAR): LinearLayout {
        root.removeAllViews()
        val bg = View(this).apply {
            background = GradientDrawable(
                GradientDrawable.Orientation.TL_BR,
                intArrayOf(
                    Color.parseColor("#0B2A5B"), Color.parseColor("#0A4D8C"),
                    Color.parseColor("#06203F")
                )
            )
        }
        root.addView(bg, FrameLayout.LayoutParams(-1, -1))

        root.addView(TextView(this).apply {
            text = title
            gravity = Gravity.CENTER
            Design.apply(this, Design.Style.OVERLAY_TITLE)
            setShadowLayer(10f, 0f, 2f, Color.argb(150, 0, 0, 0))
        }, FrameLayout.LayoutParams(-1, -2).apply { topMargin = dp(22f) })

        val row = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            clipChildren = false
            clipToPadding = false
        }
        root.addView(row, FrameLayout.LayoutParams(-1, -1).apply {
            topMargin = dp(68f); bottomMargin = dp(28f)
            leftMargin = dp(Design.CONTENT_EDGE); rightMargin = dp(Design.CONTENT_EDGE)
        })

        // Left: huge glyph + caption
        val left = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
        }
        left.addView(FrameLayout(this).apply {
            background = Ui.gradient(
                intArrayOf(Color.parseColor("#8E8E96"), Color.parseColor("#5A5A62")),
                dpF(28f)
            )
            elevation = dpF(16f)
            addView(IconView(this@SettingsActivity, icon, Color.argb(235, 245, 247, 252)),
                FrameLayout.LayoutParams(dp(92f), dp(92f), Gravity.CENTER))
        }, LinearLayout.LayoutParams(dp(168f), dp(168f)).apply {
            gravity = Gravity.CENTER_HORIZONTAL
        })
        left.addView(Design.text(this, Design.Style.SMALL, Design.SECONDARY).apply {
            text = caption
            gravity = Gravity.CENTER
        }, LinearLayout.LayoutParams(dp(220f), -2).apply {
            topMargin = dp(14f); gravity = Gravity.CENTER_HORIZONTAL
        })
        row.addView(left, LinearLayout.LayoutParams(0, -1, 0.40f))

        // Right: scrolling pill list
        val scroll = ScrollView(this).apply {
            isVerticalScrollBarEnabled = false
            clipChildren = false
            clipToPadding = false
        }
        val list = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            clipChildren = false
            clipToPadding = false
            setPadding(dp(10f), dp(6f), dp(10f), dp(24f))
        }
        scroll.addView(list)
        row.addView(scroll, LinearLayout.LayoutParams(0, -1, 0.60f))
        return list
    }

    private fun pill(
        list: LinearLayout, label: String, value: String = "",
        chevron: Boolean = true, onClick: () -> Unit
    ): View {
        val row = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = Ui.glass(this@SettingsActivity, Design.PILL_RADIUS, 52)
            setPadding(dp(20f), dp(8f), dp(16f), dp(8f))
            minimumHeight = dp(Design.SETTINGS_ROW_HEIGHT)
            isFocusable = true
            isClickable = true
            clipChildren = false
            clipToPadding = false
            contentDescription = label
        }
        val labelView = TextView(this).apply {
            text = label
            Design.apply(this, Design.Style.SETTINGS_ROW)
            maxLines = 2
            tag = "label"
        }
        row.addView(labelView, LinearLayout.LayoutParams(0, -2, 1f))
        if (value.isNotBlank()) {
            row.addView(TextView(this).apply {
                text = value
                Design.apply(this, Design.Style.SETTINGS_VALUE, Design.SECONDARY)
                maxLines = 1
                tag = "value"
            })
        }
        if (chevron) {
            row.addView(IconView(this, Icon.CHEVRON_RIGHT, Design.TERTIARY).apply {
                tag = "chevron"
            }, LinearLayout.LayoutParams(dp(16f), dp(16f)).apply { leftMargin = dp(10f) })
        }
        row.setOnClickListener { Ui.select(prefs.focusSounds); onClick() }
        row.setOnFocusChangeListener { v, f ->
            if (f) Ui.click(prefs.focusSounds)
            v.animate().scaleX(if (f) 1.03f else 1f).scaleY(if (f) 1.03f else 1f)
                .setDuration(if (prefs.animations) 170 else 0).start()
            v.background = if (f) Ui.rounded(Color.WHITE, dpF(Design.PILL_RADIUS))
                else Ui.glass(this@SettingsActivity, Design.PILL_RADIUS, 52)
            v.elevation = if (f) dpF(14f) else dpF(2f)
            val group = v as LinearLayout
            for (i in 0 until group.childCount) {
                when (val child = group.getChildAt(i)) {
                    is IconView -> child.iconColor =
                        if (f) Design.ON_LIGHT_SECONDARY else Design.TERTIARY
                    is TextView -> child.setTextColor(
                        when {
                            f && child.tag == "label" -> Design.ON_LIGHT
                            f -> Design.ON_LIGHT_SECONDARY
                            child.tag == "label" -> Color.WHITE
                            else -> Design.SECONDARY
                        }
                    )
                }
            }
            if (f) {
                v.post {
                    val scroll = v.parent?.parent as? ScrollView
                    scroll?.smoothScrollTo(0, (v.top - dp(48f)).coerceAtLeast(0))
                }
            }
        }
        list.addView(row, LinearLayout.LayoutParams(-1, -2).apply {
            if (list.childCount > 0) topMargin = dp(Design.SETTINGS_ROW_GAP)
        })
        return row
    }

    private fun sectionLabel(list: LinearLayout, text: String) {
        list.addView(TextView(this).apply {
            this.text = text.uppercase()
            Design.apply(this, Design.Style.EYEBROW, Design.TERTIARY)
            setPadding(dp(20f), 0, 0, 0)
        }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(20f); bottomMargin = dp(2f) })
    }

    private fun onOff(value: Boolean) = if (value) "On" else "Off"

    private fun refresh() {
        if (currentCategory == null) showCategories() else showCategory(currentCategory!!)
    }

    // -------------------------------------------------------------- categories
    private fun showCategories() {
        val list = scaffold("Settings", "TV Launcher")
        val categories = listOf(
            "Control Center", "Appearance", "Home Screen", "Remote and Devices",
            "Users and Accounts", "Picture", "Gaming", "Sound", "Screen Saver",
            "Connection", "About"
        )
        var first: View? = null
        categories.forEach { name ->
            val row = pill(list, name) {
                currentCategory = name
                showCategory(name)
            }
            if (first == null) first = row
        }
        first?.requestFocus()
    }

    private fun showCategory(name: String) {
        val icon = when (name) {
            "Control Center" -> Icon.SLIDERS; "Appearance" -> Icon.PALETTE
            "Home Screen" -> Icon.HOME; "Remote and Devices" -> Icon.REMOTE
            "Users and Accounts" -> Icon.USER; "Picture" -> Icon.PICTURE
            "Gaming" -> Icon.GAMEPAD; "Sound" -> Icon.SPEAKER
            "Screen Saver" -> Icon.SPARKLES; "Connection" -> Icon.WIFI
            else -> Icon.INFO
        }
        val list = scaffold(name, name, icon)
        var first: View? = null
        fun add(view: View) { if (first == null) first = view }

        when (name) {
            "Control Center" -> {
                add(pill(list, "Play/Pause Button Opens", playPauseLabel()) {
                    prefs.playPauseAction = (prefs.playPauseAction + 1) % 4
                    refresh()
                })
                pill(list, "Menu Button", "Control Center · double-press: Switcher", chevron = false) {}
                pill(list, "Sleep Timer", sleepLabel()) { cycleSleep(); refresh() }
                pill(list, "Sleep Now", chevron = false) { sleepNow() }
                sectionLabel(list, "Note")
                pill(list, "Hold-Home Control Center over other apps needs Fire OS support; " +
                    "inside TV Launcher use Menu.", chevron = false) {}
            }
            "Appearance" -> {
                add(pill(list, "Theme", if (prefs.theme == 0) "Dark" else "Light") {
                    prefs.theme = if (prefs.theme == 0) 1 else 0; refresh()
                })
                pill(list, "Accent Colour",
                    Palettes.ACCENTS[prefs.accent.coerceIn(0, Palettes.ACCENTS.lastIndex)].name) {
                    prefs.accent = (prefs.accent + 1) % Palettes.ACCENTS.size; refresh()
                }
                pill(list, "Animations", onOff(prefs.animations)) {
                    prefs.animations = !prefs.animations; refresh()
                }
                pill(list, "Focus Sounds", onOff(prefs.focusSounds)) {
                    prefs.focusSounds = !prefs.focusSounds; refresh()
                }
                sectionLabel(list, "Top Shelf")
                pill(list, "Hero Video", onOff(prefs.heroVideo)) {
                    prefs.heroVideo = !prefs.heroVideo; refresh()
                }
                pill(list, "Hero Sound", onOff(prefs.heroSound)) {
                    prefs.heroSound = !prefs.heroSound; refresh()
                }
                pill(list, "Auto-Advance Featured", onOff(prefs.heroAutoAdvance)) {
                    prefs.heroAutoAdvance = !prefs.heroAutoAdvance; refresh()
                }
                pill(list, "TMDB API Key (Trending Posters)",
                    if (prefs.tmdbApiKey.isBlank()) "Not set" else "Set") { editTmdbKey() }
            }
            "Home Screen" -> {
                add(pill(list, "Apps per Row", prefs.appsPerRow.toString()) {
                    prefs.appsPerRow = when (prefs.appsPerRow) { 5 -> 6; 6 -> 7; else -> 5 }
                    refresh()
                })
                pill(list, "Show App Labels", onOff(prefs.showLabels)) {
                    prefs.showLabels = !prefs.showLabels; refresh()
                }
                pill(list, "Clock Format", if (prefs.clock24h) "24-hour" else "12-hour") {
                    prefs.clock24h = !prefs.clock24h; refresh()
                }
                pill(list, "Hidden Apps", prefs.hiddenForProfile().size.toString()) {
                    if (prefs.hiddenForProfile().isEmpty()) toast("No hidden apps")
                    else {
                        prefs.setHiddenForProfile(emptySet())
                        toast("All apps unhidden"); refresh()
                    }
                }
                pill(list, "Reset Dock", chevron = false) {
                    prefs.setDockPackages(emptyList())
                    toast("Dock reset to default apps")
                }
                pill(list, "Return to Launcher on Home", onOff(prefs.redirectEnabled)) {
                    prefs.redirectEnabled = !prefs.redirectEnabled; refresh()
                }
            }
            "Remote and Devices" -> {
                val serviceOn = HomeRedirectService.isEnabled(this)
                add(pill(list, "Home Button Service", if (serviceOn) "On" else "Off — tap to enable") {
                    openSystem(Settings.ACTION_ACCESSIBILITY_SETTINGS)
                })
                pill(list, "Use TV Launcher for Home", onOff(prefs.redirectEnabled)) {
                    prefs.redirectEnabled = true
                    prefs.redirectGraceUntil = 0
                    toast("Home button will open TV Launcher")
                    refresh()
                }
                pill(list, "Switch to Fire TV Launcher", chevron = false) {
                    switchToFireTv()
                }
                pill(list, "Bluetooth Remotes & Devices") {
                    openSystem(Settings.ACTION_BLUETOOTH_SETTINGS)
                }
                pill(list, "Fire TV System Settings") { openSystem(Settings.ACTION_SETTINGS) }
            }
            "Users and Accounts" -> {
                val profiles = Profiles.load(prefs)
                profiles.forEach { profile ->
                    add(pill(list, profile.name,
                        if (profile.id == prefs.activeProfileId) "Active" else "Switch") {
                        prefs.activeProfileId = profile.id
                        toast("Welcome, ${profile.name}")
                        refresh()
                    })
                }
                pill(list, "Add Profile") {
                    val input = EditText(this).apply {
                        hint = "Name"
                        Design.apply(this, Design.Style.BODY, Design.ON_LIGHT)
                        setHintTextColor(Design.ON_LIGHT_SECONDARY)
                        setPadding(dp(18f), dp(14f), dp(18f), dp(14f))
                    }
                    AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert)
                        .setTitle("New Profile").setView(input)
                        .setPositiveButton("Add") { _, _ ->
                            Profiles.add(prefs, input.text.toString()); refresh()
                        }
                        .setNegativeButton("Cancel", null).show()
                }
                sectionLabel(list, "Note")
                pill(list, "Each profile keeps its own Dock and hidden apps.", chevron = false) {}
            }
            "Picture" -> {
                add(pill(list, "Display Settings (Fire TV)") {
                    openSystem("android.settings.DISPLAY_SETTINGS")
                })
                pill(list, "TV Inputs / Sources") {
                    try {
                        startActivity(Intent("android.media.tv.action.SETUP_INPUTS")
                            .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                    } catch (e: Exception) {
                        toast("No input screen on this device (sticks have no HDMI inputs)")
                        openSystem(Settings.ACTION_SETTINGS)
                    }
                }
                sectionLabel(list, "Note")
                pill(list, "Picture controls live in Fire TV settings — apps can't change " +
                    "TV brightness/contrast on Fire OS.", chevron = false) {}
            }
            "Gaming" -> {
                add(pill(list, "Bluetooth Controllers") {
                    openSystem(Settings.ACTION_BLUETOOTH_SETTINGS)
                })
                pill(list, "Installed Games & Apps") {
                    openSystem(Settings.ACTION_MANAGE_APPLICATIONS_SETTINGS)
                }
            }
            "Sound" -> {
                add(pill(list, "Focus Sounds", onOff(prefs.focusSounds)) {
                    prefs.focusSounds = !prefs.focusSounds; refresh()
                })
                pill(list, "Hero Sound", onOff(prefs.heroSound)) {
                    prefs.heroSound = !prefs.heroSound; refresh()
                }
                pill(list, "Fire TV Sound Settings") {
                    openSystem(Settings.ACTION_SOUND_SETTINGS)
                }
            }
            "Screen Saver" -> {
                add(pill(list, "Style", if (prefs.screensaverStyle == 0) "Aerial Clips" else "Clock") {
                    prefs.screensaverStyle = if (prefs.screensaverStyle == 0) 1 else 0; refresh()
                })
                pill(list, "Start After Idle",
                    if (prefs.screensaverTimeoutMin == 0) "Never"
                    else "${prefs.screensaverTimeoutMin} min") {
                    prefs.screensaverTimeoutMin = when (prefs.screensaverTimeoutMin) {
                        0 -> 2
                        2 -> 5
                        5 -> 10
                        10 -> 15
                        else -> 0
                    }
                    refresh()
                }
                pill(list, "Start Screen Saver Now", chevron = false) {
                    try {
                        startActivity(Intent(this, ScreensaverActivity::class.java))
                    } catch (e: Exception) { toast("Couldn't start screen saver") }
                }
                pill(list, "System Screen Saver (Dream) Settings") {
                    openSystem(Settings.ACTION_DREAM_SETTINGS)
                }
            }
            "Connection" -> {
                add(pill(list, "Wi-Fi Settings") { openSystem(Settings.ACTION_WIFI_SETTINGS) })
                pill(list, "Network Status", networkLabel(), chevron = false) {}
                pill(list, "Bluetooth") { openSystem(Settings.ACTION_BLUETOOTH_SETTINGS) }
            }
            else -> { // About
                add(pill(list, "TV Launcher", "Version 2.1", chevron = false) {})
                pill(list, "Home Button Service",
                    if (HomeRedirectService.isEnabled(this)) "Enabled" else "Not enabled",
                    chevron = false) {}
                pill(list, "Featured Content",
                    "Open movies (CC-BY) + optional TMDB", chevron = false) {}
                pill(list, "No ads · No tracking", chevron = false) {}
            }
        }
        first?.requestFocus()
    }

    private fun playPauseLabel(): String = when (prefs.playPauseAction) {
        1 -> "Control Center"; 2 -> "Search"; 3 -> "App Switcher"; else -> "Nothing"
    }

    private fun sleepLabel(): String {
        val at = prefs.sleepAtMillis
        if (at <= System.currentTimeMillis()) return "Off"
        return "${((at - System.currentTimeMillis()) / 60_000).toInt() + 1} min"
    }

    private fun cycleSleep() {
        val remaining = prefs.sleepAtMillis - System.currentTimeMillis()
        val next = when {
            remaining <= 0 -> 15
            remaining <= 16 * 60_000 -> 30
            remaining <= 31 * 60_000 -> 60
            else -> 0
        }
        prefs.sleepAtMillis = if (next == 0) 0 else System.currentTimeMillis() + next * 60_000L
        HomeRedirectService.instance?.scheduleSleepTimer()
        toast(if (next == 0) "Sleep timer off" else "Sleeping in $next minutes")
    }

    private fun sleepNow() {
        val service = HomeRedirectService.instance
        if (service == null || !service.lockScreen()) {
            toast("Enable \"TV Launcher Home Button\" in Accessibility so Sleep can lock the TV")
            openSystem(Settings.ACTION_ACCESSIBILITY_SETTINGS)
        }
    }

    private fun networkLabel(): String = try {
        val cm = getSystemService(CONNECTIVITY_SERVICE) as android.net.ConnectivityManager
        val info = cm.activeNetworkInfo
        if (info != null && info.isConnected) "Connected (${info.typeName})" else "Not connected"
    } catch (e: Exception) { "Unknown" }

    private fun editTmdbKey() {
        val input = EditText(this).apply {
            hint = "Paste your TMDB API key"
            Design.apply(this, Design.Style.BODY, Design.ON_LIGHT)
            setHintTextColor(Design.ON_LIGHT_SECONDARY)
            setPadding(dp(18f), dp(14f), dp(18f), dp(14f))
            setText(prefs.tmdbApiKey)
        }
        AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert)
            .setTitle("TMDB API Key")
            .setMessage("Optional. With your own free TMDB key, the Top Shelf shows " +
                "trending movie/TV backdrops. Leave empty to use the built-in catalogue.")
            .setView(input)
            .setPositiveButton("Save") { _, _ ->
                prefs.tmdbApiKey = input.text.toString()
                toast(if (prefs.tmdbApiKey.isBlank()) "TMDB key cleared"
                      else "TMDB key saved — trending posters will load on Home")
                refresh()
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun switchToFireTv() {
        prefs.redirectEnabled = false
        prefs.redirectGraceUntil = System.currentTimeMillis() + 10_000
        val intent = AppRepository.amazonLauncherIntent(this)
        try {
            if (intent != null) startActivity(intent)
            else toast("Amazon launcher not found")
        } catch (e: Exception) {
            toast("Couldn't open the Fire TV launcher")
        }
    }

    private fun openSystem(action: String) {
        try {
            startActivity(Intent(action).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (e: Exception) {
            try {
                startActivity(Intent(Settings.ACTION_SETTINGS)
                    .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
            } catch (e2: Exception) {
                toast("Couldn't open system settings")
            }
        }
    }
}
