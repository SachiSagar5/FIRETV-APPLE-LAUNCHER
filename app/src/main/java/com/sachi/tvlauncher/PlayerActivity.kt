package com.sachi.tvlauncher

import android.app.Activity
import android.graphics.Color
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.os.Bundle
import android.os.Handler
import android.os.Looper
import android.view.Gravity
import android.view.KeyEvent
import android.view.SurfaceHolder
import android.view.SurfaceView
import android.view.View
import android.widget.FrameLayout
import android.widget.TextView

/**
 * Full-screen player with sound, opened by pressing OK on the hero.
 * Streams the full film from videoUrl when available (from the start),
 * otherwise plays the bundled preview clip. If streaming fails it falls
 * back to the bundled clip. OK/Play-Pause toggles pause, Back exits.
 */
class PlayerActivity : Activity() {

    private lateinit var surfaceView: SurfaceView
    private lateinit var hint: TextView
    private lateinit var hintIcon: IconView
    private val handler = Handler(Looper.getMainLooper())
    private var player: MediaPlayer? = null
    private var prepared = false
    private var surfaceReady = false
    private var videoUrl: String? = null
    private var videoAsset: String? = null
    private var triedAssetFallback = false
    private var started = false

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val title = intent.getStringExtra(EXTRA_TITLE) ?: "Featured"
        videoUrl = intent.getStringExtra(EXTRA_VIDEO_URL)
        videoAsset = intent.getStringExtra(EXTRA_VIDEO_ASSET)

        val root = FrameLayout(this).apply { setBackgroundColor(Color.BLACK) }
        surfaceView = SurfaceView(this)
        root.addView(
            surfaceView,
            FrameLayout.LayoutParams(-1, -1).apply { gravity = Gravity.CENTER }
        )

        val titleView = Design.text(this, Design.Style.HEADLINE).apply {
            text = title
            setShadowLayer(10f, 0f, 2f, Color.argb(180, 0, 0, 0))
            setPadding(dp(40), dp(24), dp(40), 0)
        }
        root.addView(titleView, FrameLayout.LayoutParams(-1, -2).apply { gravity = Gravity.TOP })

        val hintPill = android.widget.LinearLayout(this).apply {
            orientation = android.widget.LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            background = Ui.glassDark(this@PlayerActivity, Design.PILL_RADIUS, 130)
            setPadding(dp(16), dp(9), dp(18), dp(9))
        }
        hintIcon = IconView(this, Icon.PAUSE)
        hintPill.addView(hintIcon,
            android.widget.LinearLayout.LayoutParams(dp(16), dp(16)))
        hint = Design.text(this, Design.Style.SMALL).apply {
            text = "Loading…"
            gravity = Gravity.CENTER
        }
        hintPill.addView(hint, android.widget.LinearLayout.LayoutParams(-2, -2).apply {
            leftMargin = dp(9)
        })
        root.addView(hintPill, FrameLayout.LayoutParams(-2, -2).apply {
            gravity = Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
            bottomMargin = dp(28)
        })
        hintPill.tag = "hint_pill"
        setContentView(root)

        surfaceView.holder.addCallback(object : SurfaceHolder.Callback {
            override fun surfaceCreated(holder: SurfaceHolder) {
                surfaceReady = true
                if (!started) startPlayback()
            }

            override fun surfaceChanged(holder: SurfaceHolder, format: Int, w: Int, h: Int) {}
            override fun surfaceDestroyed(holder: SurfaceHolder) {
                surfaceReady = false
            }
        })
    }

    private fun startPlayback() {
        started = true
        when {
            videoUrl != null -> {
                hint.text = "Streaming…"
                play(url = videoUrl, asset = null)
            }
            videoAsset != null -> play(url = null, asset = videoAsset)
            else -> hint.text = "No video for this title. Press Back."
        }
    }

    private fun play(url: String?, asset: String?) {
        releasePlayer()
        prepared = false
        val mp = MediaPlayer()
        player = mp
        try {
            mp.setAudioAttributes(
                AudioAttributes.Builder()
                    .setUsage(AudioAttributes.USAGE_MEDIA)
                    .setContentType(AudioAttributes.CONTENT_TYPE_MOVIE)
                    .build()
            )
            mp.setSurface(surfaceView.holder.surface)
            if (url != null) {
                mp.setDataSource(url)
            } else if (asset != null) {
                val afd = assets.openFd(asset)
                mp.setDataSource(afd.fileDescriptor, afd.startOffset, afd.length)
                afd.close()
            }
            mp.setOnPreparedListener {
                prepared = true
                it.setVolume(1f, 1f)
                showHint("OK  Pause / Play    •    Back  Return to launcher")
                it.start()
            }
            mp.setOnErrorListener { _, _, _ ->
                if (url != null && videoAsset != null && !triedAssetFallback) {
                    triedAssetFallback = true
                    showHint("Streaming unavailable — playing bundled preview")
                    play(url = null, asset = videoAsset)
                } else {
                    hint.text = "Couldn't play this video. Press Back."
                    (hint.parent as? View)?.alpha = 1f
                }
                true
            }
            mp.setOnCompletionListener { finish() }
            mp.prepareAsync()
        } catch (e: Exception) {
            hint.text = "Couldn't play this video. Press Back."
        }
    }

    private fun releasePlayer() {
        try {
            player?.stop()
        } catch (e: Exception) {
            // not started
        }
        try {
            player?.release()
        } catch (e: Exception) {
            // already released
        }
        player = null
    }

    private fun showHint(text: String) {
        hint.text = text
        hintIcon.icon = if (text.startsWith("Paused")) Icon.PLAY else Icon.PAUSE
        val pill = (hint.parent as? View)
        pill?.animate()?.cancel()
        pill?.alpha = 1f
        pill?.visibility = View.VISIBLE
        handler.removeCallbacks(hideHint)
        handler.postDelayed(hideHint, 4_000)
    }

    private val hideHint = Runnable {
        (hint.parent as? View)?.animate()?.alpha(0f)?.setDuration(600)?.start()
    }

    override fun onPause() {
        super.onPause()
        try {
            if (prepared && player?.isPlaying == true) player?.pause()
        } catch (e: Exception) {
            // player in bad state; ignore
        }
    }

    override fun onResume() {
        super.onResume()
        try {
            if (prepared && player?.isPlaying == false) player?.start()
        } catch (e: Exception) {
            // ignore
        }
    }

    override fun onDestroy() {
        handler.removeCallbacksAndMessages(null)
        releasePlayer()
        super.onDestroy()
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent): Boolean {
        return when (keyCode) {
            KeyEvent.KEYCODE_BACK -> {
                finish()
                true
            }
            KeyEvent.KEYCODE_DPAD_CENTER, KeyEvent.KEYCODE_ENTER,
            KeyEvent.KEYCODE_MEDIA_PLAY_PAUSE -> {
                if (prepared) {
                    try {
                        if (player?.isPlaying == true) {
                            player?.pause()
                            showHint("Paused  •  OK to play  •  Back to return")
                        } else {
                            player?.start()
                            showHint("OK  Pause / Play    •    Back  Return to launcher")
                        }
                    } catch (e: Exception) {
                        // ignore
                    }
                }
                true
            }
            KeyEvent.KEYCODE_MEDIA_PLAY -> {
                try {
                    if (prepared && player?.isPlaying == false) player?.start()
                } catch (e: Exception) {
                    // ignore
                }
                true
            }
            KeyEvent.KEYCODE_MEDIA_PAUSE -> {
                try {
                    if (prepared && player?.isPlaying == true) player?.pause()
                } catch (e: Exception) {
                    // ignore
                }
                true
            }
            else -> super.onKeyDown(keyCode, event)
        }
    }

    private fun dp(value: Int): Int = (value * resources.displayMetrics.density).toInt()

    companion object {
        const val EXTRA_TITLE = "title"
        const val EXTRA_VIDEO_URL = "video_url"
        const val EXTRA_VIDEO_ASSET = "video_asset"
    }
}
