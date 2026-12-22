package com.sachi.tvlauncher

import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.LinearGradient
import android.graphics.Paint
import android.graphics.RadialGradient
import android.graphics.Shader
import kotlin.math.abs

/** Colour palettes, hero-gradient generation and small drawing helpers. */
object Palettes {

    data class Accent(val name: String, val color: Int)

    val ACCENTS = listOf(
        Accent("Blue", Color.parseColor("#0A84FF")),
        Accent("Purple", Color.parseColor("#BF5AF2")),
        Accent("Orange", Color.parseColor("#FF9F0A")),
        Accent("Green", Color.parseColor("#30D158")),
        Accent("Pink", Color.parseColor("#FF375F")),
        Accent("Teal", Color.parseColor("#64D2FF"))
    )

    /** Rich two/three-stop gradients used for hero backgrounds and tiles. */
    private val GRADIENTS = listOf(
        intArrayOf(0xFF141B3D.toInt(), 0xFF2E4BD7.toInt(), 0xFF7B2FF7.toInt()),
        intArrayOf(0xFF0B2A2E.toInt(), 0xFF0E7C7B.toInt(), 0xFF30D158.toInt()),
        intArrayOf(0xFF2B0A3D.toInt(), 0xFF8E2DE2.toInt(), 0xFFFF375F.toInt()),
        intArrayOf(0xFF331A00.toInt(), 0xFFB45309.toInt(), 0xFFFF9F0A.toInt()),
        intArrayOf(0xFF001F3F.toInt(), 0xFF0074D9.toInt(), 0xFF64D2FF.toInt()),
        intArrayOf(0xFF1A1A2E.toInt(), 0xFF533483.toInt(), 0xFFE94560.toInt()),
        intArrayOf(0xFF0F2027.toInt(), 0xFF203A43.toInt(), 0xFF2C5364.toInt()),
        intArrayOf(0xFF3D0C11.toInt(), 0xFF9D0208.toInt(), 0xFFFAA307.toInt()),
        intArrayOf(0xFF0A2A12.toInt(), 0xFF1B7A43.toInt(), 0xFFA3E635.toInt()),
        intArrayOf(0xFF231942.toInt(), 0xFF5E548E.toInt(), 0xFFBE95C4.toInt()),
        intArrayOf(0xFF101820.toInt(), 0xFFF2AA4C.toInt(), 0xFF101820.toInt()),
        intArrayOf(0xFF0D1B2A.toInt(), 0xFF415A77.toInt(), 0xFFE0E1DD.toInt())
    )

    fun gradientFor(seed: String): IntArray =
        GRADIENTS[abs(seed.hashCode()) % GRADIENTS.size]

    /** Large, soft hero backdrop: diagonal gradient + two glowing orbs. */
    fun heroBitmap(seed: String, width: Int = 1280, height: Int = 720): Bitmap {
        val colors = gradientFor(seed)
        val bmp = Bitmap.createBitmap(width, height, Bitmap.Config.ARGB_8888)
        val canvas = Canvas(bmp)
        val paint = Paint(Paint.ANTI_ALIAS_FLAG)

        paint.shader = LinearGradient(
            0f, 0f, width.toFloat(), height.toFloat(),
            colors, null, Shader.TileMode.CLAMP
        )
        canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), paint)

        // Soft light orbs for depth (Apple TV top-shelf feel)
        paint.shader = RadialGradient(
            width * 0.78f, height * 0.30f, width * 0.42f,
            intArrayOf(withAlpha(colors[2], 150), Color.TRANSPARENT),
            null, Shader.TileMode.CLAMP
        )
        canvas.drawCircle(width * 0.78f, height * 0.30f, width * 0.42f, paint)

        paint.shader = RadialGradient(
            width * 0.15f, height * 0.95f, width * 0.38f,
            intArrayOf(withAlpha(colors[1], 120), Color.TRANSPARENT),
            null, Shader.TileMode.CLAMP
        )
        canvas.drawCircle(width * 0.15f, height * 0.95f, width * 0.38f, paint)

        // Gentle vignette so white hero text always reads well
        paint.shader = LinearGradient(
            0f, height * 0.35f, 0f, height.toFloat(),
            intArrayOf(Color.TRANSPARENT, Color.argb(165, 0, 0, 0)),
            null, Shader.TileMode.CLAMP
        )
        canvas.drawRect(0f, 0f, width.toFloat(), height.toFloat(), paint)
        return bmp
    }

    fun withAlpha(color: Int, alpha: Int): Int =
        Color.argb(alpha, Color.red(color), Color.green(color), Color.blue(color))
}
