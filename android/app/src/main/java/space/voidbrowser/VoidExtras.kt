package space.voidbrowser

import android.app.Activity
import android.content.ComponentName
import android.content.Context
import android.content.pm.PackageManager
import android.graphics.Color
import android.media.MediaPlayer
import android.net.Uri
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.FrameLayout
import android.widget.TextView
import android.widget.VideoView
import java.io.File
import java.net.HttpURLConnection
import java.net.URL

object VoidBranding {
    val logoResIds: List<Int> = listOf(
        R.drawable.void_logo_1,
        R.drawable.void_logo_2,
        R.drawable.void_logo_3,
        R.drawable.void_logo_4
    )

    val startupRawResIds: List<Int> = listOf(
        R.raw.void_startup_1,
        R.raw.void_startup_2,
        R.raw.void_startup_3,
        R.raw.void_startup_4
    )

    val logoNames: List<String> = listOf(
        "VOID Logo 1 · Ribbon V",
        "VOID Logo 2 · Orbit V",
        "VOID Logo 3 · Aperture",
        "VOID Logo 4 · Obsidian Sphere"
    )

    fun logoRes(index: Int): Int = logoResIds[(index - 1).coerceIn(0, 3)]
    fun animRawRes(index: Int): Int = startupRawResIds[(index - 1).coerceIn(0, 3)]

    /**
     * Switches launcher icon via Android Activity Aliases (DONT_KILL_APP).
     * Note: launchers may cache or refresh the icon after a few seconds or home restart.
     */
    fun applyLauncherAlias(context: Context, logoIndex: Int) {
        val pm = context.packageManager
        val pkg = context.packageName
        val target = logoIndex.coerceIn(1, 4)
        for (i in 1..4) {
            val comp = ComponentName(pkg, "$pkg.MainActivityAlias$i")
            val state = if (i == target) {
                PackageManager.COMPONENT_ENABLED_STATE_ENABLED
            } else {
                PackageManager.COMPONENT_ENABLED_STATE_DISABLED
            }
            runCatching {
                pm.setComponentEnabledSetting(comp, state, PackageManager.DONT_KILL_APP)
            }
        }
    }

    fun showSplashOverlay(
        activity: Activity,
        root: FrameLayout,
        animIndex: Int,
        withSound: Boolean,
        onFinished: () -> Unit
    ): View {
        val overlay = FrameLayout(activity).apply {
            setBackgroundColor(Color.BLACK)
            isClickable = true
            isFocusable = true
        }
        val video = VideoView(activity)
        val skipHint = TextView(activity).apply {
            text = "Нажмите, чтобы пропустить"
            textSize = 12f
            setTextColor(0xB3FFFFFF.toInt())
            setPadding(VoidTheme.dp(activity, 14), VoidTheme.dp(activity, 6), VoidTheme.dp(activity, 14), VoidTheme.dp(activity, 6))
            background = VoidTheme.rounded(activity, 0x33FFFFFF, 99)
        }
        overlay.addView(video, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT, Gravity.CENTER))
        overlay.addView(
            skipHint,
            FrameLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, ViewGroup.LayoutParams.WRAP_CONTENT, Gravity.BOTTOM or Gravity.END).apply {
                setMargins(0, 0, VoidTheme.dp(activity, 20), VoidTheme.dp(activity, 24))
            }
        )
        var done = false
        var timeoutRunnable: Runnable? = null
        fun finish() {
            if (done) return
            done = true
            timeoutRunnable?.let { overlay.removeCallbacks(it) }
            runCatching { video.stopPlayback() }
            if (activity.isFinishing || activity.isDestroyed) {
                runCatching { if (overlay.parent === root) root.removeView(overlay) }
                return
            }
            overlay.animate().alpha(0f).setDuration(200L).withEndAction {
                runCatching { if (overlay.parent === root) root.removeView(overlay) }
                if (!activity.isFinishing && !activity.isDestroyed) {
                    runCatching { onFinished() }
                }
            }.start()
        }
        overlay.setOnClickListener { finish() }
        video.setOnClickListener { finish() }
        video.setOnCompletionListener { finish() }
        video.setOnErrorListener { _, what, extra ->
            android.util.Log.w("VOID", "Splash video error what=$what extra=$extra")
            finish()
            true
        }
        video.setOnPreparedListener { mp: MediaPlayer ->
            runCatching {
                val vol = if (withSound) 0.7f else 0f
                mp.setVolume(vol, vol)
                mp.isLooping = false
            }
        }
        root.addView(overlay, FrameLayout.LayoutParams(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT))
        val started = runCatching {
            val uri = Uri.parse("android.resource://${activity.packageName}/${animRawRes(animIndex)}")
            video.setVideoURI(uri)
            video.start()
        }.onFailure {
            android.util.Log.w("VOID", "Splash video start failed", it)
        }.isSuccess
        if (!started) {
            overlay.post { finish() }
            return overlay
        }
        // Safety cap (max 5.5s even if device stalls playback)
        val cap = Runnable { finish() }
        timeoutRunnable = cap
        overlay.postDelayed(cap, 5500L)
        return overlay
    }
}

object VoidReader {
    /**
     * Fetches a public HTTP(S) page and extracts readable text for Reader Mode, AI summary, and Offline save.
     * Note: Does not bypass login walls, paywalls, or client-side encryption.
     */
    fun fetchHtml(url: String): String? {
        if (!VoidUrls.isSafeUrl(url)) return null
        return runCatching {
            val conn = (URL(url).openConnection() as HttpURLConnection).apply {
                connectTimeout = 12000
                readTimeout = 15000
                instanceFollowRedirects = true
                setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36")
            }
            val code = conn.responseCode
            val body = if (code in 200..299) conn.inputStream.bufferedReader(Charsets.UTF_8).use { it.readText() } else null
            conn.disconnect()
            body
        }.getOrNull()
    }

    fun extractPlainText(html: String): String {
        val noScripts = html
            .replace(Regex("(?is)<script[^>]*>.*?</script>"), " ")
            .replace(Regex("(?is)<style[^>]*>.*?</style>"), " ")
            .replace(Regex("(?is)<noscript[^>]*>.*?</noscript>"), " ")
            .replace(Regex("(?is)<svg[^>]*>.*?</svg>"), " ")
            .replace(Regex("(?is)<(nav|header|footer|aside)[^>]*>.*?</\\1>"), " ")
        val withBreaks = noScripts
            .replace(Regex("(?i)</?(p|div|br|li|h[1-6]|tr|article|section)[^>]*>"), "\n")
            .replace(Regex("<[^>]+>"), " ")
        return android.text.Html.fromHtml(withBreaks, android.text.Html.FROM_HTML_MODE_LEGACY)
            .toString()
            .lines()
            .map { it.trim() }
            .filter { it.length >= 2 }
            .joinToString("\n\n")
            .take(18000)
    }

    fun saveOffline(context: Context, store: VoidStore, url: String, title: String, html: String): OfflinePageEntry {
        val dir = File(context.filesDir, "offline").apply { mkdirs() }
        val id = "off_${System.currentTimeMillis()}"
        val fileName = "$id.html"
        File(dir, fileName).writeText(html, Charsets.UTF_8)
        val entry = OfflinePageEntry(id, url, title.ifBlank { VoidUrls.hostOf(url) }, fileName, System.currentTimeMillis())
        store.saveOfflinePages(listOf(entry) + store.getOfflinePages())
        return entry
    }

    fun readOfflineText(context: Context, entry: OfflinePageEntry): String? {
        val f = File(File(context.filesDir, "offline"), entry.fileName)
        return if (f.exists()) extractPlainText(f.readText(Charsets.UTF_8)) else null
    }
}
