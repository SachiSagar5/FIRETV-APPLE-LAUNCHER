package com.sachi.tvlauncher

import android.app.Activity
import android.graphics.Color
import android.media.MediaPlayer
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.service.dreams.DreamService
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.widget.FrameLayout
import android.widget.ImageView
import android.widget.TextView
import android.graphics.SurfaceTexture
import android.view.Surface
import android.view.TextureView
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

/** Shared aerial/clock screensaver view used by activity + DreamService. */
class ScreensaverView(context: android.content.Context) : FrameLayout(context) {

    private val prefs = Prefs(context)
    private val handler = Handler(Looper.getMainLooper())
    private val featured = FeaturedCatalogue.load(context)
    private var index = 0
    private var player: MediaPlayer? = null
    private var texture: TextureView? = null
    private val clock = Design.text(context, Design.Style.CLOCK_BIG).apply {
        fontFeatureSettings = "tnum"
        setShadowLayer(18f, 0f, 3f, Color.argb(180, 0, 0, 0))
        gravity = Gravity.CENTER
    }
    private val title = Design.text(context, Design.Style.BODY, Design.SECONDARY).apply {
        setShadowLayer(10f, 0f, 2f, Color.argb(180, 0, 0, 0))
        gravity = Gravity.CENTER
    }
    private val advance = Runnable { next() }
    private val clockTick = object : Runnable {
        override fun run() {
            val pattern = if (prefs.clock24h) "HH:mm" else "h:mm a"
            clock.text = SimpleDateFormat(pattern, Locale.getDefault()).format(Date())
            handler.postDelayed(this, 10_000)
        }
    }

    init {
        setBackgroundColor(Color.BLACK)
        val poster = ImageView(context).apply {
            scaleType = ImageView.ScaleType.CENTER_CROP
        }
        addView(poster, LayoutParams(-1, -1))
        poster.tag = "poster"
        val column = android.widget.LinearLayout(context).apply {
            orientation = android.widget.LinearLayout.VERTICAL
            gravity = Gravity.CENTER
        }
        column.addView(clock)
        column.addView(title)
        addView(column, LayoutParams(-1, -1))
    }

    fun start() {
        handler.post(clockTick)
        next()
    }

    fun stop() {
        handler.removeCallbacksAndMessages(null)
        releasePlayer()
    }

    private fun next() {
        handler.removeCallbacks(advance)
        if (featured.isEmpty()) {
            title.text = ""
            return
        }
        val item = featured[index % featured.size]
        index++
        title.text = item.title
        val poster = findViewWithTag<ImageView>("poster")
        Thread {
            val bmp = item.posterAsset?.let { FeaturedCatalogue.posterFromAsset(context, it) }
                ?: item.posterUrl?.let { FeaturedCatalogue.posterFromUrl(it) }
            if (bmp != null) handler.post { poster?.setImageBitmap(bmp) }
        }.start()

        // Aerial style plays the bundled clip; clock style is poster-only.
        releasePlayer()
        if (prefs.screensaverStyle == 0 && item.videoAsset != null) {
            val tv = TextureView(context)
            texture = tv
            addView(tv, 1, LayoutParams(-1, -1))
            tv.surfaceTextureListener = object : TextureView.SurfaceTextureListener {
                override fun onSurfaceTextureAvailable(st: SurfaceTexture, w: Int, h: Int) {
                    try {
                        val mp = MediaPlayer()
                        player = mp
                        mp.setSurface(Surface(st))
                        val afd = context.assets.openFd(item.videoAsset)
                        mp.setDataSource(afd.fileDescriptor, afd.startOffset, afd.length)
                        afd.close()
                        mp.setVolume(0f, 0f)
                        mp.setOnPreparedListener { it.start() }
                        mp.setOnCompletionListener { next() }
                        mp.setOnErrorListener { _, _, _ -> scheduleNext(); true }
                        mp.prepareAsync()
                    } catch (e: Exception) {
                        scheduleNext()
                    }
                }
                override fun onSurfaceTextureSizeChanged(st: SurfaceTexture, w: Int, h: Int) {}
                override fun onSurfaceTextureDestroyed(st: SurfaceTexture): Boolean = true
                override fun onSurfaceTextureUpdated(st: SurfaceTexture) {}
            }
        } else {
            scheduleNext()
        }
    }

    private fun releasePlayer() {
        try { player?.stop() } catch (e: Exception) {}
        try { player?.release() } catch (e: Exception) {}
        player = null
        texture?.let { removeView(it) }
        texture = null
    }

    private fun scheduleNext() {
        handler.removeCallbacks(advance)
        handler.postDelayed(advance, 12_000)
    }
}

class ScreensaverActivity : Activity() {
    private lateinit var saver: ScreensaverView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        saver = ScreensaverView(this)
        setContentView(saver)
        saver.start()
    }

    override fun onDestroy() {
        saver.stop()
        super.onDestroy()
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (event.action == KeyEvent.ACTION_DOWN) {
            finish()
            return true
        }
        return super.dispatchKeyEvent(event)
    }
}

/** Android DreamService so it can be picked as the system screen saver. */
class LauncherDreamService : DreamService() {
    private var saver: ScreensaverView? = null

    override fun onAttachedToWindow() {
        super.onAttachedToWindow()
        isInteractive = false
        isFullscreen = true
        val view = ScreensaverView(this)
        saver = view
        setContentView(view)
    }

    override fun onDreamingStarted() {
        super.onDreamingStarted()
        saver?.start()
    }

    override fun onDreamingStopped() {
        saver?.stop()
        super.onDreamingStopped()
    }

    override fun onDetachedFromWindow() {
        saver?.stop()
        saver = null
        super.onDetachedFromWindow()
    }
}
