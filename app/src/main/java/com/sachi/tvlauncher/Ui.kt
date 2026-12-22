package com.sachi.tvlauncher

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.drawable.GradientDrawable
import android.media.AudioManager
import android.media.ToneGenerator
import android.view.View
import android.view.ViewOutlineProvider
import android.graphics.Outline

/** Shared drawing helpers: glass pills, rounded tiles, focus sounds, blur. */
object Ui {

    fun dp(context: Context, value: Float): Int =
        (value * context.resources.displayMetrics.density).toInt()

    fun dpF(context: Context, value: Float): Float =
        value * context.resources.displayMetrics.density

    fun rounded(color: Int, radiusPx: Float): GradientDrawable = GradientDrawable().apply {
        shape = GradientDrawable.RECTANGLE
        cornerRadius = radiusPx
        setColor(color)
    }

    fun roundedStroke(fill: Int, stroke: Int, strokePx: Int, radiusPx: Float): GradientDrawable =
        GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = radiusPx
            setColor(fill)
            setStroke(strokePx, stroke)
        }

    /** Frosted "liquid glass" panel: translucent fill + hairline light border. */
    fun glass(context: Context, radiusDp: Float = Design.PANEL_RADIUS, alpha: Int = 72): GradientDrawable =
        roundedStroke(
            Color.argb(alpha, 235, 240, 250),
            Color.argb(90, 255, 255, 255),
            dp(context, 1f).coerceAtLeast(1),
            dpF(context, radiusDp)
        )

    fun glassDark(context: Context, radiusDp: Float = Design.PANEL_RADIUS, alpha: Int = 110): GradientDrawable =
        roundedStroke(
            Color.argb(alpha, 24, 26, 34),
            Color.argb(70, 255, 255, 255),
            dp(context, 1f).coerceAtLeast(1),
            dpF(context, radiusDp)
        )

    fun circle(color: Int): GradientDrawable = GradientDrawable().apply {
        shape = GradientDrawable.OVAL
        setColor(color)
    }

    fun circleStroke(fill: Int, stroke: Int, strokePx: Int): GradientDrawable =
        GradientDrawable().apply {
            shape = GradientDrawable.OVAL
            setColor(fill)
            setStroke(strokePx, stroke)
        }

    fun gradient(colors: IntArray, radiusPx: Float): GradientDrawable =
        GradientDrawable(GradientDrawable.Orientation.TL_BR, colors).apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = radiusPx
        }

    fun ring(color: Int, radiusPx: Float, strokePx: Int): GradientDrawable =
        GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = radiusPx
            setColor(Color.TRANSPARENT)
            setStroke(strokePx, color)
        }

    fun roundedOutline(radiusPx: Float): ViewOutlineProvider = object : ViewOutlineProvider() {
        override fun getOutline(view: View, outline: Outline) {
            outline.setRoundRect(0, 0, view.width, view.height, radiusPx)
        }
    }

    /**
     * Cheap backdrop blur: downscale hard, draw back up with filtering, darken.
     * Precomputed once per backdrop change — never per frame.
     */
    fun blurredBackdrop(source: Bitmap, darkenAlpha: Int = 90): Bitmap {
        val smallW = 72
        val smallH = (72f * source.height / source.width.coerceAtLeast(1)).toInt().coerceIn(24, 72)
        val small = Bitmap.createScaledBitmap(source, smallW, smallH, true)
        val out = Bitmap.createBitmap(640, 360, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(out)
        val paint = Paint(Paint.FILTER_BITMAP_FLAG or Paint.ANTI_ALIAS_FLAG)
        canvas.drawBitmap(small, null, android.graphics.Rect(0, 0, 640, 360), paint)
        // second pass at low res softens blockiness
        val small2 = Bitmap.createScaledBitmap(out, 160, 90, true)
        canvas.drawBitmap(small2, null, android.graphics.Rect(0, 0, 640, 360), paint)
        canvas.drawColor(Color.argb(darkenAlpha, 8, 10, 18))
        if (small != source) small.recycle()
        small2.recycle()
        return out
    }

    // ------------------------------------------------------------ focus sounds
    private var tone: ToneGenerator? = null

    /** Subtle generated click (no bundled sound assets). */
    fun click(enabled: Boolean) {
        if (!enabled) return
        try {
            if (tone == null) tone = ToneGenerator(AudioManager.STREAM_SYSTEM, 28)
            tone?.startTone(ToneGenerator.TONE_PROP_BEEP, 28)
        } catch (e: Exception) {
            // audio busy / unavailable — silent is fine
        }
    }

    fun select(enabled: Boolean) {
        if (!enabled) return
        try {
            if (tone == null) tone = ToneGenerator(AudioManager.STREAM_SYSTEM, 32)
            tone?.startTone(ToneGenerator.TONE_PROP_ACK, 45)
        } catch (e: Exception) {
        }
    }
}
