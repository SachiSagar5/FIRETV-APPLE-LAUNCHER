package com.sachi.tvlauncher

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/**
 * One featured hero item (Apple TV-style carousel card).
 * Catalogue lives in assets/featured.json so it is easy to customise.
 */
data class FeaturedItem(
    val title: String,
    val subtitle: String,
    val description: String,
    val posterAsset: String?,
    val posterUrl: String?,
    val videoAsset: String?,
    val videoUrl: String?,
    val startSeconds: Int
)

object FeaturedCatalogue {

    fun load(context: Context): List<FeaturedItem> {
        return try {
            val json = context.assets.open("featured.json").bufferedReader().use { it.readText() }
            val items = JSONObject(json).getJSONArray("items")
            (0 until items.length()).map { i ->
                val o = items.getJSONObject(i)
                FeaturedItem(
                    title = o.optString("title", "Featured"),
                    subtitle = o.optString("subtitle", ""),
                    description = o.optString("description", ""),
                    posterAsset = o.optString("posterAsset").ifBlank { null },
                    posterUrl = o.optString("posterUrl").ifBlank { null },
                    videoAsset = o.optString("videoAsset").ifBlank { null },
                    videoUrl = o.optString("videoUrl").ifBlank { null },
                    startSeconds = o.optInt("startSeconds", 0)
                )
            }.filter { it.posterAsset != null || it.posterUrl != null }
        } catch (e: Exception) {
            emptyList()
        }
    }

    /** Decode a bundled poster, downsampled for the hero. */
    fun posterFromAsset(context: Context, assetPath: String): Bitmap? = try {
        context.assets.open(assetPath).use { input ->
            val bytes = input.readBytes()
            decodeSampled(bytes)
        }
    } catch (e: Exception) {
        null
    }

    /** Download a poster (background thread only). */
    fun posterFromUrl(url: String): Bitmap? {
        var conn: HttpURLConnection? = null
        return try {
            conn = (URL(url).openConnection() as HttpURLConnection).apply {
                connectTimeout = 8_000
                readTimeout = 8_000
                instanceFollowRedirects = true
                setRequestProperty("User-Agent", "TVLauncher/1.1 (Fire TV)")
            }
            if (conn.responseCode !in 200..299) return null
            decodeSampled(conn.inputStream.readBytes())
        } catch (e: Exception) {
            null
        } finally {
            conn?.disconnect()
        }
    }

    private fun decodeSampled(bytes: ByteArray): Bitmap? {
        val bounds = BitmapFactory.Options().apply { inJustDecodeBounds = true }
        BitmapFactory.decodeByteArray(bytes, 0, bytes.size, bounds)
        var sample = 1
        while (bounds.outWidth / (sample * 2) >= 1280) sample *= 2
        val opts = BitmapFactory.Options().apply { inSampleSize = sample }
        return BitmapFactory.decodeByteArray(bytes, 0, bytes.size, opts)
    }
}

/**
 * Optional TMDB trending backdrops for the Top Shelf. Only runs when the
 * user pastes their own TMDB API key in Settings — no key is bundled.
 * Returns poster-only items (no trailer video; poster Ken Burns plays).
 */
object TmdbTrending {

    fun fetch(apiKey: String): List<FeaturedItem> {
        if (apiKey.isBlank()) return emptyList()
        var conn: HttpURLConnection? = null
        return try {
            val url = "https://api.themoviedb.org/3/trending/all/day?api_key=" +
                java.net.URLEncoder.encode(apiKey, "UTF-8")
            conn = (URL(url).openConnection() as HttpURLConnection).apply {
                connectTimeout = 8_000
                readTimeout = 8_000
                setRequestProperty("User-Agent", "TVLauncher/2.0 (Fire TV)")
            }
            if (conn.responseCode !in 200..299) return emptyList()
            val body = conn.inputStream.bufferedReader().use { it.readText() }
            val results = JSONObject(body).optJSONArray("results") ?: return emptyList()
            val items = mutableListOf<FeaturedItem>()
            for (i in 0 until minOf(results.length(), 10)) {
                val o = results.optJSONObject(i) ?: continue
                val backdrop = o.optString("backdrop_path")
                if (backdrop.isBlank()) continue
                val title = o.optString("title").ifBlank { o.optString("name", "Trending") }
                val year = (o.optString("release_date").ifBlank { o.optString("first_air_date") })
                    .take(4)
                val rating = o.optDouble("vote_average", 0.0)
                val kind = if (o.optString("media_type") == "tv") "TV Show" else "Movie"
                val meta = buildString {
                    if (rating > 0) append("★ ").append(String.format("%.1f", rating)).append("  ·  ")
                    if (year.isNotBlank()) append(year).append("  ·  ")
                    append(kind)
                }
                items.add(
                    FeaturedItem(
                        title = title,
                        subtitle = meta,
                        description = o.optString("overview").take(180),
                        posterAsset = null,
                        posterUrl = "https://image.tmdb.org/t/p/w1280$backdrop",
                        videoAsset = null,
                        videoUrl = null,
                        startSeconds = 0
                    )
                )
            }
            items
        } catch (e: Exception) {
            emptyList()
        } finally {
            conn?.disconnect()
        }
    }
}
