package space.voidbrowser

import android.app.AlertDialog
import android.app.PictureInPictureParams
import android.content.*
import android.content.res.Configuration
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.RectF
import android.graphics.drawable.BitmapDrawable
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
import android.view.inputmethod.InputMethodManager
import android.widget.*
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.activity.result.contract.ActivityResultContracts
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import org.json.JSONObject
import org.mozilla.geckoview.*
import java.io.File
import java.io.FileOutputStream
import java.net.URL
import java.text.SimpleDateFormat
import java.util.*
import java.util.concurrent.Executors

/**
 * VOID Browser Android — Single-Activity GeckoView shell uniting:
 * VOID Classic & VOID Zen modes, full tab manager with memory hibernation,
 * bookmarks/history/downloads/offline/reader/QR/screenshots, VOID AI with
 * AndroidKeyStore-protected keys + safe command routing + voice input/TTS,
 * 4 VOID logos + Activity Aliases + 4 startup MP4 animations, and
 * physical/Bluetooth keyboard shortcut customization.
 */
class MainActivity : ComponentActivity() {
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
    private var aiDialogRef: AlertDialog? = null
    private var aiMsgListRef: LinearLayout? = null
    private var downloadsListRef: LinearLayout? = null
    private var downloadsDialogRef: AlertDialog? = null
    private var tts: TextToSpeech? = null
    private var pendingVoiceCallback: ((String) -> Unit)? = null
    private var pendingFileCallback: ((Uri?) -> Unit)? = null
    private var pendingExportContent: String? = null
    private var chooseBookmarkImport = false

    private lateinit var rootFrame: FrameLayout
    private lateinit var shell: LinearLayout
    private lateinit var progressBar: ProgressBar
    private lateinit var statusStrip: TextView
    private lateinit var findBar: LinearLayout
    private lateinit var findInput: EditText
    private lateinit var landingScroll: ScrollView
    private lateinit var homeColumn: LinearLayout
    private lateinit var geckoView: GeckoView
    private lateinit var classicBar: LinearLayout
    private lateinit var classicTools: LinearLayout
    private lateinit var addressInput: EditText
    private lateinit var backBtn: Button
    private lateinit var fwdBtn: Button
    private lateinit var tabCountBtn: Button
    private lateinit var modeBtn: Button
    private lateinit var zenPill: LinearLayout
    private lateinit var zenUrlLabel: TextView
    private lateinit var pal: VoidPalette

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
        val cb = pendingFileCallback
        pendingFileCallback = null
        cb?.invoke(uri)
    }

    private val createDocLauncher = registerForActivityResult(ActivityResultContracts.CreateDocument("application/json")) { uri ->
        val content = pendingExportContent
        pendingExportContent = null
        if (uri != null && content != null) {
            ioPool.execute {
                runCatching {
                    contentResolver.openOutputStream(uri)?.bufferedWriter()?.use { it.write(content) }
                    runOnUiThread { toast("Закладки экспортированы") }
                }.onFailure {
                    runOnUiThread { toast("Не удалось сохранить файл") }
                }
            }
        }
    }

    private val voiceLauncher = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { res ->
        val cb = pendingVoiceCallback
        pendingVoiceCallback = null
        if (res.resultCode == RESULT_OK) {
            val spoken = res.data?.getStringArrayListExtra(RecognizerIntent.EXTRA_RESULTS)?.firstOrNull().orEmpty()
            if (spoken.isNotBlank()) cb?.invoke(spoken)
        }
    }

    private fun dp(v: Int): Int = VoidTheme.dp(this, v)
    private fun toast(msg: String) = Toast.makeText(this, msg, Toast.LENGTH_SHORT).show()
    private fun isTablet(): Boolean = resources.configuration.screenWidthDp >= 600

    private fun vBox() = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL }
    private fun hBox() = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }

    private fun iconBtn(label: String, cd: String, onClick: () -> Unit): Button = Button(this).apply {
        text = label
        contentDescription = cd
        isAllCaps = false
        textSize = 15f
        minWidth = 0
        minimumWidth = 0
        minHeight = 0
        minimumHeight = 0
        setTextColor(pal.ink)
        setPadding(dp(8), 0, dp(8), 0)
        background = VoidTheme.flatRipple(pal.accentSoft)
        stateListAnimator = null
        setOnClickListener { onClick() }
    }

    private fun cardBtn(label: String, onClick: () -> Unit): Button = Button(this).apply {
        text = label
        isAllCaps = false
        textSize = 14f
        setTextColor(pal.ink)
        gravity = Gravity.START or Gravity.CENTER_VERTICAL
        setPadding(dp(14), dp(10), dp(14), dp(10))
        background = VoidTheme.ripple(this@MainActivity, pal.card, 14, pal.accentSoft)
        stateListAnimator = null
        setOnClickListener { onClick() }
    }

    private fun isDarkNow(): Boolean = when (store.themeMode) {
        1 -> true
        2 -> false
        else -> (resources.configuration.uiMode and Configuration.UI_MODE_NIGHT_MASK) == Configuration.UI_MODE_NIGHT_YES
    }

    private fun createTabSession(incognito: Boolean): GeckoSession {
        val settings = GeckoSessionSettings.Builder()
            .usePrivateMode(incognito)
            .useTrackingProtection(store.trackingProtection)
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
                tab.back = can
                if (::active.isInitialized && tab === active) refreshChrome()
            }

            override fun onCanGoForward(session: GeckoSession, can: Boolean) {
                tab.forward = can
                if (::active.isInitialized && tab === active) refreshChrome()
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

            override fun onContextMenu(
                session: GeckoSession,
                screenX: Int,
                screenY: Int,
                element: GeckoSession.ContentDelegate.ContextElement
            ) {
                val src = element.srcUri
                val link = element.linkUri
                val opts = mutableListOf<Pair<String, () -> Unit>>()
                if (!src.isNullOrBlank() && VoidUrls.isSafeUrl(src)) {
                    opts.add("Сохранить изображение" to {
                        downloader.startUrlDownload(src, VoidUrls.sanitizeFileName(src, "image.jpg"))
                        toast("Загрузка изображения начата")
                    })
                    opts.add("Открыть изображение" to { openTab(src, tab.incognito) })
                    opts.add("Копировать ссылку на изображение" to { copyText(src, "Ссылка скопирована") })
                    opts.add("Поделиться изображением (ссылка)" to { shareText(src) })
                }
                if (!link.isNullOrBlank() && VoidUrls.isSafeUrl(link)) {
                    opts.add("Открыть ссылку в фоновой вкладке" to { openTab(link, tab.incognito, selectNow = false) })
                    opts.add("Открыть ссылку в инкогнито" to { openTab(link, true) })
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
                    .setTitle("Скачать файл?")
                    .setMessage(name)
                    .setNegativeButton("Отмена") { _, _ -> runCatching { body.close() } }
                    .setOnCancelListener { runCatching { body.close() } }
                    .setPositiveButton("Скачать") { _, _ ->
                        downloader.saveFromStream(name, response.uri, mime, body, len) { done ->
                            runOnUiThread {
                                if (done.status == DownloadStatus.COMPLETED) toast("Скачано: ${done.name}")
                                else if (done.status == DownloadStatus.FAILED) toast("Ошибка загрузки: ${done.error}")
                            }
                        }
                    }
                    .show()
            }

            override fun onFullScreen(session: GeckoSession, fullScreen: Boolean) {
                val hide = if (fullScreen) View.GONE else View.VISIBLE
                classicBar.visibility = if (!fullScreen && store.mode == VoidMode.CLASSIC) View.VISIBLE else View.GONE
                classicTools.visibility = if (!fullScreen && store.mode == VoidMode.CLASSIC) View.VISIBLE else View.GONE
                zenPill.visibility = if (!fullScreen && store.mode == VoidMode.ZEN && tab.url.isNotEmpty()) View.VISIBLE else View.GONE
                statusStrip.visibility = if (fullScreen) View.GONE else statusStrip.visibility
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
            override fun onContentPermissionRequest(
                session: GeckoSession,
                perm: GeckoSession.PermissionDelegate.ContentPermission
            ): GeckoResult<Int> {
                return when (perm.permission) {
                    GeckoSession.PermissionDelegate.PERMISSION_AUTOPLAY_AUDIBLE,
                    GeckoSession.PermissionDelegate.PERMISSION_AUTOPLAY_INAUDIBLE ->
                        GeckoResult.fromValue(
                            if (store.blockAutoplay) GeckoSession.PermissionDelegate.ContentPermission.VALUE_DENY
                            else GeckoSession.PermissionDelegate.ContentPermission.VALUE_ALLOW
                        )
                    GeckoSession.PermissionDelegate.PERMISSION_DESKTOP_NOTIFICATION ->
                        GeckoResult.fromValue(
                            if (store.blockNotifications) GeckoSession.PermissionDelegate.ContentPermission.VALUE_DENY
                            else GeckoSession.PermissionDelegate.ContentPermission.VALUE_ALLOW
                        )
                    else -> GeckoResult.fromValue(GeckoSession.PermissionDelegate.ContentPermission.VALUE_DENY)
                }
            }
        }

        s.promptDelegate = object : GeckoSession.PromptDelegate {
            override fun onFilePrompt(
                session: GeckoSession,
                prompt: GeckoSession.PromptDelegate.FilePrompt
            ): GeckoResult<GeckoSession.PromptDelegate.PromptResponse> {
                if (session !== active.session || pendingFileCallback != null) {
                    return GeckoResult.fromValue(prompt.dismiss())
                }
                val result = GeckoResult<GeckoSession.PromptDelegate.PromptResponse>()
                val originUrl = tab.url
                pendingFileCallback = { uri ->
                    result.complete(
                        if (uri == null || session !== active.session || originUrl != tab.url) prompt.dismiss()
                        else prompt.confirm(this@MainActivity, uri)
                    )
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
            type = "text/plain"
            putExtra(Intent.EXTRA_TEXT, value)
        }, "Поделиться"))
    }

    private fun showMenuDialog(title: String, items: List<Pair<String, () -> Unit>>) {
        AlertDialog.Builder(this)
            .setTitle(title)
            .setItems(items.map { it.first }.toTypedArray()) { _, i -> items[i].second() }
            .setNegativeButton("Закрыть", null)
            .show()
    }

    private fun persistTabs() {
        if (!::active.isInitialized) return
        val normal = tabs.filter { !it.incognito }
        store.saveTabs(
            normal.map { it.url },
            normal.map { it.title },
            normal.map { it.group },
            normal.map { it.pinned },
            normal.indexOf(active).coerceAtLeast(0)
        )
    }

    private fun ensureSessionOpen(tab: Tab) {
        val rt = runtime ?: run {
            Log.e(TAG, "ensureSessionOpen called with null GeckoRuntime")
            return
        }
        if (tab.hibernated) {
            tab.session = createTabSession(tab.incognito)
            wireSession(tab)
            tab.hibernated = false
        }
        if (!tab.session.isOpen) {
            runCatching {
                tab.session.open(rt)
                if (VoidUrls.isSafeUrl(tab.url)) tab.session.loadUri(tab.url)
            }.onFailure {
                Log.e(TAG, "Failed to open GeckoSession", it)
                toast("Ошибка запуска вкладки: ${it.message ?: it.javaClass.simpleName}")
            }
        }
    }

    private fun selectTab(tab: Tab) {
        if (::active.isInitialized && active !== tab) {
            runCatching {
                active.session.setActive(false)
                geckoView.releaseSession()
            }
        }
        active = tab
        addressInput.clearFocus()
        ensureSessionOpen(tab)
        geckoView.setSession(tab.session)
        tab.session.setActive(true)
        refreshChrome()
        persistTabs()
    }

    private fun openTab(url: String = "", incognito: Boolean = false, selectNow: Boolean = true, group: String = "", pinned: Boolean = false): Tab {
        val tab = Tab(incognito, url, "", group, pinned)
        tabs.add(tab)
        if (selectNow || !::active.isInitialized) {
            selectTab(tab)
        } else {
            ensureSessionOpen(tab)
            tab.session.setActive(false)
            refreshChrome()
            persistTabs()
        }
        return tab
    }

    private fun closeTab(target: Tab = active) {
        if (!target.incognito && target.url.isNotBlank()) {
            store.pushClosedTab(ClosedTabEntry(target.url, target.title, target.group, target.pinned))
        }
        val wasActive = target === active
        tabs.remove(target)
        savedShots.remove(target)
        if (wasActive) {
            if (tabs.isEmpty()) openTab() else selectTab(tabs.last())
        } else {
            refreshChrome()
            persistTabs()
        }
        runCatching { if (target.session.isOpen) target.session.close() }
    }

    private fun navigate(raw: String) {
        val engine = if (active.incognito) "DuckDuckGo" else store.searchEngine
        val url = VoidUrls.resolveNavigationInput(raw, engine, store.customSearchTemplate)
        if (url == null) {
            toast("Недопустимый адрес")
            return
        }
        hideKeyboard()
        addressInput.clearFocus()
        active.url = url
        ensureSessionOpen(active)
        refreshChrome()
        geckoView.requestFocus()
        active.session.loadUri(url)
    }

    private fun hideKeyboard() {
        getSystemService(InputMethodManager::class.java)?.hideSoftInputFromWindow(addressInput.windowToken, 0)
    }

    private fun focusAddress() {
        if (store.mode == VoidMode.ZEN) showZenAddressDialog()
        else {
            addressInput.requestFocus()
            addressInput.selectAll()
            getSystemService(InputMethodManager::class.java)?.showSoftInput(addressInput, InputMethodManager.SHOW_IMPLICIT)
        }
    }

    private fun showZenAddressDialog() {
        val inp = EditText(this).apply {
            setSingleLine()
            setText(active.url)
            selectAll()
            hint = "Поиск или адрес…"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
        }
        val dlg = AlertDialog.Builder(this)
            .setTitle("VOID Zen — Переход")
            .setView(inp)
            .setPositiveButton("Перейти") { _, _ -> navigate(inp.text.toString()) }
            .setNeutralButton("AI") { _, _ -> openAiDialog() }
            .setNegativeButton("Отмена", null)
            .create()
        inp.setOnEditorActionListener { _, _, _ -> dlg.dismiss(); navigate(inp.text.toString()); true }
        dlg.show()
        inp.requestFocus()
    }

    private fun toggleMode() {
        store.mode = if (store.mode == VoidMode.CLASSIC) VoidMode.ZEN else VoidMode.CLASSIC
        refreshChrome()
        toast("Режим: ${store.mode.label}")
    }

    private fun refreshChrome() {
        val hasUrl = active.url.isNotEmpty()
        val zen = store.mode == VoidMode.ZEN
        tabCountBtn.text = tabs.size.toString()
        if (!addressInput.hasFocus()) addressInput.setText(active.url)
        backBtn.isEnabled = active.back
        fwdBtn.isEnabled = active.forward
        modeBtn.text = if (zen) "Zen" else "Cls"

        landingScroll.visibility = if (hasUrl) View.GONE else View.VISIBLE
        geckoView.visibility = if (hasUrl) View.VISIBLE else View.GONE
        if (!hasUrl) renderHome()

        classicBar.visibility = if (zen) View.GONE else View.VISIBLE
        classicTools.visibility = if (zen) View.GONE else View.VISIBLE
        zenPill.visibility = if (zen && hasUrl) View.VISIBLE else View.GONE
        zenUrlLabel.text = if (active.incognito) "◐ ${VoidUrls.hostOf(active.url)}" else VoidUrls.hostOf(active.url).ifBlank { "VOID Zen" }

        val badgeParts = mutableListOf<String>()
        if (active.incognito) badgeParts.add("◐ Инкогнито")
        if (active.url.startsWith("http://")) badgeParts.add("⚠ HTTP")
        if (active.pinned) badgeParts.add("Закреплено")
        statusStrip.text = badgeParts.joinToString("  ·  ")
        statusStrip.visibility = if (badgeParts.isEmpty()) View.GONE else View.VISIBLE
        progressBar.visibility = if (hasUrl && active.progress in 1..99) View.VISIBLE else View.GONE
    }

    // --- Home Screen ---
    private fun renderHome() {
        homeColumn.removeAllViews()
        val wallIdx = store.wallpaperIndex
        if (landingScroll.tag != wallIdx) {
            landingScroll.tag = wallIdx
            runCatching {
                val bmp = assets.open("bg$wallIdx.jpg").use {
                    BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = 2 })
                }
                if (bmp != null) {
                    landingScroll.background = object : BitmapDrawable(resources, bmp) {
                        override fun draw(canvas: Canvas) {
                            val r = maxOf(bounds.width().toFloat() / bmp.width, bounds.height().toFloat() / bmp.height)
                            val w = r * bmp.width
                            val h = r * bmp.height
                            canvas.drawBitmap(bmp, null, RectF((bounds.width() - w) / 2f, (bounds.height() - h) / 2f, (bounds.width() + w) / 2f, (bounds.height() + h) / 2f), paint)
                            canvas.drawColor(if (pal.dark) 0x99060C16.toInt() else 0x88EBF0F6.toInt())
                        }
                    }
                }
            }.onFailure { landingScroll.setBackgroundColor(pal.bg) }
        }

        // Top logo + brand mark
        val header = vBox().apply { gravity = Gravity.CENTER }
        header.addView(ImageView(this).apply {
            setImageResource(VoidBranding.logoRes(store.voidLogo))
            scaleType = ImageView.ScaleType.FIT_CENTER
            contentDescription = "VOID"
        }, LinearLayout.LayoutParams(dp(72), dp(72)))
        header.addView(TextView(this).apply {
            text = if (active.incognito) "VOID · Инкогнито" else "VOID"
            textSize = 22f
            letterSpacing = 0.25f
            setTextColor(Color.WHITE)
            gravity = Gravity.CENTER
        }, LinearLayout.LayoutParams(-2, -2).apply { topMargin = dp(6) })
        if (store.showClock) {
            header.addView(TextClock(this).apply {
                format24Hour = "HH:mm"
                format12Hour = "h:mm"
                textSize = 48f
                setTextColor(Color.WHITE)
                gravity = Gravity.CENTER
            }, LinearLayout.LayoutParams(-2, -2).apply { topMargin = dp(10) })
        }
        homeColumn.addView(header)

        // Search pill
        val searchPill = cardBtn("🔍  Поиск (${store.searchEngine}) или адрес сайта…") { focusAddress() }.apply {
            background = VoidTheme.ripple(this@MainActivity, 0xCC161C28.toInt(), 26, pal.accentSoft)
            setTextColor(Color.WHITE)
        }
        homeColumn.addView(searchPill, LinearLayout.LayoutParams(-1, dp(52)).apply { topMargin = dp(20) })

        // Quick Action Row
        val actionsRow = hBox().apply { setPadding(0, dp(14), 0, dp(6)) }
        listOf(
            "AI" to { openAiDialog() },
            "Закладки" to { openBookmarksDialog() },
            "История" to { openHistoryDialog() },
            "Загрузки" to { openDownloadsDialog() }
        ).forEach { (lbl, fn) ->
            actionsRow.addView(
                Button(this).apply {
                    text = lbl
                    isAllCaps = false
                    textSize = 12f
                    setTextColor(Color.WHITE)
                    background = VoidTheme.ripple(this@MainActivity, 0x99161C28.toInt(), 14, pal.accentSoft)
                    stateListAnimator = null
                    setOnClickListener { fn() }
                },
                LinearLayout.LayoutParams(0, dp(42), 1f).apply { setMargins(dp(3), 0, dp(3), 0) }
            )
        }
        homeColumn.addView(actionsRow)

        // Mode & Settings strip
        val modeRow = hBox().apply { setPadding(0, dp(4), 0, dp(12)) }
        modeRow.addView(
            Button(this).apply {
                text = "Режим: ${store.mode.label}"
                isAllCaps = false; textSize = 12f; setTextColor(Color.WHITE)
                background = VoidTheme.ripple(this@MainActivity, 0x802563EB.toInt(), 14, 0x44FFFFFF)
                stateListAnimator = null
                setOnClickListener { toggleMode() }
            },
            LinearLayout.LayoutParams(0, dp(38), 1f).apply { marginEnd = dp(6) }
        )
        modeRow.addView(
            Button(this).apply {
                text = "Настройки"
                isAllCaps = false; textSize = 12f; setTextColor(Color.WHITE)
                background = VoidTheme.ripple(this@MainActivity, 0x80161C28.toInt(), 14, pal.accentSoft)
                stateListAnimator = null
                setOnClickListener { openSettingsDialog() }
            },
            LinearLayout.LayoutParams(0, dp(38), 1f)
        )
        homeColumn.addView(modeRow)

        // Quick Links Grid (editable/reorderable!)
        val qlHead = hBox()
        qlHead.addView(TextView(this).apply { text = "Быстрые ссылки"; textSize = 13f; setTextColor(0xCCFFFFFF.toInt()) }, LinearLayout.LayoutParams(0, -2, 1f))
        qlHead.addView(Button(this).apply {
            text = "+"; textSize = 18f; setTextColor(Color.WHITE); minWidth = 0; minimumWidth = 0
            background = VoidTheme.flatRipple(0x44FFFFFF); stateListAnimator = null
            setOnClickListener { openQuickLinkEditor() }
        }, LinearLayout.LayoutParams(dp(40), dp(36)))
        homeColumn.addView(qlHead)

        val links = store.getQuickLinks()
        val cols = if (isTablet()) 4 else 2
        val grid = GridLayout(this).apply { columnCount = cols }
        links.forEachIndexed { idx, ql ->
            val tile = Button(this).apply {
                text = ql.title
                isAllCaps = false
                textSize = 13.5f
                maxLines = 1
                ellipsize = TextUtils.TruncateAt.END
                setTextColor(Color.WHITE)
                background = VoidTheme.ripple(this@MainActivity, 0xB818202E.toInt(), 14, pal.accentSoft)
                stateListAnimator = null
                setOnClickListener { navigate(ql.url) }
                setOnLongClickListener {
                    showMenuDialog(ql.title, listOf(
                        "Переместить вверх" to {
                            if (idx > 0) {
                                val m = links.toMutableList()
                                Collections.swap(m, idx, idx - 1)
                                store.saveQuickLinks(m)
                                renderHome()
                            }
                        },
                        "Переместить вниз" to {
                            if (idx < links.lastIndex) {
                                val m = links.toMutableList()
                                Collections.swap(m, idx, idx + 1)
                                store.saveQuickLinks(m)
                                renderHome()
                            }
                        },
                        "Изменить" to { openQuickLinkEditor(ql) },
                        "Удалить" to {
                            store.saveQuickLinks(links.filter { it.id != ql.id })
                            renderHome()
                        }
                    ))
                    true
                }
            }
            grid.addView(tile, GridLayout.LayoutParams().apply {
                width = 0
                height = dp(48)
                columnSpec = GridLayout.spec(GridLayout.UNDEFINED, 1f)
                setMargins(dp(4), dp(4), dp(4), dp(4))
            })
        }
        homeColumn.addView(grid)

        // Recently visited
        if (!active.incognito) {
            val recent = store.getHistory().take(4)
            if (recent.isNotEmpty()) {
                homeColumn.addView(TextView(this).apply {
                    text = "Недавние сайты"
                    textSize = 13f
                    setTextColor(0xCCFFFFFF.toInt())
                    setPadding(0, dp(16), 0, dp(6))
                })
                recent.forEach { h ->
                    homeColumn.addView(
                        Button(this).apply {
                            text = "${h.title.ifBlank { VoidUrls.hostOf(h.url) }}  ·  ${VoidUrls.hostOf(h.url)}"
                            isAllCaps = false; textSize = 13f; maxLines = 1; ellipsize = TextUtils.TruncateAt.END
                            gravity = Gravity.START or Gravity.CENTER_VERTICAL
                            setPadding(dp(14), 0, dp(14), 0)
                            setTextColor(Color.WHITE)
                            background = VoidTheme.ripple(this@MainActivity, 0x99161C28.toInt(), 12, pal.accentSoft)
                            stateListAnimator = null
                            setOnClickListener { navigate(h.url) }
                        },
                        LinearLayout.LayoutParams(-1, dp(42)).apply { topMargin = dp(4) }
                    )
                }
            }
        }
        VoidTheme.applyFadeSlideIn(homeColumn, 16f, 200L)
    }

    private fun openQuickLinkEditor(existing: QuickLink? = null) {
        val box = vBox().apply { setPadding(dp(18), dp(8), dp(18), dp(4)) }
        val tIn = EditText(this).apply { hint = "Название"; setText(existing?.title.orEmpty()); setSingleLine() }
        val uIn = EditText(this).apply { hint = "https://example.com"; setText(existing?.url.orEmpty()); setSingleLine(); inputType = InputType.TYPE_TEXT_VARIATION_URI }
        box.addView(tIn); box.addView(uIn)
        AlertDialog.Builder(this)
            .setTitle(if (existing == null) "Добавить быструю ссылку" else "Изменить ссылку")
            .setView(box)
            .setNegativeButton("Отмена", null)
            .setPositiveButton("Сохранить") { _, _ ->
                val url = VoidUrls.resolveNavigationInput(uIn.text.toString(), store.searchEngine)
                if (url == null) return@setPositiveButton toast("Некорректный URL")
                val title = tIn.text.toString().trim().ifBlank { VoidUrls.hostOf(url) }
                val cur = store.getQuickLinks().toMutableList()
                if (existing != null) {
                    val idx = cur.indexOfFirst { it.id == existing.id }
                    if (idx >= 0) cur[idx] = existing.copy(title = title, url = url)
                } else {
                    cur.add(QuickLink("ql_${System.currentTimeMillis()}", title, url))
                }
                store.saveQuickLinks(cur)
                renderHome()
            }.show()
    }

    // --- Tab Switcher ---
    private fun openTabSwitcher() {
        val root = vBox().apply { setPadding(dp(12), dp(8), dp(12), dp(8)) }
        val search = EditText(this).apply { hint = "Поиск среди открытых вкладок…"; setSingleLine() }
        root.addView(search)
        val grid = GridLayout(this).apply { columnCount = if (isTablet()) 3 else 2 }
        var dlg: AlertDialog? = null

        val closed = store.getClosedTabs()
        if (closed.isNotEmpty()) {
            root.addView(cardBtn("↺ Восстановить: ${closed.first().title.ifBlank { VoidUrls.hostOf(closed.first().url) }}") {
                store.popClosedTab()?.let { c ->
                    dlg?.dismiss()
                    openTab(c.url, false, true, c.group, c.pinned)
                }
            }, LinearLayout.LayoutParams(-1, dp(42)).apply { topMargin = dp(6); bottomMargin = dp(6) })
        }

        fun fill(filter: String) {
            grid.removeAllViews()
            val list = tabs.sortedWith(compareByDescending<Tab> { it.pinned }.thenBy { it.group })
                .filter { filter.isBlank() || it.title.contains(filter, true) || it.url.contains(filter, true) || it.group.contains(filter, true) }
            list.forEach { tab ->
                val card = vBox().apply {
                    background = VoidTheme.rounded(this@MainActivity, if (tab === active) pal.accentSoft else pal.card, 14, if (tab === active) pal.accent else pal.border)
                    setPadding(dp(6), dp(6), dp(6), dp(4))
                }
                val shot = ImageView(this).apply {
                    scaleType = ImageView.ScaleType.CENTER_CROP
                    val bmp = savedShots[tab]
                    if (bmp != null) setImageBitmap(bmp)
                    else {
                        scaleType = ImageView.ScaleType.CENTER_INSIDE
                        setImageResource(VoidBranding.logoRes(store.voidLogo))
                        setPadding(dp(16), dp(16), dp(16), dp(16))
                    }
                    setOnClickListener { dlg?.dismiss(); selectTab(tab) }
                }
                card.addView(shot, LinearLayout.LayoutParams(-1, dp(72)))
                val label = buildString {
                    if (tab.pinned) append("• ")
                    if (tab.incognito) append("◐ ")
                    if (tab.hibernated) append("[спящ.] ")
                    if (tab.group.isNotBlank()) append("[${tab.group}] ")
                    append(tab.title.ifBlank { VoidUrls.hostOf(tab.url).ifBlank { "Новая вкладка" } })
                }
                card.addView(TextView(this).apply {
                    text = label; maxLines = 1; ellipsize = TextUtils.TruncateAt.END; textSize = 12.5f; setTextColor(pal.ink)
                    setPadding(dp(4), dp(4), dp(4), dp(2))
                    setOnClickListener { dlg?.dismiss(); selectTab(tab) }
                })
                val ops = hBox()
                ops.addView(iconBtn(if (tab.pinned) "Откр." else "Пин", "Закрепить") {
                    tab.pinned = !tab.pinned; persistTabs(); fill(search.text.toString())
                }.apply { textSize = 11f }, LinearLayout.LayoutParams(0, dp(34), 1f))
                ops.addView(iconBtn("Гр.", "Группа") {
                    val grps = listOf("Без группы", "Работа", "Личное", "Медиа")
                    AlertDialog.Builder(this).setTitle("Группа").setItems(grps.toTypedArray()) { _, i ->
                        tab.group = if (i == 0) "" else grps[i]
                        persistTabs(); fill(search.text.toString())
                    }.show()
                }.apply { textSize = 11f }, LinearLayout.LayoutParams(0, dp(34), 1f))
                ops.addView(iconBtn("×", "Закрыть вкладку") {
                    closeTab(tab)
                    if (tabs.isEmpty()) dlg?.dismiss() else fill(search.text.toString())
                }, LinearLayout.LayoutParams(dp(38), dp(34)))
                card.addView(ops)
                grid.addView(card, GridLayout.LayoutParams().apply {
                    width = 0; columnSpec = GridLayout.spec(GridLayout.UNDEFINED, 1f); setMargins(dp(4), dp(4), dp(4), dp(4))
                })
            }
        }

        root.addView(ScrollView(this).apply { addView(grid) }, LinearLayout.LayoutParams(-1, dp(360)))
        search.addTextChangedListener(object : android.text.TextWatcher {
            override fun afterTextChanged(s: android.text.Editable?) = fill(s?.toString().orEmpty())
            override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
            override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
        })
        dlg = AlertDialog.Builder(this)
            .setTitle("Вкладки (${tabs.size})")
            .setView(root)
            .setPositiveButton("+ Новая") { _, _ -> openTab() }
            .setNeutralButton("Инкогнито") { _, _ -> openTab(incognito = true) }
            .setNegativeButton("Закрыть", null)
            .create()
        fill("")
        dlg.show()

        if (active.url.isNotBlank() && !active.incognito) {
            geckoView.capturePixels().accept({ bmp ->
                if (bmp != null && bmp.width > 0) {
                    val thumb = Bitmap.createScaledBitmap(bmp, 300, (300 * bmp.height / bmp.width).coerceAtLeast(100), true)
                    if (savedShots.size >= 14) savedShots.remove(savedShots.keys.first())
                    savedShots[active] = thumb
                    if (dlg.isShowing) fill(search.text.toString())
                }
            }, {})
        }
    }

    // --- Bookmarks ---
    private fun openBookmarksDialog() {
        val box = vBox().apply { setPadding(dp(12), dp(8), dp(12), dp(8)) }
        val search = EditText(this).apply { hint = "Поиск закладок…"; setSingleLine() }
        val listBox = vBox()
        box.addView(search)
        val topBtns = hBox()
        topBtns.addView(cardBtn("+ Текущая") {
            if (active.url.isNotBlank() && !active.incognito) {
                store.upsertBookmark(BookmarkEntry(active.url, active.title.ifBlank { VoidUrls.hostOf(active.url) }))
                toast("Добавлено в закладки")
            } else toast("Откройте обычный сайт")
        }, LinearLayout.LayoutParams(0, dp(40), 1f).apply { marginEnd = dp(4) })
        topBtns.addView(cardBtn("Импорт") {
            chooseBookmarkImport = true
            openDocLauncher.launch(arrayOf("application/json", "text/html", "*/*"))
        }, LinearLayout.LayoutParams(0, dp(40), 1f).apply { marginEnd = dp(4) })
        topBtns.addView(cardBtn("Экспорт") {
            pendingExportContent = store.exportBookmarksJson()
            createDocLauncher.launch("void-bookmarks.json")
        }, LinearLayout.LayoutParams(0, dp(40), 1f))
        box.addView(topBtns, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(6); bottomMargin = dp(8) })
        box.addView(ScrollView(this).apply { addView(listBox) }, LinearLayout.LayoutParams(-1, dp(320)))

        var dlg: AlertDialog? = null
        fun fill(q: String) {
            listBox.removeAllViews()
            val items = store.getBookmarks().filter { q.isBlank() || it.title.contains(q, true) || it.url.contains(q, true) || it.folder.contains(q, true) }
            if (items.isEmpty()) {
                listBox.addView(TextView(this).apply { text = "Закладок нет"; setTextColor(pal.muted); setPadding(dp(8), dp(12), dp(8), dp(12)) })
                return
            }
            items.forEach { bm ->
                val row = hBox().apply { setPadding(0, dp(2), 0, dp(2)) }
                row.addView(cardBtn("${if (bm.folder.isNotBlank()) "[${bm.folder}] " else ""}${bm.title}\n${VoidUrls.hostOf(bm.url)}") {
                    dlg?.dismiss(); navigate(bm.url)
                }.apply { textSize = 12.5f }, LinearLayout.LayoutParams(0, -2, 1f))
                row.addView(iconBtn("⋮", "Изменить") {
                    showMenuDialog(bm.title, listOf(
                        "Открыть в новой вкладке" to { dlg?.dismiss(); openTab(bm.url, active.incognito) },
                        "Изменить / папка" to { editBookmark(bm) { fill(search.text.toString()) } },
                        "Удалить" to { store.removeBookmark(bm.url); fill(search.text.toString()) }
                    ))
                }, LinearLayout.LayoutParams(dp(42), dp(42)))
                listBox.addView(row)
            }
        }
        search.addTextChangedListener(object : android.text.TextWatcher {
            override fun afterTextChanged(s: android.text.Editable?) = fill(s?.toString().orEmpty())
            override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
            override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
        })
        dlg = AlertDialog.Builder(this).setTitle("Закладки").setView(box).setNegativeButton("Закрыть", null).create()
        fill("")
        dlg.show()
    }

    private fun editBookmark(bm: BookmarkEntry, onDone: () -> Unit) {
        val box = vBox().apply { setPadding(dp(18), dp(8), dp(18), dp(4)) }
        val t = EditText(this).apply { setText(bm.title); hint = "Название"; setSingleLine() }
        val u = EditText(this).apply { setText(bm.url); hint = "URL"; setSingleLine() }
        val f = EditText(this).apply { setText(bm.folder); hint = "Папка (необязательно)"; setSingleLine() }
        box.addView(t); box.addView(u); box.addView(f)
        AlertDialog.Builder(this).setTitle("Изменить закладку").setView(box)
            .setNegativeButton("Отмена", null)
            .setPositiveButton("Сохранить") { _, _ ->
                val nu = u.text.toString().trim()
                if (!VoidUrls.isSafeUrl(nu)) return@setPositiveButton toast("Некорректный URL")
                store.removeBookmark(bm.url)
                store.upsertBookmark(BookmarkEntry(nu, t.text.toString().trim().ifBlank { VoidUrls.hostOf(nu) }, f.text.toString().trim()))
                onDone()
            }.show()
    }

    // --- History ---
    private fun openHistoryDialog() {
        val box = vBox().apply { setPadding(dp(12), dp(8), dp(12), dp(8)) }
        val search = EditText(this).apply { hint = "Поиск по истории…"; setSingleLine() }
        val listBox = vBox()
        box.addView(search)
        box.addView(ScrollView(this).apply { addView(listBox) }, LinearLayout.LayoutParams(-1, dp(330)))
        val fmt = SimpleDateFormat("dd.MM HH:mm", Locale.getDefault())
        var dlg: AlertDialog? = null
        fun fill(q: String) {
            listBox.removeAllViews()
            val items = store.getHistory().filter { q.isBlank() || it.title.contains(q, true) || it.url.contains(q, true) }
            if (items.isEmpty()) {
                listBox.addView(TextView(this).apply { text = "История пуста"; setTextColor(pal.muted); setPadding(dp(8), dp(12), dp(8), dp(12)) })
                return
            }
            items.take(100).forEach { h ->
                val row = hBox().apply { setPadding(0, dp(2), 0, dp(2)) }
                val time = if (h.timestamp > 0) fmt.format(Date(h.timestamp)) else ""
                row.addView(cardBtn("${h.title}\n${VoidUrls.hostOf(h.url)}  $time") {
                    dlg?.dismiss(); navigate(h.url)
                }.apply { textSize = 12f }, LinearLayout.LayoutParams(0, -2, 1f))
                row.addView(iconBtn("×", "Удалить") {
                    store.removeHistoryItem(h.url); fill(search.text.toString())
                }, LinearLayout.LayoutParams(dp(40), dp(42)))
                listBox.addView(row)
            }
        }
        search.addTextChangedListener(object : android.text.TextWatcher {
            override fun afterTextChanged(s: android.text.Editable?) = fill(s?.toString().orEmpty())
            override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
            override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
        })
        dlg = AlertDialog.Builder(this)
            .setTitle("История")
            .setView(box)
            .setNeutralButton("Очистить за период") { _, _ ->
                val now = System.currentTimeMillis()
                showMenuDialog("Очистить историю", listOf(
                    "Последний час" to { store.clearHistorySince(now - 3600_000L); fill("") },
                    "Последние 24 часа" to { store.clearHistorySince(now - 86_400_000L); fill("") },
                    "Последние 7 дней" to { store.clearHistorySince(now - 7 * 86_400_000L); fill("") },
                    "Вся история" to { store.clearHistorySince(0L); fill("") }
                ))
            }
            .setNegativeButton("Закрыть", null)
            .create()
        fill("")
        dlg.show()
    }

    // --- Downloads ---
    private fun openDownloadsDialog() {
        val listBox = vBox().apply { setPadding(dp(12), dp(8), dp(12), dp(8)) }
        downloadsListRef = listBox
        val dlg = AlertDialog.Builder(this)
            .setTitle("Загрузки VOID")
            .setView(ScrollView(this).apply { addView(listBox) })
            .setNegativeButton("Закрыть", null)
            .create()
        dlg.setOnDismissListener {
            downloadsListRef = null
            downloadsDialogRef = null
        }
        downloadsDialogRef = dlg
        renderDownloadsList(downloader.snapshot())
        dlg.show()
    }

    private fun renderDownloadsList(entries: List<DownloadEntry>) {
        val box = downloadsListRef ?: return
        box.removeAllViews()
        if (entries.isEmpty()) {
            box.addView(TextView(this).apply { text = "Загрузок пока нет"; setTextColor(pal.muted); setPadding(dp(8), dp(16), dp(8), dp(16)) })
            return
        }
        entries.forEach { d ->
            val card = vBox().apply {
                background = VoidTheme.rounded(this@MainActivity, pal.card, 12, pal.border)
                setPadding(dp(10), dp(8), dp(10), dp(8))
            }
            val pct = if (d.totalBytes > 0) ((d.bytesDownloaded * 100) / d.totalBytes).toInt().coerceIn(0, 100) else -1
            val kb = d.bytesDownloaded / 1024
            val info = when (d.status) {
                DownloadStatus.RUNNING -> if (pct >= 0) "Загрузка $pct% ($kb КБ)" else "Загрузка ($kb КБ)"
                DownloadStatus.PAUSED -> "Пауза ($kb КБ)"
                DownloadStatus.COMPLETED -> "Готово ($kb КБ)"
                DownloadStatus.CANCELLED -> "Отменено"
                DownloadStatus.FAILED -> "Ошибка: ${d.error}"
            }
            card.addView(TextView(this).apply { text = d.name; textSize = 13.5f; setTextColor(pal.ink); maxLines = 1; ellipsize = TextUtils.TruncateAt.END })
            card.addView(TextView(this).apply { text = info; textSize = 11.5f; setTextColor(pal.muted) })
            if (d.status == DownloadStatus.RUNNING) {
                card.addView(ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
                    isIndeterminate = pct < 0; max = 100; if (pct >= 0) progress = pct
                })
            }
            val ops = hBox()
            when (d.status) {
                DownloadStatus.RUNNING -> {
                    if (d.supportsRange) ops.addView(iconBtn("Пауза", "Пауза") { downloader.pause(d.id) })
                    ops.addView(iconBtn("Отмена", "Отмена") { downloader.cancel(d.id) })
                }
                DownloadStatus.PAUSED, DownloadStatus.FAILED -> {
                    ops.addView(iconBtn("Повторить", "Повторить") { downloader.resumeOrRetry(d.id) })
                }
                DownloadStatus.COMPLETED -> {
                    ops.addView(iconBtn("Открыть", "Открыть") {
                        downloader.openIntent(d)?.let { runCatching { startActivity(it) }.onFailure { toast("Нет приложения для открытия") } }
                    })
                    ops.addView(iconBtn("Поделиться", "Поделиться") {
                        downloader.shareIntent(d)?.let { startActivity(Intent.createChooser(it, "Поделиться файлом")) }
                    })
                }
                else -> {}
            }
            ops.addView(iconBtn("Удалить", "Удалить") { downloader.remove(d.id) })
            card.addView(ops)
            box.addView(card, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(8) })
        }
    }

    // --- VOID AI ---
    private fun openAiDialog(initialPrompt: String = "") {
        val root = vBox().apply { setPadding(dp(12), dp(8), dp(12), dp(8)) }
        val top = hBox()
        val preset = aiEngine.activePreset()
        top.addView(TextView(this).apply {
            text = "${preset.name} · ${aiEngine.activeModel(preset)}"
            textSize = 12f; setTextColor(pal.muted)
        }, LinearLayout.LayoutParams(0, -2, 1f))
        top.addView(iconBtn("⚙", "Настройки AI") { openAiSettingsDialog() }, LinearLayout.LayoutParams(dp(40), dp(36)))
        root.addView(top)

        val quickRow = hBox()
        listOf(
            "Перескажи" to "Кратко перескажи основную суть текущей страницы.",
            "Переведи" to "Переведи ключевое содержимое этой страницы на русский язык.",
            "Объясни" to "Объясни простыми словами, о чём эта страница."
        ).forEach { (lbl, pmt) ->
            quickRow.addView(cardBtn(lbl) { sendAiMessage(pmt, withPageText = true) }.apply { textSize = 11.5f },
                LinearLayout.LayoutParams(0, dp(36), 1f).apply { marginEnd = dp(4) })
        }
        root.addView(quickRow, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(4); bottomMargin = dp(6) })

        val msgList = vBox()
        aiMsgListRef = msgList
        root.addView(ScrollView(this).apply { addView(msgList) }, LinearLayout.LayoutParams(-1, dp(300)))

        val inpRow = hBox().apply { setPadding(0, dp(6), 0, 0) }
        val inp = EditText(this).apply {
            hint = "Спросите или дайте команду…"
            setText(initialPrompt)
            maxLines = 3
        }
        val sendBtn = iconBtn("➤", "Отправить") {
            val txt = inp.text.toString().trim()
            if (txt.isNotEmpty()) { inp.setText(""); sendAiMessage(txt, withPageText = active.url.isNotBlank()) }
        }
        val micBtn = iconBtn("🎤", "Голосовой ввод") {
            launchVoiceInput { spoken ->
                inp.setText(spoken)
                sendAiMessage(spoken, withPageText = active.url.isNotBlank())
            }
        }
        inpRow.addView(inp, LinearLayout.LayoutParams(0, -2, 1f))
        inpRow.addView(micBtn, LinearLayout.LayoutParams(dp(42), dp(42)))
        inpRow.addView(sendBtn, LinearLayout.LayoutParams(dp(42), dp(42)))
        root.addView(inpRow)

        val dlg = AlertDialog.Builder(this)
            .setTitle("VOID AI")
            .setView(root)
            .setNeutralButton("Очистить чат") { _, _ -> aiHistory.clear(); renderAiMessages() }
            .setNegativeButton("Закрыть", null)
            .create()
        dlg.setOnDismissListener { aiDialogRef = null; aiMsgListRef = null }
        aiDialogRef = dlg
        renderAiMessages()
        dlg.show()
        if (initialPrompt.isNotBlank()) sendAiMessage(initialPrompt, withPageText = true)
    }

    private fun renderAiMessages() {
        val box = aiMsgListRef ?: return
        box.removeAllViews()
        if (aiHistory.isEmpty()) {
            box.addView(TextView(this).apply {
                text = "Попробуйте: «Открой YouTube», «Найди видео об изучении JavaScript», «Создай новую вкладку», «Переключись на предыдущую вкладку» или задайте любой вопрос с вашим API-ключом."
                textSize = 12.5f; setTextColor(pal.muted); setPadding(dp(6), dp(8), dp(6), dp(8))
            })
            return
        }
        aiHistory.forEach { m ->
            val card = vBox().apply {
                background = VoidTheme.rounded(this@MainActivity, if (m.role == "user") pal.accentSoft else pal.card, 12)
                setPadding(dp(10), dp(8), dp(10), dp(8))
            }
            card.addView(TextView(this).apply {
                text = m.text; textSize = 13f; setTextColor(pal.ink)
            })
            if (m.meta.isNotBlank()) {
                card.addView(TextView(this).apply { text = m.meta; textSize = 10.5f; setTextColor(pal.muted) })
            }
            m.ytResults.forEach { yt ->
                card.addView(cardBtn("▶ ${yt.title}\n${yt.channel}") {
                    aiDialogRef?.dismiss()
                    openTab(yt.url, active.incognito)
                }.apply { textSize = 12f }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(4) })
            }
            if (m.role == "assistant" && m.text.isNotBlank()) {
                card.addView(iconBtn("🔊 Озвучить", "Озвучить") { speakText(m.text) }.apply { textSize = 11f },
                    LinearLayout.LayoutParams(-2, dp(30)))
            }
            box.addView(card, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(6) })
        }
    }

    private fun sendAiMessage(prompt: String, withPageText: Boolean) {
        aiHistory.add(AiChatMessage("user", prompt))
        aiHistory.add(AiChatMessage("assistant", "Думаю…"))
        renderAiMessages()
        val pageUrl = active.url
        val pageTitle = active.title
        ioPool.execute {
            val pageText = if (withPageText && VoidUrls.isSafeUrl(pageUrl)) {
                VoidReader.fetchHtml(pageUrl)?.let { VoidReader.extractPlainText(it).take(5000) }.orEmpty()
            } else ""
            val res = aiEngine.chat(aiHistory.dropLast(1), pageTitle, pageUrl, pageText)
            runOnUiThread {
                if (aiHistory.isNotEmpty() && aiHistory.last().text == "Думаю…") aiHistory.removeAt(aiHistory.lastIndex)
                if (!res.ok) {
                    aiHistory.add(AiChatMessage("assistant", "✕ ${res.error}"))
                } else {
                    aiHistory.add(AiChatMessage("assistant", res.reply, res.model, res.ytResults))
                    if (store.aiAutoSpeak && res.reply.isNotBlank()) speakText(res.reply)
                    if (res.command.isNotBlank()) executeAiCommand(res.command, res.commandArg)
                }
                renderAiMessages()
            }
        }
    }

    private fun executeAiCommand(cmd: String, arg: String) {
        when (cmd) {
            "open_url", "open_youtube_video" -> {
                val safe = VoidUrls.resolveNavigationInput(arg, store.searchEngine) ?: return
                if (store.aiConfirmExternal && VoidUrls.hostOf(safe) != VoidUrls.hostOf(active.url)) {
                    AlertDialog.Builder(this)
                        .setTitle("VOID AI — Открыть ссылку?")
                        .setMessage(safe)
                        .setNegativeButton("Отмена", null)
                        .setPositiveButton("Открыть") { _, _ -> aiDialogRef?.dismiss(); openTab(safe, active.incognito) }
                        .show()
                } else {
                    aiDialogRef?.dismiss()
                    openTab(safe, active.incognito)
                }
            }
            "new_tab" -> openTab()
            "close_tab" -> closeTab()
            "switch_tab_prev" -> if (tabs.size > 1) selectTab(tabs[(tabs.indexOf(active) - 1 + tabs.size) % tabs.size])
            "switch_tab_next" -> if (tabs.size > 1) selectTab(tabs[(tabs.indexOf(active) + 1) % tabs.size])
            "switch_mode_zen" -> { store.mode = VoidMode.ZEN; refreshChrome() }
            "switch_mode_classic" -> { store.mode = VoidMode.CLASSIC; refreshChrome() }
            "reload" -> active.session.reload()
            "translate_page" -> translateCurrentPage()
            "reader_mode" -> openReaderMode()
        }
    }

    private fun launchVoiceInput(onText: (String) -> Unit) {
        pendingVoiceCallback = onText
        val intent = Intent(RecognizerIntent.ACTION_RECOGNIZE_SPEECH).apply {
            putExtra(RecognizerIntent.EXTRA_LANGUAGE_MODEL, RecognizerIntent.LANGUAGE_MODEL_FREE_FORM)
            putExtra(RecognizerIntent.EXTRA_PROMPT, "Говорите команду для VOID AI…")
        }
        runCatching { voiceLauncher.launch(intent) }
            .onFailure { pendingVoiceCallback = null; toast("Голосовой ввод недоступен на устройстве") }
    }

    private fun speakText(text: String) {
        if (tts == null) {
            tts = TextToSpeech(this) { status ->
                if (status == TextToSpeech.SUCCESS) {
                    tts?.speak(text.take(800), TextToSpeech.QUEUE_FLUSH, null, "void_ai_tts")
                }
            }
        } else {
            tts?.speak(text.take(800), TextToSpeech.QUEUE_FLUSH, null, "void_ai_tts")
        }
    }

    private fun openAiSettingsDialog() {
        val box = vBox().apply { setPadding(dp(16), dp(8), dp(16), dp(8)) }
        val presets = aiEngine.catalog
        val provNames = presets.map { it.name }
        val curPreset = aiEngine.activePreset()
        box.addView(cardBtn("Провайдер: ${curPreset.name}") {
            AlertDialog.Builder(this).setTitle("Выберите AI-провайдер")
                .setItems(provNames.toTypedArray()) { _, i ->
                    store.aiProviderId = presets[i].id
                    openAiSettingsDialog()
                }.show()
        })
        val keyIn = EditText(this).apply {
            hint = "API-ключ (${keyStore.masked("ai_${curPreset.id}")})"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
        }
        val modelIn = EditText(this).apply { hint = "Модель (${curPreset.defaultModel})"; setText(store.aiModel) }
        val urlIn = EditText(this).apply { hint = "Base URL (для Ollama / Custom)"; setText(store.aiCustomBaseUrl.ifBlank { curPreset.baseUrl }) }
        val ytKeyIn = EditText(this).apply {
            hint = "YouTube Data API v3 (${keyStore.masked("yt_api_key")})"
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_PASSWORD
        }
        val confirmChk = CheckBox(this).apply { text = "Подтверждать переходы на внешние сайты"; isChecked = store.aiConfirmExternal }
        val speakChk = CheckBox(this).apply { text = "Автоозвучивание ответов (TTS)"; isChecked = store.aiAutoSpeak }
        val statusTxt = TextView(this).apply { text = "Ключи шифруются через Android Keystore (AES-256-GCM)."; textSize = 11.5f; setTextColor(pal.muted) }

        listOf(keyIn, modelIn, urlIn, ytKeyIn, confirmChk, speakChk, statusTxt).forEach { box.addView(it) }
        val btnRow = hBox()
        btnRow.addView(cardBtn("Модели") {
            ioPool.execute {
                val (models, err) = aiEngine.fetchModels()
                runOnUiThread {
                    if (models.isEmpty()) statusTxt.text = "✕ $err"
                    else AlertDialog.Builder(this).setTitle("Доступные модели").setItems(models.toTypedArray()) { _, i -> modelIn.setText(models[i]) }.show()
                }
            }
        }, LinearLayout.LayoutParams(0, dp(40), 1f).apply { marginEnd = dp(4) })
        btnRow.addView(cardBtn("Проверить") {
            statusTxt.text = "Проверка соединения…"
            ioPool.execute {
                val res = aiEngine.testConnection()
                runOnUiThread { statusTxt.text = if (res.ok) "✓ Подключено: ${res.reply}" else "✕ ${res.error}" }
            }
        }, LinearLayout.LayoutParams(0, dp(40), 1f))
        box.addView(btnRow)

        AlertDialog.Builder(this)
            .setTitle("Настройки VOID AI")
            .setView(ScrollView(this).apply { addView(box) })
            .setNegativeButton("Отмена", null)
            .setPositiveButton("Сохранить") { _, _ ->
                if (keyIn.text.isNotBlank()) keyStore.putSecret("ai_${curPreset.id}", keyIn.text.toString())
                if (ytKeyIn.text.isNotBlank()) keyStore.putSecret("yt_api_key", ytKeyIn.text.toString())
                store.aiModel = modelIn.text.toString().trim()
                store.aiCustomBaseUrl = urlIn.text.toString().trim()
                store.aiConfirmExternal = confirmChk.isChecked
                store.aiAutoSpeak = speakChk.isChecked
                toast("Настройки VOID AI сохранены")
            }.show()
    }

    // --- Extras: Reader / Translate / Offline / QR / Screenshot / Find ---
    private fun openReaderMode() {
        val url = active.url
        if (!VoidUrls.isSafeUrl(url)) return toast("Откройте веб-страницу")
        toast("Готовим режим чтения…")
        ioPool.execute {
            val html = VoidReader.fetchHtml(url)
            val txt = html?.let { VoidReader.extractPlainText(it) }.orEmpty()
            runOnUiThread {
                if (txt.isBlank()) return@runOnUiThread toast("Не удалось извлечь текст статьи")
                val tv = TextView(this).apply {
                    text = txt
                    textSize = (16f * store.fontScalePercent / 100f)
                    setTextColor(pal.ink)
                    setPadding(dp(18), dp(14), dp(18), dp(18))
                    setLineSpacing(6f, 1.15f)
                }
                AlertDialog.Builder(this)
                    .setTitle(active.title.ifBlank { "Режим чтения" })
                    .setView(ScrollView(this).apply { setBackgroundColor(pal.bg); addView(tv) })
                    .setPositiveButton("Сохранить офлайн") { _, _ ->
                        ioPool.execute {
                            VoidReader.saveOffline(this, store, url, active.title, html.orEmpty())
                            runOnUiThread { toast("Сохранено для офлайн-чтения") }
                        }
                    }
                    .setNeutralButton("Пересказать AI") { _, _ -> openAiDialog("Кратко перескажи эту статью.") }
                    .setNegativeButton("Закрыть", null)
                    .show()
            }
        }
    }

    private fun openOfflinePagesDialog() {
        val pages = store.getOfflinePages()
        if (pages.isEmpty()) return toast("Нет сохранённых страниц")
        showMenuDialog("Офлайн-страницы", pages.map { p ->
            p.title to {
                val txt = VoidReader.readOfflineText(this, p).orEmpty()
                AlertDialog.Builder(this)
                    .setTitle(p.title)
                    .setView(ScrollView(this).apply {
                        addView(TextView(this@MainActivity).apply { text = txt.ifBlank { "Пусто" }; setPadding(dp(16), dp(12), dp(16), dp(16)); textSize = 15f })
                    })
                    .setNegativeButton("Закрыть", null).show()
            }
        })
    }

    private fun translateCurrentPage() {
        if (!VoidUrls.isSafeUrl(active.url)) return toast("Откройте веб-страницу")
        val target = "https://translate.google.com/translate?sl=auto&tl=ru&u=" + Uri.encode(active.url)
        openTab(target, active.incognito)
    }

    private fun showQrDialog() {
        if (active.url.isBlank()) return toast("Откройте веб-страницу")
        val bmp = VoidQr.generate(active.url, 640) ?: return toast("Ошибка генерации QR")
        val img = ImageView(this).apply { setImageBitmap(bmp); setPadding(dp(20), dp(20), dp(20), dp(8)) }
        AlertDialog.Builder(this)
            .setTitle("QR-код страницы")
            .setView(img)
            .setPositiveButton("Поделиться ссылкой") { _, _ -> shareText(active.url) }
            .setNegativeButton("Закрыть", null)
            .show()
    }

    private fun takeScreenshot() {
        if (active.url.isBlank()) return toast("Откройте веб-страницу")
        geckoView.capturePixels().accept({ bmp ->
            if (bmp == null) return@accept toast("Не удалось сделать скриншот")
            ioPool.execute {
                val file = File(File(filesDir, "downloads").apply { mkdirs() }, "void-shot-${System.currentTimeMillis()}.png")
                runCatching {
                    FileOutputStream(file).use { bmp.compress(Bitmap.CompressFormat.PNG, 95, it) }
                    if (Build.VERSION.SDK_INT >= 29) {
                        val values = ContentValues().apply {
                            put(MediaStore.MediaColumns.DISPLAY_NAME, file.name)
                            put(MediaStore.MediaColumns.MIME_TYPE, "image/png")
                            put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_PICTURES + "/VOID")
                        }
                        contentResolver.insert(MediaStore.Images.Media.EXTERNAL_CONTENT_URI, values)?.let { uri ->
                            file.inputStream().use { inp -> contentResolver.openOutputStream(uri)?.use { out -> inp.copyTo(out) } }
                        }
                    }
                    runOnUiThread { toast("Скриншот сохранён: ${file.name}") }
                }.onFailure { runOnUiThread { toast("Ошибка сохранения скриншота") } }
            }
        }, { toast("Скриншот недоступен") })
    }

    private fun toggleFindBar(show: Boolean) {
        findBar.visibility = if (show) View.VISIBLE else View.GONE
        if (show) findInput.requestFocus() else active.session.finder.clear()
    }

    // --- Branding & Startup Animations ---
    private fun openBrandingDialog() {
        val box = vBox().apply { setPadding(dp(16), dp(8), dp(16), dp(8)) }
        box.addView(TextView(this).apply {
            text = "Выберите логотип VOID (иконка лаунчера обновляется через Android Activity Alias; лаунчер может обновить значок через несколько секунд)."
            textSize = 12f; setTextColor(pal.muted)
        })
        for (i in 1..4) {
            val row = hBox().apply {
                background = VoidTheme.ripple(this@MainActivity, if (store.voidLogo == i) pal.accentSoft else pal.card, 12, pal.accentSoft)
                setPadding(dp(10), dp(8), dp(10), dp(8))
                setOnClickListener {
                    store.voidLogo = i
                    store.launchAnim = i
                    VoidBranding.applyLauncherAlias(this@MainActivity, i)
                    refreshChrome()
                    toast("Выбран ${VoidBranding.logoNames[i - 1]} · Анимация $i")
                }
            }
            row.addView(ImageView(this).apply { setImageResource(VoidBranding.logoRes(i)) }, LinearLayout.LayoutParams(dp(42), dp(42)))
            row.addView(TextView(this).apply { text = "${VoidBranding.logoNames[i - 1]}\nАнимация запуска $i"; setTextColor(pal.ink); textSize = 13f; setPadding(dp(12), 0, 0, 0) }, LinearLayout.LayoutParams(0, -2, 1f))
            row.addView(iconBtn("▶", "Предпросмотр") {
                VoidBranding.showSplashOverlay(this, rootFrame, i, store.launchSoundEnabled) {}
            })
            box.addView(row, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(6) })
        }
        val splashChk = CheckBox(this).apply { text = "Показывать анимацию при запуске"; isChecked = store.launchSplashEnabled }
        val soundChk = CheckBox(this).apply { text = "Звук анимации запуска"; isChecked = store.launchSoundEnabled }
        box.addView(splashChk); box.addView(soundChk)
        AlertDialog.Builder(this)
            .setTitle("Логотип и запуск")
            .setView(ScrollView(this).apply { addView(box) })
            .setPositiveButton("Сохранить") { _, _ ->
                store.launchSplashEnabled = splashChk.isChecked
                store.launchSoundEnabled = soundChk.isChecked
            }.show()
    }

    // --- Hotkeys Dialog (Physical / Bluetooth Keyboards) ---
    private fun openHotkeysDialog() {
        val box = vBox().apply { setPadding(dp(14), dp(8), dp(14), dp(8)) }
        val conflicts = VoidHotkeys.findConflicts(store)
        if (conflicts.isNotEmpty()) {
            box.addView(TextView(this).apply {
                text = "⚠ Конфликты: " + conflicts.entries.joinToString("; ") { "${it.key} (${it.value.joinToString(", ")})" }
                setTextColor(0xFFFDE68A.toInt()); textSize = 12f
            })
        }
        val bindings = VoidHotkeys.effectiveBindings(store)
        VoidHotkeys.labels.forEach { (id, lbl) ->
            box.addView(cardBtn("$lbl  ·  ${bindings[id]?.ifBlank { "Не назначено" }}") {
                val inp = EditText(this).apply { hint = "Например: Ctrl+Shift+K"; setText(bindings[id].orEmpty()); setSingleLine() }
                AlertDialog.Builder(this).setTitle(lbl).setView(inp)
                    .setNeutralButton("Удалить") { _, _ ->
                        val next = store.getHotkeyOverrides().toMutableMap()
                        next[id] = ""; store.saveHotkeyOverrides(next); openHotkeysDialog()
                    }
                    .setPositiveButton("Сохранить") { _, _ ->
                        val next = store.getHotkeyOverrides().toMutableMap()
                        next[id] = inp.text.toString().trim(); store.saveHotkeyOverrides(next); openHotkeysDialog()
                    }.show()
            }, LinearLayout.LayoutParams(-1, dp(42)).apply { topMargin = dp(4) })
        }
        box.addView(TextView(this).apply { text = "Пользовательские действия"; textSize = 13f; setTextColor(pal.muted); setPadding(0, dp(12), 0, dp(4)) })
        store.getCustomActions().forEach { act ->
            box.addView(cardBtn("${act.label} (${act.shortcut}) — ${act.target}") {
                store.saveCustomActions(store.getCustomActions().filter { it.id != act.id })
                openHotkeysDialog()
            }, LinearLayout.LayoutParams(-1, dp(40)).apply { topMargin = dp(3) })
        }
        AlertDialog.Builder(this)
            .setTitle("Горячие клавиши (Bluetooth / USB)")
            .setView(ScrollView(this).apply { addView(box) })
            .setPositiveButton("+ Своё действие") { _, _ -> addCustomHotkeyDialog() }
            .setNeutralButton("Сброс") { _, _ -> store.saveHotkeyOverrides(emptyMap()); toast("Сброшено") }
            .setNegativeButton("Закрыть", null).show()
    }

    private fun addCustomHotkeyDialog() {
        val box = vBox().apply { setPadding(dp(16), dp(8), dp(16), dp(8)) }
        val lbl = EditText(this).apply { hint = "Название"; setSingleLine() }
        val key = EditText(this).apply { hint = "Сочетание (например Ctrl+Alt+Y)"; setSingleLine() }
        val target = EditText(this).apply { hint = "https://... или id команды (ai, reader, qr)"; setSingleLine() }
        val types = listOf("openUrl" to "Открыть сайт", "voidCommand" to "Команда VOID", "newTab" to "Новая вкладка")
        var pickedType = "openUrl"
        box.addView(lbl); box.addView(key)
        box.addView(cardBtn("Тип: Открыть сайт") {
            AlertDialog.Builder(this).setTitle("Тип действия").setItems(types.map { it.second }.toTypedArray()) { _, i -> pickedType = types[i].first }.show()
        })
        box.addView(target)
        AlertDialog.Builder(this).setTitle("Новое пользовательское действие").setView(box)
            .setNegativeButton("Отмена", null)
            .setPositiveButton("Сохранить") { _, _ ->
                val rawT = target.text.toString().trim()
                val validTarget = when (pickedType) {
                    "openUrl" -> VoidUrls.resolveNavigationInput(rawT, store.searchEngine) ?: return@setPositiveButton toast("Некорректный URL")
                    "voidCommand" -> if (VoidHotkeys.safeVoidCommands.any { it.first == rawT }) rawT else return@setPositiveButton toast("Неизвестная команда")
                    else -> ""
                }
                val item = CustomHotkeyAction("ca_${System.currentTimeMillis()}", lbl.text.toString().trim().ifBlank { validTarget }, pickedType, validTarget, key.text.toString().trim())
                store.saveCustomActions(store.getCustomActions() + item)
                toast("Добавлено")
            }.show()
    }

    // --- Settings & Privacy & Mozilla Add-ons ---
    private fun openSettingsDialog() {
        val actions = linkedMapOf<String, () -> Unit>(
            "Интерактивное обучение (8 уроков)" to { VoidTutorial.show(this, store) },
            "Режим интерфейса: ${store.mode.label}" to { toggleMode() },
            "Логотип и анимации запуска (4 варианта)" to { openBrandingDialog() },
            "VOID AI (провайдеры, ключи, голос)" to { openAiSettingsDialog() },
            "Поисковая система (${store.searchEngine})" to {
                val keys = VoidUrls.searchEngines.keys.toList()
                AlertDialog.Builder(this).setTitle("Поисковая система").setItems(keys.toTypedArray()) { _, i ->
                    store.searchEngine = keys[i]; refreshChrome()
                }.show()
            },
            "Тема (Система / Тёмная / Светлая)" to {
                AlertDialog.Builder(this).setTitle("Тема").setItems(arrayOf("Система", "Тёмная", "Светлая")) { _, i ->
                    store.themeMode = i; recreate()
                }.show()
            },
            "Обои главного экрана" to {
                AlertDialog.Builder(this).setTitle("Обои").setItems(arrayOf("Альмзе", "Хунань", "Утро")) { _, i ->
                    store.wallpaperIndex = listOf(0, 1, 6)[i]; landingScroll.tag = null; renderHome()
                }.show()
            },
            "Часы на главном экране: ${if (store.showClock) "Вкл" else "Выкл"}" to { store.showClock = !store.showClock; renderHome() },
            "Размер шрифта (Reader): ${store.fontScalePercent}%" to {
                val opts = listOf(85, 100, 115, 130, 150)
                AlertDialog.Builder(this).setTitle("Размер шрифта").setItems(opts.map { "$it%" }.toTypedArray()) { _, i -> store.fontScalePercent = opts[i] }.show()
            },
            "Автовоспроизведение видео: ${if (store.blockAutoplay) "Блокируется" else "Разрешено"}" to { store.blockAutoplay = !store.blockAutoplay; toast("Сохранено для новых вкладок") },
            "Блокировка всплывающих окон: ${if (store.blockPopups) "Вкл" else "Выкл"}" to { store.blockPopups = !store.blockPopups },
            "Уведомления сайтов: ${if (store.blockNotifications) "Блокируются" else "Разрешены"}" to { store.blockNotifications = !store.blockNotifications },
            "Горячие клавиши (Bluetooth / USB)" to { openHotkeysDialog() },
            "Расширения Mozilla Add-ons" to { openAddonsDialog() },
            "Приватность и очистка данных" to { openPrivacyDialog() },
            "Офлайн-страницы" to { openOfflinePagesDialog() },
            "Лицензии" to {
                AlertDialog.Builder(this).setTitle("Лицензии")
                    .setMessage(runCatching { assets.open("LICENSES.md").bufferedReader().use { it.readText() } }.getOrDefault("CC / Open Source"))
                    .setPositiveButton("Закрыть", null).show()
            }
        )
        val box = vBox().apply { setPadding(dp(12), dp(8), dp(12), dp(8)) }
        val filter = EditText(this).apply { hint = "Поиск настроек…"; setSingleLine() }
        val listBox = vBox()
        box.addView(filter); box.addView(ScrollView(this).apply { addView(listBox) }, LinearLayout.LayoutParams(-1, dp(380)))
        var dlg: AlertDialog? = null
        actions.forEach { (lbl, fn) ->
            listBox.addView(cardBtn(lbl) { dlg?.dismiss(); fn() }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(4) })
        }
        filter.addTextChangedListener(object : android.text.TextWatcher {
            override fun afterTextChanged(s: android.text.Editable?) {
                val q = s?.toString().orEmpty()
                for (i in 0 until listBox.childCount) {
                    val v = listBox.getChildAt(i) as Button
                    v.visibility = if (v.text.contains(q, true)) View.VISIBLE else View.GONE
                }
            }
            override fun beforeTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
            override fun onTextChanged(s: CharSequence?, a: Int, b: Int, c: Int) {}
        })
        dlg = AlertDialog.Builder(this).setTitle("Настройки VOID").setView(box).setNegativeButton("Закрыть", null).create()
        dlg.show()
    }

    private fun openPrivacyDialog() {
        val rt = runtime
        showMenuDialog("Приватность и данные", listOf(
            "Защита от трекеров: ${if (store.trackingProtection) "Вкл" else "Выкл"}" to { store.trackingProtection = !store.trackingProtection; toast("Применится к новым вкладкам") },
            "Очистить cookies" to {
                if (rt == null) toast("Движок не готов")
                else rt.storageController.clearData(StorageController.ClearFlags.COOKIES).accept({ toast("Cookies очищены") }, { toast("Ошибка") })
            },
            "Очистить кэш" to {
                if (rt == null) toast("Движок не готов")
                else rt.storageController.clearData(StorageController.ClearFlags.ALL_CACHES).accept({ toast("Кэш очищен") }, { toast("Ошибка") })
            },
            "Очистить все данные сайтов" to {
                if (rt == null) toast("Движок не готов")
                else rt.storageController.clearData(StorageController.ClearFlags.ALL).accept({ toast("Все данные очищены") }, { toast("Ошибка") })
            },
            "Очистить историю" to { store.clearHistorySince(0L); toast("История очищена") }
        ))
    }

    private val extensions: WebExtensionController? get() = runtime?.webExtensionController
    private fun configureExtensions() {
        val extCtl = extensions ?: return
        extCtl.setPromptDelegate(object : WebExtensionController.PromptDelegate {
            override fun onInstallPromptRequest(ext: WebExtension, permissions: Array<String>, origins: Array<String>, collection: Array<String>): GeckoResult<WebExtension.PermissionPromptResponse> {
                val result = GeckoResult<WebExtension.PermissionPromptResponse>()
                AlertDialog.Builder(this@MainActivity)
                    .setTitle(ext.metaData.name ?: "Дополнение")
                    .setMessage("Запрашиваемые разрешения:\n" + (permissions + origins + collection).joinToString("\n"))
                    .setNegativeButton("Отмена") { _, _ -> result.complete(WebExtension.PermissionPromptResponse(false, false, false)) }
                    .setPositiveButton("Установить") { _, _ -> result.complete(WebExtension.PermissionPromptResponse(true, false, false)) }
                    .setOnCancelListener { result.complete(WebExtension.PermissionPromptResponse(false, false, false)) }
                    .show()
                return result
            }
        })
    }

    private fun openAddonsDialog() {
        val extCtl = extensions ?: return toast("Движок GeckoView не готов")
        val slugs = linkedMapOf("uBlock Origin" to "ublock-origin", "Dark Reader" to "darkreader", "Privacy Badger" to "privacy-badger17", "Ghostery" to "ghostery", "SponsorBlock" to "sponsorblock", "AdGuard" to "adguard-adblocker")
        val opts = mutableListOf<Pair<String, () -> Unit>>()
        opts.add("Установленные расширения" to {
            extCtl.list().accept({ all ->
                val list = all.orEmpty()
                if (list.isEmpty()) toast("Нет установленных дополнений")
                else showMenuDialog("Установленные", list.map { ext ->
                    (ext.metaData.name ?: "Addon") to {
                        showMenuDialog(ext.metaData.name ?: "Addon", listOf(
                            (if (ext.metaData.enabled) "Выключить" else "Включить") to {
                                val op = if (ext.metaData.enabled) extCtl.disable(ext, WebExtensionController.EnableSource.USER) else extCtl.enable(ext, WebExtensionController.EnableSource.USER)
                                op.accept({ toast("Готово") }, { toast("Ошибка") })
                            },
                            "Удалить" to { extCtl.uninstall(ext).accept({ toast("Удалено") }, { toast("Ошибка") }) }
                        ))
                    }
                })
            }, { toast("Не удалось получить список") })
        })
        slugs.forEach { (name, slug) ->
            opts.add("Установить $name" to {
                toast("Получаем $name с AMO…")
                ioPool.execute {
                    try {
                        val conn = URL("https://addons.mozilla.org/api/v5/addons/addon/$slug/").openConnection().apply { connectTimeout = 12000; readTimeout = 12000 }
                        val json = JSONObject(conn.getInputStream().bufferedReader().use { it.readText() })
                        val cur = json.getJSONObject("current_version")
                        check(cur.getJSONObject("compatibility").has("android"))
                        val url = cur.getJSONObject("file").getString("url")
                        check(url.startsWith("https://addons.mozilla.org/firefox/downloads/"))
                        runOnUiThread { if (!isDestroyed) extCtl.install(url).accept({ toast("Установлено: $name") }, { toast("Отклонено GeckoView") }) }
                    } catch (_: Exception) {
                        runOnUiThread { toast("Ошибка сети или несовместимость") }
                    }
                }
            })
        }
        showMenuDialog("Mozilla Add-ons", opts)
    }

    private fun openMainMenu() {
        val items = mutableListOf<Pair<String, () -> Unit>>(
            "VOID AI" to { openAiDialog() },
            "Режим: ${if (store.mode == VoidMode.CLASSIC) "переключить на Zen" else "переключить на Classic"}" to { toggleMode() },
            "Обновить" to { active.session.reload() },
            "Новая вкладка" to { openTab() },
            "Инкогнито" to { openTab(incognito = true) },
            "Закладки" to { openBookmarksDialog() },
            "История" to { openHistoryDialog() },
            "Загрузки" to { openDownloadsDialog() },
            "Режим чтения" to { openReaderMode() },
            "Перевести страницу" to { translateCurrentPage() },
            "Поиск по странице" to { toggleFindBar(true) },
            "QR-код страницы" to { showQrDialog() },
            "Скриншот" to { takeScreenshot() },
            "Поделиться ссылкой" to { if (active.url.isNotBlank()) shareText(active.url) },
            "Картинка в картинке (PiP)" to { enterPip() },
            "Офлайн-страницы" to { openOfflinePagesDialog() },
            "Расширения Mozilla" to { openAddonsDialog() },
            "Настройки" to { openSettingsDialog() }
        )
        if (active.url.isNotBlank() && !active.incognito) {
            val marked = store.getBookmarks().any { it.url == active.url }
            items.add(0, (if (marked) "Убрать из закладок" else "Добавить в закладки") to {
                if (marked) store.removeBookmark(active.url)
                else store.upsertBookmark(BookmarkEntry(active.url, active.title.ifBlank { VoidUrls.hostOf(active.url) }))
                toast(if (marked) "Удалено из закладок" else "Добавлено в закладки")
            })
        }
        showMenuDialog("VOID Browser", items)
    }

    private fun enterPip() {
        runCatching {
            val params = PictureInPictureParams.Builder().setAspectRatio(Rational(16, 9)).build()
            enterPictureInPictureMode(params)
        }.onFailure { toast("PiP недоступен") }
    }

    override fun onPictureInPictureModeChanged(inPip: Boolean, newConfig: Configuration) {
        super.onPictureInPictureModeChanged(inPip, newConfig)
        if (!engineReady || !::classicBar.isInitialized || !::active.isInitialized) return
        classicBar.visibility = if (!inPip && store.mode == VoidMode.CLASSIC) View.VISIBLE else View.GONE
        classicTools.visibility = if (!inPip && store.mode == VoidMode.CLASSIC) View.VISIBLE else View.GONE
        zenPill.visibility = if (!inPip && store.mode == VoidMode.ZEN && active.url.isNotEmpty()) View.VISIBLE else View.GONE
    }

    // --- Keyboard Shortcuts (Bluetooth / USB) ---
    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (engineReady && ::active.isInitialized && event.action == KeyEvent.ACTION_DOWN) {
            val combo = VoidHotkeys.formatEvent(event)
            if (combo != null) {
                val builtIn = VoidHotkeys.effectiveBindings(store).entries.find { it.value == combo }?.key
                if (builtIn != null) {
                    runHotkeyCommand(builtIn)
                    return true
                }
                val custom = store.getCustomActions().find { it.shortcut == combo }
                if (custom != null) {
                    when (custom.actionType) {
                        "openUrl" -> if (VoidUrls.isSafeUrl(custom.target)) openTab(custom.target, active.incognito)
                        "newTab" -> openTab()
                        "voidCommand" -> runHotkeyCommand(custom.target)
                    }
                    return true
                }
            }
        }
        return super.dispatchKeyEvent(event)
    }

    private fun runHotkeyCommand(id: String) {
        when (id) {
            "new_tab" -> openTab()
            "close_tab" -> closeTab()
            "restore_tab" -> store.popClosedTab()?.let { openTab(it.url, false, true, it.group, it.pinned) }
            "next_tab" -> if (tabs.size > 1) selectTab(tabs[(tabs.indexOf(active) + 1) % tabs.size])
            "prev_tab" -> if (tabs.size > 1) selectTab(tabs[(tabs.indexOf(active) - 1 + tabs.size) % tabs.size])
            "address" -> focusAddress()
            "reload" -> active.session.reload()
            "find" -> toggleFindBar(true)
            "bookmark" -> if (active.url.isNotBlank() && !active.incognito) { store.upsertBookmark(BookmarkEntry(active.url, active.title)); toast("Добавлено в закладки") }
            "bookmarks" -> openBookmarksDialog()
            "history" -> openHistoryDialog()
            "downloads" -> openDownloadsDialog()
            "private_tab" -> openTab(incognito = true)
            "ai" -> openAiDialog()
            "toggle_mode" -> toggleMode()
            "back" -> if (active.back) active.session.goBack()
            "forward" -> if (active.forward) active.session.goForward()
            "settings" -> openSettingsDialog()
            "reader" -> openReaderMode()
            "qr" -> showQrDialog()
            "screenshot" -> takeScreenshot()
        }
    }

    // --- Memory Hibernation ---
    override fun onTrimMemory(level: Int) {
        super.onTrimMemory(level)
        if (level >= ComponentCallbacks2.TRIM_MEMORY_RUNNING_LOW && ::active.isInitialized) {
            savedShots.entries.removeIf { it.key !== active }
            tabs.filter { it !== active && !it.hibernated && it.session.isOpen }.forEach { t ->
                runCatching { t.session.close() }
                t.hibernated = true
            }
        }
    }

    private fun applySystemBars() {
        runCatching {
            if (Build.VERSION.SDK_INT < 35) {
                @Suppress("DEPRECATION")
                window.statusBarColor = pal.bg
                @Suppress("DEPRECATION")
                window.navigationBarColor = pal.surface
            }
            WindowCompat.getInsetsController(window, rootFrame).apply {
                isAppearanceLightStatusBars = !pal.dark
                isAppearanceLightNavigationBars = !pal.dark
            }
        }.onFailure {
            Log.w(TAG, "applySystemBars failed", it)
        }
    }

    private fun showEngineErrorScreen(error: Throwable) {
        engineReady = false
        val details = buildString {
            append(error.javaClass.name)
            if (!error.message.isNullOrBlank()) append(": ").append(error.message)
            append("\n\n")
            append(Log.getStackTraceString(error).take(3000))
        }
        Log.e(TAG, "Showing engine error screen: $details")
        val scroll = ScrollView(this).apply { setBackgroundColor(pal.bg) }
        val box = vBox().apply {
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(dp(24), dp(48), dp(24), dp(36))
        }
        box.addView(ImageView(this).apply {
            setImageResource(VoidBranding.logoRes(store.voidLogo))
            scaleType = ImageView.ScaleType.FIT_CENTER
        }, LinearLayout.LayoutParams(dp(56), dp(56)))
        box.addView(TextView(this).apply {
            text = "Не удалось запустить движок браузера"
            textSize = 20f
            setTextColor(pal.ink)
            gravity = Gravity.CENTER
            setPadding(0, dp(16), 0, dp(8))
        })
        box.addView(TextView(this).apply {
            text = "GeckoView сообщил об ошибке при запуске. Приложение не закрылось автоматически, чтобы вы могли увидеть причину."
            textSize = 13.5f
            setTextColor(pal.muted)
            gravity = Gravity.CENTER
            setPadding(0, 0, 0, dp(16))
        })
        box.addView(TextView(this).apply {
            text = details
            textSize = 11.5f
            typeface = android.graphics.Typeface.MONOSPACE
            setTextColor(pal.danger)
            setPadding(dp(12), dp(12), dp(12), dp(12))
            background = VoidTheme.rounded(this@MainActivity, pal.card, 12, pal.border)
            setTextIsSelectable(true)
        }, LinearLayout.LayoutParams(-1, -2))
        box.addView(cardBtn("Повторить запуск") { recreate() }, LinearLayout.LayoutParams(-1, dp(48)).apply { topMargin = dp(16) })
        box.addView(cardBtn("Скопировать диагностику") { copyText(details, "Диагностика скопирована") }, LinearLayout.LayoutParams(-1, dp(48)).apply { topMargin = dp(8) })
        scroll.addView(box)
        ViewCompat.setOnApplyWindowInsetsListener(scroll) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }
        rootFrame.removeAllViews()
        rootFrame.addView(scroll, FrameLayout.LayoutParams(-1, -1))
    }

    // --- Lifecycle & Layout ---
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        Log.i(TAG, "MainActivity.onCreate start (API ${Build.VERSION.SDK_INT})")
        store = VoidStore(applicationContext)
        keyStore = VoidKeyStore(applicationContext)
        aiEngine = VoidAiEngine(keyStore, store)
        downloader = VoidDownloads(applicationContext, store) { list ->
            runOnUiThread { if (downloadsDialogRef?.isShowing == true) renderDownloadsList(list) }
        }
        pal = VoidTheme.palette(isDarkNow())

        // Attach rootFrame BEFORE touching WindowInsetsController (prevents DecorView NPE on Android 11+)
        rootFrame = FrameLayout(this).apply { setBackgroundColor(pal.bg) }
        setContentView(rootFrame)
        applySystemBars()

        // Initialize GeckoRuntime safely with visible fallback error screen instead of silent crash
        val rtResult = VoidRuntime.getOrCreate(applicationContext)
        val rt = rtResult.getOrNull()
        if (rt == null) {
            showEngineErrorScreen(rtResult.exceptionOrNull() ?: IllegalStateException("GeckoRuntime is null"))
            return
        }
        runtime = rt
        runCatching { configureExtensions() }.onFailure { Log.w(TAG, "configureExtensions warning", it) }

        val gv = runCatching { GeckoView(this) }.getOrElse {
            showEngineErrorScreen(it)
            return
        }
        geckoView = gv

        shell = vBox().apply { setBackgroundColor(pal.bg) }
        ViewCompat.setOnApplyWindowInsetsListener(shell) { v, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or
                    WindowInsetsCompat.Type.displayCutout() or
                    WindowInsetsCompat.Type.ime()
            )
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }

        progressBar = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply {
            max = 100; visibility = View.GONE
        }
        statusStrip = TextView(this).apply {
            textSize = 11.5f; setTextColor(pal.ink); gravity = Gravity.CENTER
            setBackgroundColor(pal.surface)
            setPadding(dp(10), dp(3), dp(10), dp(3))
            visibility = View.GONE
        }

        // Find-in-page bar
        findInput = EditText(this).apply { hint = "Поиск по странице…"; setSingleLine(); setTextColor(pal.ink) }
        findBar = hBox().apply {
            setBackgroundColor(pal.surface); setPadding(dp(8), dp(4), dp(8), dp(4)); visibility = View.GONE
            addView(findInput, LinearLayout.LayoutParams(0, -2, 1f))
            addView(iconBtn("↓", "Далее") { active.session.finder.find(findInput.text.toString(), GeckoSession.FINDER_FIND_MATCH_CASE and 0) })
            addView(iconBtn("↑", "Назад") { active.session.finder.find(findInput.text.toString(), GeckoSession.FINDER_FIND_BACKWARDS) })
            addView(iconBtn("×", "Закрыть") { toggleFindBar(false) })
        }

        homeColumn = vBox().apply { setPadding(dp(20), dp(32), dp(20), dp(28)) }
        landingScroll = ScrollView(this).apply { isFillViewport = true; addView(homeColumn) }

        // Content stack with floating Zen pill
        val contentFrame = FrameLayout(this).apply {
            addView(landingScroll, FrameLayout.LayoutParams(-1, -1))
            addView(geckoView, FrameLayout.LayoutParams(-1, -1))
        }

        zenUrlLabel = TextView(this).apply {
            text = "VOID Zen"; textSize = 12.5f; setTextColor(Color.WHITE); maxLines = 1; ellipsize = TextUtils.TruncateAt.END
            setPadding(dp(10), 0, dp(8), 0)
            setOnClickListener { showZenAddressDialog() }
        }
        zenPill = hBox().apply {
            background = VoidTheme.rounded(this@MainActivity, 0xD9131823.toInt(), 99, 0x44FFFFFF)
            setPadding(dp(8), dp(4), dp(8), dp(4))
            visibility = View.GONE
            addView(zenUrlLabel, LinearLayout.LayoutParams(0, dp(36), 1f))
            addView(iconBtn("AI", "VOID AI") { openAiDialog() }.apply { setTextColor(Color.WHITE); textSize = 12f }, LinearLayout.LayoutParams(dp(40), dp(36)))
            addView(iconBtn("⋮", "Меню") { openMainMenu() }.apply { setTextColor(Color.WHITE) }, LinearLayout.LayoutParams(dp(38), dp(36)))
        }
        contentFrame.addView(zenPill, FrameLayout.LayoutParams(if (isTablet()) dp(420) else dp(280), dp(44), Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL).apply {
            bottomMargin = dp(14)
        })

        // Classic bottom address + tools
        addressInput = EditText(this).apply {
            setSingleLine(); hint = "Поиск или адрес"; textSize = 15f
            setTextColor(pal.ink); setHintTextColor(pal.muted)
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI or InputType.TYPE_TEXT_FLAG_NO_SUGGESTIONS
            imeOptions = EditorInfo.IME_ACTION_GO
            setSelectAllOnFocus(true)
            setPadding(dp(16), 0, dp(16), 0)
            background = VoidTheme.rounded(this@MainActivity, pal.card, 22, pal.border)
            setOnEditorActionListener { _, _, _ -> navigate(text.toString()); true }
            setOnFocusChangeListener { _, focused -> if (!focused && ::active.isInitialized) setText(active.url) }
        }
        classicBar = hBox().apply {
            setBackgroundColor(pal.surface); setPadding(dp(10), dp(6), dp(10), dp(2))
            addView(addressInput, LinearLayout.LayoutParams(-1, dp(44)))
        }

        backBtn = iconBtn("←", "Назад") { if (active.back) active.session.goBack() }
        fwdBtn = iconBtn("→", "Вперёд") { if (active.forward) active.session.goForward() }
        tabCountBtn = iconBtn("1", "Вкладки") { openTabSwitcher() }
        modeBtn = iconBtn("Cls", "Режим") { toggleMode() }.apply { textSize = 12f }
        classicTools = hBox().apply {
            setBackgroundColor(pal.surface); setPadding(dp(4), 0, dp(4), dp(4))
            listOf(
                backBtn,
                fwdBtn,
                iconBtn("AI", "VOID AI") { openAiDialog() }.apply { textSize = 13f },
                modeBtn,
                tabCountBtn,
                iconBtn("⋮", "Меню") { openMainMenu() }
            ).forEach { addView(it, LinearLayout.LayoutParams(0, dp(48), 1f)) }
        }

        shell.addView(statusStrip, LinearLayout.LayoutParams(-1, -2))
        shell.addView(progressBar, LinearLayout.LayoutParams(-1, dp(3)))
        shell.addView(findBar, LinearLayout.LayoutParams(-1, -2))
        shell.addView(contentFrame, LinearLayout.LayoutParams(-1, 0, 1f))
        shell.addView(classicBar, LinearLayout.LayoutParams(-1, -2))
        shell.addView(classicTools, LinearLayout.LayoutParams(if (isTablet()) dp(620) else -1, -2).apply { gravity = Gravity.CENTER_HORIZONTAL })

        rootFrame.addView(shell, FrameLayout.LayoutParams(-1, -1))
        ViewCompat.requestApplyInsets(shell)
        engineReady = true

        // Restore tabs safely
        runCatching {
            val (restored, curIdx) = store.loadTabs()
            restored.forEach { tabs.add(Tab(false, it.url, it.title, it.group, it.pinned)) }
            val deepLink = intent?.dataString
            when {
                deepLink != null && VoidUrls.isSafeUrl(deepLink) -> openTab(deepLink)
                tabs.isEmpty() -> openTab()
                else -> selectTab(tabs.getOrElse(curIdx) { tabs.first() })
            }
        }.onFailure {
            Log.e(TAG, "Tab restore failed", it)
            showEngineErrorScreen(it)
            return
        }

        // Startup MP4 animation (from real extracted Windows VOID animations) + first-launch interactive tutorial
        val shouldShowTutorial = !store.tutorialCompleted && !store.tutorialSkipped
        if (store.launchSplashEnabled && savedInstanceState == null) {
            runCatching {
                VoidBranding.showSplashOverlay(this, rootFrame, store.launchAnim, store.launchSoundEnabled) {
                    if (shouldShowTutorial && !isFinishing && !isDestroyed) VoidTutorial.show(this, store)
                }
            }.onFailure {
                Log.w(TAG, "Splash overlay failed", it)
                if (shouldShowTutorial && !isFinishing && !isDestroyed) VoidTutorial.show(this, store)
            }
        } else if (shouldShowTutorial && savedInstanceState == null) {
            rootFrame.post { if (!isFinishing && !isDestroyed) VoidTutorial.show(this, store) }
        }

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                if (!engineReady || !::active.isInitialized) {
                    moveTaskToBack(true)
                    return
                }
                when {
                    findBar.visibility == View.VISIBLE -> toggleFindBar(false)
                    active.back -> active.session.goBack()
                    tabs.size > 1 || active.incognito -> closeTab()
                    else -> moveTaskToBack(true)
                }
            }
        })
        Log.i(TAG, "MainActivity.onCreate complete (tabs=${tabs.size})")
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if (!engineReady) return
        val link = intent.dataString
        if (link != null && VoidUrls.isSafeUrl(link)) openTab(link)
    }

    override fun onPause() {
        if (engineReady) {
            persistTabs()
            if (::active.isInitialized && !active.hibernated) runCatching { active.session.setActive(false) }
        }
        super.onPause()
    }

    override fun onResume() {
        super.onResume()
        if (engineReady && ::active.isInitialized) {
            ensureSessionOpen(active)
            runCatching { active.session.setActive(true) }
        }
    }

    override fun onDestroy() {
        runCatching { tts?.shutdown() }
        runCatching { extensions?.setPromptDelegate(null) }
        if (::geckoView.isInitialized) runCatching { geckoView.releaseSession() }
        tabs.filter { it.session.isOpen }.forEach { runCatching { it.session.close() } }
        ioPool.shutdownNow()
        super.onDestroy()
    }
}
