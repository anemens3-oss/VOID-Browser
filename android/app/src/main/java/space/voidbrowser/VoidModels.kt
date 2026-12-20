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
    val ytResults: List<YouTubeResult> = emptyList()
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
}
