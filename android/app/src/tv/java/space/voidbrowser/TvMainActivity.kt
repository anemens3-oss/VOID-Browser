package space.voidbrowser

import android.app.AlertDialog
import android.content.Intent
import android.net.Uri
import android.provider.Settings
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.StateListDrawable
import android.os.Build
import android.os.Bundle
import android.text.InputType
import android.text.TextUtils
import android.util.Log
import android.view.Gravity
import android.view.KeyEvent
import android.view.View
import android.view.inputmethod.EditorInfo
import android.widget.*
import androidx.activity.ComponentActivity
import androidx.activity.OnBackPressedCallback
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import org.mozilla.geckoview.*
import java.util.concurrent.Executors

/**
 * VOID Browser TV — Dedicated 10-foot dark monochrome Android TV edition.
 * Designed for 1 GB / 2 GB RAM TV boxes and D-pad remotes:
 * - Zero heavy animations, zero blur, zero background services.
 * - Aggressive single-active-session memory hibernation (inactive tabs suspended immediately).
 * - Crisp high-contrast focus borders on every interactive control.
 */
class TvMainActivity : ComponentActivity() {
    companion object {
        private const val TAG = "VOID_TV"
        private val BG = Color.parseColor("#08080A")
        private val SURFACE = Color.parseColor("#141418")
        private val FOCUS_RING = Color.parseColor("#FFFFFF")
        private val INK = Color.parseColor("#F5F5F7")
        private val MUTED = Color.parseColor("#9A9AA3")
    }

    private var runtime: GeckoRuntime? = null
    private lateinit var store: VoidStore
    private lateinit var keyStore: VoidKeyStore
    private lateinit var aiEngine: VoidAiEngine
    private val downloader by lazy { VoidDownloads(this, store) {} }
    private val aiHistory = mutableListOf<AiChatMessage>()
    private val ioPool = Executors.newSingleThreadExecutor()

    private class TvTab(var url: String = "", var title: String = "", var session: GeckoSession? = null, var back: Boolean = false, var forward: Boolean = false)

    private val tabs = mutableListOf<TvTab>()
    private var activeIdx = 0
    private val active get() = tabs[activeIdx.coerceIn(0, (tabs.size - 1).coerceAtLeast(0))]

    private lateinit var rootFrame: FrameLayout
    private lateinit var topBar: LinearLayout
    private lateinit var urlBtn: TextView
    private lateinit var tabsBtn: TextView
    private lateinit var homeWrap: ScrollView
    private lateinit var homeGrid: LinearLayout
    private lateinit var geckoView: GeckoView
    private lateinit var progressBar: ProgressBar
    private var chromeVisible = true

    private fun dp(v: Int) = VoidTheme.dp(this, v)
    private fun toast(msg: String) = Toast.makeText(this, msg, Toast.LENGTH_SHORT).show()

    private fun tvFocusableBg(fill: Int = SURFACE, radiusDp: Int = 12): StateListDrawable =
        StateListDrawable().apply {
            addState(intArrayOf(android.R.attr.state_focused), GradientDrawable().apply {
                setColor(Color.parseColor("#24242B"))
                cornerRadius = dp(radiusDp).toFloat()
                setStroke(dp(3), FOCUS_RING)
            })
            addState(intArrayOf(), GradientDrawable().apply {
                setColor(fill)
                cornerRadius = dp(radiusDp).toFloat()
                setStroke(dp(1), 0x26FFFFFF)
            })
        }

    private fun tvButton(label: String, minWidthDp: Int = 80, onClick: () -> Unit): TextView =
        TextView(this).apply {
            text = label
            textSize = 16f
            gravity = Gravity.CENTER
            setTextColor(INK)
            isFocusable = true
            isClickable = true
            minWidth = dp(minWidthDp)
            setPadding(dp(18), dp(12), dp(18), dp(12))
            background = tvFocusableBg()
            setOnClickListener { onClick() }
        }

    private fun createSession(): GeckoSession {
        val s = GeckoSession(
            GeckoSessionSettings.Builder()
                .useTrackingProtection(store.trackingProtection)
                .build()
        )
        s.navigationDelegate = object : GeckoSession.NavigationDelegate {
            override fun onLocationChange(session: GeckoSession, url: String?, permissions: MutableList<GeckoSession.PermissionDelegate.ContentPermission>, gesture: Boolean) {
                if (!url.isNullOrBlank() && VoidUrls.isSafeUrl(url) && tabs.isNotEmpty() && session === active.session) {
                    active.url = url
                    store.recordHistory(url, active.title)
                    refreshUi()
                }
            }
            override fun onCanGoBack(session: GeckoSession, can: Boolean) {
                if (tabs.isNotEmpty() && session === active.session) active.back = can
            }
            override fun onCanGoForward(session: GeckoSession, can: Boolean) {
                if (tabs.isNotEmpty() && session === active.session) active.forward = can
            }
            override fun onLoadRequest(session: GeckoSession, request: GeckoSession.NavigationDelegate.LoadRequest): GeckoResult<AllowOrDeny>? =
                if (VoidUrls.isSafeUrl(request.uri)) null else GeckoResult.fromValue(AllowOrDeny.DENY)
        }
        s.progressDelegate = object : GeckoSession.ProgressDelegate {
            override fun onProgressChange(session: GeckoSession, progress: Int) {
                if (tabs.isNotEmpty() && session === active.session) {
                    progressBar.progress = progress
                    progressBar.visibility = if (progress in 1..99 && active.url.isNotEmpty()) View.VISIBLE else View.GONE
                }
            }
        }
        s.contentDelegate = object : GeckoSession.ContentDelegate {
            override fun onTitleChange(session: GeckoSession, title: String?) {
                if (tabs.isNotEmpty() && session === active.session) {
                    active.title = title.orEmpty()
                }
            }
            override fun onExternalResponse(session: GeckoSession, response: WebResponse) {
                val body = response.body ?: return
                if (tabs.isEmpty() || session !== active.session) {
                    runCatching { body.close() }; return
                }
                val name = VoidUrls.sanitizeFileName(response.uri)
                val mime = response.headers["content-type"] ?: response.headers["Content-Type"] ?: "application/octet-stream"
                val len = response.headers["content-length"]?.toLongOrNull() ?: response.headers["Content-Length"]?.toLongOrNull() ?: -1L
                AlertDialog.Builder(this@TvMainActivity).setTitle("Скачать файл?").setMessage(name)
                    .setNegativeButton("Отмена") { _, _ -> runCatching { body.close() } }
                    .setOnCancelListener { runCatching { body.close() } }
                    .setPositiveButton("Скачать") { _, _ ->
                        downloader.saveFromStream(name, response.uri, mime, body, len) { done ->
                            runOnUiThread { toast(if (done.status == DownloadStatus.COMPLETED) "Скачано: ${done.name}" else "Ошибка загрузки") }
                        }
                    }.show()
            }
            override fun onFullScreen(session: GeckoSession, fullScreen: Boolean) {
                if (tabs.isNotEmpty() && session === active.session) {
                    chromeVisible = !fullScreen
                    topBar.visibility = if (chromeVisible) View.VISIBLE else View.GONE
                }
            }
        }
        return s
    }

    /** Aggressive memory optimization: suspend ALL inactive GeckoSessions on TV! */
    private fun activateTab(index: Int) {
        val rt = runtime ?: return
        activeIdx = index.coerceIn(0, (tabs.size - 1).coerceAtLeast(0))
        val cur = active
        tabs.forEachIndexed { idx, t ->
            if (idx != activeIdx && t.session != null) {
                runCatching {
                    t.session?.setActive(false)
                    t.session?.close()
                }
                t.session = null
            }
        }
        geckoView.releaseSession()
        if (cur.session == null) cur.session = createSession()
        val sess = cur.session!!
        if (!sess.isOpen) {
            runCatching {
                sess.open(rt)
                if (VoidUrls.isSafeUrl(cur.url)) sess.loadUri(cur.url)
            }.onFailure { Log.e(TAG, "TV session open failed", it) }
        }
        geckoView.setSession(sess)
        sess.setActive(true)
        refreshUi()
    }

    private fun navigate(raw: String) {
        val url = VoidUrls.resolveNavigationInput(raw, store.searchEngine, store.customSearchTemplate)
            ?: return toast("Некорректный адрес")
        active.url = url
        activateTab(activeIdx)
        runCatching { active.session?.loadUri(url) }
    }

    private fun refreshUi() {
        val hasUrl = tabs.isNotEmpty() && active.url.isNotEmpty()
        homeWrap.visibility = if (hasUrl) View.GONE else View.VISIBLE
        geckoView.visibility = if (hasUrl) View.VISIBLE else View.GONE
        urlBtn.text = if (hasUrl) VoidUrls.hostOf(active.url).ifBlank { active.url } else "Введите адрес или поиск…"
        tabsBtn.text = "Вкладки (${tabs.size})"
        if (!hasUrl) renderHome()
    }

    private fun renderHome() {
        homeGrid.removeAllViews()
        homeGrid.addView(TextView(this).apply {
            text = "VOID TV"
            textSize = 36f
            letterSpacing = 0.24f
            typeface = Typeface.create("sans-serif-light", Typeface.NORMAL)
            setTextColor(INK)
            setPadding(0, dp(20), 0, dp(6))
        })
        homeGrid.addView(TextView(this).apply {
            text = "Оптимизирован для пультов D-pad и ТВ-приставок с 1–2 ГБ ОЗУ"
            textSize = 16f
            setTextColor(MUTED)
            setPadding(0, 0, 0, dp(24))
        })

        // Horizontal D-pad carousel of quick sites
        val hs = HorizontalScrollView(this).apply { isHorizontalScrollBarEnabled = false }
        val row = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; setPadding(dp(4), dp(4), dp(4), dp(12)) }
        store.getQuickLinks().forEach { ql ->
            val card = LinearLayout(this).apply {
                orientation = LinearLayout.VERTICAL
                gravity = Gravity.CENTER
                isFocusable = true; isClickable = true
                background = tvFocusableBg(SURFACE, 16)
                setPadding(dp(20), dp(24), dp(20), dp(24))
                setOnClickListener { navigate(ql.url) }
            }
            val (bg, glyph) = VoidProfileIcons.siteTileBg(ql.url)
            card.addView(TextView(this).apply {
                text = glyph; textSize = 24f; typeface = Typeface.DEFAULT_BOLD; gravity = Gravity.CENTER
                setTextColor(if (bg == Color.parseColor("#F5F5F7")) Color.BLACK else Color.WHITE)
                background = VoidTheme.rounded(this@TvMainActivity, bg, 14)
            }, LinearLayout.LayoutParams(dp(58), dp(58)))
            card.addView(TextView(this).apply {
                text = ql.title; textSize = 18f; setTextColor(INK); maxLines = 1; ellipsize = TextUtils.TruncateAt.END
                setPadding(0, dp(12), 0, 0)
            })
            row.addView(card, LinearLayout.LayoutParams(dp(190), dp(156)).apply { marginEnd = dp(18) })
        }
        hs.addView(row)
        homeGrid.addView(hs)

        // Horizontal quick tools
        val tools = LinearLayout(this).apply { orientation = LinearLayout.HORIZONTAL; setPadding(dp(4), dp(18), dp(4), dp(8)) }
        listOf(
            "Поиск / URL" to { openAddressDialog() },
            "VOID AI" to { openAiDialog() },
            "Закладки" to { openBookmarksDialog() },
            "История" to { openHistoryDialog() },
            "Настройки" to { openSettingsDialog() }
        ).forEach { (lbl, fn) ->
            tools.addView(tvButton(lbl, 150) { fn() }, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = dp(14) })
        }
        homeGrid.addView(tools)
    }

    private fun openAddressDialog() {
        val inp = EditText(this).apply {
            setSingleLine(); setText(active.url); selectAll()
            hint = "https://... или поисковый запрос"
            textSize = 20f; imeOptions = EditorInfo.IME_ACTION_GO
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
        }
        val dlg = AlertDialog.Builder(this).setTitle("VOID TV — Адрес").setView(inp)
            .setPositiveButton("Открыть") { _, _ -> navigate(inp.text.toString()) }
            .setNegativeButton("Отмена", null).create()
        inp.setOnEditorActionListener { _, _, _ -> dlg.dismiss(); navigate(inp.text.toString()); true }
        dlg.show(); inp.requestFocus()
    }

    private fun openTabsDialog() {
        val labels = tabs.mapIndexed { i, t -> "${if (i == activeIdx) "▶ " else ""}${t.title.ifBlank { VoidUrls.hostOf(t.url).ifBlank { "Новая вкладка" } }}" }.toMutableList()
        AlertDialog.Builder(this).setTitle("Вкладки (активна 1 сессия)")
            .setItems(labels.toTypedArray()) { _, i -> activateTab(i) }
            .setPositiveButton("+ Новая") { _, _ -> tabs.add(TvTab()); activateTab(tabs.lastIndex) }
            .setNeutralButton("Закрыть текущую") { _, _ ->
                if (tabs.size <= 1) { active.url = ""; active.title = ""; activateTab(0) }
                else { runCatching { active.session?.close() }; tabs.removeAt(activeIdx); activateTab((activeIdx - 1).coerceAtLeast(0)) }
            }
            .setNegativeButton("Закрыть", null).show()
    }

    private fun openBookmarksDialog() {
        val items = store.getBookmarks()
        if (items.isEmpty()) return toast("Закладок нет")
        AlertDialog.Builder(this).setTitle("Закладки")
            .setItems(items.map { "${it.title} (${VoidUrls.hostOf(it.url)})" }.toTypedArray()) { _, i -> navigate(items[i].url) }
            .setNegativeButton("Закрыть", null).show()
    }

    private fun openHistoryDialog() {
        val items = store.getHistory().take(20)
        if (items.isEmpty()) return toast("История пуста")
        AlertDialog.Builder(this).setTitle("История")
            .setItems(items.map { "${it.title} (${VoidUrls.hostOf(it.url)})" }.toTypedArray()) { _, i -> navigate(items[i].url) }
            .setNeutralButton("Очистить") { _, _ -> store.clearHistorySince(0L); toast("Очищено") }
            .setNegativeButton("Закрыть", null).show()
    }

    private fun openSystemScreen(intent: Intent) {
        runCatching { startActivity(intent) }
            .onFailure { toast("Этот раздел недоступен на устройстве") }
    }

    private fun openStore() {
        val storeIntent = Intent(Intent.ACTION_VIEW, Uri.parse("market://search?q=YouTube"))
            .setPackage("com.android.vending")
        runCatching { startActivity(storeIntent) }.onFailure {
            navigate("https://play.google.com/store")
        }
    }

    private fun openDownloadsDialog() {
        val items = store.getDownloads()
        if (items.isEmpty()) return toast("Загрузок нет")
        val downloader = VoidDownloads(this, store) {}
        AlertDialog.Builder(this).setTitle("Загрузки")
            .setItems(items.map { it.name + " · " + it.status }.toTypedArray()) { _, i ->
                val intent = downloader.openIntent(items[i])
                if (intent != null) openSystemScreen(intent) else toast("Файл недоступен")
            }.setNegativeButton("Закрыть", null).show()
    }

    private fun openBrowserMenu() {
        val actions = listOf<Pair<String, () -> Unit>>(
            "YouTube" to { navigate("https://www.youtube.com") },
            "Закладки" to { openBookmarksDialog() },
            "Добавить в закладки" to {
                if (VoidUrls.isSafeUrl(active.url)) {
                    store.upsertBookmark(BookmarkEntry(active.url, active.title.ifBlank { VoidUrls.hostOf(active.url) }))
                    toast("Закладка сохранена")
                } else toast("Сначала откройте страницу")
            },
            "История" to { openHistoryDialog() },
            "Загрузки" to { openDownloadsDialog() },
            "Дополнения Mozilla" to {
                VoidAddons.showDialog(this, VoidTheme.palette(true), runtime?.webExtensionController, ioPool) { toast(it) }
            },
            "Play Store" to { openStore() },
            "Системные настройки VPN" to { openSystemScreen(Intent(Settings.ACTION_VPN_SETTINGS)) },
            "Настройки VOID" to { openSettingsDialog() }
        )
        AlertDialog.Builder(this).setTitle("VOID TV")
            .setItems(actions.map { it.first }.toTypedArray()) { _, i -> actions[i].second() }
            .setNegativeButton("Закрыть", null).show()
    }

    private fun openSettingsDialog() {
        val memMb = (Runtime.getRuntime().totalMemory() - Runtime.getRuntime().freeMemory()) / (1024 * 1024)
        AlertDialog.Builder(this)
            .setTitle("VOID TV · Настройки (Java heap: ${memMb} MB)")
            .setItems(arrayOf(
                "Поисковик: ${store.searchEngine}",
                "Защита от трекеров: ${if (store.trackingProtection) "Вкл" else "Выкл"}",
                "Очистить историю",
                "Скрыть/показать панель навигации (клавиша Menu)"
            )) { _, i ->
                when (i) {
                    0 -> VoidProfileScreens.showSearchEngines(this, store, {}, { toast(it) })
                    1 -> { store.trackingProtection = !store.trackingProtection; toast("Применится к новым вкладкам") }
                    2 -> { store.clearHistorySince(0L); toast("История очищена") }
                    3 -> { chromeVisible = !chromeVisible; topBar.visibility = if (chromeVisible) View.VISIBLE else View.GONE }
                }
            }.setNegativeButton("Закрыть", null).show()
    }

    private fun openAiDialog() {
        VoidAiRedesign.show(
            activity = this, aiEngine = aiEngine, store = store, history = aiHistory,
            activeUrl = active.url, activeTitle = active.title, ioPool = ioPool,
            onCommand = { cmd, arg ->
                if (cmd == "open_url" || cmd == "open_youtube_video") navigate(arg)
                else if (cmd == "new_tab") { tabs.add(TvTab()); activateTab(tabs.lastIndex) }
            },
            onOpenUrl = { u -> navigate(u) },
            onOpenSettings = { toast("Настройте API-ключ в Настройках VOID AI") },
            onVoice = { _ -> toast("Используйте текстовый ввод или микрофон пульта") },
            onSpeak = { },
            onCopy = { _, m -> toast(m) }
        )
    }

    override fun onKeyDown(keyCode: Int, event: KeyEvent?): Boolean {
        if (keyCode == KeyEvent.KEYCODE_MENU) {
            chromeVisible = !chromeVisible
            topBar.visibility = if (chromeVisible) View.VISIBLE else View.GONE
            return true
        }
        return super.onKeyDown(keyCode, event)
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        store = VoidStore(applicationContext)
        keyStore = VoidKeyStore(applicationContext)
        aiEngine = VoidAiEngine(keyStore, store)

        rootFrame = FrameLayout(this).apply { setBackgroundColor(BG) }
        setContentView(rootFrame)
        runCatching {
            if (Build.VERSION.SDK_INT < 35) {
                @Suppress("DEPRECATION") window.statusBarColor = BG
                @Suppress("DEPRECATION") window.navigationBarColor = BG
            }
            WindowCompat.getInsetsController(window, rootFrame).apply {
                isAppearanceLightStatusBars = false
                isAppearanceLightNavigationBars = false
            }
        }

        val rtResult = VoidRuntime.getOrCreate(applicationContext)
        runtime = rtResult.getOrNull()
        if (runtime == null) {
            rootFrame.addView(TextView(this).apply {
                text = "Ошибка GeckoView: ${rtResult.exceptionOrNull()?.message}"
                textSize = 20f; setTextColor(Color.WHITE); gravity = Gravity.CENTER; setPadding(dp(40), dp(40), dp(40), dp(40))
            })
            return
        }

        val shell = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setBackgroundColor(BG) }
        topBar = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(Color.parseColor("#0F0F13"))
            setPadding(dp(24), dp(14), dp(24), dp(14))
        }
        urlBtn = tvButton("Введите адрес или поиск…", 280) { openAddressDialog() }.apply {
            gravity = Gravity.START or Gravity.CENTER_VERTICAL; maxLines = 1; ellipsize = TextUtils.TruncateAt.END
        }
        tabsBtn = tvButton("Вкладки (1)", 120) { openTabsDialog() }
        topBar.addView(tvButton("←", 58) { if (active.back) active.session?.goBack() }, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = dp(10) })
        topBar.addView(tvButton("→", 58) { if (active.forward) active.session?.goForward() }, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = dp(10) })
        topBar.addView(urlBtn, LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(12) })
        topBar.addView(tvButton("↻", 58) { active.session?.reload() }, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = dp(10) })
        topBar.addView(tabsBtn, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = dp(10) })
        topBar.addView(tvButton("AI", 68) { openAiDialog() }, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = dp(10) })
        topBar.addView(tvButton("Меню", 90) { openBrowserMenu() })

        progressBar = ProgressBar(this, null, android.R.attr.progressBarStyleHorizontal).apply { max = 100; visibility = View.GONE }
        homeGrid = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(dp(42), dp(24), dp(42), dp(36)) }
        homeWrap = ScrollView(this).apply { isFillViewport = true; addView(homeGrid) }
        geckoView = GeckoView(this)
        val content = FrameLayout(this).apply {
            addView(homeWrap, FrameLayout.LayoutParams(-1, -1))
            addView(geckoView, FrameLayout.LayoutParams(-1, -1))
        }

        shell.addView(topBar)
        shell.addView(progressBar, LinearLayout.LayoutParams(-1, dp(3)))
        shell.addView(content, LinearLayout.LayoutParams(-1, 0, 1f))
        rootFrame.addView(shell, FrameLayout.LayoutParams(-1, -1))
        ViewCompat.setOnApplyWindowInsetsListener(shell) { v, insets ->
            val b = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            v.setPadding(b.left, b.top, b.right, b.bottom); insets
        }

        tabs.add(TvTab(intent?.dataString.orEmpty().takeIf { VoidUrls.isSafeUrl(it) }.orEmpty()))
        activateTab(0)
        urlBtn.requestFocus()

        onBackPressedDispatcher.addCallback(this, object : OnBackPressedCallback(true) {
            override fun handleOnBackPressed() {
                when {
                    active.back -> active.session?.goBack()
                    active.url.isNotEmpty() -> { active.url = ""; refreshUi() }
                    else -> moveTaskToBack(true)
                }
            }
        })
    }

    override fun onDestroy() {
        runCatching { geckoView.releaseSession() }
        tabs.forEach { runCatching { it.session?.close() } }
        ioPool.shutdownNow()
        super.onDestroy()
    }
}
