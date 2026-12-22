package com.sachi.tvlauncher

import android.graphics.Color
import org.json.JSONArray
import org.json.JSONObject

/** Simple local profile: name + coloured avatar initial. */
data class Profile(val id: String, val name: String, val color: Int)

object Profiles {

    val AVATAR_COLORS = intArrayOf(
        Color.parseColor("#0A84FF"), Color.parseColor("#BF5AF2"),
        Color.parseColor("#FF9F0A"), Color.parseColor("#30D158"),
        Color.parseColor("#FF375F"), Color.parseColor("#64D2FF"),
        Color.parseColor("#FFD60A"), Color.parseColor("#AC8E68")
    )

    fun load(prefs: Prefs): List<Profile> {
        val raw = prefs.profilesJson
        if (raw.isBlank()) return listOf(Profile("default", "Sachi", AVATAR_COLORS[0]))
        return try {
            val arr = JSONArray(raw)
            val list = (0 until arr.length()).map { i ->
                val o = arr.getJSONObject(i)
                Profile(
                    o.optString("id", "p$i"),
                    o.optString("name", "Profile"),
                    o.optInt("color", AVATAR_COLORS[i % AVATAR_COLORS.size])
                )
            }.filter { it.name.isNotBlank() }
            if (list.isEmpty()) listOf(Profile("default", "Sachi", AVATAR_COLORS[0])) else list
        } catch (e: Exception) {
            listOf(Profile("default", "Sachi", AVATAR_COLORS[0]))
        }
    }

    fun save(prefs: Prefs, profiles: List<Profile>) {
        val arr = JSONArray()
        profiles.forEach { p ->
            arr.put(JSONObject().put("id", p.id).put("name", p.name).put("color", p.color))
        }
        prefs.profilesJson = arr.toString()
    }

    fun active(prefs: Prefs): Profile {
        val all = load(prefs)
        return all.firstOrNull { it.id == prefs.activeProfileId } ?: all.first()
    }

    fun add(prefs: Prefs, name: String): Profile {
        val all = load(prefs).toMutableList()
        val profile = Profile(
            "p" + System.currentTimeMillis(),
            name.trim().ifBlank { "Profile ${all.size + 1}" },
            AVATAR_COLORS[all.size % AVATAR_COLORS.size]
        )
        all.add(profile)
        save(prefs, all)
        return profile
    }

    fun remove(prefs: Prefs, id: String) {
        val all = load(prefs).filter { it.id != id }
        if (all.isEmpty()) return
        save(prefs, all)
        if (prefs.activeProfileId == id) prefs.activeProfileId = all.first().id
    }
}

/** Folders: name -> package list, persisted as JSON in Prefs. */
object Folders {

    fun load(prefs: Prefs): LinkedHashMap<String, MutableList<String>> {
        val out = LinkedHashMap<String, MutableList<String>>()
        try {
            val obj = JSONObject(prefs.foldersJson)
            val keys = obj.keys()
            while (keys.hasNext()) {
                val name = keys.next()
                val arr = obj.optJSONArray(name) ?: continue
                val pkgs = mutableListOf<String>()
                for (i in 0 until arr.length()) pkgs.add(arr.optString(i))
                out[name] = pkgs.filter { it.isNotBlank() }.toMutableList()
            }
        } catch (e: Exception) {
            // corrupted JSON -> start clean
        }
        return out
    }

    fun save(prefs: Prefs, folders: Map<String, List<String>>) {
        val obj = JSONObject()
        folders.forEach { (name, pkgs) ->
            if (pkgs.isNotEmpty()) obj.put(name, JSONArray(pkgs))
        }
        prefs.foldersJson = obj.toString()
    }

    fun folderOf(prefs: Prefs, pkg: String): String? =
        load(prefs).entries.firstOrNull { pkg in it.value }?.key

    fun addToFolder(prefs: Prefs, folder: String, pkg: String) {
        val folders = load(prefs)
        folders.values.forEach { it.remove(pkg) }
        folders.getOrPut(folder) { mutableListOf() }.add(pkg)
        save(prefs, folders)
    }

    fun removeFromFolder(prefs: Prefs, pkg: String) {
        val folders = load(prefs)
        folders.values.forEach { it.remove(pkg) }
        save(prefs, folders)
    }
}
