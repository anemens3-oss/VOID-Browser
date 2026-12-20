package space.voidbrowser

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

/**
 * Persistent browser data store (VOID Browser Core).
 * All 11 mobile design profiles share this single store — switching profiles never loses data.
 */
class VoidStore(context: Context) {
    private val prefs = context.getSharedPreferences("void", Context.MODE_PRIVATE)

    init {
        runCatching { migrateLegacyIfNeeded() }
    }

    private fun migrateLegacyIfNeeded() {
        if (!prefs.contains("marks_v2") && prefs.contains("marks")) {
            val raw = runCatching { JSONArray(prefs.getString("marks", "[]")) }.getOrNull()
            if (raw != null && raw.length() > 0) {
                val out = JSONArray()
                for (i in 0 until raw.length()) {
                    val u = raw.optString(i)
                    if (VoidUrls.isSafeUrl(u)) {
                        out.put(JSONObject().put("url", u).put("title", VoidUrls.hostOf(u).ifBlank { u }).put("folder", ""))
                    }
                }
                prefs.edit().putString("marks_v2", out.toString()).apply()
            }
        }
        if (!prefs.contains("history_v2") && prefs.contains("history")) {
            val raw = runCatching { JSONArray(prefs.getString("history", "[]")) }.getOrNull()
            if (raw != null && raw.length() > 0) {
                val now = System.currentTimeMillis()
                val out = JSONArray()
                for (i in 0 until raw.length()) {
                    val u = raw.optString(i)
                    if (VoidUrls.isSafeUrl(u)) {
                        out.put(JSONObject().put("url", u).put("title", VoidUrls.hostOf(u).ifBlank { u }).put("ts", now - i * 1000L))
                    }
                }
                prefs.edit().putString("history_v2", out.toString()).apply()
            }
        }
        if (!prefs.contains("quick_links")) {
            saveQuickLinks(
                listOf(
                    QuickLink("ql_yt", "YouTube", "https://www.youtube.com"),
                    QuickLink("ql_gh", "GitHub", "https://github.com"),
                    QuickLink("ql_wp", "Wikipedia", "https://www.wikipedia.org"),
                    QuickLink("ql_tg", "Telegram", "https://web.telegram.org"),
                    QuickLink("ql_rd", "Reddit", "https://www.reddit.com"),
                    QuickLink("ql_mdn", "MDN", "https://developer.mozilla.org")
                )
            )
        }
    }

    // --- Active 11-Profile Selection ---
    var mobileProfile: MobileProfileId
        get() = MobileProfileId.fromId(prefs.getString("mobile_profile_id", MobileProfileId.VOID.id))
        set(v) { prefs.edit().putString("mobile_profile_id", v.id).apply() }

    // --- Profile-Specific UX Preferences (preserved across switches) ---
    var safariTabBarBottom: Boolean
        get() = prefs.getBoolean("safari_tab_bar_bottom", true)
        set(v) { prefs.edit().putBoolean("safari_tab_bar_bottom", v).apply() }

    var landscapeTabBar: Boolean
        get() = prefs.getBoolean("landscape_tab_bar", true)
        set(v) { prefs.edit().putBoolean("landscape_tab_bar", v).apply() }

    var websiteTinting: Boolean
        get() = prefs.getBoolean("website_tinting", true)
        set(v) { prefs.edit().putBoolean("website_tinting", v).apply() }

    var blockAllCookies: Boolean
        get() = prefs.getBoolean("block_all_cookies", false)
        set(v) { prefs.edit().putBoolean("block_all_cookies", v).apply() }

    var fraudWarning: Boolean
        get() = prefs.getBoolean("fraud_warning", true)
        set(v) { prefs.edit().putBoolean("fraud_warning", v).apply() }

    var darkWebPages: Boolean
        get() = prefs.getBoolean("dark_web_pages", false)
        set(v) { prefs.edit().putBoolean("dark_web_pages", v).apply() }

    var desktopUserAgent: Boolean
        get() = prefs.getBoolean("desktop_ua", false)
        set(v) { prefs.edit().putBoolean("desktop_ua", v).apply() }

    var favoritesExpanded: Boolean
        get() = prefs.getBoolean("favorites_expanded", false)
        set(v) { prefs.edit().putBoolean("favorites_expanded", v).apply() }

    var gxReleaseFilter: String
        get() = prefs.getString("gx_release_filter", "ALL") ?: "ALL"
        set(v) { prefs.edit().putString("gx_release_filter", v).apply() }

    var operaFeedCategory: String
        get() = prefs.getString("opera_feed_cat", "For you") ?: "For you"
        set(v) { prefs.edit().putString("opera_feed_cat", v).apply() }

    var arcSpace: String
        get() = prefs.getString("arc_space", "Personal") ?: "Personal"
        set(v) { prefs.edit().putString("arc_space", v).apply() }

    var vivaldiFolder: String
        get() = prefs.getString("vivaldi_folder", "Speed Dial") ?: "Speed Dial"
        set(v) { prefs.edit().putString("vivaldi_folder", v).apply() }

    // --- Real Privacy & Content Blocking Counters ---
    fun getPrivacyStats(): PrivacyStats = PrivacyStats(
        trackersBlocked = prefs.getLong("stat_trackers_blocked", 0L),
        adsBlocked = prefs.getLong("stat_ads_blocked", 0L)
    )

    fun recordTrackerBlocked(isAd: Boolean = false) {
        val key = if (isAd) "stat_ads_blocked" else "stat_trackers_blocked"
        prefs.edit().putLong(key, prefs.getLong(key, 0L) + 1L).apply()
    }

    fun resetPrivacyStats() {
        prefs.edit().putLong("stat_trackers_blocked", 0L).putLong("stat_ads_blocked", 0L).apply()
    }

    // --- Core Settings ---
    var mode: VoidMode
        get() = VoidMode.fromId(prefs.getString("void_mode", VoidMode.CLASSIC.id))
        set(v) { prefs.edit().putString("void_mode", v.id).apply() }

    var themeMode: Int // 0 = Auto (profile native / system), 1 = Dark, 2 = Light
        get() = prefs.getInt("themeMode", 0)
        set(v) { prefs.edit().putInt("themeMode", v.coerceIn(0, 2)).apply() }

    var searchEngine: String
        get() = prefs.getString("engine", "Google") ?: "Google"
        set(v) { prefs.edit().putString("engine", v).apply() }

    var customSearchTemplate: String
        get() = prefs.getString("custom_search", "") ?: ""
        set(v) { prefs.edit().putString("custom_search", v.trim()).apply() }

    var wallpaperIndex: Int
        get() = prefs.getInt("wall", 0)
        set(v) { prefs.edit().putInt("wall", v).apply() }

    var showClock: Boolean
        get() = prefs.getBoolean("clock", true)
        set(v) { prefs.edit().putBoolean("clock", v).apply() }

    var voidLogo: Int // 1..4
        get() = prefs.getInt("void_logo", 1).coerceIn(1, 4)
        set(v) { prefs.edit().putInt("void_logo", v.coerceIn(1, 4)).apply() }

    var launchAnim: Int // 1..4
        get() = prefs.getInt("launch_anim", voidLogo).coerceIn(1, 4)
        set(v) { prefs.edit().putInt("launch_anim", v.coerceIn(1, 4)).apply() }

    var launchSplashEnabled: Boolean
        get() = prefs.getBoolean("launch_splash", true)
        set(v) { prefs.edit().putBoolean("launch_splash", v).apply() }

    var launchSoundEnabled: Boolean
        get() = prefs.getBoolean("launch_sound", false)
        set(v) { prefs.edit().putBoolean("launch_sound", v).apply() }

    // --- Interactive First-Launch Tutorial State ---
    val tutorialVersion: Int get() = 2

    var tutorialCompleted: Boolean
        get() = prefs.getBoolean("tutorial_completed", false)
        set(v) { prefs.edit().putBoolean("tutorial_completed", v).apply() }

    var tutorialSkipped: Boolean
        get() = prefs.getBoolean("tutorial_skipped", false)
        set(v) { prefs.edit().putBoolean("tutorial_skipped", v).apply() }

    var tutorialLastStep: Int
        get() = prefs.getInt("tutorial_last_step", 0).coerceIn(0, 7)
        set(v) { prefs.edit().putInt("tutorial_last_step", v.coerceIn(0, 7)).apply() }

    var tutorialSeenVersion: Int
        get() = prefs.getInt("tutorial_seen_version", 0)
        set(v) { prefs.edit().putInt("tutorial_seen_version", v).apply() }

    var tutorialLang: String
        get() = prefs.getString("tutorial_lang", "") ?: ""
        set(v) { prefs.edit().putString("tutorial_lang", v).apply() }

    var blockPopups: Boolean
        get() = prefs.getBoolean("block_popups", true)
        set(v) { prefs.edit().putBoolean("block_popups", v).apply() }

    var blockNotifications: Boolean
        get() = prefs.getBoolean("block_notifications", true)
        set(v) { prefs.edit().putBoolean("block_notifications", v).apply() }

    var blockAutoplay: Boolean
        get() = prefs.getBoolean("block_autoplay", false)
        set(v) { prefs.edit().putBoolean("block_autoplay", v).apply() }

    var fontScalePercent: Int
        get() = prefs.getInt("font_scale", 100).coerceIn(70, 175)
        set(v) { prefs.edit().putInt("font_scale", v.coerceIn(70, 175)).apply() }

    var trackingProtection: Boolean
        get() = prefs.getBoolean("tracking_protection", true)
        set(v) { prefs.edit().putBoolean("tracking_protection", v).apply() }

    var aiProviderId: String
        get() = prefs.getString("ai_provider_id", "openai") ?: "openai"
        set(v) { prefs.edit().putString("ai_provider_id", v).apply() }

    var aiCustomBaseUrl: String
        get() = prefs.getString("ai_custom_url", "") ?: ""
        set(v) { prefs.edit().putString("ai_custom_url", v.trim()).apply() }

    var aiModel: String
        get() = prefs.getString("ai_model", "") ?: ""
        set(v) { prefs.edit().putString("ai_model", v.trim()).apply() }

    var aiConfirmExternal: Boolean
        get() = prefs.getBoolean("ai_confirm_external", true)
        set(v) { prefs.edit().putBoolean("ai_confirm_external", v).apply() }

    var aiAutoSpeak: Boolean
        get() = prefs.getBoolean("ai_auto_speak", false)
        set(v) { prefs.edit().putBoolean("ai_auto_speak", v).apply() }

    // --- Tabs Persistence ---
    fun saveTabs(urls: List<String>, titles: List<String>, groups: List<String>, pins: List<Boolean>, currentIdx: Int) {
        val arr = JSONArray()
        for (i in urls.indices) {
            arr.put(
                JSONObject()
                    .put("url", urls[i])
                    .put("title", titles.getOrElse(i) { "" })
                    .put("group", groups.getOrElse(i) { "" })
                    .put("pin", pins.getOrElse(i) { false })
            )
        }
        prefs.edit()
            .putString("tabs_v2", arr.toString())
            .putInt("current", currentIdx.coerceAtLeast(0))
            .apply()
    }

    data class RestoredTab(val url: String, val title: String, val group: String, val pinned: Boolean)

    fun loadTabs(): Pair<List<RestoredTab>, Int> {
        val list = mutableListOf<RestoredTab>()
        val rawV2 = prefs.getString("tabs_v2", null)
        if (rawV2 != null) {
            val arr = runCatching { JSONArray(rawV2) }.getOrDefault(JSONArray())
            for (i in 0 until arr.length()) {
                val o = arr.optJSONObject(i) ?: continue
                val u = o.optString("url")
                if (u.isBlank() || VoidUrls.isSafeUrl(u)) {
                    list.add(RestoredTab(u, o.optString("title"), o.optString("group"), o.optBoolean("pin")))
                }
            }
        } else {
            val urls = runCatching { JSONArray(prefs.getString("tabs", "[]")) }.getOrDefault(JSONArray())
            val grps = runCatching { JSONArray(prefs.getString("groups", "[]")) }.getOrDefault(JSONArray())
            for (i in 0 until urls.length()) {
                val u = urls.optString(i)
                if (u.isBlank() || VoidUrls.isSafeUrl(u)) {
                    list.add(RestoredTab(u, "", grps.optString(i), false))
                }
            }
        }
        return list to prefs.getInt("current", 0)
    }

    // --- Recently Closed Tabs ---
    fun getClosedTabs(): List<ClosedTabEntry> {
        val arr = runCatching { JSONArray(prefs.getString("closed_tabs", "[]")) }.getOrDefault(JSONArray())
        return (0 until arr.length()).mapNotNull { i ->
            val o = arr.optJSONObject(i) ?: return@mapNotNull null
            ClosedTabEntry(o.optString("url"), o.optString("title"), o.optString("group"), o.optBoolean("pin"))
        }
    }

    fun pushClosedTab(entry: ClosedTabEntry) {
        if (entry.url.isBlank()) return
        val next = (listOf(entry) + getClosedTabs().filter { it.url != entry.url }).take(20)
        val arr = JSONArray()
        next.forEach { arr.put(JSONObject().put("url", it.url).put("title", it.title).put("group", it.group).put("pin", it.pinned)) }
        prefs.edit().putString("closed_tabs", arr.toString()).apply()
    }

    fun popClosedTab(): ClosedTabEntry? {
        val cur = getClosedTabs()
        if (cur.isEmpty()) return null
        val first = cur.first()
        val arr = JSONArray()
        cur.drop(1).forEach { arr.put(JSONObject().put("url", it.url).put("title", it.title).put("group", it.group).put("pin", it.pinned)) }
        prefs.edit().putString("closed_tabs", arr.toString()).apply()
        return first
    }

    // --- Quick Links ---
    fun getQuickLinks(): List<QuickLink> {
        val arr = runCatching { JSONArray(prefs.getString("quick_links", "[]")) }.getOrDefault(JSONArray())
        return (0 until arr.length()).mapNotNull { i ->
            val o = arr.optJSONObject(i) ?: return@mapNotNull null
            val u = o.optString("url")
            if (!VoidUrls.isSafeUrl(u)) null else QuickLink(o.optString("id"), o.optString("title", VoidUrls.hostOf(u)), u)
        }
    }

    fun saveQuickLinks(items: List<QuickLink>) {
        val arr = JSONArray()
        items.take(24).forEach { arr.put(JSONObject().put("id", it.id).put("title", it.title).put("url", it.url)) }
        prefs.edit().putString("quick_links", arr.toString()).apply()
    }

    // --- Bookmarks ---
    fun getBookmarks(): List<BookmarkEntry> {
        val arr = runCatching { JSONArray(prefs.getString("marks_v2", "[]")) }.getOrDefault(JSONArray())
        return (0 until arr.length()).mapNotNull { i ->
            val o = arr.optJSONObject(i) ?: return@mapNotNull null
            val u = o.optString("url")
            if (!VoidUrls.isSafeUrl(u)) null
            else BookmarkEntry(u, o.optString("title", VoidUrls.hostOf(u)), o.optString("folder", ""))
        }
    }

    fun saveBookmarks(items: List<BookmarkEntry>) {
        val arr = JSONArray()
        items.take(5000).forEach { arr.put(JSONObject().put("url", it.url).put("title", it.title).put("folder", it.folder)) }
        prefs.edit().putString("marks_v2", arr.toString()).apply()
    }

    fun upsertBookmark(entry: BookmarkEntry) {
        if (!VoidUrls.isSafeUrl(entry.url)) return
        val rest = getBookmarks().filter { it.url != entry.url }
        saveBookmarks(listOf(entry) + rest)
    }

    fun removeBookmark(url: String) = saveBookmarks(getBookmarks().filter { it.url != url })

    fun exportBookmarksJson(): String {
        val arr = JSONArray()
        getBookmarks().forEach { arr.put(JSONObject().put("url", it.url).put("title", it.title).put("folder", it.folder)) }
        return JSONObject().put("format", "void-bookmarks-v1").put("items", arr).toString(2)
    }

    fun importBookmarksText(raw: String): Int {
        val existing = getBookmarks().toMutableList()
        val seen = existing.map { it.url }.toMutableSet()
        var added = 0
        runCatching {
            val root = JSONObject(raw)
            val items = root.optJSONArray("items") ?: JSONArray()
            for (i in 0 until items.length()) {
                val o = items.optJSONObject(i) ?: continue
                val u = o.optString("url")
                if (VoidUrls.isSafeUrl(u) && seen.add(u)) {
                    existing.add(0, BookmarkEntry(u, o.optString("title", VoidUrls.hostOf(u)), o.optString("folder", "")))
                    added++
                }
            }
        }
        if (added == 0) {
            val rx = Regex("<A[^>]+HREF=[\"'](https?://[^\"']+)[\"'][^>]*>([^<]*)</A>", RegexOption.IGNORE_CASE)
            for (m in rx.findAll(raw)) {
                val u = m.groupValues[1]
                val t = m.groupValues[2].trim().ifBlank { VoidUrls.hostOf(u) }
                if (VoidUrls.isSafeUrl(u) && seen.add(u)) {
                    existing.add(0, BookmarkEntry(u, t, "Импорт"))
                    added++
                }
            }
        }
        if (added > 0) saveBookmarks(existing)
        return added
    }

    // --- Reading List ---
    fun getReadingList(): List<ReadingListEntry> {
        val arr = runCatching { JSONArray(prefs.getString("reading_list_v1", "[]")) }.getOrDefault(JSONArray())
        return (0 until arr.length()).mapNotNull { i ->
            val o = arr.optJSONObject(i) ?: return@mapNotNull null
            val u = o.optString("url")
            if (!VoidUrls.isSafeUrl(u)) null
            else ReadingListEntry(u, o.optString("title", VoidUrls.hostOf(u)), o.optLong("ts"), o.optBoolean("read"))
        }
    }

    fun saveReadingList(items: List<ReadingListEntry>) {
        val arr = JSONArray()
        items.take(500).forEach {
            arr.put(JSONObject().put("url", it.url).put("title", it.title).put("ts", it.savedAt).put("read", it.read))
        }
        prefs.edit().putString("reading_list_v1", arr.toString()).apply()
    }

    fun addReadingList(url: String, title: String) {
        if (!VoidUrls.isSafeUrl(url)) return
        val next = listOf(ReadingListEntry(url, title.ifBlank { VoidUrls.hostOf(url) })) + getReadingList().filter { it.url != url }
        saveReadingList(next)
    }

    // --- Per-Site Permissions ---
    fun getSitePermissions(): List<SitePermissionEntry> {
        val arr = runCatching { JSONArray(prefs.getString("site_perms_v1", "[]")) }.getOrDefault(JSONArray())
        return (0 until arr.length()).mapNotNull { i ->
            val o = arr.optJSONObject(i) ?: return@mapNotNull null
            val h = o.optString("host")
            if (h.isBlank()) null
            else SitePermissionEntry(h, o.optBoolean("autoplay"), o.optBoolean("popups"), o.optBoolean("notif"))
        }
    }

    fun saveSitePermission(entry: SitePermissionEntry) {
        val next = listOf(entry) + getSitePermissions().filter { it.host != entry.host }
        val arr = JSONArray()
        next.take(200).forEach {
            arr.put(JSONObject().put("host", it.host).put("autoplay", it.autoplayAllowed).put("popups", it.popupsAllowed).put("notif", it.notificationsAllowed))
        }
        prefs.edit().putString("site_perms_v1", arr.toString()).apply()
    }

    fun removeSitePermission(host: String) {
        val next = getSitePermissions().filter { it.host != host }
        val arr = JSONArray()
        next.forEach {
            arr.put(JSONObject().put("host", it.host).put("autoplay", it.autoplayAllowed).put("popups", it.popupsAllowed).put("notif", it.notificationsAllowed))
        }
        prefs.edit().putString("site_perms_v1", arr.toString()).apply()
    }

    // --- History ---
    fun getHistory(): List<HistoryEntry> {
        val arr = runCatching { JSONArray(prefs.getString("history_v2", "[]")) }.getOrDefault(JSONArray())
        return (0 until arr.length()).mapNotNull { i ->
            val o = arr.optJSONObject(i) ?: return@mapNotNull null
            val u = o.optString("url")
            if (!VoidUrls.isSafeUrl(u)) null
            else HistoryEntry(u, o.optString("title", VoidUrls.hostOf(u)), o.optLong("ts", 0L))
        }
    }

    fun recordHistory(url: String, title: String) {
        if (!VoidUrls.isSafeUrl(url)) return
        val next = (listOf(HistoryEntry(url, title.ifBlank { VoidUrls.hostOf(url) }, System.currentTimeMillis())) +
            getHistory().filter { it.url != url }).take(1000)
        saveHistory(next)
    }

    fun updateHistoryTitle(url: String, title: String) {
        if (title.isBlank()) return
        val cur = getHistory().toMutableList()
        val idx = cur.indexOfFirst { it.url == url }
        if (idx >= 0) {
            cur[idx] = cur[idx].copy(title = title)
            saveHistory(cur)
        }
    }

    fun removeHistoryItem(url: String) = saveHistory(getHistory().filter { it.url != url })

    fun clearHistorySince(sinceEpochMs: Long) {
        if (sinceEpochMs <= 0L) saveHistory(emptyList())
        else saveHistory(getHistory().filter { it.timestamp < sinceEpochMs })
    }

    private fun saveHistory(items: List<HistoryEntry>) {
        val arr = JSONArray()
        items.forEach { arr.put(JSONObject().put("url", it.url).put("title", it.title).put("ts", it.timestamp)) }
        prefs.edit().putString("history_v2", arr.toString()).apply()
    }

    // --- Downloads ---
    fun getDownloads(): List<DownloadEntry> {
        val arr = runCatching { JSONArray(prefs.getString("downloads_v2", "[]")) }.getOrDefault(JSONArray())
        return (0 until arr.length()).mapNotNull { i ->
            val o = arr.optJSONObject(i) ?: return@mapNotNull null
            val st = runCatching { DownloadStatus.valueOf(o.optString("status", "COMPLETED")) }.getOrDefault(DownloadStatus.COMPLETED)
            DownloadEntry(
                id = o.optLong("id"),
                name = o.optString("name"),
                url = o.optString("url"),
                mimeType = o.optString("mime", "application/octet-stream"),
                localPath = o.optString("path"),
                contentUri = o.optString("uri"),
                bytesDownloaded = o.optLong("bytes"),
                totalBytes = o.optLong("total", -1L),
                supportsRange = o.optBoolean("range"),
                status = if (st == DownloadStatus.RUNNING) DownloadStatus.PAUSED else st,
                error = o.optString("err"),
                createdAt = o.optLong("ts")
            )
        }
    }

    fun saveDownloads(items: List<DownloadEntry>) {
        val arr = JSONArray()
        items.take(200).forEach { d ->
            arr.put(
                JSONObject()
                    .put("id", d.id)
                    .put("name", d.name)
                    .put("url", d.url)
                    .put("mime", d.mimeType)
                    .put("path", d.localPath)
                    .put("uri", d.contentUri)
                    .put("bytes", d.bytesDownloaded)
                    .put("total", d.totalBytes)
                    .put("range", d.supportsRange)
                    .put("status", d.status.name)
                    .put("err", d.error)
                    .put("ts", d.createdAt)
            )
        }
        prefs.edit().putString("downloads_v2", arr.toString()).apply()
    }

    // --- Offline Pages ---
    fun getOfflinePages(): List<OfflinePageEntry> {
        val arr = runCatching { JSONArray(prefs.getString("offline_pages", "[]")) }.getOrDefault(JSONArray())
        return (0 until arr.length()).mapNotNull { i ->
            val o = arr.optJSONObject(i) ?: return@mapNotNull null
            OfflinePageEntry(o.optString("id"), o.optString("url"), o.optString("title"), o.optString("file"), o.optLong("ts"))
        }
    }

    fun saveOfflinePages(items: List<OfflinePageEntry>) {
        val arr = JSONArray()
        items.take(100).forEach { p ->
            arr.put(JSONObject().put("id", p.id).put("url", p.url).put("title", p.title).put("file", p.fileName).put("ts", p.savedAt))
        }
        prefs.edit().putString("offline_pages", arr.toString()).apply()
    }

    // --- Hotkeys & Custom Actions ---
    fun getHotkeyOverrides(): Map<String, String> {
        val obj = runCatching { JSONObject(prefs.getString("hotkeys_v2", "{}") ?: "{}") }.getOrDefault(JSONObject())
        val map = mutableMapOf<String, String>()
        obj.keys().forEach { k -> map[k] = obj.optString(k) }
        return map
    }

    fun saveHotkeyOverrides(map: Map<String, String>) {
        val obj = JSONObject()
        map.forEach { (k, v) -> obj.put(k, v) }
        prefs.edit().putString("hotkeys_v2", obj.toString()).apply()
    }

    fun getCustomActions(): List<CustomHotkeyAction> {
        val arr = runCatching { JSONArray(prefs.getString("custom_hotkeys_v2", "[]")) }.getOrDefault(JSONArray())
        return (0 until arr.length()).mapNotNull { i ->
            val o = arr.optJSONObject(i) ?: return@mapNotNull null
            CustomHotkeyAction(
                id = o.optString("id"),
                label = o.optString("label"),
                actionType = o.optString("type"),
                target = o.optString("target"),
                shortcut = o.optString("shortcut")
            )
        }
    }

    fun saveCustomActions(items: List<CustomHotkeyAction>) {
        val arr = JSONArray()
        items.take(40).forEach { a ->
            arr.put(
                JSONObject()
                    .put("id", a.id)
                    .put("label", a.label)
                    .put("type", a.actionType)
                    .put("target", a.target)
                    .put("shortcut", a.shortcut)
            )
        }
        prefs.edit().putString("custom_hotkeys_v2", arr.toString()).apply()
    }
}
