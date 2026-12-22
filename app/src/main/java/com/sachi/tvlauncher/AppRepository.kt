package com.sachi.tvlauncher

import android.content.ComponentName
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.content.pm.ResolveInfo
import android.graphics.drawable.Drawable

/** One launchable app shown as a tile. */
data class TvApp(
    val label: String,
    val packageName: String,
    val component: ComponentName,
    val isTvApp: Boolean,
    val icon: Drawable?,
    val banner: Drawable?
)

/** Discovers installed TV + regular launcher apps. */
object AppRepository {

    const val AMAZON_LAUNCHER_PACKAGE = "com.amazon.tv.launcher"

    fun loadApps(context: Context, hidden: Set<String>): List<TvApp> {
        val pm = context.packageManager
        val byPackage = LinkedHashMap<String, TvApp>()

        // TV (leanback) apps first so their banner/entry wins de-duplication
        query(pm, Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LEANBACK_LAUNCHER))
            .forEach { addApp(context, pm, it, isTv = true, byPackage) }

        // Then regular launcher apps (sideloaded phone apps etc.)
        query(pm, Intent(Intent.ACTION_MAIN).addCategory(Intent.CATEGORY_LAUNCHER))
            .forEach { addApp(context, pm, it, isTv = false, byPackage) }

        return byPackage.values
            .filter { it.packageName != context.packageName }
            .filter { it.packageName !in hidden }
            .sortedWith(compareBy(String.CASE_INSENSITIVE_ORDER) { it.label })
    }

    private fun query(pm: PackageManager, intent: Intent): List<ResolveInfo> =
        try {
            @Suppress("DEPRECATION")
            pm.queryIntentActivities(intent, 0)
        } catch (e: Exception) {
            emptyList()
        }

    private fun addApp(
        context: Context,
        pm: PackageManager,
        info: ResolveInfo,
        isTv: Boolean,
        out: MutableMap<String, TvApp>
    ) {
        val activity = info.activityInfo ?: return
        val pkg = activity.packageName ?: return
        if (out.containsKey(pkg)) return
        val label = try {
            info.loadLabel(pm)?.toString()?.takeIf { it.isNotBlank() } ?: pkg
        } catch (e: Exception) {
            pkg
        }
        val icon = try {
            info.loadIcon(pm)
        } catch (e: Exception) {
            null
        }
        val banner = try {
            activity.loadBanner(pm)
        } catch (e: Exception) {
            null
        }
        out[pkg] = TvApp(
            label = label,
            packageName = pkg,
            component = ComponentName(pkg, activity.name),
            isTvApp = isTv,
            icon = icon,
            banner = banner
        )
    }

    /** Launch intent for a tile, preferring the TV entry point. */
    fun launchIntent(context: Context, app: TvApp): Intent {
        val pm = context.packageManager
        val leanback = pm.getLeanbackLaunchIntentForPackage(app.packageName)
        val normal = pm.getLaunchIntentForPackage(app.packageName)
        val intent = leanback ?: normal ?: Intent(Intent.ACTION_MAIN).apply {
            component = app.component
            addCategory(Intent.CATEGORY_LAUNCHER)
        }
        intent.addFlags(Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_RESET_TASK_IF_NEEDED)
        return intent
    }

    /** Intent that opens the Amazon (Fire TV) launcher, or null if absent. */
    fun amazonLauncherIntent(context: Context): Intent? {
        val pm = context.packageManager
        val intent = pm.getLeanbackLaunchIntentForPackage(AMAZON_LAUNCHER_PACKAGE)
            ?: pm.getLaunchIntentForPackage(AMAZON_LAUNCHER_PACKAGE)
            ?: Intent(Intent.ACTION_MAIN).apply {
                setPackage(AMAZON_LAUNCHER_PACKAGE)
                addCategory(Intent.CATEGORY_HOME)
            }
        intent.addFlags(
            Intent.FLAG_ACTIVITY_NEW_TASK or
                Intent.FLAG_ACTIVITY_CLEAR_TOP or
                Intent.FLAG_ACTIVITY_SINGLE_TOP
        )
        return intent
    }

    fun isAmazonLauncherInstalled(context: Context): Boolean = try {
        context.packageManager.getPackageInfo(AMAZON_LAUNCHER_PACKAGE, 0)
        true
    } catch (e: Exception) {
        false
    }
}
