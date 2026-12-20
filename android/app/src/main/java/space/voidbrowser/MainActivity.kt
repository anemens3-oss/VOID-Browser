package space.voidbrowser

import android.app.AlertDialog
import android.app.PictureInPictureParams
import android.content.*
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.Color
import android.graphics.Typeface
import android.net.Uri
import android.os.Build
import android.os.Bundle
import android.os.Environment
import android.provider.MediaStore
import android.speech.RecognizerIntent
import android.speech.tts.TextToSpeech
import android.text.InputType
import android.text.TextUtils
import android.util.Log
import android.util.Rational
import android.view.*
import android.view.inputmethod.EditorInfo
import android.widget.*
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import org.mozilla.geckoview.*
import java.io.File
import java.io.FileOutputStream
import java.text.SimpleDateFormat
import java.util.*
import java.util.concurrent.Executors

/**
 * VOID Browser Mobile 2.0 — Single-Activity GeckoView 162 shell uniting
 * 11 GENUINELY DISTINCT structural mobile profiles sharing ONE VOID Browser Core.
 *
 * Only the active profile's layout hierarchy is inflated at any moment (lazy, low RAM).
 * Switching profiles preserves all open tabs, sessions, history, bookmarks, reading list,
 * downloads, extensions, AI chats, and privacy statistics.
 */
class MainActivity : ComponentActivity(), VoidMobileCallbacks {
    companion object {
        private const val TAG = "VOID"
    }

    private var runtime: GeckoRuntime? = null
    private var engineReady = false

    private lateinit var store: VoidStore
    private lateinit var keyStore: VoidKeyStore
    private lateinit var aiEngine: VoidAiEngine
    private lateinit var downloader: VoidDownloads
    private val ioPool = Executors.newCachedThreadPool()

    private val tabs = mutableListOf<Tab>()
    private lateinit var active: Tab
    private val savedShots = mutableMapOf<Tab, Bitmap>()
    private val aiHistory = mutableListOf<AiChatMessage>()
    private var downloadsListRef: LinearLayout? = null
    private var downloadsDialogRef: AlertDialog? = null
    private var tts: TextToSpeech? = null
    private var pendingVoiceCallback: ((String) -> Unit)? = null
    private var pendingFileCallback: ((Uri?) -> Unit)? = null
    private var pendingExportContent: String? = null
    private var chooseBookmarkImport = false

    private lateinit var spec: MobileProfileSpec
    private lateinit var pal: VoidPalette
    private lateinit var rootFrame: FrameLayout
    private lateinit var shell: LinearLayout
    private lateinit var topSlot: FrameLayout
    private lateinit var bottomSlot: FrameLayout
    private lateinit var progressBar: ProgressBar
    private lateinit var statusStrip: TextView
    private lateinit var findBar: LinearLayout
    private lateinit var findInput: EditText
    private lateinit var landingScroll: ScrollView
    private lateinit var homeColumn: LinearLayout
    private lateinit var geckoView: GeckoView

    private val openDocLauncher = registerForActivityResult(ActivityResultContracts.OpenDocument()) { uri ->
        if (chooseBookmarkImport) {
            chooseBookmarkImport = false
            if (uri != null) {
                ioPool.execute {
                    val text = runCatching { contentResolver.openInputStream(uri)?.bufferedReader()?.use { it.readText() } }.getOrNull().orEmpty()
                    val added = if (text.isNotBlank()) store.importBookmarksText(text) else 0
                    runOnUiThread { toast("Импортировано закладок: $added") }
                }
            }
            return@registerForActivityResult
        }
        val cb = pendingFileCallback; pendingFileCallback = null; cb?.invoke(uri)
    }

    private val createDocLauncher = registerForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        val content = pendingExportContent; pendingExportContent = null
        if (uri != null && content != null) {
            ioPool.execute {
                runCatching {
                    contentResolver.openOutputStream(uri)?.bufferedWriter()?.use { it.write(content) }
                    runOnUiThread { toast("Закладки экспортированы") }
                }.onFailure { runOnUiThread { toast("Не удалось сохранить файл") } }
            }
        }
    }

    private val voiceLauncher = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { res ->
        val cb = pendingVoiceCallback; pendingVoiceCallback = null
        if (res.resultCode == RESULT_OK) {
            val spoken = res.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull().orEmpty()
            if (spoken.isNotBlank()) cb?.invoke(spoken)
        }
    }

    private fun dp(v: Int): Int = VoidTheme.dp(this, v)
    private fun toast(msg: String) = Toast.makeText(this, msg, Toast.LENGTH_SHORT).show()
    private fun isTablet(): Boolean = resources.configuration.screenWidthDp >= 600
    private fun isSystemDark(): Boolean =
        (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
    private fun vBox() = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
    private fun hBox() = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }

    private fun cardBtn(label: String, onClick: () -> Unit): Button = Button(this).apply {
        text = label; isAllCaps = false; textSize = 14f; setTextColor(pal.ink)
        gravity = Gravity.START or Gravity.CENTER_VERTICAL
        setPadding(dp(14), dp(10), dp(14), dp(10))
        background = VoidTheme.ripple(this@MainActivity, pal.card, 12, pal.accentSoft)
        stateListAnimator = null; setOnClickListener { onClick() }
    }

    // --- VoidMobileCallbacks contract ---
    override val activeUrl: String get() = if (::active.isInitialized) active.url else ""
    override val activeTitle: String get() = if (::active.isInitialized) active.title else ""
    override val activeIncognito: Boolean get() = ::active.isInitialized && active.incognito
    override val canGoBack: Boolean get() = ::active.isInitialized && active.back
    override val canGoForward: Boolean get() = ::active.isInitialized && active.forward
    override val tabCount: Int get() = tabs.size
    override val tabsSummary: List<Triple<String, Boolean, Boolean>>
        get() = tabs.map { t ->
            Triple(t.title.ifBlank { VoidUrls.hostOf(t.url).ifBlank { "New Tab" } }, ::active.isInitialized && t === active, t.incognito)
        }

    override fun navigate(raw: String) {
        val engine = if (activeIncognito) "DuckDuckGo" else store.searchEngine
        val url = VoidUrls.resolveNavigationInput(raw, engine, store.customSearchTemplate)
            ?: return toast("Недопустимый адрес")
        active.url = url
        ensureSessionOpen(active)
        refreshChrome()
        geckoView.requestFocus()
        runCatching { active.session.loadUri(url) }
    }

    override fun focusAddress() {
        val inp = EditText(this).apply {
            setSingleLine(); setText(activeUrl); selectAll()
            hint = "Поиск (${store.searchEngine}) или адрес…"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            setTextColor(pal.ink); setHintTextColor(pal.muted)
        }
        val dlg = AlertDialog.Builder(this)
            .setTitle("${spec.shortName} — Переход")
            .setView(inp)
            .setPositiveButton("Перейти") { _, _ -> navigate(inp.text.toString()) }
            .setNeutralButton("AI") { _, _ -> openAi() }
            .setNegativeButton("Отмена", null)
            .create()
        inp.setOnEditorActionListener { _, _, _ -> dlg.dismiss(); navigate(inp.text.toString()); true }
        dlg.show(); inp.requestFocus()
    }

    override fun goBack() { if (::active.isInitialized && active.back) active.session.goBack() }
    override fun goForward() { if (::active.isInitialized && active.forward) active.session.goForward() }
    override fun reload() { if (::active.isInitialized) active.session.reload() }
    override fun shareCurrent() { if (activeUrl.isNotBlank()) shareText(activeUrl) else toast("Откройте страницу") }
    override fun openNewTab(incognito: Boolean) { openTab(incognito = incognito) }
    override fun selectTabAt(index: Int) { tabs.getOrNull(index)?.let { selectTab(it) } }
    override fun closeTabAt(index: Int) { tabs.getOrNull(index)?.let { closeTab(it) } }
    override fun openAddons() { VoidAddons.showDialog(this, pal, runtime?.webExtensionController, ioPool) { toast(it) } }
    override fun openPermissions() { VoidProfileScreens.showSitePermissions(this, store, activeUrl, runtime) { toast(it) } }
    override fun openSearchEngines() { VoidProfileScreens.showSearchEngines(this, store, { refreshHome() }) { toast(it) } }
    override fun toggleIncognito() { openTab(incognito = true) }
    override fun refreshHome() { if (::landingScroll.isInitialized) renderHome() }
    override fun voiceSearch() {
        launchVoiceInput { spoken -> navigate(spoken) }
    }

    override fun openMenu() {
        VoidProfileMenus.show(
            ctx = this, spec = spec, pal = pal, store = store, cb = this,
            onAddBookmark = {
                if (activeUrl.isNotBlank() && !activeIncognito) {
                    store.upsertBookmark(BookmarkEntry(activeUrl, activeTitle.ifBlank { VoidUrls.hostOf(activeUrl) }))
                    toast("Добавлено в закладки")
                } else toast("Откройте обычный сайт")
            },
            onAddReadingList = {
                if (activeUrl.isNotBlank()) {
                    store.addReadingList(activeUrl, activeTitle)
                    toast("Добавлено в список чтения")
                } else toast("Откройте страницу")
            },
            onFindInPage = { toggleFindBar(true) },
            onReader = { openReaderMode() },
            onTranslate = { translateCurrentPage() },
            onQr = { showQrDialog() },
            onScreenshot = { takeScreenshot() },
            onOffline = { openOfflinePagesDialog() },
            onToggleDesktopUa = {
                store.desktopUserAgent = !store.desktopUserAgent
                toast(if (store.desktopUserAgent) "Версия для ПК (новые вкладки)" else "Мобильная версия")
            }
        )
    }

    override fun openAi() = openAiSheet()

    override fun openProfilePicker() {
        VoidProfileScreens.showProfilePicker(this, store, isSystemDark()) {
            applyActiveProfile(rebuild = true)
            toast("Профиль: ${spec.name}")
        }
    }

    override fun openSettings() {
        VoidProfileScreens.showSettings(
            activity = this, spec = spec, pal = pal, store = store,
            onProfileChanged = { openProfilePicker() },
            onThemeChanged = { applyActiveProfile(rebuild = true) },
            onOpenSearchEngines = { openSearchEngines() },
            onOpenPermissions = { openPermissions() },
            onOpenBranding = { openBrandingDialog() },
            onOpenHotkeys = { openHotkeysDialog() },
            onOpenAddons = { openAddons() },
            onOpenTutorial = { VoidTutorial.show(this, store) },
            onOpenAbout = { VoidProfileScreens.showAbout(this, spec) },
            onOpenAiSettings = { openAiSettingsDialog() }
        )
    }

    private fun createTabSession(incognito: Boolean): GeckoSession {
        val settings = GeckoSessionSettings.Builder()
            .usePrivateMode(incognito)
            .useTrackingProtection(store.trackingProtection)
            .userAgentMode(if (store.desktopUserAgent) GeckoSessionSettings.USER_AGENT_MODE_DESKTOP else GeckoSessionSettings.USER_AGENT_MODE_MOBILE)
            .build()
        return GeckoSession(settings)
    }

    private inner class Tab(
        val incognito: Boolean,
        var url: String = "",
        var title: String = "",
        var group: String = "",
        var pinned: Boolean = false
    ) {
        var back = false
        var forward = false
        var progress = 0
        var hibernated = false
        var session: GeckoSession = createTabSession(incognito)
        init { wireSession(this) }
    }

    private fun wireSession(tab: Tab) {
        val s = tab.session
        s.navigationDelegate = object : GeckoSession.NavigationDelegate {
            override fun onLocationChange(session: GeckoSession, url: String?, permissions: MutableList<GeckoSession.PermissionDelegate.ContentPermission>, gesture: Boolean) {
                if (!url.isNullOrBlank() && VoidUrls.isSafeUrl(url)) {
                    tab.url = url
                    if (!tab.incognito) store.recordHistory(url, tab.title)
                    if (::active.isInitialized && tab === active) refreshChrome()
                    persistTabs()
                }
            }
            override fun onCanGoBack(session: GeckoSession, can: Boolean) {
                tab.back = can; if (::active.isInitialized && tab === active) rebuildBarsOnly()
            }
            override fun onCanGoForward(session: GeckoSession, can: Boolean) {
                tab.forward = can; if (::active.isInitialized && tab === active) rebuildBarsOnly()
            }
            override fun onLoadRequest(session: GeckoSession, request: GeckoSession.NavigationDelegate.LoadRequest): GeckoResult<AllowOrDeny>? {
                if (request.target == GeckoSession.NavigationDelegate.TARGET_WINDOW_NEW && store.blockPopups && !request.hasUserGesture) {
                    return GeckoResult.fromValue(AllowOrDeny.DENY)
                }
                return if (VoidUrls.isSafeUrl(request.uri)) null else GeckoResult.fromValue(AllowOrDeny.DENY)
            }
            override fun onNewSession(session: GeckoSession, uri: String): GeckoResult<GeckoSession>? {
                if (!VoidUrls.isSafeUrl(uri)) return null
                window.decorView.post { openTab(uri, tab.incognito) }
                return null
            }
        }

        // Real ContentBlocking counter feeding Brave Privacy Hub, Firefox Shield Pill, and Safari Privacy Report!
        s.contentBlockingDelegate = object : ContentBlocking.Delegate {
            override fun onContentBlocked(session: GeckoSession, event: ContentBlocking.BlockEvent) {
                store.recordTrackerBlocked(isAd = (event.antiTrackingCategory and ContentBlocking.AntiTracking.AD) != 0)
            }
        }

        s.progressDelegate = object : GeckoSession.ProgressDelegate {
            override fun onProgressChange(session: GeckoSession, progress: Int) {
                tab.progress = progress
                if (::active.isInitialized && tab === active) {
                    progressBar.progress = progress
                    progressBar.visibility = if (progress in 1..99 && tab.url.isNotEmpty()) View.VISIBLE else View.GONE
                }
            }
        }

        s.contentDelegate = object : GeckoSession.ContentDelegate {
            override fun onTitleChange(session: GeckoSession, title: String?) {
                tab.title = title.orEmpty()
                if (!tab.incognito && tab.url.isNotBlank() && tab.title.isNotBlank()) {
                    store.updateHistoryTitle(tab.url, tab.title)
                }
                persistTabs()
            }
            override fun onContextMenu(session: GeckoSession, screenX: Int, screenY: Int, element: GeckoSession.ContentDelegate.ContextElement) {
                val src = element.srcUri; val link = element.linkUri
                val opts = mutableListOf<Pair<String, () -> Unit>>()
                if (!src.isNullOrBlank() && VoidUrls.isSafeUrl(src)) {
                    opts.add("Сохранить изображение" to {
                        downloader.startUrlDownload(src, VoidUrls.sanitizeFileName(src, "image.jpg"))
                        toast("Загрузка изображения начата")
                    })
                    opts.add("Открыть изображение" to { openTab(src, tab.incognito) })
                    opts.add("Копировать ссылку" to { copyText(src, "Ссылка скопирована") })
                    opts.add("Поделиться ссылкой" to { shareText(src) })
                }
                if (!link.isNullOrBlank() && VoidUrls.isSafeUrl(link)) {
                    opts.add("Открыть в фоновой вкладке" to { openTab(link, tab.incognito, selectNow = false) })
                    opts.add("Открыть в ${spec.privateName}" to { openTab(link, true) })
                    opts.add("Копировать ссылку" to { copyText(link, "Ссылка скопирована") })
                }
                if (opts.isNotEmpty()) showMenuDialog("Меню страницы", opts)
            }
            override fun onExternalResponse(session: GeckoSession, response: WebResponse) {
                val body = response.body ?: return
                val name = VoidUrls.sanitizeFileName(response.uri)
                val mime = response.headers["content-type"] ?: response.headers["Content-Type"] ?: "application/octet-stream"
                val len = response.headers["content-length"]?.toLongOrNull() ?: response.headers["Content-Length"]?.toLongOrNull() ?: -1L
                AlertDialog.Builder(this@MainActivity)
                    .setTitle("Скачать файл?").setMessage(name)
                    .setNegativeButton("Отмена") { _, _ -> runCatching { body.close() } }
                    .setOnCancelListener { runCatching { body.close() } }
                    .setPositiveButton("Скачать") { _, _ ->
                        downloader.saveFromStream(name, response.uri, mime, body, len) { done ->
                            runOnUiThread {
                                if (done.status == DownloadStatus.COMPLETED) toast("Скачано: ${done.name}")
                                else if (done.status == DownloadStatus.FAILED) toast("Ошибка: ${done.error}")
                            }
                        }
                    }.show()
            }
            override fun onFullScreen(session: GeckoSession, fullScreen: Boolean) {
                val hide = if (fullScreen) View.GONE else View.VISIBLE
                topSlot.visibility = hide
                bottomSlot.visibility = hide
                if (::rootFrame.isInitialized) {
                    runCatching {
                        val ctl = WindowCompat.getInsetsController(window, rootFrame)
                        if (fullScreen) ctl.hide(WindowInsetsCompat.Type.systemBars())
                        else ctl.show(WindowInsetsCompat.Type.systemBars())
                    }
                }
            }
        }

        s.permissionDelegate = object : GeckoSession.PermissionDelegate {
            override fun onContentPermissionRequest(session: GeckoSession, perm: GeckoSession.PermissionDelegate.ContentPermission): GeckoResult<Int> {
                val host = VoidUrls.hostOf(tab.url)
                val siteOverride = store.getSitePermissions().find { it.host == host }
                return when (perm.permission) {
                    GeckoSession.PermissionDelegate.PERMISSION_AUTOPLAY_AUDIBLE,
                    GeckoSession.PermissionDelegate.PERMISSION_AUTOPLAY_INAUDIBLE ->
                        GeckoResult.fromValue(
                            if (siteOverride?.autoplayAllowed == true || !store.blockAutoplay) GeckoSession.PermissionDelegate.ContentPermission.VALUE_ALLOW
                            else GeckoSession.PermissionDelegate.ContentPermission.VALUE_DENY
                        )
                    GeckoSession.PermissionDelegate.PERMISSION_DESKTOP_NOTIFICATION ->
                        GeckoResult.fromValue(
                            if (siteOverride?.notificationsAllowed == true || !store.blockNotifications) GeckoSession.PermissionDelegate.ContentPermission.VALUE_ALLOW
                            else GeckoSession.PermissionDelegate.ContentPermission.VALUE_DENY
                        )
                    else -> GeckoResult.fromValue(GeckoSession.PermissionDelegate.ContentPermission.VALUE_DENY)
                }
            }
        }

        s.promptDelegate = object : GeckoSession.PromptDelegate {
            override fun onFilePrompt(session: GeckoSession, prompt: GeckoSession.PromptDelegate.FilePrompt): GeckoResult<GeckoSession.PromptDelegate.PromptResponse> {
                if (session !== active.session || pendingFileCallback != null) return GeckoResult.fromValue(prompt.dismiss())
                val result = GeckoResult<GeckoSession.PromptDelegate.PromptResponse>()
                val originUrl = tab.url
                pendingFileCallback = { uri ->
                    result.complete(if (uri == null || session !== active.session || originUrl != tab.url) prompt.dismiss() else prompt.confirm(this@MainActivity, uri))
                }
                openDocLauncher.launch(arrayOf("*/*"))
                return result
            }
        }
    }

    private fun copyText(value: String, msg: String) {
        getSystemService(ClipboardManager::class.java)?.setPrimaryClip(ClipData.newPlainText("VOID", value))
        toast(msg)
    }

    private fun shareText(value: String) {
        startActivity(Intent.createChooser(Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"; putExtra(Intent.EXTRA_TEXT, value)
        }, "Поделиться"))
    }

    private fun showMenuDialog(title: String, items: List<Pair<String, () -> Unit>>) {
        AlertDialog.Builder(this).setTitle(title)
            .setItems(items.map { it.first }.toTypedArray()) { _, i -> items[i].second() }
            .setNegativeButton("Закрыть", null).show()
    }

    private fun persistTabs() {
        if (!::active.isInitialized) return
        val normal = tabs.filter { !it.incognito }
        store.saveTabs(normal.map { it.url }, normal.map { it.title }, normal.map { it.group }, normal.map { it.pinned }, normal.indexOf(active).coerceAtLeast(0))
    }

    private fun ensureSessionOpen(tab: Tab) {
        val rt = runtime ?: return
        if (tab.hibernated) {
            tab.session = createTabSession(tab.incognito); wireSession(tab); tab.hibernated = false
        }
        if (!tab.session.isOpen) {
            runCatching {
                tab.session.open(rt)
                if (VoidUrls.isSafeUrl(tab.url)) tab.session.loadUri(tab.url)
            }.onFailure {
                Log.e(TAG, "Failed to open GeckoSession", it)
                toast("Ошибка вкладки: ${it.message ?: it.javaClass.simpleName}")
            }
        }
    }

    private fun selectTab(tab: Tab) {
        if (::active.isInitialized && active !== tab) {
            runCatching { active.session.setActive(false); geckoView.releaseSession() }
        }
        active = tab
        ensureSessionOpen(tab)
        geckoView.setSession(tab.session)
        tab.session.setActive(true)
        refreshChrome()
        persistTabs()
    }

    private fun openTab(url: String = "", incognito: Boolean = false, selectNow: Boolean = true, group: String = "", pinned: Boolean = false): Tab {
        val tab = Tab(incognito, url, "", group, pinned)
        tabs.add(tab)
        if (selectNow || !::active.isInitialized) selectTab(tab)
        else { ensureSessionOpen(tab); tab.session.setActive(false); refreshChrome(); persistTabs() }
        return tab
    }

    private fun closeTab(target: Tab = active) {
        if (!target.incognito && target.url.isNotBlank()) {
            store.pushClosedTab(ClosedTabEntry(target.url, target.title, target.group, target.pinned))
        }
        val wasActive = target === active
        tabs.remove(target); savedShots.remove(target)
        if (wasActive) {
            if (tabs.isEmpty()) openTab() else selectTab(tabs.last())
        } else { refreshChrome(); persistTabs() }
        runCatching { if (target.session.isOpen) target.session.close() }
    }

    private fun applyActiveProfile(rebuild: Boolean) {
        spec = VoidMobileProfiles.spec(store.mobileProfile)
        pal = VoidMobileProfiles.paletteFor(spec, VoidMobileProfiles.isDark(spec, store.themeMode, isSystemDark()))
        if (::rootFrame.isInitialized) rootFrame.setBackgroundColor(pal.bg)
        if (::shell.isInitialized) shell.setBackgroundColor(pal.bg)
        applySystemBars()
        if (rebuild && engineReady) {
            landingScroll.tag = null
            refreshChrome()
        }
    }

    private fun rebuildBarsOnly() {
        if (!engineReady || !::topSlot.isInitialized) return
        topSlot.removeAllViews()
        VoidMobileChrome.buildTopChrome(this, spec, pal, store, this)?.let { v ->
            topSlot.addView(v, FrameLayout.LayoutParams(-1, -2))
            topSlot.visibility = View.VISIBLE
        } ?: run { topSlot.visibility = View.GONE }

        bottomSlot.removeAllViews()
        bottomSlot.addView(VoidMobileChrome.buildBottomChrome(this, spec, pal, store, this), FrameLayout.LayoutParams(-1, -2))
    }

    private fun refreshChrome() {
        if (!engineReady || !::active.isInitialized) return
        val hasUrl = active.url.isNotEmpty()
        landingScroll.visibility = if (hasUrl) View.GONE else View.VISIBLE
        geckoView.visibility = if (hasUrl) View.VISIBLE else View.GONE
        if (!hasUrl) renderHome()
        rebuildBarsOnly()

        val badge = mutableListOf<String>()
        if (active.incognito) badge.add("◐ ${spec.privateName}")
        if (active.url.startsWith("http://")) badge.add("⚠ HTTP")
        if (active.pinned) badge.add("Закреплено")
        statusStrip.setBackgroundColor(pal.surface)
        statusStrip.setTextColor(pal.ink)
        statusStrip.text = badge.joinToString("  ·  ")
        statusStrip.visibility = if (badge.isEmpty()) View.GONE else View.VISIBLE
        progressBar.visibility = if (hasUrl && active.progress in 1..99) View.VISIBLE else View.GONE
    }

    private fun renderHome() {
        VoidMobileChrome.populateHome(this, spec, pal, store, landingScroll, homeColumn, this)
    }

    override fun openQuickLinkEditor(existing: QuickLink?) {
        val box = vBox().apply { setPadding(dp(18), dp(8), dp(18), dp(4)) }
        val tIn = EditText(this).apply { hint = "Название"; setText(existing?.title.orEmpty()); setSingleLine() }
        val uIn = EditText(this).apply { hint = "https://example.com"; setText(existing?.url.orEmpty()); setSingleLine(); inputType = InputType.TYPE_TEXT_VARIATION_URI }
        box.addView(tIn); box.addView(uIn)
        AlertDialog.Builder(this)
            .setTitle(if (existing == null) "Добавить ярлык" else "Изменить ярлык")
            .setView(box)
            .setNeutralButton(if (existing != null) "Удалить" else "") { _, _ ->
                if (existing != null) { store.saveQuickLinks(store.getQuickLinks().filter { it.id != existing.id }); renderHome() }
            }
            .setNegativeButton("Отмена", null)
            .setPositiveButton("Сохранить") { _, _ ->
                val url = VoidUrls.resolveNavigationInput(uIn.text.toString(), store.searchEngine) ?: return@setPositiveButton toast("Некорректный URL")
                val title = tIn.text.toString().trim().ifBlank { VoidUrls.hostOf(url) }
                val cur = store.getQuickLinks().toMutableList()
                if (existing != null) {
                    val idx = cur.indexOfFirst { it.id == existing.id }
                    if (idx >= 0) cur[idx] = existing.copy(title = title, url = url)
                } else cur.add(QuickLink("ql_${System.currentTimeMillis()}", title, url))
                store.saveQuickLinks(cur); renderHome()
            }.show()
    }

    // --- Profile-Aware Tab Manager (with duplicate, pin, group, close all, private, restore closed!) ---
    override fun openTabSwitcher() {
        val root = vBox().apply { setPadding(dp(12), dp(8), dp(12), dp(8)) }
        val search = EditText(this).apply { hint = "Поиск по вкладкам…"; setSingleLine(); setTextColor(pal.ink); setHintTextColor(pal.muted) }
        root.addView(search)
        val closed = store.getClosedTabs()
        var dlg: AlertDialog? = null
        if (closed.isNotEmpty()) {
            root.addView(cardBtn("↺ Восстановить: ${closed.first().title.ifBlank { VoidUrls.hostOf(closed.first().url) }}") {
                store.popClosedTab()?.let { c -> dlg?.dismiss(); openTab(c.url, false, true, c.group, c.pinned) }
            }, LinearLayout.LayoutParams(-1, dp(40)).apply { topMargin = dp(6); bottomMargin = dp(6) })
        }

        val isList = spec.tabLayout == TabLayoutStyle.VERTICAL_LIST
        val container = if (isList) vBox() else GridLayout(this).apply { columnCount = if (isTablet()) 3 else 2 }

        fun fill(filter: String) {
            container.removeAllViews()
            val list = tabs.sortedWith(compareByDescending<Tab> { it.pinned }.thenBy { it.group })
                .filter { filter.isBlank() || it.title.contains(filter, true) || it.url.contains(filter, true) || it.group.contains(filter, true) }
            list.forEach { tab ->
                val activeMark = tab === active
                val card = vBox().apply {
                    background = if (spec.chamfered) VoidProfileIcons.chamferedBox(this@MainActivity, pal.card, if (activeMark) spec.accent else pal.border, 6)
                    else VoidTheme.rounded(this@MainActivity, if (activeMark) pal.accentSoft else pal.card, spec.cornerDp.coerceAtMost(14), if (activeMark) spec.accent else pal.border)
                    setPadding(dp(8), dp(8), dp(8), dp(6))
                    setOnClickListener { dlg?.dismiss(); selectTab(tab) }
                }
                if (!isList) {
                    val shot = ImageView(this).apply {
                        val bmp = savedShots[tab]
                        if (bmp != null) { scaleType = ImageView.ScaleType.CENTER_CROP; setImageBitmap(bmp) }
                        else { scaleType = ImageView.ScaleType.CENTER_INSIDE; setImageDrawable(VoidProfileIcons.brandBadge(spec.id, dp(36))); setPadding(dp(14), dp(14), dp(14), dp(14)) }
                    }
                    card.addView(shot, LinearLayout.LayoutParams(-1, dp(64)))
                }
                val label = buildString {
                    if (tab.pinned) append("• ")
                    if (tab.incognito) append("◐ ")
                    if (tab.group.isNotBlank()) append("[${tab.group}] ")
                    append(tab.title.ifBlank { VoidUrls.hostOf(tab.url).ifBlank { "Новая вкладка" } })
                }
                card.addView(TextView(this).apply {
                    text = label; maxLines = 1; ellipsize = TextUtils.TruncateAt.END; textSize = 12.5f; setTextColor(pal.ink)
                })
                val ops = hBox()
                fun mini(txt: String, fn: () -> Unit) = TextView(this).apply {
                    text = txt; textSize = 11f; gravity = Gravity.CENTER; setTextColor(pal.muted)
                    setPadding(dp(6), dp(5), dp(6), dp(5)); setOnClickListener { fn() }
                }
                ops.addView(mini(if (tab.pinned) "Откр." else "Пин") { tab.pinned = !tab.pinned; persistTabs(); fill(search.text.toString()) }, LinearLayout.LayoutParams(0, -2, 1f))
                ops.addView(mini("Дубл.") { openTab(tab.url, tab.incognito, false, tab.group, false); fill(search.text.toString()) }, LinearLayout.LayoutParams(0, -2, 1f))
                ops.addView(mini("×") { closeTab(tab); if (tabs.isEmpty()) dlg?.dismiss() else fill(search.text.toString()) }, LinearLayout.LayoutParams(dp(34), -2))
                card.addView(ops)
                if (container is GridLayout) {
                    container.addView(card, GridLayout.LayoutParams().apply { width = 0; columnSpec = GridLayout.spec(GridLayout.UNDEFINED, 1f); setMargins(dp(4), dp(4), dp(4), dp(4)) })
                } else {
                    container.addView(card, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(6) })
                }
            }
        }
        root.addView(ScrollView(this).apply { addView(container) }, LinearLayout.LayoutParams(-1, dp(340)))
        search.addTextChangedListener(object : android.text.TextWatcher {
            override fun afterTextChanged(s: android.text.Editable?) = fill(s?.toString().orEmpty())
            override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
            override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
        })
        dlg = AlertDialog.Builder(this)
            .setTitle("${spec.shortName} · Вкладки (${tabs.size})")
            .setView(root)
            .setPositiveButton("+ Новая") { _, _ -> openTab() }
            .setNeutralButton(spec.privateName) { _, _ -> openTab(incognito = true) }
            .setNegativeButton("Закрыть все") { _, _ ->
                tabs.toList().forEach { runCatching { if (it.session.isOpen) it.session.close() } }
                tabs.clear(); savedShots.clear(); openTab()
            }.create()
        fill(""); dlg.show()

        if (activeUrl.isNotBlank() && !activeIncognito) {
            geckoView.capturePixels().accept({ bmp ->
                if (!isDestroyed && bmp != null && bmp.width > 0) {
                    val thumb = Bitmap.createScaledBitmap(bmp, 300, (300 * bmp.height / bmp.width).coerceAtLeast(100), true)
                    if (savedShots.size >= 14) savedShots.remove(savedShots.keys.first())
                    savedShots[active] = thumb
                    if (dlg.isShowing) fill(search.text.toString())
                }
            }, {})
        }
    }

    // --- Bookmarks, Reading List, History, Downloads ---
    override fun openBookmarks() {
        val box = vBox().apply { setPadding(dp(12), dp(8), dp(12), dp(8)) }
        val search = EditText(this).apply { hint = "Поиск закладок…"; setSingleLine() }
        val listBox = vBox()
        val topBtns = hBox()
        topBtns.addView(cardBtn("+ Сайт") {
            if (activeUrl.isNotBlank() && !activeIncognito) {
                store.upsertBookmark(BookmarkEntry(activeUrl, activeTitle.ifBlank { VoidUrls.hostOf(activeUrl) }))
                toast("Добавлено")
            } else toast("Откройте обычный сайт")
        }, LinearLayout.LayoutParams(0, dp(38), 1f).apply { marginEnd = dp(4) })
        topBtns.addView(cardBtn("Импорт") { chooseBookmarkImport = true; openDocLauncher.launch(arrayOf("application/json", "text/html", "*/*")) },
            LinearLayout.LayoutParams(0, dp(38), 1f).apply { marginEnd = dp(4) })
        topBtns.addView(cardBtn("Экспорт") { pendingExportContent = store.exportBookmarksJson(); createDocLauncher.launch("void-bookmarks.json") },
            LinearLayout.LayoutParams(0, dp(38), 1f))
        box.addView(search); box.addView(topBtns, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(6); bottomMargin = dp(6) })
        box.addView(ScrollView(this).apply { addView(listBox) }, LinearLayout.LayoutParams(-1, dp(320)))
        var dlg: AlertDialog? = null
        fun fill(q: String) {
            listBox.removeAllViews()
            val items = store.getBookmarks().filter { q.isBlank() || it.title.contains(q, true) || it.url.contains(q, true) }
            if (items.isEmpty()) { listBox.addView(TextView(this).apply { text = "Закладок пока нет"; setTextColor(pal.muted); setPadding(dp(8), dp(16), dp(8), dp(16)) }); return }
            items.forEach { bm ->
                val row = hBox()
                row.addView(cardBtn("${bm.title}\n${VoidUrls.hostOf(bm.url)}") { dlg?.dismiss(); navigate(bm.url) }.apply { textSize = 12.5f }, LinearLayout.LayoutParams(0, -2, 1f))
                row.addView(TextView(this).apply {
                    text = "×"; textSize = 18f; gravity = Gravity.CENTER; setTextColor(pal.muted)
                    setOnClickListener { store.removeBookmark(bm.url); fill(search.text.toString()) }
                }, LinearLayout.LayoutParams(dp(40), dp(40)))
                listBox.addView(row, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(4) })
            }
        }
        search.addTextChangedListener(object : android.text.TextWatcher {
            override fun afterTextChanged(s: android.text.Editable?) = fill(s?.toString().orEmpty())
            override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
            override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
        })
        dlg = AlertDialog.Builder(this).setTitle("Закладки").setView(box).setNegativeButton("Закрыть", null).create()
        fill(""); dlg.show()
    }

    override fun openReadingList() {
        val list = store.getReadingList()
        if (list.isEmpty()) return toast("Список чтения пуст")
        showMenuDialog("Список чтения (${list.size})", list.map { r ->
            "${if (r.read) "✓ " else ""}${r.title} (${VoidUrls.hostOf(r.url)})" to { navigate(r.url) }
        })
    }

    override fun openHistory() {
        val box = vBox().apply { setPadding(dp(12), dp(8), dp(12), dp(8)) }
        val search = EditText(this).apply { hint = "Поиск истории…"; setSingleLine() }
        val listBox = vBox()
        box.addView(search); box.addView(ScrollView(this).apply { addView(listBox) }, LinearLayout.LayoutParams(-1, dp(330)))
        val fmt = SimpleDateFormat("dd.MM HH:mm", Locale.getDefault())
        var dlg: AlertDialog? = null
        fun fill(q: String) {
            listBox.removeAllViews()
            val items = store.getHistory().filter { q.isBlank() || it.title.contains(q, true) || it.url.contains(q, true) }
            if (items.isEmpty()) { listBox.addView(TextView(this).apply { text = "История пуста"; setTextColor(pal.muted); setPadding(dp(8), dp(16), dp(8), dp(16)) }); return }
            items.take(100).forEach { h ->
                val row = hBox()
                val time = if (h.timestamp > 0) fmt.format(Date(h.timestamp)) else ""
                row.addView(cardBtn("${h.title}\n${VoidUrls.hostOf(h.url)}  $time") { dlg?.dismiss(); navigate(h.url) }.apply { textSize = 12f }, LinearLayout.LayoutParams(0, -2, 1f))
                row.addView(TextView(this).apply {
                    text = "×"; textSize = 18f; gravity = Gravity.CENTER; setTextColor(pal.muted)
                    setOnClickListener { store.removeHistoryItem(h.url); fill(search.text.toString()) }
                }, LinearLayout.LayoutParams(dp(40), dp(40)))
                listBox.addView(row, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(4) })
            }
        }
        search.addTextChangedListener(object : android.text.TextWatcher {
            override fun afterTextChanged(s: android.text.Editable?) = fill(s?.toString().orEmpty())
            override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
            override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
        })
        dlg = AlertDialog.Builder(this).setTitle("История").setView(box)
            .setNeutralButton("Очистить") { _, _ ->
                val now = System.currentTimeMillis()
                showMenuDialog("Очистить историю", listOf(
                    "Последний час" to { store.clearHistorySince(now - 3600_000L); fill("") },
                    "Последние 24 часа" to { store.clearHistorySince(now - 86_400_000L); fill("") },
                    "7 дней" to { store.clearHistorySince(now - 7 * 86_400_000L); fill("") },
                    "Вся история" to { store.clearHistorySince(0L); fill("") }
                ))
            }.setNegativeButton("Закрыть", null).create()
        fill(""); dlg.show()
    }

    override fun openDownloads() {
        val listBox = vBox().apply { setPadding(dp(12), dp(8), dp(12), dp(8)) }
        downloadsListRef = listBox
        val dlg = AlertDialog.Builder(this).setTitle("Загрузки VOID").setView(ScrollView(this).apply { addView(listBox) }).setNegativeButton("Закрыть", null).create()
        dlg.setOnDismissListener { downloadsListRef = null; downloadsDialogRef = null }
        downloadsDialogRef = dlg
        renderDownloadsList(downloader.snapshot())
        dlg.show()
    }

    private fun renderDownloadsList(entries: List<DownloadEntry>) {
        val box = downloadsListRef ?: return; box.removeAllViews()
        if (entries.isEmpty()) {
            box.addView(TextView(this).apply { text = "Загрузок пока нет"; setTextColor(pal.muted); setPadding(dp(8), dp(16), dp(8), dp(16)) })
            return
        }
        entries.forEach { d ->
            val card = vBox().apply { background = VoidTheme.rounded(this@MainActivity, pal.card, 12, pal.border); setPadding(dp(10), dp(8), dp(10), dp(8)) }
            val pct = if (d.totalBytes > 0) ((d.bytesDownloaded * 100) / d.totalBytes).toInt().coerceIn(0, 100) else -1
            val kb = d.bytesDownloaded / 1024
            card.addView(TextView(this).apply { text = d.name; textSize = 13.5f; setTextColor(pal.ink); maxLines = 1; ellipsize = TextUtils.TruncateAt.END })
            card.addView(TextView(this).apply {
                text = when (d.status) {
                    DownloadStatus.RUNNING -> if (pct >= 0) "$pct% ($kb КБ)" else "$kb КБ"
                    DownloadStatus.PAUSED -> "Пауза ($kb КБ)"
                    DownloadStatus.COMPLETED -> "Готово ($kb КБ)"
                    DownloadStatus.CANCELLED -> "Отменено"
                    DownloadStatus.FAILED -> "Ошибка: ${d.error}"
                }
                textSize = 11.5f; setTextColor(pal.muted)
            })
            val ops = hBox()
            when (d.status) {
                DownloadStatus.RUNNING -> {
                    if (d.supportsRange) ops.addView(cardBtn("Пауза") { downloader.pause(d.id) }.apply { textSize = 12f })
                    ops.addView(cardBtn("Отмена") { downloader.cancel(d.id) }.apply { textSize = 12f })
                }
                DownloadStatus.PAUSED, DownloadStatus.FAILED -> ops.addView(cardBtn("Повторить") { downloader.resumeOrRetry(d.id) }.apply { textSize = 12f })
                DownloadStatus.COMPLETED -> {
                    ops.addView(cardBtn("Открыть") { downloader.openIntent(d)?.let { runCatching { startActivity(it) }.onFailure { toast("Нет приложения") } } }.apply { textSize = 12f })
                    ops.addView(cardBtn("Поделиться") { downloader.shareIntent(d)?.let { startActivity(Intent.createChooser(it, "Поделиться")) } }.apply { textSize = 12f })
                }
                else -> {}
            }
            ops.addView(cardBtn("Удалить") { downloader.remove(d.id) }.apply { textSize = 12f })
            card.addView(ops)
            box.addView(card, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(8) })
        }
    }

    // --- VOID AI (Redesigned monochrome editorial sheet!) ---
    private fun openAiSheet(initialPrompt: String = "") {
        VoidAiRedesign.show(
            activity = this, aiEngine = aiEngine, store = store, history = aiHistory,
            activeUrl = activeUrl, activeTitle = activeTitle, initialPrompt = initialPrompt, ioPool = ioPool,
            onCommand = { cmd, arg -> executeAiCommand(cmd, arg) },
            onOpenUrl = { u -> openTab(u, activeIncognito) },
            onOpenSettings = { openAiSettingsDialog() },
            onVoice = { cb -> launchVoiceInput(cb) },
            onSpeak = { t -> speakText(t) },
            onCopy = { t, m -> copyText(t, m) }
        )
    }

    private fun executeAiCommand(cmd: String, arg: String) {
        when (cmd) {
            "open_url", "open_youtube_video" -> {
                val safe = VoidUrls.resolveNavigationInput(arg, store.searchEngine) ?: return
                if (store.aiConfirmExternal && VoidUrls.hostOf(safe) != VoidUrls.hostOf(activeUrl)) {
                    AlertDialog.Builder(this).setTitle("VOID AI — Открыть ссылку?").setMessage(safe)
                        .setNegativeButton("Отмена", null)
                        .setPositiveButton("Открыть") { _, _ -> openTab(safe, activeIncognito) }.show()
                } else openTab(safe, activeIncognito)
            }
            "new_tab" -> openTab()
            "close_tab" -> closeTab()
            "switch_tab_prev" -> if (tabs.size > 1) selectTab(tabs[(tabs.indexOf(active) - 1 + tabs.size) % tabs.size])
            "switch_tab_next" -> if (tabs.size > 1) selectTab(tabs[(tabs.indexOf(active) + 1) % tabs.size])
            "switch_mode_zen" -> { store.mobileProfile = MobileProfileId.ZEN; applyActiveProfile(true) }
            "switch_mode_classic" -> { store.mobileProfile = MobileProfileId.VOID; applyActiveProfile(true) }
            "reload" -> reload()
            "translate_page" -> translateCurrentPage()
            "reader_mode" -> openReaderMode()
        }
    }

    private fun launchVoiceInput(onText: (String) -> Unit) {
        pendingVoiceCallback = onText
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_PROMPT, "Говорите запрос…")
        }
        runCatching { voiceLauncher.launch(intent) }.onFailure { pendingVoiceCallback = null; toast("Голосовой ввод недоступен") }
    }

    private fun speakText(text: String) {
        if (tts == null) tts = TextToSpeech(this) { st -> if (st == TextToSpeech.SUCCESS) tts?.speak(text.take(800), TextToSpeech.QUEUE_FLUSH, null, "void_ai_tts") }
        else tts?.speak(text.take(800), TextToSpeech.QUEUE_FLUSH, null, "void_ai_tts")
    }

    private fun openAiSettingsDialog() {
        val box = vBox().apply { setPadding(dp(16), dp(8), dp(16), dp(8)) }
        val presets = aiEngine.catalog; val cur = aiEngine.activePreset()
        box.addView(cardBtn("Провайдер: ${cur.name}") {
            AlertDialog.Builder(this).setTitle("AI-провайдер").setItems(presets.map { it.name }.toTypedArray()) { _, i ->
                store.aiProviderId = presets[i].id; openAiSettingsDialog()
            }.show()
        })
        val keyIn = EditText(this).apply { hint = "API-ключ (${keyStore.masked("ai_${cur.id}")})"; inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD }
        val modelIn = EditText(this).apply { hint = "Модель (${cur.defaultModel})"; setText(store.aiModel) }
        val urlIn = EditText(this).apply { hint = "Base URL (Ollama / Custom)"; setText(store.aiCustomBaseUrl.ifBlank { cur.baseUrl }) }
        val statusTxt = TextView(this).apply { text = "Ключи шифруются через Android Keystore (AES-256-GCM)."; textSize = 11.5f; setTextColor(pal.muted) }
        listOf(keyIn, modelIn, urlIn, statusTxt).forEach { box.addView(it) }
        val btnRow = hBox()
        btnRow.addView(cardBtn("Модели") {
            ioPool.execute {
                val (models, err) = aiEngine.fetchModels()
                runOnUiThread {
                    if (models.isEmpty()) statusTxt.text = "✕ $err"
                    else AlertDialog.Builder(this).setTitle("Модели").setItems(models.toTypedArray()) { _, i -> modelIn.setText(models[i]) }.show()
                }
            }
        }, LinearLayout.LayoutParams(0, dp(40), 1f).apply { marginEnd = dp(4) })
        btnRow.addView(cardBtn("Проверить") {
            statusTxt.text = "Проверка…"; ioPool.execute {
                val r = aiEngine.testConnection()
                runOnUiThread { statusTxt.text = if (r.ok) "✓ Подключено: ${r.reply}" else "✕ ${r.error}" }
            }
        }, LinearLayout.LayoutParams(0, dp(40), 1f))
        box.addView(btnRow)
        AlertDialog.Builder(this).setTitle("Настройки VOID AI").setView(ScrollView(this).apply { addView(box) })
            .setNegativeButton("Отмена", null)
            .setPositiveButton("Сохранить") { _, _ ->
                if (keyIn.text.isNotBlank()) keyStore.putSecret("ai_${cur.id}", keyIn.text.toString())
                store.aiModel = modelIn.text.toString().trim()
                store.aiCustomBaseUrl = urlIn.text.toString().trim()
                toast("Сохранено")
            }.show()
    }

    // --- Extras: Reader, Offline, Translate, QR, Screenshot, Find, Branding, Hotkeys ---
    private fun openReaderMode() {
        val url = activeUrl
        if (!VoidUrls.isSafeUrl(url)) return toast("Откройте веб-страницу")
        toast("Готовим режим чтения…")
        ioPool.execute {
            val html = VoidReader.fetchHtml(url)
            val txt = html?.let { VoidReader.extractPlainText(it) }.orEmpty()
            runOnUiThread {
                if (txt.isBlank()) return@runOnUiThread toast("Не удалось извлечь текст")
                val tv = TextView(this).apply { text = txt; textSize = 16f * store.fontScalePercent / 100f; setTextColor(pal.ink); setPadding(dp(18), dp(14), dp(18), dp(18)); setLineSpacing(6f, 1.2f) }
                AlertDialog.Builder(this).setTitle(activeTitle.ifBlank { "Режим чтения" }).setView(ScrollView(this).apply { setBackgroundColor(pal.bg); addView(tv) })
                    .setPositiveButton("Офлайн") { _, _ -> ioPool.execute { VoidReader.saveOffline(this, store, url, activeTitle, html.orEmpty()); runOnUiThread { toast("Сохранено офлайн") } } }
                    .setNeutralButton("AI Пересказ") { _, _ -> openAiSheet("Кратко перескажи эту статью.") }
                    .setNegativeButton("Закрыть", null).show()
            }
        }
    }

    private fun openOfflinePagesDialog() {
        val pages = store.getOfflinePages()
        if (pages.isEmpty()) return toast("Нет офлайн-страниц")
        showMenuDialog("Офлайн-страницы", pages.map { p ->
            p.title to {
                AlertDialog.Builder(this).setTitle(p.title)
                    .setView(ScrollView(this).apply { addView(TextView(this@MainActivity).apply { text = VoidReader.readOfflineText(this@MainActivity, p).orEmpty(); setPadding(dp(16), dp(12), dp(16), dp(16)); textSize = 15f }) })
                    .setNegativeButton("Закрыть", null).show()
            }
        })
    }

    private fun translateCurrentPage() {
        if (!VoidUrls.isSafeUrl(activeUrl)) return toast("Откройте страницу")
        openTab("https://translate.google.com/translate?sl=auto&tl=ru&u=" + Uri.encode(activeUrl), activeIncognito)
    }

    private fun showQrDialog() {
        if (activeUrl.isBlank()) return toast("Откройте страницу")
        val bmp = VoidQr.generate(activeUrl, 640) ?: return toast("Ошибка QR")
        AlertDialog.Builder(this).setTitle("QR-код").setView(ImageView(this).apply { setImageBitmap(bmp); setPadding(dp(20), dp(20), dp(20), dp(8)) })
            .setPositiveButton("Поделиться") { _, _ -> shareText(activeUrl) }.setNegativeButton("Закрыть", null).show()
    }

    private fun takeScreenshot() {
        if (activeUrl.isBlank()) return toast("Откройте страницу")
        geckoView.capturePixels().accept({ bmp ->
            if (bmp == null) return@accept toast("Не удалось")
            ioPool.execute {
                val file = File(File(filesDir, "downloads").apply { mkdirs() }, "void-shot-${System.currentTimeMillis()}.png")
                runCatching {
                    FileOutputStream(file).use { bmp.compress(Bitmap.CompressFormat.PNG, 95, it) }
                    if (Build.VERSION.SDK_INT >= 29) {
                        val v = ContentValues().apply { put(MediaStore.MediaColumns.DISPLAY_NAME, file.name); put(MediaStore.MediaColumns.MIME_TYPE, "image/png"); put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/VOID") }
                        contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, v)?.let { u -> file.inputStream().use { inp -> contentResolver.openOutputStream(u)?.use { out -> inp.copyTo(out) } } }
                    }
                    runOnUiThread { toast("Сохранено: ${file.name}") }
                }.onFailure { runOnUiThread { toast("Ошибка сохранения") } }
            }
        }, { toast("Недоступно") })
    }

    private fun toggleFindBar(show: Boolean) {
        findBar.visibility = if (show) View.VISIBLE else View.GONE
        if (show) findInput.requestFocus() else active.session.finder.clear()
    }

    private fun openBrandingDialog() {
        val box = vBox().apply { setPadding(dp(16), dp(8), dp(16), dp(8)) }
        for (i in 1..4) {
            val row = hBox().apply {
                background = VoidTheme.ripple(this@MainActivity, if (store.voidLogo == i) pal.accentSoft else pal.card, 12, pal.accentSoft)
                setPadding(dp(10), dp(8), dp(10), dp(8))
                setOnClickListener {
                    store.voidLogo = i; store.launchAnim = i
                    VoidBranding.applyLauncherAlias(this@MainActivity, i)
                    refreshHome(); toast("Логотип $i · Анимация $i")
                }
            }
            row.addView(ImageView(this).apply { setImageResource(VoidBranding.logoRes(i)) }, LinearLayout.LayoutParams(dp(40), dp(40)))
            row.addView(TextView(this).apply { text = VoidBranding.logoNames[i - 1]; setTextColor(pal.ink); textSize = 13.5f; setPadding(dp(12), 0, 0, 0) }, LinearLayout.LayoutParams(0, -2, 1f))
            row.addView(TextView(this).apply { text = "▶"; textSize = 16f; setTextColor(pal.ink); setPadding(dp(10), dp(6), dp(10), dp(6)); setOnClickListener { VoidBranding.showSplashOverlay(this@MainActivity, rootFrame, i, store.launchSoundEnabled) {} } })
            box.addView(row, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(6) })
        }
        AlertDialog.Builder(this).setTitle("Логотип и запуск").setView(ScrollView(this).apply { addView(box) }).setPositiveButton("Готово", null).show()
    }

    private fun openHotkeysDialog() {
        val box = vBox().apply { setPadding(dp(14), dp(8), dp(14), dp(8)) }
        val bindings = VoidHotkeys.effectiveBindings(store)
        VoidHotkeys.labels.forEach { (id, lbl) ->
            box.addView(cardBtn("$lbl · ${bindings[id]?.ifBlank { "Не назначено" }}") {
                val inp = EditText(this).apply { setText(bindings[id].orEmpty()); setSingleLine() }
                AlertDialog.Builder(this).setTitle(lbl).setView(inp)
                    .setPositiveButton("Сохранить") { _, _ -> val m = store.getHotkeyOverrides().toMutableMap(); m[id] = inp.text.toString().trim(); store.saveHotkeyOverrides(m); openHotkeysDialog() }
                    .setNegativeButton("Отмена", null).show()
            }, LinearLayout.LayoutParams(-1, dp(42)).apply { topMargin = dp(4) })
        }
        AlertDialog.Builder(this).setTitle("Горячие клавиши").setView(ScrollView(this).apply { addView(box) })
            .setNeutralButton("Сброс") { _, _ -> store.saveHotkeyOverrides(emptyMap()) }.setNegativeButton("Закрыть", null).show()
    }

    private fun configureExtensions() {
        runtime?.webExtensionController?.setPromptDelegate(object : WebExtensionController.PromptDelegate {
            override fun onInstallPromptRequest(ext: WebExtension, permissions: Array<String>, origins: Array<String>, collection: Array<String>): GeckoResult<WebExtension.PermissionPromptResponse> {
                val result = GeckoResult<WebExtension.PermissionPromptResponse>()
                AlertDialog.Builder(this@MainActivity).setTitle(ext.metaData.name ?: "Дополнение")
                    .setMessage("Разрешения:\n" + (permissions + origins + collection).joinToString("\n"))
                    .setNegativeButton("Отмена") { _, _ -> result.complete(WebExtension.PermissionPromptResponse(false, false, false)) }
                    .setPositiveButton("Установить") { _, _ -> result.complete(WebExtension.PermissionPromptResponse(true, false, false)) }
                    .setOnCancelListener { result.complete(WebExtension.PermissionPromptResponse(false, false, false)) }.show()
                return result
            }
        })
    }

    private fun applySystemBars() {
        runCatching {
            if (Build.VERSION.SDK_INT < 35) {
                @Suppress("DEPRECATION") window.statusBarColor = pal.bg
                @Suppress("DEPRECATION") window.navigationBarColor = pal.surface
            }
            WindowCompat.getInsetsController(window, rootFrame).apply {
                isAppearanceLightStatusBars = !pal.dark
                isAppearanceLightNavigationBars = !pal.dark
            }
        }
    }

    private fun showEngineErrorScreen(error: Throwable) {
        engineReady = false
        val details = "${error.javaClass.name}: ${error.message}\n\n${Log.getStackTraceString(error).take(2600)}"
        val box = vBox().apply { gravity = Gravity.CENTER_HORIZONTAL; setPadding(dp(24), dp(48), dp(24), dp(36)) }
        box.addView(TextView(this).apply { text = "Не удалось запустить GeckoView"; textSize = 20f; setTextColor(pal.ink); gravity = Gravity.CENTER })
        box.addView(TextView(this).apply { text = details; textSize = 11.5f; typeface = Typeface.MONOSPACE; setTextColor(pal.danger); setPadding(dp(12), dp(12), dp(12), dp(12)); background = VoidTheme.rounded(this@MainActivity, pal.card, 12, pal.border); setTextIsSelectable(true) }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(16) })
        box.addView(cardBtn("Повторить запуск") { recreate() }, LinearLayout.LayoutParams(-1, dp(48)).apply { topMargin = dp(16) })
        box.addView(cardBtn("Скопировать диагностику") { copyText(details, "Скопировано") }, LinearLayout.LayoutParams(-1, dp(48)).apply { topMargin = dp(8) })
        rootFrame.removeAllViews(); rootFrame.addView(ScrollView(this).apply { addView(box) }, FrameLayout.LayoutParams(-1, -1))
    }

    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (engineReady && ::active.isInitialized && event.action == KeyEvent.ACTION_DOWN) {
            val combo = VoidHotkeys.formatEvent(event)
            if (combo != null) {
                val id = VoidHotkeys.effectiveBindings(store).entries.find { it.value == combo }?.key
                if (id != null) {
                    when (id) {
                        "new_tab" -> openTab(); "close_tab" -> closeTab(); "address" -> focusAddress()
                        "reload" -> reload(); "find" -> toggleFindBar(true); "ai" -> openAi()
                        "history" -> openHistory(); "bookmarks" -> openBookmarks(); "downloads" -> openDownloads()
                        "private_tab" -> openTab(incognito = true); "toggle_mode" -> openProfilePicker()
                        "back" -> goBack(); "forward" -> goForward()
                    }
                    return true
                }
            }
        }
        return super.dispatchKeyEvent(event)
    }

    override fun onPictureInPictureModeChanged(isInPictureInPictureMode: Boolean, newConfig: Configuration) {
        super.onPictureInPictureModeChanged(isInPictureInPictureMode, newConfig)
        if (!engineReady || !::topSlot.isInitialized) return
        topSlot.visibility = if (isInPictureInPictureMode) View.GONE else View.VISIBLE
        bottomSlot.visibility = if (isInPictureInPictureMode) View.GONE else View.VISIBLE
    }

    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (level >= ComponentCallbacks2.TRIM_MEMORY_BACKGROUND && ::active.isInitialized) {
            savedShots.entries.removeIf { it.key !== active }
            tabs.filter { it !== active && !it.hibernated && it.session.isOpen }.forEach { t ->
                runCatching { t.session.close() }; t.hibernated = true
            }
        }
    }

    private fun handleIntentExtras(intent: Intent?) {
        intent?.getStringExtra("profile")?.let { pId ->
            store.mobileProfile = MobileProfileId.fromId(pId)
            applyActiveProfile(rebuild = true)
        }
        if (intent?.getBooleanExtra("open_picker", false) == true) {
            rootFrame.post { if (!isDestroyed) openProfilePicker() }
        }
        if (intent?.getBooleanExtra("open_ai", false) == true) {
            rootFrame.post { if (!isDestroyed) openAi() }
        }
        if (intent?.getBooleanExtra("open_settings", false) == true) {
            rootFrame.post { if (!isDestroyed) openSettings() }
        }
        if (intent?.getBooleanExtra("open_tabs", false) == true) {
            rootFrame.post { if (!isDestroyed) openTabSwitcher() }
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Log.i(TAG, "MainActivity.onCreate start (API ${Build.VERSION.SDK_INT})")
        store = VoidStore(applicationContext)
        keyStore = VoidKeyStore(applicationContext)
        aiEngine = VoidAiEngine(keyStore, store)
        downloader = VoidDownloads(applicationContext, store) { list ->
            runOnUiThread { if (downloadsDialogRef?.isShowing == true) renderDownloadsList(list) }
        }
        intent?.getStringExtra("profile")?.let { store.mobileProfile = MobileProfileId.fromId(it) }
        spec = VoidMobileProfiles.spec(store.mobileProfile)
        pal = VoidMobileProfiles.paletteFor(spec, VoidMobileProfiles.isDark(spec, store.themeMode, isSystemDark()))

        // ALWAYS attach rootFrame BEFORE WindowCompat.getInsetsController (prevents Android 11+ DecorView NPE!)
        rootFrame = FrameLayout(this).apply { setBackgroundColor(pal.bg) }
        setContentView(rootFrame)
        applySystemBars()

        val rtResult = VoidRuntime.getOrCreate(applicationContext)
        val rt = rtResult.getOrNull() ?: run {
            showEngineErrorScreen(rtResult.exceptionOrNull() ?: IllegalStateException("GeckoRuntime null"))
            return
        }
        runtime = rt
        runCatching { configureExtensions() }

        val gv = runCatching { GeckoView(this) }.getOrElse { showEngineErrorScreen(it); return }
        geckoView = gv

        shell = vBox().apply { setBackgroundColor(pal.bg) }
        ViewCompat.setOnApplyWindowInsetsListener(shell) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }

        topSlot = FrameLayout(this).apply { visibility = View.GONE }
        bottomSlot = FrameLayout(this)
        statusStrip = TextView(this).apply { textSize = 11.5f; gravity = Gravity.CENTER; setPadding(dp(10), dp(3), dp(10), dp(3)); visibility = View.GONE }
        progressBar = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply { max = 100; visibility = View.GONE }

        findInput = EditText(this).apply { hint = "Поиск по странице…"; setSingleLine(); setTextColor(pal.ink) }
        findBar = hBox().apply {
            setBackgroundColor(pal.surface); setPadding(dp(8), dp(4), dp(8), dp(4)); visibility = View.GONE
            addView(findInput, LinearLayout.LayoutParams(0, -2, 1f))
            addView(cardBtn("↓") { active.session.finder.find(findInput.text.toString(), 0) }, LinearLayout.LayoutParams(dp(42), dp(38)))
            addView(cardBtn("↑") { active.session.finder.find(findInput.text.toString(), GeckoSession.FINDER_FIND_BACKWARDS) }, LinearLayout.LayoutParams(dp(42), dp(38)))
            addView(cardBtn("×") { toggleFindBar(false) }, LinearLayout.LayoutParams(dp(42), dp(38)))
        }

        homeColumn = vBox().apply { setPadding(dp(18), dp(16), dp(18), dp(24)) }
        landingScroll = ScrollView(this).apply { isFillViewport = true; addView(homeColumn) }
        val contentFrame = FrameLayout(this).apply {
            addView(landingScroll, FrameLayout.LayoutParams(-1, -1))
            addView(geckoView, FrameLayout.LayoutParams(-1, -1))
        }

        shell.addView(statusStrip, LinearLayout.LayoutParams(-1, -2))
        shell.addView(topSlot, LinearLayout.LayoutParams(-1, -2))
        shell.addView(progressBar, LinearLayout.LayoutParams(-1, dp(3)))
        shell.addView(findBar, LinearLayout.LayoutParams(-1, -2))
        shell.addView(contentFrame, LinearLayout.LayoutParams(-1, 0, 1f))
        shell.addView(bottomSlot, LinearLayout.LayoutParams(-1, -2))
        rootFrame.addView(shell, FrameLayout.LayoutParams(-1, -1))
        ViewCompat.requestApplyInsets(shell)
        engineReady = true

        runCatching {
            val (restored, curIdx) = store.loadTabs()
            restored.forEach { tabs.add(Tab(false, it.url, it.title, it.group, it.pinned)) }
            val deepLink = intent?.dataString
            when {
                deepLink != null && VoidUrls.isSafeUrl(deepLink) -> openTab(deepLink)
                tabs.isEmpty() -> openTab()
                else -> selectTab(tabs.getOrElse(curIdx) { tabs.first() })
            }
        }.onFailure { showEngineErrorScreen(it); return }

        val showTut = !store.tutorialCompleted && !store.tutorialSkipped && intent?.getBooleanExtra("skip_tutorial", false) != true
        if (store.launchSplashEnabled && savedInstanceState == null && intent?.getBooleanExtra("skip_splash", false) != true) {
            runCatching {
                VoidBranding.showSplashOverlay(this, rootFrame, store.launchAnim, store.launchSoundEnabled) {
                    if (showTut && !isFinishing && !isDestroyed) VoidTutorial.show(this, store)
                }
            }.onFailure { if (showTut && !isFinishing && !isDestroyed) VoidTutorial.show(this, store) }
        } else if (showTut && savedInstanceState == null) {
            rootFrame.post { if (!isFinishing && !isDestroyed) VoidTutorial.show(this, store) }
        }

        handleIntentExtras(intent)

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (!engineReady || !::active.isInitialized) { moveTaskToBack(true); return }
                when {
                    findBar.visibility == View.VISIBLE -> toggleFindBar(false)
                    active.back -> active.session.goBack()
                    tabs.size > 1 || active.incognito -> closeTab()
                    else -> moveTaskToBack(true)
                }
            }
        })
        Log.i(TAG, "MainActivity.onCreate complete (profile=${spec.id.id}, tabs=${tabs.size})")
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (!engineReady) return
        handleIntentExtras(intent)
        val link = intent.dataString
        if (link != null && VoidUrls.isSafeUrl(link)) openTab(link)
    }

    override fun onPause() {
        if (engineReady) { persistTabs(); if (::active.isInitialized && !active.hibernated) runCatching { active.session.setActive(false) } }
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        if (engineReady && ::active.isInitialized) { ensureSessionOpen(active); runCatching { active.session.setActive(true) } }
    }

    override fun onDestroy() {
        runCatching { tts?.shutdown() }
        runCatching { runtime?.webExtensionController?.setPromptDelegate(null) }
        if (::geckoView.isInitialized) runCatching { geckoView.releaseSession() }
        tabs.filter { it.session.isOpen }.forEach { runCatching { it.session.close() } }
        ioPool.shutdownNow()
        super.onDestroy()
    }
}
