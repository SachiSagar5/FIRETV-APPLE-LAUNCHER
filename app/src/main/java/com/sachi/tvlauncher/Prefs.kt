package com.sachi.tvlauncher

import android.content.Context
import android.content.SharedPreferences

/** All user settings, persisted in SharedPreferences. */
class Prefs(context: Context) {

    private val sp: SharedPreferences =
        context.applicationContext.getSharedPreferences(NAME, Context.MODE_PRIVATE)

    /** Master switch for the Home-button redirect accessibility service. */
    var redirectEnabled: Boolean
        get() = sp.getBoolean(KEY_REDIRECT, true)
        set(value) = sp.edit().putBoolean(KEY_REDIRECT, value).apply()

    /**
     * Epoch millis until which the accessibility service must NOT bounce the
     * user back. Set when the user intentionally switches to the Fire TV
     * launcher so the Amazon launcher can actually stay on screen.
     */
    var redirectGraceUntil: Long
        get() = sp.getLong(KEY_GRACE, 0L)
        set(value) = sp.edit().putLong(KEY_GRACE, value).apply()

    var animations: Boolean
        get() = sp.getBoolean(KEY_ANIMATIONS, true)
        set(value) = sp.edit().putBoolean(KEY_ANIMATIONS, value).apply()

    var heroAutoRotate: Boolean
        get() = sp.getBoolean(KEY_HERO_ROTATE, true)
        set(value) = sp.edit().putBoolean(KEY_HERO_ROTATE, value).apply()

    /** Play preview video in the hero after the poster shows. */
    var heroVideo: Boolean
        get() = sp.getBoolean(KEY_HERO_VIDEO, true)
        set(value) = sp.edit().putBoolean(KEY_HERO_VIDEO, value).apply()

    /** Sound for hero preview video (default muted, Apple TV style). */
    var heroSound: Boolean
        get() = sp.getBoolean(KEY_HERO_SOUND, false)
        set(value) = sp.edit().putBoolean(KEY_HERO_SOUND, value).apply()

    /** Auto-advance the featured hero carousel. */
    var heroAutoAdvance: Boolean
        get() = sp.getBoolean(KEY_HERO_ADVANCE, true)
        set(value) = sp.edit().putBoolean(KEY_HERO_ADVANCE, value).apply()

    var showLabels: Boolean
        get() = sp.getBoolean(KEY_LABELS, true)
        set(value) = sp.edit().putBoolean(KEY_LABELS, value).apply()

    var clock24h: Boolean
        get() = sp.getBoolean(KEY_CLOCK24, false)
        set(value) = sp.edit().putBoolean(KEY_CLOCK24, value).apply()

    /** 0 = Dark, 1 = Light */
    var theme: Int
        get() = sp.getInt(KEY_THEME, 0)
        set(value) = sp.edit().putInt(KEY_THEME, value).apply()

    /** Index into [Palettes.ACCENTS] */
    var accent: Int
        get() = sp.getInt(KEY_ACCENT, 0)
        set(value) = sp.edit().putInt(KEY_ACCENT, value).apply()

    var hiddenPackages: Set<String>
        get() = sp.getStringSet(KEY_HIDDEN, emptySet()) ?: emptySet()
        set(value) = sp.edit().putStringSet(KEY_HIDDEN, value).apply()

    fun hideApp(pkg: String) {
        hiddenPackages = hiddenPackages + pkg
    }

    fun unhideAll() {
        hiddenPackages = emptySet()
    }


    // ---- v2.0 APL-style home screen ----
    var appsPerRow: Int
        get() = sp.getInt(KEY_PER_ROW, 6).coerceIn(5, 7)
        set(value) = sp.edit().putInt(KEY_PER_ROW, value.coerceIn(5, 7)).apply()

    var focusSounds: Boolean
        get() = sp.getBoolean(KEY_SOUNDS, true)
        set(value) = sp.edit().putBoolean(KEY_SOUNDS, value).apply()

    /** 0 = aerial clips, 1 = clock */
    var screensaverStyle: Int
        get() = sp.getInt(KEY_SS_STYLE, 0)
        set(value) = sp.edit().putInt(KEY_SS_STYLE, value).apply()

    /** Idle minutes before screensaver, 0 = never */
    var screensaverTimeoutMin: Int
        get() = sp.getInt(KEY_SS_TIMEOUT, 0)
        set(value) = sp.edit().putInt(KEY_SS_TIMEOUT, value).apply()

    /** 0 = nothing, 1 = control center, 2 = search, 3 = app switcher */
    var playPauseAction: Int
        get() = sp.getInt(KEY_PP_ACTION, 1)
        set(value) = sp.edit().putInt(KEY_PP_ACTION, value).apply()

    var tmdbApiKey: String
        get() = sp.getString(KEY_TMDB, "") ?: ""
        set(value) = sp.edit().putString(KEY_TMDB, value.trim()).apply()

    var sleepAtMillis: Long
        get() = sp.getLong(KEY_SLEEP_AT, 0L)
        set(value) = sp.edit().putLong(KEY_SLEEP_AT, value).apply()

    // Profiles: JSON array of {"id","name","color"} ; dock/hidden stored per profile.
    var profilesJson: String
        get() = sp.getString(KEY_PROFILES, "") ?: ""
        set(value) = sp.edit().putString(KEY_PROFILES, value).apply()

    var activeProfileId: String
        get() = sp.getString(KEY_ACTIVE_PROFILE, "default") ?: "default"
        set(value) = sp.edit().putString(KEY_ACTIVE_PROFILE, value).apply()

    fun dockPackages(profileId: String = activeProfileId): List<String> =
        (sp.getString(KEY_DOCK_PREFIX + profileId, "") ?: "")
            .split(",").map { it.trim() }.filter { it.isNotEmpty() }

    fun setDockPackages(packages: List<String>, profileId: String = activeProfileId) {
        sp.edit().putString(KEY_DOCK_PREFIX + profileId, packages.distinct().joinToString(",")).apply()
    }

    fun hiddenForProfile(profileId: String = activeProfileId): Set<String> {
        val key = KEY_HIDDEN_PREFIX + profileId
        if (!sp.contains(key)) return hiddenPackages // migrate v1.1 global hidden
        return sp.getStringSet(key, emptySet()) ?: emptySet()
    }

    fun setHiddenForProfile(packages: Set<String>, profileId: String = activeProfileId) {
        sp.edit().putStringSet(KEY_HIDDEN_PREFIX + profileId, packages).apply()
        if (profileId == activeProfileId) hiddenPackages = packages
    }

    fun hideAppForProfile(pkg: String) = setHiddenForProfile(hiddenForProfile() + pkg)

    /** Folders JSON: {"Folder name": ["pkg", ...]} */
    var foldersJson: String
        get() = sp.getString(KEY_FOLDERS, "{}") ?: "{}"
        set(value) = sp.edit().putString(KEY_FOLDERS, value).apply()

    /** Recently launched packages, most recent first, comma separated. */
    fun recentPackages(): List<String> =
        (sp.getString(KEY_RECENTS, "") ?: "").split(",").filter { it.isNotBlank() }

    fun recordLaunch(pkg: String) {
        val list = (listOf(pkg) + recentPackages()).distinct().take(18)
        sp.edit().putString(KEY_RECENTS, list.joinToString(",")).apply()
    }

    fun clearRecents() = sp.edit().putString(KEY_RECENTS, "").apply()

    companion object {
        private const val NAME = "tv_launcher_prefs"
        private const val KEY_REDIRECT = "redirect_enabled"
        private const val KEY_GRACE = "redirect_grace_until"
        private const val KEY_ANIMATIONS = "animations"
        private const val KEY_HERO_ROTATE = "hero_auto_rotate"
        private const val KEY_HERO_VIDEO = "hero_video"
        private const val KEY_HERO_SOUND = "hero_sound"
        private const val KEY_HERO_ADVANCE = "hero_auto_advance"
        private const val KEY_LABELS = "show_labels"
        private const val KEY_CLOCK24 = "clock_24h"
        private const val KEY_THEME = "theme"
        private const val KEY_ACCENT = "accent"
        private const val KEY_HIDDEN = "hidden_packages"

        private const val KEY_PER_ROW = "apps_per_row"
        private const val KEY_SOUNDS = "focus_sounds"
        private const val KEY_SS_STYLE = "screensaver_style"
        private const val KEY_SS_TIMEOUT = "screensaver_timeout_min"
        private const val KEY_PP_ACTION = "play_pause_action"
        private const val KEY_TMDB = "tmdb_api_key"
        private const val KEY_SLEEP_AT = "sleep_at_millis"
        private const val KEY_PROFILES = "profiles_json"
        private const val KEY_ACTIVE_PROFILE = "active_profile"
        private const val KEY_DOCK_PREFIX = "dock_packages_"
        private const val KEY_HIDDEN_PREFIX = "hidden_packages_"
        private const val KEY_FOLDERS = "folders_json"
        private const val KEY_RECENTS = "recent_packages"
    }
}
