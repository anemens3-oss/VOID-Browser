package space.voidbrowser

import java.net.URI

enum class VoidMode(val id: String, val label: String) {
    CLASSIC("classic", "VOID Classic"),
    ZEN("zen", "VOID Zen");

    companion object {
        fun fromId(raw: String?): VoidMode =
            if (raw == ZEN.id) ZEN else CLASSIC
    }
}

enum class MobileProfileId(val id: String, val displayName: String, val shortName: String) {
    CHROME("chrome", "Google Chrome", "Chrome"),
    FIREFOX("firefox", "Mozilla Firefox", "Firefox"),
    EDGE("edge", "Microsoft Edge", "Edge"),
    SAFARI("safari", "Apple Safari", "Safari"),
    OPERA("opera", "Opera", "Opera"),
    BRAVE("brave", "Brave", "Brave"),
    VIVALDI("vivaldi", "Vivaldi", "Vivaldi"),
    OPERA_GX("opera-gx", "Opera GX", "Opera GX"),
    ARC("arc", "Arc", "Arc"),
    ZEN("zen", "Zen Browser", "Zen"),
    VOID("void", "VOID Original", "VOID");

    companion object {
        val ordered: List<MobileProfileId> = listOf(
            CHROME, FIREFOX, EDGE, SAFARI, OPERA, BRAVE, VIVALDI, OPERA_GX, ARC, ZEN, VOID
        )

        fun fromId(raw: String?): MobileProfileId =
            values().firstOrNull { it.id == raw } ?: VOID
    }
}

enum class DownloadStatus {
    RUNNING, PAUSED, COMPLETED, CANCELLED, FAILED
}

data class QuickLink(
    val id: String,
    val title: String,
    val url: String
)

data class BookmarkEntry(
    val url: String,
    val title: String,
    val folder: String = ""
)

data class ReadingListEntry(
    val url: String,
    val title: String,
    val savedAt: Long = System.currentTimeMillis(),
    val read: Boolean = false
)

data class HistoryEntry(
    val url: String,
    val title: String,
    val timestamp: Long
)

data class ClosedTabEntry(
    val url: String,
    val title: String,
    val group: String = "",
    val pinned: Boolean = false
)

data class DownloadEntry(
    val id: Long,
    val name: String,
    val url: String,
    val mimeType: String = "application/octet-stream",
    val localPath: String = "",
    var contentUri: String = "",
    var bytesDownloaded: Long = 0L,
    var totalBytes: Long = -1L,
    var supportsRange: Boolean = false,
    var status: DownloadStatus = DownloadStatus.RUNNING,
    var error: String = "",
    val createdAt: Long = System.currentTimeMillis()
)

data class OfflinePageEntry(
    val id: String,
    val url: String,
    val title: String,
    val fileName: String,
    val savedAt: Long
)

data class SitePermissionEntry(
    val host: String,
    val autoplayAllowed: Boolean = false,
    val popupsAllowed: Boolean = false,
    val notificationsAllowed: Boolean = false
)

data class PrivacyStats(
    val trackersBlocked: Long = 0L,
    val adsBlocked: Long = 0L
) {
    val totalBlocked: Long get() = trackersBlocked + adsBlocked
    val estimatedDataKb: Long get() = totalBlocked * 42L
    val estimatedTimeSec: Long get() = (totalBlocked * 50L) / 1000L
}

data class AddonCatalogItem(
    val slug: String,
    val name: String,
    val developer: String,
    val version: String,
    val summary: String,
    val xpiUrl: String = "",
    val androidCompatible: Boolean = true
)

data class AiProviderPreset(
    val id: String,
    val name: String,
    val apiFormat: String, // "openai" | "anthropic" | "gemini"
    val baseUrl: String,
    val defaultModel: String,
    val needsKey: Boolean,
    val isLocal: Boolean = false,
    val extraHeaders: Map<String, String> = emptyMap()
)

data class AiChatMessage(
    val role: String, // "user" | "assistant" | "action"
    val text: String,
    val meta: String = "",
    val ytResults: List<YouTubeResult> = emptyList(),
    val isError: Boolean = false
)

data class YouTubeResult(
    val title: String,
    val channel: String,
    val url: String
)

data class CustomHotkeyAction(
    val id: String,
    val label: String,
    val actionType: String, // "openUrl" | "newTab" | "switchTab" | "voidCommand"
    val target: String,
    val shortcut: String
)

object VoidUrls {
    val searchEngines: LinkedHashMap<String, String> = linkedMapOf(
        "Google" to "https://www.google.com/search?q=",
        "DuckDuckGo" to "https://duckduckgo.com/?q=",
        "Bing" to "https://www.bing.com/search?q=",
        "Brave" to "https://search.brave.com/search?q=",
        "Startpage" to "https://www.startpage.com/sp/search?query=",
        "Ecosia" to "https://www.ecosia.org/search?q="
    )

    fun isSafeUrl(value: String?): Boolean {
        if (value.isNullOrBlank() || value.length > 16384) return false
        return runCatching {
            val u = URI(value.trim())
            val scheme = u.scheme?.lowercase() ?: return false
            scheme in setOf("https", "http") &&
                !u.host.isNullOrEmpty() &&
                u.userInfo == null
        }.getOrDefault(false)
    }

    fun hostOf(url: String?): String {
        if (url.isNullOrBlank()) return ""
        return runCatching { URI(url).host.orEmpty().removePrefix("www.") }.getOrDefault("")
    }

    fun sanitizeFileName(raw: String?, fallback: String = "download.bin"): String {
        val cleaned = raw.orEmpty()
            .substringAfterLast('/')
            .substringBefore('?')
            .substringBefore('#')
            .replace(Regex("[<>:\"/\\\\|?*\\u0000-\\u001F]"), "_")
            .trim()
            .take(100)
        return cleaned.ifBlank { fallback }
    }

    fun resolveNavigationInput(raw: String, engineName: String, customTemplate: String = ""): String? {
        val s = raw.trim()
        if (s.isBlank()) return null
        if (isSafeUrl(s)) return s
        if (s.contains("://") || s.startsWith("javascript:", true) || s.startsWith("data:", true) || s.startsWith("file:", true)) {
            return null
        }
        if (Regex("^(localhost|127\\.0\\.0\\.1)(:\\d+)?([/?#].*)?$", RegexOption.IGNORE_CASE).matches(s)) {
            val local = "http://$s"
            return if (isSafeUrl(local)) local else null
        }
        if (s.contains('.') && !s.contains(' ') && isSafeUrl("https://$s")) {
            return "https://$s"
        }
        val enc = android.net.Uri.encode(s)
        val tpl = if (engineName == "Custom" && customTemplate.startsWith("https://") && customTemplate.contains("%s")) {
            customTemplate
        } else {
            searchEngines[engineName] ?: searchEngines.getValue("Google")
        }
        val target = tpl.replace("%s", enc)
        return if (isSafeUrl(target)) target else null
    }

    fun formatBytesKb(kb: Long): String = when {
        kb >= 1024 * 1024 -> String.format("%.1f GB", kb / (1024.0 * 1024.0))
        kb >= 1024 -> String.format("%.1f MB", kb / 1024.0)
        kb > 0 -> "$kb KB"
        else -> "0"
    }
}
