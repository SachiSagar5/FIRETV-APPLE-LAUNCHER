package com.sachi.tvlauncher

import android.content.Context
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.graphics.Path
import android.graphics.RectF
import android.graphics.Typeface
import android.view.View
import android.widget.TextView
import kotlin.math.cos
import kotlin.math.min
import kotlin.math.sin

/**
 * Single design system for the whole launcher (v2.1 polish pass).
 *
 * Fire TV renders on a 960x540dp canvas (1080p @ xhdpi, 720p @ tvdpi),
 * so every measurement below is in dp/sp on that canvas: the 1920x1080
 * reference proportions divided by two. All screens must take type,
 * spacing, radii and icon sizes from here — no hard-coded sizes in
 * screen code — so fonts, card padding/alignment and icons match
 * everywhere.
 */
object Design {
    // ------------------------------------------------------------- spacing
    /** Outer screen margin (dock/panel edge to screen edge). */
    const val SCREEN_MARGIN = 20f
    /** Dock inner padding; SCREEN_MARGIN + DOCK_PADDING = content edge. */
    const val DOCK_PADDING = 20f
    /** Left edge shared by title, dock tiles and grid tiles. */
    const val CONTENT_EDGE = SCREEN_MARGIN + DOCK_PADDING // 40
    const val TILE_GAP = 24f
    const val ROW_GAP = 20f
    const val LABEL_HEIGHT = 16f
    const val TOP_BAR_TOP = 20f

    // --------------------------------------------------------------- radii
    const val TILE_RADIUS = 9f
    const val DOCK_RADIUS = 18f
    const val PANEL_RADIUS = 18f
    const val MENU_RADIUS = 12f
    const val CARD_RADIUS = 12f
    const val PILL_RADIUS = 999f

    // ---------------------------------------------------------- components
    const val SEARCH_CIRCLE = 34f
    const val CLOCK_AVATAR = 28f
    const val CC_PANEL_WIDTH = 292f
    const val CC_PILL_HEIGHT = 42f
    const val CC_CIRCLE = 52f
    const val SETTINGS_ROW_HEIGHT = 40f
    const val SETTINGS_ROW_GAP = 8f
    const val ICON_IN_PILL = 20f
    const val ICON_IN_CIRCLE = 24f

    // -------------------------------------------------------------- colour
    val PRIMARY: Int = Color.WHITE
    val SECONDARY: Int = Color.argb(184, 255, 255, 255) // 72%
    val TERTIARY: Int = Color.argb(140, 255, 255, 255)  // 55%
    val ON_LIGHT: Int = Color.parseColor("#111116")
    val ON_LIGHT_SECONDARY: Int = Color.argb(160, 17, 17, 22)

    // ---------------------------------------------------------------- type
    enum class Style(val sizeSp: Float, val family: String, val weight: Int, val spacing: Float) {
        DISPLAY(28f, "sans-serif", Typeface.BOLD, -0.01f),
        HEADLINE(22f, "sans-serif", Typeface.BOLD, -0.01f),
        OVERLAY_TITLE(24f, "sans-serif", Typeface.BOLD, -0.01f),
        TITLE(17f, "sans-serif-medium", Typeface.NORMAL, 0f),
        BODY(14f, "sans-serif-medium", Typeface.NORMAL, 0f),
        BODY_REGULAR(14f, "sans-serif", Typeface.NORMAL, 0f),
        SMALL(13f, "sans-serif-medium", Typeface.NORMAL, 0f),
        CAPTION(12f, "sans-serif-medium", Typeface.NORMAL, 0f),
        TILE_LABEL(13f, "sans-serif-medium", Typeface.NORMAL, 0f),
        SETTINGS_ROW(15f, "sans-serif-medium", Typeface.NORMAL, 0f),
        SETTINGS_VALUE(13f, "sans-serif", Typeface.NORMAL, 0f),
        CC_LABEL(14f, "sans-serif-medium", Typeface.NORMAL, 0f),
        CC_SUB(11.5f, "sans-serif", Typeface.NORMAL, 0f),
        CLOCK(15f, "sans-serif-medium", Typeface.NORMAL, 0f),
        EYEBROW(11f, "sans-serif-medium", Typeface.NORMAL, 0.14f),
        CLOCK_BIG(44f, "sans-serif-light", Typeface.NORMAL, -0.01f),
        AVATAR(15f, "sans-serif", Typeface.BOLD, 0f)
    }

    fun apply(textView: TextView, style: Style, color: Int = PRIMARY) {
        textView.textSize = style.sizeSp
        textView.typeface = Typeface.create(style.family, style.weight)
        textView.letterSpacing = style.spacing
        textView.setTextColor(color)
        textView.includeFontPadding = false
    }

    fun text(context: Context, style: Style, color: Int = PRIMARY): TextView =
        TextView(context).also { apply(it, style, color) }

    /** Tile width so [cols] tiles + gaps span content edge to content edge. */
    fun tileWidthPx(context: Context, cols: Int): Int {
        val widthDp = context.resources.displayMetrics.widthPixels /
            context.resources.displayMetrics.density
        val tileDp = (widthDp - CONTENT_EDGE * 2 - TILE_GAP * (cols - 1)) / cols
        return Ui.dp(context, tileDp)
    }

    /** Tiles are exactly 16:9, matching app banners. */
    fun tileHeightPx(tileWidthPx: Int): Int = (tileWidthPx * 9f / 16f).toInt()
}

/** Icon kinds drawn by [IconView] — one consistent tvOS-style line set. */
enum class Icon {
    SEARCH, GEAR, PLAY, PAUSE, WIFI, MOON, AUDIO, TIMER, GAMEPAD, ACCESSIBILITY,
    TV, SWITCHER, SPARKLES, SLIDERS, PALETTE, HOME, USER, PICTURE, JOYSTICK,
    SPEAKER, INFO, FOLDER, CHECK, PLUS, CHEVRON_RIGHT, CHEVRON_UP, WARNING,
    MIC, BACKSPACE, POWER, VOLUME, CLOSE, DOWNLOAD, MIRROR, REMOTE, CLOCK
}

/**
 * Vector-style icon drawn on Canvas: same 24-unit grid, stroke width,
 * rounded caps/joins and optical size for every icon, so icons match
 * across screens (replaces emoji/text glyphs, which rendered at
 * inconsistent sizes — or as tofu boxes — on Fire OS).
 */
class IconView(context: Context, icon: Icon, color: Int = Color.WHITE) : View(context) {
    var icon: Icon = icon
        set(value) { field = value; invalidate() }
    var iconColor: Int = color
        set(value) { field = value; invalidate() }

    private val stroke = Paint(Paint.ANTI_ALIAS_FLAG).apply {
        style = Paint.Style.STROKE
        strokeCap = Paint.Cap.ROUND
        strokeJoin = Paint.Join.ROUND
    }
    private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { style = Paint.Style.FILL }

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        val size = min(width, height).toFloat()
        if (size <= 0f) return
        val u = size / 24f // one grid unit
        stroke.color = iconColor
        fill.color = iconColor
        stroke.strokeWidth = min(1.9f * u, 3f * resources.displayMetrics.density)
        canvas.save()
        canvas.translate((width - size) / 2f, (height - size) / 2f)
        canvas.scale(u, u)
        fun line(x1: Float, y1: Float, x2: Float, y2: Float) =
            canvas.drawLine(x1, y1, x2, y2, stroke)
        fun circle(cx: Float, cy: Float, r: Float, filled: Boolean = false) =
            canvas.drawCircle(cx, cy, r, if (filled) fill else stroke)
        fun rrect(l: Float, t: Float, r: Float, b: Float, rad: Float, filled: Boolean = false) =
            canvas.drawRoundRect(RectF(l, t, r, b), rad, rad, if (filled) fill else stroke)
        fun arc(l: Float, t: Float, r: Float, b: Float, start: Float, sweep: Float) =
            canvas.drawArc(RectF(l, t, r, b), start, sweep, false, stroke)
        fun path(points: List<Pair<Float, Float>>, close: Boolean = false, filled: Boolean = false) {
            val p = Path()
            points.forEachIndexed { i, (x, y) -> if (i == 0) p.moveTo(x, y) else p.lineTo(x, y) }
            if (close) p.close()
            canvas.drawPath(p, if (filled) fill else stroke)
        }
        when (icon) {
            Icon.SEARCH -> { circle(10.5f, 10.5f, 6.5f); line(15.4f, 15.4f, 20.5f, 20.5f) }
            Icon.GEAR -> {
                circle(12f, 12f, 3.2f)
                for (i in 0 until 8) {
                    val a = Math.toRadians((i * 45).toDouble())
                    line(
                        12f + 5.4f * cos(a).toFloat(), 12f + 5.4f * sin(a).toFloat(),
                        12f + 8.6f * cos(a).toFloat(), 12f + 8.6f * sin(a).toFloat()
                    )
                }
            }
            Icon.PLAY -> path(listOf(8f to 5.5f, 19f to 12f, 8f to 18.5f), close = true, filled = true)
            Icon.PAUSE -> { rrect(7f, 5.5f, 10f, 18.5f, 1f, filled = true); rrect(14f, 5.5f, 17f, 18.5f, 1f, filled = true) }
            Icon.WIFI -> {
                arc(4f, 5f, 20f, 21f, 215f, 110f)
                arc(7f, 8f, 17f, 18f, 215f, 110f)
                circle(12f, 16.8f, 1.5f, filled = true)
            }
            Icon.MOON -> {
                val p = Path()
                p.moveTo(19.5f, 14.5f)
                p.arcTo(RectF(4.5f, 3.5f, 19.5f, 18.5f), 55f, 250f, false)
                p.arcTo(RectF(9f, 2f, 22f, 15f), 125f, -215f, false)
                p.close()
                canvas.drawPath(p, stroke)
            }
            Icon.AUDIO -> { // headphones
                arc(4.5f, 5f, 19.5f, 20f, 180f, 180f)
                rrect(3.5f, 12.5f, 7f, 19f, 1.6f, filled = true)
                rrect(17f, 12.5f, 20.5f, 19f, 1.6f, filled = true)
            }
            Icon.TIMER, Icon.CLOCK -> {
                circle(12f, 13f, 7.5f)
                line(12f, 9.5f, 12f, 13f); line(12f, 13f, 15f, 15f)
                if (icon == Icon.TIMER) { line(9.5f, 2.8f, 14.5f, 2.8f); line(12f, 2.8f, 12f, 5.5f) }
            }
            Icon.GAMEPAD -> {
                rrect(3f, 8f, 21f, 17.5f, 4.5f)
                line(7.5f, 11f, 7.5f, 14.5f); line(5.8f, 12.8f, 9.2f, 12.8f)
                circle(16.2f, 11.4f, 1.1f, filled = true); circle(18.6f, 13.8f, 1.1f, filled = true)
            }
            Icon.ACCESSIBILITY -> {
                circle(12f, 4.6f, 1.9f, filled = true)
                line(5f, 8.6f, 19f, 8.6f)
                line(12f, 8.6f, 12f, 14.5f)
                line(12f, 14.5f, 8.8f, 20.5f); line(12f, 14.5f, 15.2f, 20.5f)
            }
            Icon.TV -> { rrect(3f, 5.5f, 21f, 16.5f, 2f); line(9f, 20f, 15f, 20f); line(12f, 16.5f, 12f, 20f) }
            Icon.SWITCHER -> { rrect(3.5f, 7f, 14.5f, 18f, 2f); rrect(9.5f, 3.5f, 20.5f, 14.5f, 2f) }
            Icon.SPARKLES -> {
                path(listOf(11f to 3.5f, 12.8f to 9.2f, 18.5f to 11f, 12.8f to 12.8f, 11f to 18.5f, 9.2f to 12.8f, 3.5f to 11f, 9.2f to 9.2f), close = true)
                circle(18.6f, 17.8f, 1.3f, filled = true)
            }
            Icon.SLIDERS -> {
                line(4f, 8f, 20f, 8f); line(4f, 16f, 20f, 16f)
                circle(15.5f, 8f, 2.6f, filled = true); circle(8.5f, 16f, 2.6f, filled = true)
            }
            Icon.PALETTE -> {
                circle(12f, 12f, 8.5f)
                circle(8.6f, 9.4f, 1.3f, filled = true); circle(14.8f, 8.2f, 1.3f, filled = true)
                circle(16.6f, 13.6f, 1.3f, filled = true)
            }
            Icon.HOME -> {
                path(listOf(4f to 11f, 12f to 4f, 20f to 11f))
                path(listOf(6.5f to 9.5f, 6.5f to 19.5f, 17.5f to 19.5f, 17.5f to 9.5f))
            }
            Icon.USER -> { circle(12f, 8.2f, 3.8f); arc(4.5f, 13.5f, 19.5f, 26f, 200f, 140f) }
            Icon.PICTURE -> {
                rrect(3.5f, 5f, 20.5f, 19f, 2f)
                circle(8.6f, 10f, 1.6f, filled = true)
                path(listOf(4.5f to 17.5f, 10f to 12.5f, 14f to 15.8f, 16.8f to 13.4f, 19.5f to 16f))
            }
            Icon.JOYSTICK -> {
                line(12f, 13f, 12f, 6.5f); circle(12f, 5f, 2.4f, filled = true)
                rrect(5.5f, 13f, 18.5f, 19.5f, 3f)
            }
            Icon.SPEAKER, Icon.VOLUME -> {
                path(listOf(4f to 10f, 8f to 10f, 13.5f to 5.5f, 13.5f to 18.5f, 8f to 14f, 4f to 14f), close = true, filled = true)
                arc(13f, 8.5f, 20f, 15.5f, -55f, 110f)
                arc(15.5f, 6f, 22.5f, 18f, -55f, 110f)
            }
            Icon.INFO -> { circle(12f, 12f, 8.5f); line(12f, 11f, 12f, 16.5f); circle(12f, 7.8f, 1.3f, filled = true) }
            Icon.FOLDER -> {
                path(listOf(3.5f to 7f, 9.5f to 7f, 11.5f to 9.5f, 20.5f to 9.5f, 20.5f to 18.5f, 3.5f to 18.5f), close = true)
            }
            Icon.CHECK -> path(listOf(5f to 12.5f, 10f to 17.5f, 19f to 6.5f))
            Icon.PLUS -> { line(12f, 5f, 12f, 19f); line(5f, 12f, 19f, 12f) }
            Icon.CHEVRON_RIGHT -> path(listOf(9f to 5f, 16f to 12f, 9f to 19f))
            Icon.CHEVRON_UP -> path(listOf(5f to 15f, 12f to 8f, 19f to 15f))
            Icon.WARNING -> {
                path(listOf(12f to 4.5f, 21f to 19.5f, 3f to 19.5f), close = true)
                line(12f, 10f, 12f, 14.5f); circle(12f, 17f, 1.2f, filled = true)
            }
            Icon.MIC -> {
                rrect(9.5f, 3f, 14.5f, 13.5f, 2.5f)
                arc(6f, 8f, 18f, 20f, 0f, 180f)
                line(12f, 18.5f, 12f, 21f)
            }
            Icon.BACKSPACE -> {
                path(listOf(9f to 5.5f, 20f to 5.5f, 20f to 18.5f, 9f to 18.5f, 3.5f to 12f), close = true)
                line(11.5f, 9.8f, 16f, 14.2f); line(16f, 9.8f, 11.5f, 14.2f)
            }
            Icon.POWER -> {
                line(12f, 3.5f, 12f, 11f)
                arc(5.5f, 5.5f, 18.5f, 18.5f, -55f, 290f)
            }
            Icon.CLOSE -> { line(6f, 6f, 18f, 18f); line(18f, 6f, 6f, 18f) }
            Icon.DOWNLOAD -> {
                line(12f, 4f, 12f, 15f)
                path(listOf(6.5f to 10f, 12f to 15.5f, 17.5f to 10f))
                line(5f, 20f, 19f, 20f)
            }
            Icon.MIRROR -> {
                rrect(3f, 5f, 15f, 14f, 2f)
                path(listOf(9f to 19.5f, 15f to 19.5f, 21f to 13f, 21f to 7f))
            }
            Icon.REMOTE -> {
                rrect(8.5f, 3f, 15.5f, 21f, 3.5f)
                circle(12f, 8f, 1.6f, filled = true)
                line(10.8f, 14f, 13.2f, 14f); line(10.8f, 17.2f, 13.2f, 17.2f)
            }
        }
        canvas.restore()
    }
}
