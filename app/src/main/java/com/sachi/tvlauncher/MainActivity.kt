package com.sachi.tvlauncher

import android.app.Activity
import android.app.AlertDialog
import android.app.NotificationManager
import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.content.IntentFilter
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Matrix
import android.graphics.SurfaceTexture
import android.graphics.drawable.GradientDrawable
import android.media.AudioAttributes
import android.media.AudioManager
import android.media.MediaPlayer
import android.net.ConnectivityManager
import android.net.Uri
import android.net.wifi.WifiManager
import android.os.Build
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.speech.RecognizerIntent
import android.view.Gravity
import android.view.KeyEvent
import android.view.Surface
import android.view.TextureView
import android.view.View
import android.view.ViewGroup
import android.view.animation.DecelerateInterpolator
import android.widget.EditText
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.SeekBar
import android.widget.TextView
import android.widget.Toast
import java.net.Inet4Address
import java.net.NetworkInterface
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/**
 * APL / Apple TV-style home screen for Fire TV (v2.0):
 * full-screen Top Shelf poster + muted preview video, search circle
 * top-left, time + profile pill top-right, title/metadata bottom-left,
 * "Press ▲ for full screen" hint, translucent Liquid Glass dock with
 * 6 large tiles, and the app grid peeking below the dock. Scrolling
 * down brings the dock to the top and the grid fills the screen over
 * a blurred backdrop. Plus Search, Control Center, app switcher,
 * folders, profiles, sources and screensaver — all D-pad driven.
 */
class MainActivity : Activity() {

    private lateinit var prefs: Prefs
    private val handler = Handler(Looper.getMainLooper())

    private var allApps: List<TvApp> = emptyList()
    private var dockApps: List<TvApp> = emptyList()
    private var gridApps: List<TvApp> = emptyList()
    private var lastInteractionAt = System.currentTimeMillis()
    private var settingsSignature = ""
    private var activityResumed = false
    private var lastMenuAt = 0L
    private var gridScrolled = false

    // Featured Top Shelf carousel
    private var featured: List<FeaturedItem> = emptyList()
    private var featuredIndex = 0
    private var heroPlayer: MediaPlayer? = null
    private var heroSurface: Surface? = null
    private var heroTextureReady = false
    private var heroVideoStarted = false
    private var heroWasPlaying = false
    private val heroVideoFailed = mutableSetOf<String>()
    private val heroBitmapCache = mutableMapOf<String, Bitmap>()
    private var currentBackdrop: Bitmap? = null

    private lateinit var root: FrameLayout
    private lateinit var backdropA: ImageView
    private lateinit var backdropB: ImageView
    private var showingA = true
    private lateinit var heroTexture: TextureView
    private lateinit var blurOverlay: ImageView
    private lateinit var heroTitle: TextView
    private lateinit var heroMeta: TextView
    private lateinit var heroDescription: TextView
    private lateinit var playButton: LinearLayout
    private lateinit var heroDots: LinearLayout
    private lateinit var heroLoading: TextView
    private lateinit var focusedAppLabel: TextView
    private lateinit var clockPill: LinearLayout
    private lateinit var clockText: TextView
    private lateinit var avatarText: TextView
    private lateinit var setupChip: LinearLayout
    private lateinit var scrollView: ScrollView
    private lateinit var contentColumn: LinearLayout
    private lateinit var dockContainer: LinearLayout
    private lateinit var gridContainer: LinearLayout
    private lateinit var continueContainer: LinearLayout
    private var dockTiles = mutableListOf<View>()
    private var gridTiles = mutableListOf<View>()
    private var overlay: FrameLayout? = null
    private var overlayName: String? = null

    private val packageReceiver = object : BroadcastReceiver() {
        override fun onReceive(context: Context, intent: Intent) = loadApps(keepFocus = true)
    }

    private val accentColor
        get() = Palettes.ACCENTS[prefs.accent.coerceIn(0, Palettes.ACCENTS.lastIndex)].color

    private fun dp(v: Float): Int = Ui.dp(this, v)
    private fun dpF(v: Float): Float = Ui.dpF(this, v)
    private fun animMs(ms: Long): Long = if (prefs.animations) ms else 0L
    private fun styledInput(hintText: String): EditText = EditText(this).apply {
        hint = hintText
        Design.apply(this, Design.Style.BODY, Design.ON_LIGHT)
        setHintTextColor(Design.ON_LIGHT_SECONDARY)
        setPadding(dp(18f), dp(14f), dp(18f), dp(14f))
    }

    private fun toast(msg: String) = Toast.makeText(this, msg, Toast.LENGTH_SHORT).show()

    // -------------------------------------------------------------- lifecycle
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        prefs = Prefs(this)
        featured = FeaturedCatalogue.load(this)
        buildUi()
        loadApps()
        registerPackageReceiver()
        handler.post(clockRunnable)
        showFeatured(0, animate = false)
        maybeLoadTmdb()
        if (intent?.getBooleanExtra(EXTRA_OPEN_SWITCHER, false) == true) {
            handler.postDelayed({ openSwitcher() }, 400)
        }
    }

    override fun onResume() {
        super.onResume()
        activityResumed = true
        lastInteractionAt = System.currentTimeMillis()
        val sig = signature()
        if (sig != settingsSignature) {
            settingsSignature = sig
            releaseHeroPlayer()
            buildUi()
            renderHome()
            showFeatured(featuredIndex, animate = false)
        } else {
            updateSetupChip()
            updateClock()
            resumeHero()
        }
    }

    override fun onPause() {
        activityResumed = false
        pauseHero()
        super.onPause()
    }

    override fun onDestroy() {
        releaseHeroPlayer()
        handler.removeCallbacksAndMessages(null)
        try { unregisterReceiver(packageReceiver) } catch (e: Exception) {}
        super.onDestroy()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        lastInteractionAt = System.currentTimeMillis()
        loadApps(keepFocus = true)
        if (intent.getBooleanExtra(EXTRA_OPEN_SWITCHER, false)) {
            handler.postDelayed({ openSwitcher() }, 350)
        }
    }

    private fun signature(): String = listOf(
        prefs.theme, prefs.accent, prefs.showLabels, prefs.animations, prefs.clock24h,
        prefs.heroVideo, prefs.heroSound, prefs.heroAutoAdvance, prefs.appsPerRow,
        prefs.activeProfileId, prefs.hiddenForProfile().hashCode(),
        prefs.dockPackages().hashCode(), prefs.foldersJson.hashCode(), prefs.focusSounds
    ).joinToString("|")

    private fun registerPackageReceiver() {
        val filter = IntentFilter().apply {
            addAction(Intent.ACTION_PACKAGE_ADDED)
            addAction(Intent.ACTION_PACKAGE_REMOVED)
            addAction(Intent.ACTION_PACKAGE_REPLACED)
            addDataScheme("package")
        }
        try { registerReceiver(packageReceiver, filter) } catch (e: Exception) {}
    }

    private fun maybeLoadTmdb() {
        val key = prefs.tmdbApiKey
        if (key.isBlank()) return
        Thread {
            val items = TmdbTrending.fetch(key)
            if (items.isNotEmpty()) handler.post {
                featured = items + featured
                featuredIndex = 0
                showFeatured(0, animate = true)
            }
        }.start()
    }

    // ------------------------------------------------------------------- UI
    private fun buildUi() {
        settingsSignature = signature()
        showingA = true
        heroTextureReady = false
        heroVideoStarted = false
        gridScrolled = false
        overlay = null
        overlayName = null

        val screenW = resources.displayMetrics.widthPixels
        val screenH = resources.displayMetrics.heightPixels

        root = FrameLayout(this).apply {
            setBackgroundColor(Color.parseColor("#05060A"))
            clipChildren = false
            clipToPadding = false
        }

        // Full-screen Top Shelf backdrop + video
        backdropA = backdropView()
        backdropB = backdropView().apply { alpha = 0f }
        root.addView(backdropA, FrameLayout.LayoutParams(-1, -1))
        root.addView(backdropB, FrameLayout.LayoutParams(-1, -1))

        heroTexture = TextureView(this).apply {
            alpha = 0f
            surfaceTextureListener = object : TextureView.SurfaceTextureListener {
                override fun onSurfaceTextureAvailable(st: SurfaceTexture, w: Int, h: Int) {
                    heroSurface = Surface(st)
                    heroTextureReady = true
                    heroPlayer?.setSurface(heroSurface)
                }
                override fun onSurfaceTextureSizeChanged(st: SurfaceTexture, w: Int, h: Int) =
                    applyHeroVideoTransform()
                override fun onSurfaceTextureDestroyed(st: SurfaceTexture): Boolean {
                    heroTextureReady = false
                    heroPlayer?.setSurface(null)
                    heroSurface?.release()
                    heroSurface = null
                    return true
                }
                override fun onSurfaceTextureUpdated(st: SurfaceTexture) {}
            }
        }
        root.addView(heroTexture, FrameLayout.LayoutParams(-1, -1))

        // Blurred backdrop that fades in as the grid scrolls up
        blurOverlay = ImageView(this).apply {
            scaleType = ImageView.ScaleType.CENTER_CROP
            alpha = 0f
        }
        root.addView(blurOverlay, FrameLayout.LayoutParams(-1, -1))

        // Scrims: top (for search/time), bottom (title/dock legibility)
        root.addView(scrim(GradientDrawable.Orientation.TOP_BOTTOM,
            intArrayOf(Color.argb(110, 0, 0, 0), Color.TRANSPARENT)),
            FrameLayout.LayoutParams(-1, dp(150f)))
        root.addView(scrim(GradientDrawable.Orientation.BOTTOM_TOP,
            intArrayOf(Color.argb(190, 0, 0, 0), Color.argb(70, 0, 0, 0), Color.TRANSPARENT)),
            FrameLayout.LayoutParams(-1, (screenH * 0.62f).toInt()).apply {
                gravity = Gravity.BOTTOM
            })

        // Scrolling content: spacer (Top Shelf) -> title -> hint -> dock -> grid
        scrollView = ScrollView(this).apply {
            isVerticalScrollBarEnabled = false
            clipChildren = false
            clipToPadding = false
            overScrollMode = View.OVER_SCROLL_NEVER
            setOnScrollChangeListener { _, _, scrollY, _, _ ->
                val dockTop = dockContainer.top
                val frac = if (dockTop > 0) (scrollY.toFloat() / dockTop).coerceIn(0f, 1f) else 0f
                blurOverlay.alpha = frac
            }
        }
        contentColumn = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            clipChildren = false
            clipToPadding = false
        }
        scrollView.addView(contentColumn)
        root.addView(scrollView, FrameLayout.LayoutParams(-1, -1))

        // Top Shelf spacer
        contentColumn.addView(View(this),
            LinearLayout.LayoutParams(-1, (screenH * 0.30f).toInt()))

        // Title + metadata bottom-left, Play pill beside it
        val titleBlock = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(Design.CONTENT_EDGE), 0, dp(Design.CONTENT_EDGE), 0)
            clipChildren = false
            clipToPadding = false
        }
        heroTitle = TextView(this).apply {
            text = "TV Launcher"
            Design.apply(this, Design.Style.DISPLAY)
            setShadowLayer(16f, 0f, 3f, Color.argb(180, 0, 0, 0))
            maxLines = 1
            ellipsize = android.text.TextUtils.TruncateAt.END
        }
        titleBlock.addView(heroTitle)
        heroMeta = TextView(this).apply {
            Design.apply(this, Design.Style.BODY)
            setShadowLayer(8f, 0f, 2f, Color.argb(170, 0, 0, 0))
            maxLines = 1
            ellipsize = android.text.TextUtils.TruncateAt.END
        }
        titleBlock.addView(heroMeta)
        heroDescription = TextView(this).apply {
            Design.apply(this, Design.Style.SMALL, Design.SECONDARY)
            setShadowLayer(8f, 0f, 2f, Color.argb(170, 0, 0, 0))
            maxLines = 2
            ellipsize = android.text.TextUtils.TruncateAt.END
            setPadding(0, dp(4f), 0, 0)
        }
        titleBlock.addView(heroDescription,
            LinearLayout.LayoutParams((screenW * 0.5f).toInt(), -2))
        val playRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            clipChildren = false
            clipToPadding = false
        }
        playButton = LinearLayout(this).apply {
            id = ID_PLAY
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            background = Ui.rounded(Color.WHITE, dpF(Design.PILL_RADIUS))
            setPadding(dp(18f), dp(9f), dp(20f), dp(9f))
            isFocusable = true
            isClickable = true
            clipChildren = false
            clipToPadding = false
            contentDescription = "Play featured full screen"
            val playIcon = IconView(this@MainActivity, Icon.PLAY, Design.ON_LIGHT)
            playIcon.tag = TAG_PLAY_ICON
            addView(playIcon, LinearLayout.LayoutParams(dp(16f), dp(16f)))
            addView(Design.text(this@MainActivity, Design.Style.BODY, Design.ON_LIGHT).apply {
                text = "Play"
                tag = TAG_PLAY_LABEL
            }, LinearLayout.LayoutParams(-2, -2).apply { leftMargin = dp(7f) })
            setOnClickListener { Ui.select(prefs.focusSounds); openPlayer() }
            setOnFocusChangeListener { v, f ->
                animateFocus(v, f, 1.08f)
                v.background = Ui.rounded(if (f) accentColor else Color.WHITE, dpF(Design.PILL_RADIUS))
                val fg = if (f) Color.WHITE else Design.ON_LIGHT
                (v as LinearLayout).findViewWithTag<IconView>(TAG_PLAY_ICON)?.iconColor = fg
                v.findViewWithTag<TextView>(TAG_PLAY_LABEL)?.setTextColor(fg)
                if (f) scrollHome(top = true)
            }
        }
        playRow.addView(playButton)
        heroDots = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }
        playRow.addView(heroDots, LinearLayout.LayoutParams(-2, -2).apply { leftMargin = dp(18f) })
        heroLoading = TextView(this).apply {
            text = "Preview loading…"
            Design.apply(this, Design.Style.CAPTION, Design.SECONDARY)
            background = Ui.rounded(Color.argb(120, 20, 20, 24), dpF(Design.PILL_RADIUS))
            setPadding(dp(12f), dp(6f), dp(12f), dp(6f))
            visibility = View.GONE
        }
        playRow.addView(heroLoading, LinearLayout.LayoutParams(-2, -2).apply { leftMargin = dp(14f) })
        titleBlock.addView(playRow, LinearLayout.LayoutParams(-2, -2).apply { topMargin = dp(12f) })
        contentColumn.addView(titleBlock)

        // Centred hint above dock (reference layout)
        val hintRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER
            clipChildren = false
            clipToPadding = false
        }
        hintRow.addView(IconView(this, Icon.CHEVRON_UP, Design.SECONDARY),
            LinearLayout.LayoutParams(dp(14f), dp(14f)))
        hintRow.addView(Design.text(this, Design.Style.CAPTION, Design.SECONDARY).apply {
            text = "Press Up for full screen"
            setShadowLayer(8f, 0f, 2f, Color.argb(170, 0, 0, 0))
        }, LinearLayout.LayoutParams(-2, -2).apply { leftMargin = dp(5f) })
        contentColumn.addView(hintRow,
            LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(14f) })

        // Liquid Glass dock
        dockContainer = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = Ui.glass(this@MainActivity, Design.DOCK_RADIUS, 66)
            elevation = dpF(18f)
            clipChildren = false
            clipToPadding = false
            setPadding(dp(Design.DOCK_PADDING), dp(16f), dp(Design.DOCK_PADDING), dp(16f))
        }
        contentColumn.addView(dockContainer, LinearLayout.LayoutParams(-1, -2).apply {
            leftMargin = dp(Design.SCREEN_MARGIN); rightMargin = dp(Design.SCREEN_MARGIN); topMargin = dp(8f)
        })

        // Focused app name under dock (reference shows label for focused tile)
        focusedAppLabel = TextView(this).apply {
            gravity = Gravity.CENTER
            Design.apply(this, Design.Style.TILE_LABEL)
            setShadowLayer(8f, 0f, 2f, Color.argb(180, 0, 0, 0))
            alpha = 0f
        }
        contentColumn.addView(focusedAppLabel,
            LinearLayout.LayoutParams(-1, dp(Design.LABEL_HEIGHT)).apply { topMargin = dp(8f) })

        // Continue Watching (Watch Next) — hidden unless data exists
        continueContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            clipChildren = false
            clipToPadding = false
            visibility = View.GONE
        }
        contentColumn.addView(continueContainer)

        // App grid
        gridContainer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            clipChildren = false
            clipToPadding = false
            setPadding(dp(Design.CONTENT_EDGE), dp(4f), dp(Design.CONTENT_EDGE), dp(40f))
        }
        contentColumn.addView(gridContainer)

        // Top bar: search circle left, setup chip, time+profile pill right
        val topBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(Design.SCREEN_MARGIN), dp(Design.TOP_BAR_TOP), dp(Design.SCREEN_MARGIN), 0)
            clipChildren = false
            clipToPadding = false
        }
        val searchButton = FrameLayout(this).apply {
            id = ID_SEARCH
            background = Ui.glassDark(this@MainActivity, Design.PILL_RADIUS, 105)
            isFocusable = true
            isClickable = true
            clipChildren = false
            clipToPadding = false
            contentDescription = "Search"
            addView(IconView(this@MainActivity, Icon.SEARCH),
                FrameLayout.LayoutParams(dp(19f), dp(19f), Gravity.CENTER))
            setOnClickListener { Ui.select(prefs.focusSounds); openSearch() }
            setOnFocusChangeListener { v, f ->
                animateFocus(v, f, 1.12f)
                v.background = if (f) Ui.circle(Color.WHITE)
                    else Ui.glassDark(this@MainActivity, Design.PILL_RADIUS, 105)
                ((v as FrameLayout).getChildAt(0) as IconView).iconColor =
                    if (f) Design.ON_LIGHT else Color.WHITE
            }
        }
        topBar.addView(searchButton, LinearLayout.LayoutParams(dp(Design.SEARCH_CIRCLE), dp(Design.SEARCH_CIRCLE)))
        setupChip = LinearLayout(this).apply {
            id = ID_SETUP
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = Ui.rounded(Color.argb(150, 20, 20, 24), dpF(Design.PILL_RADIUS))
            setPadding(dp(14f), dp(7f), dp(16f), dp(7f))
            isFocusable = true
            isClickable = true
            clipChildren = false
            clipToPadding = false
            visibility = View.GONE
            addView(IconView(this@MainActivity, Icon.WARNING, Color.parseColor("#FFD60A")),
                LinearLayout.LayoutParams(dp(16f), dp(16f)))
            addView(Design.text(this@MainActivity, Design.Style.SMALL).apply {
                text = "Enable Home button in Settings"
            }, LinearLayout.LayoutParams(-2, -2).apply { leftMargin = dp(8f) })
            setOnClickListener { openSettings() }
            setOnFocusChangeListener { v, f -> animateFocus(v, f, 1.06f) }
        }
        topBar.addView(setupChip, LinearLayout.LayoutParams(-2, -2).apply { leftMargin = dp(14f) })
        topBar.addView(View(this), LinearLayout.LayoutParams(0, 1, 1f))

        clockPill = LinearLayout(this).apply {
            id = ID_CLOCK_PILL
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = Ui.glassDark(this@MainActivity, 999f, 105)
            setPadding(dp(16f), dp(5f), dp(5f), dp(5f))
            isFocusable = true
            isClickable = true
            contentDescription = "Profile and control center"
            setOnClickListener { Ui.select(prefs.focusSounds); openControlCenter() }
            setOnLongClickListener { openProfiles(); true }
            setOnFocusChangeListener { v, f ->
                animateFocus(v, f, 1.07f)
                v.background = if (f) Ui.rounded(accentColor, dpF(999f))
                    else Ui.glassDark(this@MainActivity, 999f, 105)
            }
        }
        clockText = TextView(this).apply {
            Design.apply(this, Design.Style.CLOCK)
            fontFeatureSettings = "tnum"
        }
        clockPill.addView(clockText)
        avatarText = TextView(this).apply {
            gravity = Gravity.CENTER
            Design.apply(this, Design.Style.AVATAR)
        }
        clockPill.addView(avatarText, LinearLayout.LayoutParams(dp(Design.CLOCK_AVATAR), dp(Design.CLOCK_AVATAR)).apply {
            leftMargin = dp(10f)
        })
        topBar.addView(clockPill)
        root.addView(topBar, FrameLayout.LayoutParams(-1, -2).apply { gravity = Gravity.TOP })

        setContentView(root)
        updateClock()
        updateAvatar()
        updateSetupChip()
    }

    private fun backdropView(): ImageView = ImageView(this).apply {
        scaleType = ImageView.ScaleType.CENTER_CROP
    }

    private fun scrim(orientation: GradientDrawable.Orientation, colors: IntArray): View =
        View(this).apply { background = GradientDrawable(orientation, colors) }

    private fun updateAvatar() {
        if (!::avatarText.isInitialized) return
        val profile = Profiles.active(prefs)
        avatarText.text = profile.name.trim().take(1).uppercase().ifBlank { "S" }
        avatarText.background = Ui.circle(profile.color)
        clockPill.contentDescription = "Profile ${profile.name}. OK for control center, long press to switch profile"
    }

    private fun updateSetupChip() {
        if (!::setupChip.isInitialized) return
        val needs = prefs.redirectEnabled && !HomeRedirectService.isEnabled(this)
        setupChip.visibility = if (needs) View.VISIBLE else View.GONE
    }

    private fun scrollHome(top: Boolean) {
        handler.post {
            val target = if (top) 0 else (dockContainer.top - dp(64f)).coerceAtLeast(0)
            if (kotlin.math.abs(scrollView.scrollY - target) > dp(8f)) {
                scrollView.smoothScrollTo(0, target)
            }
            gridScrolled = !top
        }
    }

    // --------------------------------------------------------------- app data
    private fun loadApps(keepFocus: Boolean = false) {
        val focusedPkg = currentFocus?.tag as? String
        Thread {
            val loaded = AppRepository.loadApps(this, prefs.hiddenForProfile())
            handler.post {
                allApps = loaded
                renderHome()
                val target = (dockTiles + gridTiles).firstOrNull { it.tag == focusedPkg }
                    ?: dockTiles.firstOrNull() ?: gridTiles.firstOrNull()
                if (overlay == null) target?.requestFocus()
            }
        }.start()
    }

    private fun resolveDock(): List<TvApp> {
        val byPkg = allApps.associateBy { it.packageName }
        val pinned = prefs.dockPackages().mapNotNull { byPkg[it] }
        val dock = pinned.toMutableList()
        // Default/fill: first apps not already pinned (5 apps + Settings tile = 6)
        for (app in allApps) {
            if (dock.size >= 5) break
            if (app !in dock) dock.add(app)
        }
        return dock.take(5)
    }

    private fun renderHome() {
        if (!::dockContainer.isInitialized) return
        dockApps = resolveDock()
        val dockPkgs = dockApps.map { it.packageName }.toSet()
        val folderMembers = Folders.load(prefs).values.flatten().toSet()
        gridApps = allApps.filter { it.packageName !in dockPkgs && it.packageName !in folderMembers }
        renderDock()
        renderContinueWatching()
        renderGrid()
        wireHomeFocus()
    }

    private fun renderDock() {
        dockContainer.removeAllViews()
        dockTiles.clear()
        val tileW = Design.tileWidthPx(this, 6)
        val tileH = Design.tileHeightPx(tileW)
        dockApps.forEachIndexed { i, app ->
            val tile = makeTile(app, tileW, tileH, inDock = true)
            tile.id = ID_DOCK_BASE + i
            dockTiles.add(tile)
            dockContainer.addView(tile, LinearLayout.LayoutParams(tileW, tileH).apply {
                if (i > 0) leftMargin = dp(Design.TILE_GAP)
            })
        }
        // Settings tile pinned last in the dock (reference layout)
        val settingsTile = makeSpecialTile("Settings", Icon.GEAR, tileW, tileH,
            intArrayOf(Color.parseColor("#3A3A42"), Color.parseColor("#1C1C22"))) {
            openSettings()
        }
        settingsTile.id = ID_DOCK_BASE + dockApps.size
        settingsTile.tag = TAG_SETTINGS
        dockTiles.add(settingsTile)
        dockContainer.addView(settingsTile, LinearLayout.LayoutParams(tileW, tileH).apply {
            leftMargin = dp(Design.TILE_GAP)
        })
    }

    private fun renderGrid() {
        gridContainer.removeAllViews()
        gridTiles.clear()
        val cols = prefs.appsPerRow
        val tileW = Design.tileWidthPx(this, cols)
        val tileH = Design.tileHeightPx(tileW)

        // Folder tiles first, then apps
        val folderNames = Folders.load(prefs).keys.toList()
        val entries = mutableListOf<View>()
        folderNames.forEach { name ->
            val tile = makeSpecialTile(name, Icon.FOLDER, tileW, tileH,
                Palettes.gradientFor("folder-$name")) { openFolder(name) }
            tile.tag = "folder:$name"
            tile.setOnLongClickListener { folderMenu(name); true }
            entries.add(tile)
        }
        gridApps.forEach { app -> entries.add(makeTile(app, tileW, tileH, inDock = false)) }

        if (entries.isEmpty()) {
            gridContainer.addView(TextView(this).apply {
                text = "No more apps. Long-press a dock app to manage it, or install apps and press Home."
                Design.apply(this, Design.Style.BODY, Design.SECONDARY)
                gravity = Gravity.CENTER
                setPadding(0, dp(24f), 0, dp(24f))
            })
            return
        }
        var index = 0
        while (index < entries.size) {
            val row = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                clipChildren = false
                clipToPadding = false
            }
            for (col in 0 until cols) {
                if (index >= entries.size) break
                val tile = entries[index]
                tile.id = ID_GRID_BASE + index
                gridTiles.add(tile)
                row.addView(tile, LinearLayout.LayoutParams(tileW, tileH + dp(Design.LABEL_HEIGHT) + dp(4f)).apply {
                    if (col > 0) leftMargin = dp(Design.TILE_GAP)
                })
                index++
            }
            gridContainer.addView(row, LinearLayout.LayoutParams(-2, -2).apply {
                if (gridContainer.childCount > 0) topMargin = dp(Design.ROW_GAP)
            })
        }
    }

    /** Tile = artwork card + label below (label visible only when focused in grid). */
    private fun makeTile(app: TvApp, tileW: Int, tileH: Int, inDock: Boolean): View {
        val wrap = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            isFocusable = true
            isClickable = true
            isLongClickable = true
            clipChildren = false
            clipToPadding = false
            contentDescription = app.label
            tag = app.packageName
        }
        val card = FrameLayout(this).apply {
            background = Ui.gradient(Palettes.gradientFor(app.packageName), dpF(Design.TILE_RADIUS))
            clipToOutline = true
            outlineProvider = Ui.roundedOutline(dpF(Design.TILE_RADIUS))
            elevation = dpF(5f)
        }
        if (app.banner != null) {
            card.addView(ImageView(this).apply {
                scaleType = ImageView.ScaleType.CENTER_CROP
                setImageDrawable(app.banner)
            }, FrameLayout.LayoutParams(-1, -1))
        } else {
            // Icon fallback: consistent 34dp icon centred, name beneath it
            val fallback = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER
            }
            fallback.addView(ImageView(this).apply {
                scaleType = ImageView.ScaleType.FIT_CENTER
                setImageDrawable(app.icon)
            }, LinearLayout.LayoutParams(dp(34f), dp(34f)))
            fallback.addView(Design.text(this, Design.Style.CAPTION).apply {
                text = app.label
                gravity = Gravity.CENTER
                maxLines = 1
                ellipsize = android.text.TextUtils.TruncateAt.END
                setShadowLayer(6f, 0f, 1f, Color.argb(160, 0, 0, 0))
            }, LinearLayout.LayoutParams(-1, -2).apply {
                topMargin = dp(6f); leftMargin = dp(10f); rightMargin = dp(10f)
            })
            card.addView(fallback, FrameLayout.LayoutParams(-1, -1))
        }
        val ring = View(this).apply {
            background = Ui.ring(Color.WHITE, dpF(Design.TILE_RADIUS), dp(2f))
            alpha = 0f
            tag = TAG_RING
        }
        card.addView(ring, FrameLayout.LayoutParams(-1, -1))
        wrap.addView(card, LinearLayout.LayoutParams(tileW, tileH))

        val label = TextView(this).apply {
            text = app.label
            gravity = Gravity.CENTER
            Design.apply(this, Design.Style.TILE_LABEL)
            setShadowLayer(8f, 0f, 2f, Color.argb(190, 0, 0, 0))
            maxLines = 1
            ellipsize = android.text.TextUtils.TruncateAt.END
            alpha = 0f
            tag = TAG_LABEL
        }
        if (!inDock) {
            wrap.addView(label, LinearLayout.LayoutParams(tileW, dp(Design.LABEL_HEIGHT)).apply {
                topMargin = dp(4f)
            })
        }
        wrap.setOnFocusChangeListener { v, f -> onTileFocus(v, f, app.label, inDock) }
        wrap.setOnClickListener { Ui.select(prefs.focusSounds); launchApp(app, wrap) }
        wrap.setOnLongClickListener { appMenu(app, inDock); true }
        return wrap
    }

    private fun makeSpecialTile(
        label: String, icon: Icon, tileW: Int, tileH: Int,
        colors: IntArray, onClick: () -> Unit
    ): View {
        val wrap = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            isFocusable = true
            isClickable = true
            isLongClickable = true
            clipChildren = false
            clipToPadding = false
            contentDescription = label
        }
        val card = FrameLayout(this).apply {
            background = Ui.gradient(colors, dpF(Design.TILE_RADIUS))
            clipToOutline = true
            outlineProvider = Ui.roundedOutline(dpF(Design.TILE_RADIUS))
            elevation = dpF(5f)
        }
        card.addView(IconView(this, icon),
            FrameLayout.LayoutParams(dp(36f), dp(36f), Gravity.CENTER))
        val ring = View(this).apply {
            background = Ui.ring(Color.WHITE, dpF(Design.TILE_RADIUS), dp(2f))
            alpha = 0f
            tag = TAG_RING
        }
        card.addView(ring, FrameLayout.LayoutParams(-1, -1))
        wrap.addView(card, LinearLayout.LayoutParams(tileW, tileH))
        val labelView = TextView(this).apply {
            text = label
            gravity = Gravity.CENTER
            Design.apply(this, Design.Style.TILE_LABEL)
            setShadowLayer(8f, 0f, 2f, Color.argb(190, 0, 0, 0))
            maxLines = 1
            alpha = 0f
            tag = TAG_LABEL
        }
        // Label space only in grid rows (height budget includes it); dock passes tileH only
        if (label != "Settings") {
            wrap.addView(labelView, LinearLayout.LayoutParams(tileW, dp(Design.LABEL_HEIGHT)).apply {
                topMargin = dp(4f)
            })
        }
        wrap.setOnFocusChangeListener { v, f -> onTileFocus(v, f, label, label == "Settings") }
        wrap.setOnClickListener { Ui.select(prefs.focusSounds); onClick() }
        return wrap
    }

    private fun onTileFocus(v: View, focused: Boolean, label: String, inDock: Boolean) {
        lastInteractionAt = System.currentTimeMillis()
        val card = (v as ViewGroup).getChildAt(0) as ViewGroup
        card.findViewWithTag<View>(TAG_RING)?.animate()
            ?.alpha(if (focused) 1f else 0f)?.setDuration(animMs(160))?.start()
        val labelView = v.findViewWithTag<TextView>(TAG_LABEL)
        if (focused) {
            Ui.click(prefs.focusSounds)
            v.bringToFront()
            animateFocus(v, true, 1.10f)
            labelView?.animate()?.alpha(if (prefs.showLabels) 1f else 0f)
                ?.setDuration(animMs(180))?.start()
            if (overlay == null) {
                focusedAppLabel.text = label
                focusedAppLabel.animate().alpha(1f).setDuration(animMs(180)).start()
                scrollHome(top = inDock)
            }
        } else {
            animateFocus(v, false, 1.0f)
            labelView?.animate()?.alpha(0f)?.setDuration(animMs(140))?.start()
        }
    }

    private fun wireHomeFocus() {
        val cols = prefs.appsPerRow
        dockTiles.forEachIndexed { i, tile ->
            tile.nextFocusLeftId = if (i > 0) dockTiles[i - 1].id else ID_SEARCH
            tile.nextFocusRightId = if (i < dockTiles.lastIndex) dockTiles[i + 1].id else ID_CLOCK_PILL
            tile.nextFocusUpId = ID_PLAY
            tile.nextFocusDownId = gridTiles.getOrNull(minOf(i, gridTiles.lastIndex))?.id ?: tile.id
        }
        gridTiles.forEachIndexed { i, tile ->
            val col = i % cols
            tile.nextFocusLeftId = if (col > 0) gridTiles[i - 1].id else tile.id
            tile.nextFocusRightId =
                if (col < cols - 1 && i + 1 < gridTiles.size) gridTiles[i + 1].id else tile.id
            tile.nextFocusUpId = if (i - cols >= 0) gridTiles[i - cols].id
                else dockTiles.getOrNull(minOf(col, dockTiles.lastIndex))?.id ?: ID_PLAY
            tile.nextFocusDownId = if (i + cols < gridTiles.size) gridTiles[i + cols].id else tile.id
        }
        playButton.nextFocusDownId = dockTiles.firstOrNull()?.id ?: ID_SEARCH
        playButton.nextFocusUpId = ID_SEARCH
        playButton.nextFocusLeftId = ID_PLAY
        playButton.nextFocusRightId = ID_CLOCK_PILL
    }

    // ------------------------------------------------------ continue watching
    private fun renderContinueWatching() {
        continueContainer.removeAllViews()
        continueContainer.visibility = View.GONE
        Thread {
            val cards = loadWatchNext()
            if (cards.isEmpty()) return@Thread
            handler.post {
                if (overlay != null) return@post
                continueContainer.visibility = View.VISIBLE
                continueContainer.addView(TextView(this).apply {
                    text = "Continue Watching"
                    Design.apply(this, Design.Style.TITLE)
                    setShadowLayer(8f, 0f, 2f, Color.argb(170, 0, 0, 0))
                    setPadding(dp(Design.CONTENT_EDGE), dp(12f), dp(Design.CONTENT_EDGE), dp(8f))
                })
                val row = LinearLayout(this).apply {
                    orientation = LinearLayout.HORIZONTAL
                    clipChildren = false
                    clipToPadding = false
                    setPadding(dp(Design.CONTENT_EDGE), 0, dp(Design.CONTENT_EDGE), dp(6f))
                }
                cards.take(6).forEach { card ->
                    val tileW = Design.tileWidthPx(this, 6)
                    val tile = LinearLayout(this).apply {
                        orientation = LinearLayout.VERTICAL
                        isFocusable = true
                        isClickable = true
                        clipChildren = false
                        clipToPadding = false
                        contentDescription = card.title
                    }
                    val art = ImageView(this).apply {
                        scaleType = ImageView.ScaleType.CENTER_CROP
                        background = Ui.gradient(Palettes.gradientFor(card.title), dpF(Design.TILE_RADIUS))
                        clipToOutline = true
                        outlineProvider = Ui.roundedOutline(dpF(Design.TILE_RADIUS))
                        if (card.poster != null) setImageBitmap(card.poster)
                    }
                    tile.addView(art, LinearLayout.LayoutParams(tileW, Design.tileHeightPx(tileW)))
                    tile.addView(TextView(this).apply {
                        text = card.title
                        Design.apply(this, Design.Style.TILE_LABEL)
                        maxLines = 1
                        ellipsize = android.text.TextUtils.TruncateAt.END
                    }, LinearLayout.LayoutParams(tileW, -2).apply { topMargin = dp(6f) })
                    tile.setOnFocusChangeListener { v, f ->
                        animateFocus(v, f, 1.08f)
                        if (f) scrollHome(top = false)
                    }
                    tile.setOnClickListener {
                        try {
                            startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(card.intentUri))
                                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                        } catch (e: Exception) {
                            toast("Couldn't resume ${card.title}")
                        }
                    }
                    row.addView(tile, LinearLayout.LayoutParams(tileW, -2).apply {
                        if (row.childCount > 0) leftMargin = dp(Design.TILE_GAP)
                    })
                }
                continueContainer.addView(row)
            }
        }.start()
    }

    private data class WatchCard(val title: String, val intentUri: String, val poster: Bitmap?)

    /** Best-effort Android TV Watch Next; hidden entirely when no data/permission. */
    private fun loadWatchNext(): List<WatchCard> {
        return try {
            val uri = Uri.parse("content://android.media.tv/watch_next_program")
            val cursor = contentResolver.query(
                uri,
                arrayOf("title", "intent_uri", "poster_art_uri"),
                null, null, "last_engagement_time_utc_millis DESC"
            ) ?: return emptyList()
            val out = mutableListOf<WatchCard>()
            cursor.use { c ->
                while (c.moveToNext() && out.size < 6) {
                    val title = c.getString(0) ?: continue
                    val intentUri = c.getString(1) ?: continue
                    val posterUri = c.getString(2)
                    val poster = if (!posterUri.isNullOrBlank()) {
                        try {
                            contentResolver.openInputStream(Uri.parse(posterUri))?.use {
                                android.graphics.BitmapFactory.decodeStream(it)
                            }
                        } catch (e: Exception) { null }
                    } else null
                    out.add(WatchCard(title, intentUri, poster))
                }
            }
            out
        } catch (e: Exception) {
            emptyList()
        }
    }

    // ----------------------------------------------------------------- menus

    /**
     * Long-press menu as a glass card in the launcher's own design
     * system (system AlertDialogs used mismatched fonts/padding).
     */
    private fun showMenu(title: String, items: List<Triple<String, Icon?, () -> Unit>>) {
        showOverlay("menu") { dim ->
            val card = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                background = Ui.glassDark(this@MainActivity, Design.MENU_RADIUS, 205)
                elevation = dpF(24f)
                setPadding(dp(10f), dp(14f), dp(10f), dp(10f))
                clipChildren = false
                clipToPadding = false
            }
            dim.addView(card, FrameLayout.LayoutParams(dp(330f), -2).apply {
                gravity = Gravity.CENTER
            })
            card.addView(Design.text(this, Design.Style.TITLE).apply {
                text = title
                maxLines = 1
                ellipsize = android.text.TextUtils.TruncateAt.END
                setPadding(dp(14f), 0, dp(14f), dp(8f))
            })
            var first: View? = null
            items.forEach { (label, icon, action) ->
                val row = pillButton(label, icon) {
                    closeOverlay(restoreFocus = false)
                    action()
                }
                if (first == null) first = row
                card.addView(row, LinearLayout.LayoutParams(-1, -2).apply {
                    topMargin = dp(6f)
                })
            }
            first
        }
    }

    private fun appMenu(app: TvApp, inDock: Boolean) {
        val inFolder = Folders.folderOf(prefs, app.packageName)
        val items = mutableListOf("Open")
        items.add(if (inDock) "Remove from Dock" else "Add to Dock")
        if (inDock) { items.add("Move Left in Dock"); items.add("Move Right in Dock") }
        items.add(if (inFolder != null) "Remove from Folder ($inFolder)" else "Add to Folder…")
        items.add("Hide App"); items.add("App Info"); items.add("Delete App")
        val icons = mapOf(
            "Open" to Icon.PLAY, "Add to Dock" to Icon.PLUS, "Remove from Dock" to Icon.CLOSE,
            "Move Left in Dock" to Icon.CHEVRON_RIGHT, "Move Right in Dock" to Icon.CHEVRON_RIGHT,
            "Hide App" to Icon.CLOSE, "App Info" to Icon.INFO, "Delete App" to Icon.WARNING
        )
        showMenu(app.label, items.map { label ->
            Triple(label, icons[label] ?: Icon.FOLDER) {
                when {
                    label == "Open" -> launchApp(app, currentFocus ?: dockContainer)
                    label == "Add to Dock" -> {
                        val dock = prefs.dockPackages().toMutableList()
                        if (dock.size >= 5) dock.removeAt(0)
                        dock.remove(app.packageName); dock.add(app.packageName)
                        prefs.setDockPackages(dock)
                        toast("${app.label} added to Dock")
                        renderHome(); wireHomeFocus()
                    }
                    label == "Remove from Dock" -> {
                        prefs.setDockPackages(prefs.dockPackages() - app.packageName)
                        renderHome(); wireHomeFocus()
                    }
                    label == "Move Left in Dock" -> moveInDock(app, -1)
                    label == "Move Right in Dock" -> moveInDock(app, 1)
                    label == "Add to Folder…" -> chooseFolder(app)
                    label == "Hide App" -> {
                        prefs.hideAppForProfile(app.packageName)
                        toast("${app.label} hidden. Unhide in Settings → Home Screen.")
                        loadApps(keepFocus = true)
                    }
                    label == "App Info" -> openAppInfo(app)
                    label == "Delete App" -> uninstallApp(app)
                    label.startsWith("Remove from Folder") -> {
                        Folders.removeFromFolder(prefs, app.packageName)
                        renderHome(); wireHomeFocus()
                    }
                }
            }
        })
    }

    private fun moveInDock(app: TvApp, delta: Int) {
        val dock = dockApps.map { it.packageName }.toMutableList()
        val i = dock.indexOf(app.packageName)
        val j = i + delta
        if (i < 0 || j !in dock.indices) return
        dock[i] = dock[j].also { dock[j] = dock[i] }
        prefs.setDockPackages(dock)
        renderHome(); wireHomeFocus()
        dockTiles.getOrNull(j)?.requestFocus()
    }

    private fun chooseFolder(app: TvApp) {
        val names = Folders.load(prefs).keys.toList()
        showMenu("Add ${app.label} to folder",
            names.map { name ->
                Triple(name, Icon.FOLDER as Icon?) {
                    Folders.addToFolder(prefs, name, app.packageName)
                    renderHome(); wireHomeFocus()
                }
            } + Triple("New Folder…", Icon.PLUS as Icon?) {
                val input = styledInput("Folder name")
                AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert)
                    .setTitle("New Folder")
                    .setView(input)
                    .setPositiveButton("Create") { _, _ ->
                        val name = input.text.toString().trim().ifBlank { "Folder" }
                        Folders.addToFolder(prefs, name, app.packageName)
                        renderHome(); wireHomeFocus()
                    }
                    .setNegativeButton("Cancel", null)
                    .show()
            })
    }

    private fun folderMenu(name: String) {
        showMenu(name, listOf(
            Triple("Open Folder", Icon.FOLDER as Icon?) { openFolder(name) },
            Triple("Delete Folder (apps return to grid)", Icon.WARNING as Icon?) {
                val folders = Folders.load(prefs)
                folders.remove(name)
                Folders.save(prefs, folders)
                renderHome(); wireHomeFocus()
            }
        ))
    }

    private fun launchApp(app: TvApp, tile: View) {
        lastInteractionAt = System.currentTimeMillis()
        prefs.recordLaunch(app.packageName)
        pauseHero()
        val doLaunch = {
            try {
                startActivity(AppRepository.launchIntent(this, app))
                if (prefs.animations) {
                    overridePendingTransition(R.anim.app_open_enter, R.anim.app_open_exit)
                }
            } catch (e: Exception) {
                toast("Couldn't open ${app.label}")
            }
        }
        if (prefs.animations) {
            tile.animate().scaleX(0.94f).scaleY(0.94f).setDuration(110)
                .withEndAction {
                    tile.animate().scaleX(1.10f).scaleY(1.10f).setDuration(140).start()
                    doLaunch()
                }.start()
        } else doLaunch()
    }

    private fun openAppInfo(app: TvApp) {
        try {
            startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                Uri.parse("package:${app.packageName}")).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (e: Exception) { toast("Couldn't open app info") }
    }

    private fun uninstallApp(app: TvApp) {
        try {
            startActivity(Intent(Intent.ACTION_DELETE, Uri.parse("package:${app.packageName}"))
                .addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
        } catch (e: Exception) { toast("Couldn't start uninstall") }
    }

    private fun openSettings() {
        closeOverlay()
        startActivity(Intent(this, SettingsActivity::class.java))
        if (prefs.animations) overridePendingTransition(R.anim.app_open_enter, R.anim.app_open_exit)
    }

    // --------------------------------------------------------------- overlays
    private fun showOverlay(name: String, build: (FrameLayout) -> View?) {
        closeOverlay(restoreFocus = false)
        val dim = FrameLayout(this).apply {
            setBackgroundColor(Color.argb(120, 0, 0, 0))
            isClickable = true
        }
        val firstFocus = build(dim)
        dim.alpha = 0f
        root.addView(dim, FrameLayout.LayoutParams(-1, -1))
        dim.animate().alpha(1f).setDuration(animMs(220)).start()
        overlay = dim
        overlayName = name
        handler.post { firstFocus?.requestFocus() }
    }

    private fun closeOverlay(restoreFocus: Boolean = true) {
        val current = overlay ?: return
        overlay = null
        overlayName = null
        current.animate().alpha(0f).setDuration(animMs(160))
            .withEndAction { root.removeView(current) }.start()
        if (restoreFocus) {
            handler.post { (dockTiles.firstOrNull() ?: playButton).requestFocus() }
        }
    }

    private fun overlayTitle(text: String): TextView =
        Design.text(this, Design.Style.OVERLAY_TITLE).apply {
            this.text = text
            setShadowLayer(12f, 0f, 2f, Color.argb(170, 0, 0, 0))
        }

    /**
     * Glass pill row: optional drawn icon in a fixed 28dp slot, label
     * (and optional sub-label) baseline-aligned beside it. Focused =
     * white pill, dark icon/text (reference Control Center style).
     */
    private fun pillButton(
        label: String, icon: Icon? = null, sub: String? = null,
        onClick: () -> Unit
    ): LinearLayout = LinearLayout(this).apply {
        orientation = LinearLayout.HORIZONTAL
        gravity = Gravity.CENTER_VERTICAL
        background = Ui.glass(this@MainActivity, Design.PILL_RADIUS, 58)
        setPadding(dp(16f), dp(10f), dp(18f), dp(10f))
        minimumHeight = dp(Design.CC_PILL_HEIGHT)
        isFocusable = true
        isClickable = true
        clipChildren = false
        clipToPadding = false
        contentDescription = label
        if (icon != null) {
            addView(IconView(this@MainActivity, icon).apply { tag = TAG_PILL_ICON },
                LinearLayout.LayoutParams(dp(Design.ICON_IN_PILL), dp(Design.ICON_IN_PILL)))
        }
        val texts = LinearLayout(this@MainActivity).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_VERTICAL
        }
        texts.addView(Design.text(this@MainActivity, Design.Style.CC_LABEL).apply {
            text = label
            maxLines = 1
            ellipsize = android.text.TextUtils.TruncateAt.END
            tag = TAG_PILL_LABEL
        })
        if (sub != null) {
            texts.addView(Design.text(this@MainActivity, Design.Style.CC_SUB, Design.SECONDARY).apply {
                text = sub
                maxLines = 1
                ellipsize = android.text.TextUtils.TruncateAt.END
                tag = TAG_PILL_SUB
            })
        }
        addView(texts, LinearLayout.LayoutParams(0, -2, 1f).apply {
            if (icon != null) leftMargin = dp(12f)
        })
        setOnClickListener { Ui.select(prefs.focusSounds); onClick() }
        setOnFocusChangeListener { v, f ->
            animateFocus(v, f, 1.03f)
            v.background = if (f) Ui.rounded(Color.WHITE, dpF(Design.PILL_RADIUS))
                else Ui.glass(this@MainActivity, Design.PILL_RADIUS, 58)
            val fg = if (f) Design.ON_LIGHT else Color.WHITE
            (v as LinearLayout).findViewWithTag<IconView>(TAG_PILL_ICON)?.iconColor = fg
            v.findViewWithTag<TextView>(TAG_PILL_LABEL)?.setTextColor(fg)
            v.findViewWithTag<TextView>(TAG_PILL_SUB)
                ?.setTextColor(if (f) Design.ON_LIGHT_SECONDARY else Design.SECONDARY)
            if (f) Ui.click(prefs.focusSounds)
        }
    }

    /** Circular glass button with a drawn icon, optically centred. */
    private fun circleButton(icon: Icon, desc: String, onClick: () -> Unit): FrameLayout =
        FrameLayout(this).apply {
            background = Ui.glass(this@MainActivity, Design.PILL_RADIUS, 58)
            isFocusable = true
            isClickable = true
            clipChildren = false
            clipToPadding = false
            contentDescription = desc
            addView(IconView(this@MainActivity, icon),
                FrameLayout.LayoutParams(dp(Design.ICON_IN_CIRCLE), dp(Design.ICON_IN_CIRCLE),
                    Gravity.CENTER))
            setOnClickListener { Ui.select(prefs.focusSounds); onClick() }
            setOnFocusChangeListener { v, f ->
                animateFocus(v, f, 1.12f)
                v.background = if (f) Ui.circle(Color.WHITE)
                    else Ui.glass(this@MainActivity, Design.PILL_RADIUS, 58)
                ((v as FrameLayout).getChildAt(0) as IconView).iconColor =
                    if (f) Design.ON_LIGHT else Color.WHITE
                if (f) Ui.click(prefs.focusSounds)
            }
        }

    /** On-screen keyboard letter key (text, same circle geometry). */
    private fun letterButton(letter: String, onClick: () -> Unit): TextView =
        Design.text(this, Design.Style.TITLE).apply {
            text = letter
            gravity = Gravity.CENTER
            background = Ui.glass(this@MainActivity, Design.PILL_RADIUS, 58)
            isFocusable = true
            isClickable = true
            contentDescription = "Letter $letter"
            setOnClickListener { Ui.select(prefs.focusSounds); onClick() }
            setOnFocusChangeListener { v, f ->
                animateFocus(v, f, 1.12f)
                (v as TextView).background = if (f) Ui.circle(Color.WHITE)
                    else Ui.glass(this@MainActivity, Design.PILL_RADIUS, 58)
                v.setTextColor(if (f) Design.ON_LIGHT else Color.WHITE)
                if (f) Ui.click(prefs.focusSounds)
            }
        }

    private fun tileGrid(apps: List<TvApp>, cols: Int, onPick: (TvApp) -> Unit,
                         onLong: ((TvApp) -> Unit)? = null): LinearLayout {
        val container = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            clipChildren = false
            clipToPadding = false
        }
        val tileW = Design.tileWidthPx(this, cols)
        val tileH = Design.tileHeightPx(tileW)
        var index = 0
        while (index < apps.size) {
            val row = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                clipChildren = false
                clipToPadding = false
            }
            for (col in 0 until cols) {
                if (index >= apps.size) break
                val app = apps[index]
                val tile = makeTile(app, tileW, tileH, inDock = false)
                tile.setOnClickListener { Ui.select(prefs.focusSounds); onPick(app) }
                if (onLong != null) tile.setOnLongClickListener { onLong(app); true }
                row.addView(tile, LinearLayout.LayoutParams(tileW, tileH + dp(Design.LABEL_HEIGHT) + dp(4f)).apply {
                    if (col > 0) leftMargin = dp(Design.TILE_GAP)
                })
                index++
            }
            container.addView(row, LinearLayout.LayoutParams(-2, -2).apply {
                if (container.childCount > 0) topMargin = dp(Design.ROW_GAP)
            })
        }
        return container
    }

    // ----------------------------------------------------------------- search
    private fun openSearch() {
        showOverlay("search") { dim ->
            val column = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(dp(Design.CONTENT_EDGE), dp(28f), dp(Design.CONTENT_EDGE), dp(32f))
                clipChildren = false
                clipToPadding = false
            }
            dim.addView(column, FrameLayout.LayoutParams(-1, -1))
            column.addView(overlayTitle("Search"))

            val fieldRow = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                clipChildren = false
                clipToPadding = false
            }
            val field = EditText(this).apply {
                hint = "Search apps"
                Design.apply(this, Design.Style.TITLE)
                setHintTextColor(Design.TERTIARY)
                background = Ui.glass(this@MainActivity, Design.CARD_RADIUS, 70)
                setPadding(dp(20f), dp(12f), dp(20f), dp(12f))
                isFocusable = true
                isSingleLine = true
            }
            fieldRow.addView(field, LinearLayout.LayoutParams(0, -2, 1f))
            val voice = circleButton(Icon.MIC, "Voice search") { startVoiceSearch(field) }
            fieldRow.addView(voice, LinearLayout.LayoutParams(dp(48f), dp(48f)).apply {
                leftMargin = dp(14f)
            })
            column.addView(fieldRow, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(20f) })

            val resultsScroll = ScrollView(this).apply {
                isVerticalScrollBarEnabled = false
                clipChildren = false
                clipToPadding = false
            }
            val results = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                clipChildren = false
                clipToPadding = false
            }
            resultsScroll.addView(results)
            column.addView(resultsScroll, LinearLayout.LayoutParams(-1, 0, 1f).apply {
                topMargin = dp(18f)
            })

            fun refresh() {
                val q = field.text.toString().trim().lowercase()
                val matches = if (q.isBlank()) allApps
                    else allApps.filter { it.label.lowercase().contains(q) }
                results.removeAllViews()
                if (matches.isEmpty()) {
                    results.addView(TextView(this).apply {
                        text = "No apps match \"$q\""
                        Design.apply(this, Design.Style.BODY, Design.SECONDARY)
                        gravity = Gravity.CENTER
                        setPadding(0, dp(28f), 0, dp(28f))
                    })
                } else {
                    results.addView(tileGrid(matches, 6, onPick = { app ->
                        closeOverlay(restoreFocus = false)
                        launchApp(app, results)
                    }))
                }
            }
            field.addTextChangedListener(object : android.text.TextWatcher {
                override fun afterTextChanged(s: android.text.Editable?) = refresh()
                override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
                override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
            })

            // On-screen keyboard for the remote
            val keyboard = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER_HORIZONTAL
                clipChildren = false
                clipToPadding = false
            }
            listOf("ABCDEFGHIJ", "KLMNOPQRST", "UVWXYZ").forEach { rowText ->
                val row = LinearLayout(this).apply {
                    orientation = LinearLayout.HORIZONTAL
                    gravity = Gravity.CENTER
                    clipChildren = false
                    clipToPadding = false
                }
                rowText.forEach { ch ->
                    val key = letterButton(ch.toString()) {
                        field.setText(field.text.toString() + ch.lowercase())
                        field.setSelection(field.text.length)
                    }
                    row.addView(key, LinearLayout.LayoutParams(dp(40f), dp(40f)).apply {
                        leftMargin = dp(4f); rightMargin = dp(4f)
                    })
                }
                keyboard.addView(row, LinearLayout.LayoutParams(-2, -2).apply {
                    topMargin = dp(8f)
                })
            }
            val actions = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER
                clipChildren = false
                clipToPadding = false
            }
            actions.addView(pillButton("Space") {
                field.setText(field.text.toString() + " ")
                field.setSelection(field.text.length)
            })
            actions.addView(pillButton("Delete", Icon.BACKSPACE) {
                val t = field.text.toString()
                if (t.isNotEmpty()) {
                    field.setText(t.dropLast(1))
                    field.setSelection(field.text.length)
                }
            }, LinearLayout.LayoutParams(-2, -2).apply { leftMargin = dp(14f) })
            actions.addView(pillButton("Clear") { field.setText("") },
                LinearLayout.LayoutParams(-2, -2).apply { leftMargin = dp(14f) })
            keyboard.addView(actions, LinearLayout.LayoutParams(-2, -2).apply { topMargin = dp(12f) })
            column.addView(keyboard)
            refresh()
            field
        }
    }

    private fun startVoiceSearch(field: EditText) {
        try {
            val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
                putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL,
                    RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
                putExtra(RecognizerIntent.EXTRA_PROMPT, "Search apps")
            }
            @Suppress("DEPRECATION")
            startActivityForResult(intent, REQ_VOICE)
            pendingVoiceField = field
        } catch (e: Exception) {
            toast("Voice search isn't available on this Fire TV")
        }
    }

    private var pendingVoiceField: EditText? = null

    @Deprecated("Deprecated in Java")
    override fun onActivityResult(requestCode: Int, resultCode: Int, data: Intent?) {
        super.onActivityResult(requestCode, resultCode, data)
        if (requestCode == REQ_VOICE && resultCode == RESULT_OK) {
            val text = data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)
                ?.firstOrNull()
            if (!text.isNullOrBlank()) {
                pendingVoiceField?.setText(text)
                pendingVoiceField?.setSelection(text.length)
            }
        }
    }

    // ----------------------------------------------------------- control center
    private fun openControlCenter() {
        if (overlayName == "control") { closeOverlay(); return }
        showOverlay("control") { dim ->
            val panel = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                background = Ui.glassDark(this@MainActivity, Design.PANEL_RADIUS, 150)
                elevation = dpF(24f)
                setPadding(dp(18f), dp(18f), dp(18f), dp(18f))
                clipChildren = false
                clipToPadding = false
            }
            dim.addView(panel, FrameLayout.LayoutParams(dp(Design.CC_PANEL_WIDTH), -1).apply {
                gravity = Gravity.END
                topMargin = dp(20f); bottomMargin = dp(20f); rightMargin = dp(Design.SCREEN_MARGIN)
            })
            panel.translationX = dpF(60f)
            panel.animate().translationX(0f).setDuration(animMs(280))
                .setInterpolator(DecelerateInterpolator()).start()

            val scroll = ScrollView(this).apply {
                isVerticalScrollBarEnabled = false
                clipChildren = false
                clipToPadding = false
            }
            val column = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                clipChildren = false
                clipToPadding = false
            }
            scroll.addView(column)
            panel.addView(scroll, LinearLayout.LayoutParams(-1, -1))

            fun addRow(view: View, top: Float = 10f) {
                column.addView(view, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(top) })
            }

            // Time + profile
            val header = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                clipChildren = false
                clipToPadding = false
            }
            header.addView(TextView(this).apply {
                text = clockText.text
                Design.apply(this, Design.Style.HEADLINE)
                fontFeatureSettings = "tnum"
            })
            header.addView(View(this), LinearLayout.LayoutParams(0, 1, 1f))
            val profile = Profiles.active(prefs)
            val avatar = TextView(this).apply {
                text = profile.name.trim().take(1).uppercase()
                gravity = Gravity.CENTER
                Design.apply(this, Design.Style.AVATAR)
                background = Ui.circle(profile.color)
                isFocusable = true
                isClickable = true
                contentDescription = "Switch profile (${profile.name})"
                setOnClickListener { openProfiles() }
                setOnFocusChangeListener { v, f -> animateFocus(v, f, 1.14f) }
            }
            header.addView(avatar, LinearLayout.LayoutParams(dp(40f), dp(40f)))
            column.addView(header)

            val sleep = pillButton("Sleep", Icon.POWER) { sleepNow() }
            sleep.minimumHeight = dp(56f)
            addRow(sleep, 16f)

            addRow(pillButton("Wi-Fi", Icon.WIFI, wifiStatus().removePrefix("Wi-Fi: ")) {
                openSystemSettings(Settings.ACTION_WIFI_SETTINGS)
            })
            addRow(pillButton("Do Not Disturb", Icon.MOON, if (isDndOn()) "On" else "Off") {
                toggleDnd(); openControlCenterRefresh()
            })
            addRow(pillButton("Audio", Icon.AUDIO, "Bluetooth") {
                openSystemSettings(Settings.ACTION_BLUETOOTH_SETTINGS)
            })
            addRow(pillButton("Sleep Timer", Icon.TIMER, sleepTimerLabel()) {
                cycleSleepTimer(); openControlCenterRefresh()
            })

            // Circular shortcut row
            val circles = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER
                clipChildren = false
                clipToPadding = false
            }
            val circleDefs = listOf(
                Triple(Icon.GAMEPAD, "Game controllers") { openSystemSettings(Settings.ACTION_BLUETOOTH_SETTINGS) },
                Triple(Icon.ACCESSIBILITY, "Accessibility") { openSystemSettings(Settings.ACTION_ACCESSIBILITY_SETTINGS) },
                Triple(Icon.TV, "Sources / inputs") { openSources() },
                Triple(Icon.SWITCHER, "App switcher") { openSwitcher() }
            )
            circleDefs.forEach { (icon, desc, action) ->
                circles.addView(circleButton(icon, desc, action),
                    LinearLayout.LayoutParams(dp(Design.CC_CIRCLE), dp(Design.CC_CIRCLE)).apply {
                        leftMargin = dp(6f); rightMargin = dp(6f)
                    })
            }
            addRow(circles, 14f)

            // Volume slider (Fire TV brightness isn't app-controllable)
            column.addView(TextView(this).apply {
                text = "Volume"
                Design.apply(this, Design.Style.SMALL, Design.SECONDARY)
            }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(16f) })
            val audio = getSystemService(Context.AUDIO_SERVICE) as AudioManager
            val volume = SeekBar(this).apply {
                max = audio.getStreamMaxVolume(AudioManager.STREAM_MUSIC)
                progress = audio.getStreamVolume(AudioManager.STREAM_MUSIC)
                isFocusable = true
                contentDescription = "Media volume"
                setOnSeekBarChangeListener(object : SeekBar.OnSeekBarChangeListener {
                    override fun onProgressChanged(sb: SeekBar?, value: Int, fromUser: Boolean) {
                        if (fromUser) audio.setStreamVolume(
                            AudioManager.STREAM_MUSIC, value, 0)
                    }
                    override fun onStartTrackingTouch(sb: SeekBar?) {}
                    override fun onStopTrackingTouch(sb: SeekBar?) {}
                })
            }
            addRow(volume, 6f)

            addRow(pillButton("Screen Saver", Icon.SPARKLES, "Start") { startScreensaver() }, 14f)
            addRow(pillButton("Settings", Icon.GEAR, "All settings") { openSettings() })
            val search = circleButton(Icon.SEARCH, "Search") { openSearch() }
            val searchRow = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER
                clipChildren = false
                clipToPadding = false
            }
            searchRow.addView(search, LinearLayout.LayoutParams(dp(Design.CC_CIRCLE), dp(Design.CC_CIRCLE)))
            addRow(searchRow, 16f)
            sleep
        }
    }

    private fun openControlCenterRefresh() {
        overlay = null; overlayName = null
        root.removeAllViews()
        // Rebuild cleanly rather than stacking panels
        val idx = featuredIndex
        releaseHeroPlayer()
        buildUi()
        renderHome()
        showFeatured(idx, animate = false)
        openControlCenter()
    }

    private fun wifiStatus(): String {
        return try {
            val cm = getSystemService(Context.CONNECTIVITY_SERVICE) as ConnectivityManager
            val info = cm.activeNetworkInfo
            if (info == null || !info.isConnected) return "Wi-Fi: Not connected"
            val ip = localIp()
            val wm = applicationContext.getSystemService(Context.WIFI_SERVICE) as WifiManager
            @Suppress("DEPRECATION")
            val ssid = wm.connectionInfo?.ssid?.trim('"')
            when {
                !ssid.isNullOrBlank() && ssid != "<unknown ssid>" -> "Wi-Fi: $ssid"
                ip != null -> "Wi-Fi: Connected · $ip"
                else -> "Wi-Fi: Connected"
            }
        } catch (e: Exception) {
            "Wi-Fi"
        }
    }

    private fun localIp(): String? = try {
        NetworkInterface.getNetworkInterfaces().toList()
            .flatMap { it.inetAddresses.toList() }
            .firstOrNull { !it.isLoopbackAddress && it is Inet4Address }
            ?.hostAddress
    } catch (e: Exception) { null }

    private fun isDndOn(): Boolean = try {
        val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
        nm.currentInterruptionFilter != NotificationManager.INTERRUPTION_FILTER_ALL
    } catch (e: Exception) { false }

    private fun toggleDnd() {
        try {
            val nm = getSystemService(Context.NOTIFICATION_SERVICE) as NotificationManager
            if (!nm.isNotificationPolicyAccessGranted) {
                toast("Allow Do Not Disturb access for TV Launcher first")
                openSystemSettings(Settings.ACTION_NOTIFICATION_POLICY_ACCESS_SETTINGS)
                return
            }
            nm.setInterruptionFilter(
                if (isDndOn()) NotificationManager.INTERRUPTION_FILTER_ALL
                else NotificationManager.INTERRUPTION_FILTER_NONE
            )
        } catch (e: Exception) {
            toast("Do Not Disturb isn't available here")
        }
    }

    private fun sleepTimerLabel(): String {
        val at = prefs.sleepAtMillis
        if (at <= System.currentTimeMillis()) return "Off"
        val mins = ((at - System.currentTimeMillis()) / 60_000).toInt() + 1
        return "$mins min"
    }

    private fun cycleSleepTimer() {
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
        if (service != null && service.lockScreen()) {
            closeOverlay()
        } else {
            toast("Enable \"TV Launcher Home Button\" in Accessibility so Sleep can lock the TV")
            openSystemSettings(Settings.ACTION_ACCESSIBILITY_SETTINGS)
        }
    }

    private fun openSystemSettings(action: String) {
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

    // -------------------------------------------------------------- switcher
    private fun openSwitcher() {
        val recents = prefs.recentPackages()
            .mapNotNull { pkg -> allApps.firstOrNull { it.packageName == pkg } }
        showOverlay("switcher") { dim ->
            val column = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(dp(Design.CONTENT_EDGE), dp(28f), dp(Design.CONTENT_EDGE), dp(32f))
                clipChildren = false
                clipToPadding = false
            }
            dim.addView(column, FrameLayout.LayoutParams(-1, -1))
            column.addView(overlayTitle("App Switcher"))
            column.addView(TextView(this).apply {
                text = "Recently opened from TV Launcher · long-press to remove"
                Design.apply(this, Design.Style.SMALL, Design.SECONDARY)
            }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(8f) })
            if (recents.isEmpty()) {
                column.addView(TextView(this).apply {
                    text = "No recent apps yet. Open an app and it will appear here."
                    Design.apply(this, Design.Style.BODY, Design.SECONDARY)
                    gravity = Gravity.CENTER
                    setPadding(0, dp(36f), 0, dp(36f))
                })
                val close = pillButton("Close") { closeOverlay() }
                column.addView(close, LinearLayout.LayoutParams(-2, -2).apply {
                    gravity = Gravity.CENTER_HORIZONTAL
                })
                close
            } else {
                val scroll = ScrollView(this).apply {
                    isVerticalScrollBarEnabled = false
                    clipChildren = false
                    clipToPadding = false
                }
                scroll.addView(tileGrid(recents, 6, onPick = { app ->
                    closeOverlay(restoreFocus = false)
                    launchApp(app, scroll)
                }, onLong = { app ->
                    showMenu(app.label, listOf(
                        Triple("Open", Icon.PLAY as Icon?) {
                            closeOverlay(restoreFocus = false); launchApp(app, scroll)
                        },
                        Triple("Remove from Recents", Icon.CLOSE as Icon?) {
                            val list = prefs.recentPackages() - app.packageName
                            prefs.clearRecents()
                            list.reversed().forEach { prefs.recordLaunch(it) }
                            openSwitcher()
                        },
                        Triple("App Info", Icon.INFO as Icon?) { openAppInfo(app) }
                    ))
                }))
                column.addView(scroll, LinearLayout.LayoutParams(-1, 0, 1f).apply {
                    topMargin = dp(18f)
                })
                val clear = pillButton("Clear Recents") {
                    prefs.clearRecents(); openSwitcher()
                }
                column.addView(clear, LinearLayout.LayoutParams(-2, -2).apply {
                    gravity = Gravity.CENTER_HORIZONTAL; topMargin = dp(14f)
                })
                scroll.findFocus() ?: clear
            }
        }
    }

    // --------------------------------------------------------------- sources
    private fun openSources() {
        showOverlay("sources") { dim ->
            val column = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER_HORIZONTAL
                setPadding(dp(Design.CONTENT_EDGE), dp(28f), dp(Design.CONTENT_EDGE), dp(32f))
                clipChildren = false
                clipToPadding = false
            }
            dim.addView(column, FrameLayout.LayoutParams(-1, -1))
            column.addView(overlayTitle("Sources"))
            column.addView(TextView(this).apply {
                text = "Fire TV sticks have no HDMI inputs — they plug into one. " +
                    "On Fire TV Edition TVs, these open the system input/settings screens."
                Design.apply(this, Design.Style.BODY, Design.SECONDARY)
                gravity = Gravity.CENTER
            }, LinearLayout.LayoutParams((resources.displayMetrics.widthPixels * 0.6f).toInt(), -2)
                .apply { topMargin = dp(10f); gravity = Gravity.CENTER_HORIZONTAL })
            val entries = listOf(
                Triple("TV Inputs", Icon.TV) { tryInputs() },
                Triple("Display & Sounds Settings", Icon.PICTURE) {
                    openSystemSettings("android.settings.DISPLAY_SETTINGS")
                },
                Triple("Fire TV Settings", Icon.GEAR) { openSystemSettings(Settings.ACTION_SETTINGS) },
                Triple("Fire TV Home (Amazon Launcher)", Icon.HOME) { switchToFireTvLauncher() }
            )
            var first: View? = null
            entries.forEach { (label, icon, action) ->
                val pill = pillButton(label, icon, onClick = action)
                if (first == null) first = pill
                column.addView(pill, LinearLayout.LayoutParams(dp(380f), -2).apply {
                    gravity = Gravity.CENTER_HORIZONTAL; topMargin = dp(12f)
                })
            }
            first
        }
    }

    private fun tryInputs() {
        val candidates = listOf(
            Intent("android.media.tv.action.SETUP_INPUTS"),
            Intent(Settings.ACTION_INPUT_METHOD_SETTINGS),
            Intent(Settings.ACTION_SETTINGS)
        )
        for (intent in candidates) {
            try {
                startActivity(intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK))
                return
            } catch (e: Exception) { /* try next */ }
        }
        toast("No input screen on this device")
    }

    fun switchToFireTvLauncher() {
        prefs.redirectEnabled = false
        prefs.redirectGraceUntil = System.currentTimeMillis() + 10_000
        closeOverlay(restoreFocus = false)
        val intent = AppRepository.amazonLauncherIntent(this)
        try {
            if (intent != null) startActivity(intent)
            else toast("Amazon launcher not found")
        } catch (e: Exception) {
            toast("Couldn't open the Fire TV launcher")
        }
    }

    // ---------------------------------------------------------------- folder
    private fun openFolder(name: String) {
        val pkgs = Folders.load(prefs)[name] ?: emptyList()
        val apps = pkgs.mapNotNull { pkg -> allApps.firstOrNull { it.packageName == pkg } }
        showOverlay("folder") { dim ->
            val column = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(dp(Design.CONTENT_EDGE), dp(28f), dp(Design.CONTENT_EDGE), dp(32f))
                clipChildren = false
                clipToPadding = false
            }
            dim.addView(column, FrameLayout.LayoutParams(-1, -1))
            column.addView(overlayTitle(name))
            if (apps.isEmpty()) {
                column.addView(TextView(this).apply {
                    text = "This folder is empty."
                    Design.apply(this, Design.Style.BODY, Design.SECONDARY)
                    gravity = Gravity.CENTER
                    setPadding(0, dp(36f), 0, dp(36f))
                })
                val close = pillButton("Close") { closeOverlay() }
                column.addView(close, LinearLayout.LayoutParams(-2, -2).apply {
                    gravity = Gravity.CENTER_HORIZONTAL
                })
                close
            } else {
                val scroll = ScrollView(this).apply {
                    isVerticalScrollBarEnabled = false
                    clipChildren = false
                    clipToPadding = false
                }
                scroll.addView(tileGrid(apps, 6, onPick = { app ->
                    closeOverlay(restoreFocus = false)
                    launchApp(app, scroll)
                }, onLong = { app ->
                    showMenu(app.label, listOf(
                        Triple("Open", Icon.PLAY as Icon?) {
                            closeOverlay(restoreFocus = false); launchApp(app, scroll)
                        },
                        Triple("Remove from Folder", Icon.CLOSE as Icon?) {
                            Folders.removeFromFolder(prefs, app.packageName)
                            renderHome(); wireHomeFocus()
                            openFolder(name)
                        },
                        Triple("App Info", Icon.INFO as Icon?) { openAppInfo(app) }
                    ))
                }))
                column.addView(scroll, LinearLayout.LayoutParams(-1, 0, 1f).apply {
                    topMargin = dp(18f)
                })
                scroll
            }
        }
    }

    // -------------------------------------------------------------- profiles
    private fun openProfiles() {
        val profiles = Profiles.load(prefs)
        showOverlay("profiles") { dim ->
            val column = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER_HORIZONTAL
                setPadding(dp(Design.CONTENT_EDGE), dp(28f), dp(Design.CONTENT_EDGE), dp(32f))
                clipChildren = false
                clipToPadding = false
            }
            dim.addView(column, FrameLayout.LayoutParams(-1, -1))
            column.addView(overlayTitle("Who's watching?"))
            val row = LinearLayout(this).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER
                clipChildren = false
                clipToPadding = false
            }
            var first: View? = null
            profiles.forEach { profile ->
                val cell = LinearLayout(this).apply {
                    orientation = LinearLayout.VERTICAL
                    gravity = Gravity.CENTER_HORIZONTAL
                    isFocusable = true
                    isClickable = true
                    isLongClickable = true
                    clipChildren = false
                    clipToPadding = false
                    contentDescription = "Profile ${profile.name}"
                }
                cell.addView(TextView(this).apply {
                    text = profile.name.trim().take(1).uppercase()
                    gravity = Gravity.CENTER
                    Design.apply(this, Design.Style.HEADLINE)
                    background = Ui.circle(profile.color)
                }, LinearLayout.LayoutParams(dp(84f), dp(84f)))
                cell.addView(TextView(this).apply {
                    text = profile.name
                    gravity = Gravity.CENTER
                    Design.apply(this, Design.Style.BODY)
                }, LinearLayout.LayoutParams(-2, -2).apply { topMargin = dp(10f) })
                cell.setOnFocusChangeListener { v, f -> animateFocus(v, f, 1.12f) }
                cell.setOnClickListener {
                    prefs.activeProfileId = profile.id
                    toast("Welcome, ${profile.name}")
                    closeOverlay(restoreFocus = false)
                    settingsSignature = ""
                    onResume()
                }
                cell.setOnLongClickListener {
                    if (profiles.size > 1) {
                        showMenu(profile.name, listOf(
                            Triple("Delete Profile", Icon.WARNING as Icon?) {
                                Profiles.remove(prefs, profile.id)
                                openProfiles()
                            }
                        ))
                    }
                    true
                }
                if (first == null) first = cell
                row.addView(cell, LinearLayout.LayoutParams(-2, -2).apply {
                    leftMargin = dp(14f); rightMargin = dp(14f)
                })
            }
            // Add profile
            val addCell = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER_HORIZONTAL
                isFocusable = true
                isClickable = true
                clipChildren = false
                clipToPadding = false
                contentDescription = "Add profile"
            }
            addCell.addView(FrameLayout(this).apply {
                background = Ui.glass(this@MainActivity, Design.PILL_RADIUS, 70)
                addView(IconView(this@MainActivity, Icon.PLUS),
                    FrameLayout.LayoutParams(dp(30f), dp(30f), Gravity.CENTER))
            }, LinearLayout.LayoutParams(dp(84f), dp(84f)))
            addCell.addView(TextView(this).apply {
                text = "Add Profile"
                gravity = Gravity.CENTER
                Design.apply(this, Design.Style.BODY)
            }, LinearLayout.LayoutParams(-2, -2).apply { topMargin = dp(10f) })
            addCell.setOnFocusChangeListener { v, f -> animateFocus(v, f, 1.12f) }
            addCell.setOnClickListener {
                val input = styledInput("Name")
                AlertDialog.Builder(this, android.R.style.Theme_Material_Dialog_Alert)
                    .setTitle("New Profile")
                    .setView(input)
                    .setPositiveButton("Add") { _, _ ->
                        Profiles.add(prefs, input.text.toString())
                        openProfiles()
                    }
                    .setNegativeButton("Cancel", null)
                    .show()
            }
            row.addView(addCell, LinearLayout.LayoutParams(-2, -2).apply {
                leftMargin = dp(14f); rightMargin = dp(14f)
            })
            column.addView(row, LinearLayout.LayoutParams(-2, -2).apply {
                gravity = Gravity.CENTER_HORIZONTAL; topMargin = dp(32f)
            })
            column.addView(TextView(this).apply {
                text = "Each profile keeps its own Dock and hidden apps. Long-press a profile to delete it."
                Design.apply(this, Design.Style.SMALL, Design.TERTIARY)
                gravity = Gravity.CENTER
            }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(30f) })
            first
        }
    }

    // ------------------------------------------------- featured Top Shelf
    private val heroAdvanceRunnable = Runnable { advanceFeatured(1) }
    private val heroVideoStartRunnable = Runnable { startHeroVideo() }
    private val heroVideoTimeoutRunnable = Runnable { onHeroVideoFailed() }

    private fun showFeatured(index: Int, animate: Boolean) {
        if (!::heroTitle.isInitialized) return
        if (featured.isEmpty()) {
            heroTitle.text = "TV Launcher"
            heroMeta.text = "Your apps, beautifully simple"
            heroDescription.text = ""
            crossfadeBackdrop(Palettes.heroBitmap("tv-launcher-default"))
            return
        }
        featuredIndex = ((index % featured.size) + featured.size) % featured.size
        val item = featured[featuredIndex]
        handler.removeCallbacks(heroAdvanceRunnable)
        handler.removeCallbacks(heroVideoStartRunnable)
        handler.removeCallbacks(heroVideoTimeoutRunnable)
        stopHeroVideo()
        heroVideoStarted = false

        heroTitle.text = item.title
        heroMeta.text = item.subtitle
        heroDescription.text = item.description
        playButton.contentDescription = "Play ${item.title} full screen"
        updateHeroDots()
        if (prefs.animations && animate) {
            heroTitle.animate().cancel()
            heroTitle.alpha = 0.25f
            heroTitle.translationY = dpF(12f)
            heroTitle.animate().alpha(1f).translationY(0f)
                .setDuration(360).setInterpolator(DecelerateInterpolator()).start()
        }
        loadPoster(item) { bitmap ->
            if (featured.getOrNull(featuredIndex)?.title == item.title) {
                crossfadeBackdrop(bitmap)
                startKenBurns()
            }
        }
        val canPlay = prefs.heroVideo && activityResumed &&
            (item.videoAsset != null || item.videoUrl != null) &&
            item.title !in heroVideoFailed
        if (canPlay) {
            heroLoading.visibility = View.VISIBLE
            handler.postDelayed(heroVideoStartRunnable, HERO_VIDEO_DELAY_MS)
            handler.postDelayed(heroVideoTimeoutRunnable, HERO_VIDEO_TIMEOUT_MS)
        } else {
            heroLoading.visibility = View.GONE
            schedulePosterAdvance()
        }
    }

    private fun advanceFeatured(delta: Int) {
        if (featured.size < 2) return
        showFeatured(featuredIndex + delta, animate = true)
    }

    private fun schedulePosterAdvance() {
        handler.removeCallbacks(heroAdvanceRunnable)
        if (prefs.heroAutoAdvance && featured.size > 1 && activityResumed) {
            handler.postDelayed(heroAdvanceRunnable, POSTER_ADVANCE_MS)
        }
    }

    private fun loadPoster(item: FeaturedItem, onReady: (Bitmap) -> Unit) {
        heroBitmapCache[item.title]?.let { onReady(it); return }
        Thread {
            var bitmap: Bitmap? = null
            if (item.posterAsset != null) {
                bitmap = FeaturedCatalogue.posterFromAsset(this, item.posterAsset)
            }
            if (bitmap == null && item.posterUrl != null) {
                bitmap = FeaturedCatalogue.posterFromUrl(item.posterUrl)
            }
            val result = bitmap ?: Palettes.heroBitmap(item.title)
            heroBitmapCache[item.title] = result
            handler.post { onReady(result) }
        }.start()
    }

    private fun crossfadeBackdrop(bitmap: Bitmap) {
        currentBackdrop = bitmap
        // Pre-blurred copy for the grid state (computed once, off the UI thread)
        Thread {
            val blurred = Ui.blurredBackdrop(bitmap)
            handler.post {
                if (currentBackdrop === bitmap && ::blurOverlay.isInitialized) {
                    blurOverlay.setImageBitmap(blurred)
                }
            }
        }.start()
        val incoming = if (showingA) backdropB else backdropA
        val outgoing = if (showingA) backdropA else backdropB
        incoming.setImageBitmap(bitmap)
        incoming.alpha = 0f
        incoming.scaleX = 1.04f
        incoming.scaleY = 1.04f
        val duration = animMs(650)
        incoming.animate().alpha(1f).setDuration(duration)
            .setInterpolator(DecelerateInterpolator()).start()
        outgoing.animate().alpha(0f).setDuration(duration).start()
        showingA = !showingA
    }

    private fun startKenBurns() {
        if (!prefs.animations) return
        val current = if (showingA) backdropA else backdropB
        current.animate().cancel()
        current.scaleX = 1.04f
        current.scaleY = 1.04f
        current.animate().scaleX(1.12f).scaleY(1.12f)
            .setDuration(16_000).setInterpolator(DecelerateInterpolator()).start()
    }

    private fun updateHeroDots() {
        if (!::heroDots.isInitialized) return
        heroDots.removeAllViews()
        if (featured.size < 2) return
        featured.indices.forEach { i ->
            val dot = View(this).apply {
                background = Ui.rounded(
                    if (i == featuredIndex) Color.WHITE else Color.argb(110, 255, 255, 255),
                    dpF(4f)
                )
            }
            heroDots.addView(dot,
                LinearLayout.LayoutParams(if (i == featuredIndex) dp(20f) else dp(6f), dp(6f))
                    .apply { if (i > 0) leftMargin = dp(6f) })
        }
    }

    // ------------------------------------------------------------ hero video
    private fun startHeroVideo() {
        val item = featured.getOrNull(featuredIndex) ?: return
        if (!prefs.heroVideo || !activityResumed) return
        releaseHeroPlayer()
        val mp = MediaPlayer()
        heroPlayer = mp
        try {
            mp.setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MOVIE)
                    .build()
            )
            if (heroTextureReady) mp.setSurface(heroSurface)
            when {
                item.videoAsset != null -> {
                    val afd = assets.openFd(item.videoAsset)
                    mp.setDataSource(afd.fileDescriptor, afd.startOffset, afd.length)
                    afd.close()
                }
                item.videoUrl != null -> mp.setDataSource(item.videoUrl)
                else -> { onHeroVideoFailed(); return }
            }
            mp.isLooping = !prefs.heroAutoAdvance
            mp.setOnPreparedListener { player ->
                applyHeroVideoTransform()
                val volume = if (prefs.heroSound) 1f else 0f
                player.setVolume(volume, volume)
                if (item.videoAsset == null && item.startSeconds > 0) {
                    player.seekTo(item.startSeconds * 1000)
                }
                player.start()
                heroVideoStarted = true
                heroWasPlaying = true
            }
            mp.setOnInfoListener { _, what, _ ->
                if (what == MediaPlayer.MEDIA_INFO_VIDEO_RENDERING_START) {
                    handler.removeCallbacks(heroVideoTimeoutRunnable)
                    heroLoading.visibility = View.GONE
                    heroTexture.animate().alpha(1f).setDuration(animMs(700))
                        .setInterpolator(DecelerateInterpolator()).start()
                }
                false
            }
            mp.setOnCompletionListener {
                heroWasPlaying = false
                if (prefs.heroAutoAdvance) advanceFeatured(1)
            }
            mp.setOnErrorListener { _, _, _ -> onHeroVideoFailed(); true }
            mp.prepareAsync()
        } catch (e: Exception) {
            onHeroVideoFailed()
        }
    }

    private fun onHeroVideoFailed() {
        featured.getOrNull(featuredIndex)?.let { heroVideoFailed.add(it.title) }
        handler.removeCallbacks(heroVideoTimeoutRunnable)
        if (::heroLoading.isInitialized) heroLoading.visibility = View.GONE
        stopHeroVideo()
        startKenBurns()
        schedulePosterAdvance()
    }

    private fun stopHeroVideo() {
        if (::heroTexture.isInitialized) {
            heroTexture.animate().cancel()
            heroTexture.alpha = 0f
        }
        releaseHeroPlayer()
        heroWasPlaying = false
    }

    private fun releaseHeroPlayer() {
        try { heroPlayer?.stop() } catch (e: Exception) {}
        try { heroPlayer?.release() } catch (e: Exception) {}
        heroPlayer = null
    }

    private fun pauseHero() {
        handler.removeCallbacks(heroAdvanceRunnable)
        handler.removeCallbacks(heroVideoStartRunnable)
        handler.removeCallbacks(heroVideoTimeoutRunnable)
        try {
            if (heroPlayer?.isPlaying == true) {
                heroPlayer?.pause()
                heroWasPlaying = true
            }
        } catch (e: Exception) {}
    }

    private fun resumeHero() {
        if (featured.isEmpty()) return
        try {
            if (heroVideoStarted && heroPlayer != null) {
                if (heroWasPlaying && heroPlayer?.isPlaying == false) heroPlayer?.start()
            } else if (!heroVideoStarted) {
                showFeatured(featuredIndex, animate = false)
            }
        } catch (e: Exception) {
            showFeatured(featuredIndex, animate = false)
        }
    }

    private fun applyHeroVideoTransform() {
        val mp = heroPlayer ?: return
        val videoW = mp.videoWidth
        val videoH = mp.videoHeight
        val viewW = heroTexture.width
        val viewH = heroTexture.height
        if (videoW == 0 || videoH == 0 || viewW == 0 || viewH == 0) return
        val scale = maxOf(viewW.toFloat() / videoW, viewH.toFloat() / videoH)
        val scaledW = videoW * scale
        val scaledH = videoH * scale
        val matrix = Matrix()
        matrix.setScale(scaledW / viewW, scaledH / viewH)
        matrix.postTranslate((viewW - scaledW) / 2f, (viewH - scaledH) / 2f)
        heroTexture.setTransform(matrix)
    }

    private fun openPlayer() {
        val item = featured.getOrNull(featuredIndex) ?: return
        pauseHero()
        startActivity(Intent(this, PlayerActivity::class.java).apply {
            putExtra(PlayerActivity.EXTRA_TITLE, item.title)
            putExtra(PlayerActivity.EXTRA_VIDEO_URL, item.videoUrl)
            putExtra(PlayerActivity.EXTRA_VIDEO_ASSET, item.videoAsset)
        })
        if (prefs.animations) overridePendingTransition(R.anim.app_open_enter, R.anim.app_open_exit)
    }

    private fun startScreensaver() {
        closeOverlay(restoreFocus = false)
        pauseHero()
        try {
            startActivity(Intent(this, ScreensaverActivity::class.java))
        } catch (e: Exception) {
            toast("Couldn't start screen saver")
        }
    }

    // ------------------------------------------------------------------ keys
    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.action == KeyEvent.ACTION_DOWN) {
            lastInteractionAt = System.currentTimeMillis()
        }
        return super.dispatchKeyEvent(event)
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent): Boolean {
        if (overlay != null) {
            return when (keyCode) {
                KeyEvent.KEYCODE_BACK -> { closeOverlay(); true }
                KeyEvent.KEYCODE_MENU -> {
                    if (overlayName == "control") closeOverlay() else openControlCenter()
                    true
                }
                else -> super.onKeyDown(keyCode, event)
            }
        }
        // Left/Right on Play switches the featured Top Shelf item
        if (currentFocus?.id == ID_PLAY) {
            when (keyCode) {
                KeyEvent.KEYCODE_DPAD_LEFT -> { advanceFeatured(-1); return true }
                KeyEvent.KEYCODE_DPAD_RIGHT -> { advanceFeatured(1); return true }
            }
        }
        return when (keyCode) {
            KeyEvent.KEYCODE_BACK -> true // stay on home
            KeyEvent.KEYCODE_MENU -> {
                val now = System.currentTimeMillis()
                if (now - lastMenuAt < 450) openSwitcher() else openControlCenter()
                lastMenuAt = now
                true
            }
            KeyEvent.KEYCODE_SEARCH -> { openSearch(); true }
            KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE, KeyEvent.KEYCODE_MEDIA_PLAY,
            KeyEvent.KEYCODE_MEDIA_PAUSE -> {
                when (prefs.playPauseAction) {
                    1 -> openControlCenter()
                    2 -> openSearch()
                    3 -> openSwitcher()
                    else -> return super.onKeyDown(keyCode, event)
                }
                true
            }
            else -> super.onKeyDown(keyCode, event)
        }
    }

    // ------------------------------------------------------- clock + idle
    private val clockRunnable = object : Runnable {
        override fun run() {
            updateClock()
            val timeout = prefs.screensaverTimeoutMin
            if (timeout > 0 && activityResumed && overlay == null &&
                System.currentTimeMillis() - lastInteractionAt > timeout * 60_000L
            ) {
                lastInteractionAt = System.currentTimeMillis()
                startScreensaver()
            }
            handler.postDelayed(this, 15_000)
        }
    }

    private fun updateClock() {
        if (!::clockText.isInitialized) return
        val pattern = if (prefs.clock24h) "HH:mm" else "h:mm a"
        clockText.text = SimpleDateFormat(pattern, Locale.getDefault()).format(Date())
    }

    // -------------------------------------------------------------- helpers
    private fun animateFocus(view: View, focused: Boolean, focusedScale: Float) {
        val target = if (focused) focusedScale else 1.0f
        view.animate().scaleX(target).scaleY(target)
            .setDuration(animMs(190))
            .setInterpolator(DecelerateInterpolator())
            .start()
        view.elevation = if (focused) dpF(20f) else dpF(4f)
    }

    companion object {
        const val EXTRA_FROM_HOME_REDIRECT = "from_home_redirect"
        const val EXTRA_OPEN_SWITCHER = "open_switcher"
        private const val REQ_VOICE = 7001
        private const val ID_SEARCH = 3000
        private const val ID_SETUP = 3001
        private const val ID_CLOCK_PILL = 3002
        private const val ID_PLAY = 3003
        private const val ID_DOCK_BASE = 3100
        private const val ID_GRID_BASE = 3200
        private const val TAG_RING = "focus_ring"
        private const val TAG_LABEL = "tile_label"
        private const val TAG_SETTINGS = "dock_settings"
        private const val TAG_PLAY_ICON = "play_icon"
        private const val TAG_PLAY_LABEL = "play_label"
        private const val TAG_PILL_ICON = "pill_icon"
        private const val TAG_PILL_LABEL = "pill_label"
        private const val TAG_PILL_SUB = "pill_sub"
        private const val HERO_VIDEO_DELAY_MS = 1_700L
        private const val HERO_VIDEO_TIMEOUT_MS = 14_000L
        private const val POSTER_ADVANCE_MS = 9_000L
    }
}
