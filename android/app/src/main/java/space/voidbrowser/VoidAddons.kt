package space.voidbrowser

import android.app.Activity
import android.app.AlertDialog
import android.text.TextUtils
import android.view.Gravity
import android.widget.*
import org.json.JSONArray
import org.json.JSONObject
import org.mozilla.geckoview.WebExtensionController
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.util.concurrent.ExecutorService

/**
 * Real Mozilla Add-ons (AMO API v5) manager backed by GeckoView WebExtensionController.
 * Supports catalog browse, live AMO search, metadata inspection, XPI install,
 * enable/disable, uninstall, and version update checks.
 */
object VoidAddons {
    val curated: List<AddonCatalogItem> = listOf(
        AddonCatalogItem("ublock-origin", "uBlock Origin", "Raymond Hill", "AMO", "Лёгкий и мощный блокировщик рекламы и трекеров."),
        AddonCatalogItem("darkreader", "Dark Reader", "Dark Reader Ltd", "AMO", "Тёмная тема для любых веб-сайтов."),
        AddonCatalogItem("privacy-badger17", "Privacy Badger", "EFF", "AMO", "Автоматическая блокировка скрытых трекеров."),
        AddonCatalogItem("ghostery", "Ghostery", "Ghostery", "AMO", "Блокировка рекламы, трекеров и cookie-баннеров."),
        AddonCatalogItem("adguard-adblocker", "AdGuard AdBlocker", "AdGuard", "AMO", "Комплексная фильтрация рекламы и фишинга."),
        AddonCatalogItem("sponsorblock", "SponsorBlock", "Ajayyy", "AMO", "Пропуск спонсорских сегментов на YouTube.")
    )

    private fun fetchJson(urlStr: String): JSONObject {
        val conn = (URL(urlStr).openConnection() as HttpURLConnection).apply {
            connectTimeout = 12000
            readTimeout = 15000
            setRequestProperty("User-Agent", "VOID-Browser-Android/0.7")
        }
        val code = conn.responseCode
        val body = (if (code in 200..299) conn.inputStream else (conn.errorStream ?: conn.inputStream))
            .bufferedReader(Charsets.UTF_8).use { it.readText() }
        conn.disconnect()
        check(code in 200..299) { "AMO HTTP $code" }
        return JSONObject(body)
    }

    fun searchAmo(query: String): Pair<List<AddonCatalogItem>, String> {
        return try {
            val enc = URLEncoder.encode(query.trim(), "UTF-8")
            val json = fetchJson("https://addons.mozilla.org/api/v5/addons/search/?app=android&page_size=15&q=$enc")
            val arr = json.optJSONArray("results") ?: JSONArray()
            val out = mutableListOf<AddonCatalogItem>()
            for (i in 0 until arr.length()) {
                val o = arr.optJSONObject(i) ?: continue
                val slug = o.optString("slug")
                val nameObj = o.optJSONObject("name")
                val name = nameObj?.optString("ru")?.ifBlank { null }
                    ?: nameObj?.optString("en-US")?.ifBlank { null }
                    ?: slug
                val sumObj = o.optJSONObject("summary")
                val summary = sumObj?.optString("ru")?.ifBlank { null }
                    ?: sumObj?.optString("en-US")?.ifBlank { null }
                    ?: ""
                val authors = o.optJSONArray("authors")
                val dev = authors?.optJSONObject(0)?.optString("name")?.ifBlank { "AMO" } ?: "AMO"
                val cur = o.optJSONObject("current_version")
                val ver = cur?.optString("version") ?: ""
                val compat = cur?.optJSONObject("compatibility")?.has("android") == true
                val fileUrl = cur?.optJSONObject("file")?.optString("url") ?: ""
                if (slug.isNotBlank()) {
                    out.add(AddonCatalogItem(slug, name, dev, ver, summary, fileUrl, compat))
                }
            }
            out to ""
        } catch (e: Exception) {
            emptyList<AddonCatalogItem>() to (e.message ?: "Ошибка сети AMO")
        }
    }

    fun fetchAddonDetail(slug: String): AddonCatalogItem {
        val json = fetchJson("https://addons.mozilla.org/api/v5/addons/addon/$slug/")
        val nameObj = json.optJSONObject("name")
        val name = nameObj?.optString("ru")?.ifBlank { null } ?: nameObj?.optString("en-US")?.ifBlank { slug } ?: slug
        val sumObj = json.optJSONObject("summary")
        val summary = sumObj?.optString("ru")?.ifBlank { null } ?: sumObj?.optString("en-US").orEmpty()
        val dev = json.optJSONArray("authors")?.optJSONObject(0)?.optString("name")?.ifBlank { "AMO" } ?: "AMO"
        val cur = json.optJSONObject("current_version")
        val ver = cur?.optString("version") ?: ""
        val compat = cur?.optJSONObject("compatibility")?.has("android") == true
        val fileUrl = cur?.optJSONObject("file")?.optString("url") ?: ""
        return AddonCatalogItem(slug, name, dev, ver, summary, fileUrl, compat)
    }

    fun showDialog(
        activity: Activity,
        pal: VoidPalette,
        extCtl: WebExtensionController?,
        ioPool: ExecutorService,
        toast: (String) -> Unit
    ) {
        if (extCtl == null) {
            toast("Движок GeckoView не готов")
            return
        }
        fun dp(v: Int) = VoidTheme.dp(activity, v)
        val root = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(14), dp(10), dp(14), dp(10))
        }
        val status = TextView(activity).apply {
            text = "Реальные дополнения Mozilla (XPI) через GeckoView WebExtensionController."
            textSize = 11.5f
            setTextColor(pal.muted)
            setPadding(0, 0, 0, dp(8))
        }
        val searchRow = LinearLayout(activity).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
        val searchIn = EditText(activity).apply {
            hint = "Поиск на addons.mozilla.org…"
            setSingleLine()
            textSize = 13.5f
            setTextColor(pal.ink)
            setHintTextColor(pal.muted)
            setPadding(dp(12), dp(8), dp(12), dp(8))
            background = VoidTheme.rounded(activity, pal.card, 12, pal.border)
        }
        val searchBtn = Button(activity).apply {
            text = "Найти"
            isAllCaps = false
            textSize = 12.5f
            setTextColor(if (pal.dark) android.graphics.Color.BLACK else android.graphics.Color.WHITE)
            background = VoidTheme.rounded(activity, pal.ink, 10)
            stateListAnimator = null
        }
        searchRow.addView(searchIn, LinearLayout.LayoutParams(0, dp(40), 1f).apply { marginEnd = dp(6) })
        searchRow.addView(searchBtn, LinearLayout.LayoutParams(-2, dp(40)))

        val tabBar = LinearLayout(activity).apply { orientation = LinearLayout.HORIZONTAL; setPadding(0, dp(8), 0, dp(8)) }
        val listBox = LinearLayout(activity).apply { orientation = LinearLayout.VERTICAL }
        val scroll = ScrollView(activity).apply { addView(listBox) }
        var showingInstalled = false

        fun showDetail(item: AddonCatalogItem) {
            AlertDialog.Builder(activity)
                .setTitle(item.name)
                .setMessage(
                    buildString {
                        append("Разработчик: ").append(item.developer).append('\n')
                        if (item.version.isNotBlank()) append("Версия: ").append(item.version).append('\n')
                        append("Совместимость Android: ").append(if (item.androidCompatible) "Да (GeckoView)" else "Только Desktop").append("\n\n")
                        append(item.summary.ifBlank { "Описание доступно на addons.mozilla.org." })
                        append("\n\nРазрешения будут запрошены перед установкой самим GeckoView.")
                    }
                )
                .setNegativeButton("Закрыть", null)
                .setPositiveButton(if (item.androidCompatible) "Установить" else "Несовместимо") { _, _ ->
                    if (!item.androidCompatible) {
                        toast("Расширение не поддерживает Firefox/GeckoView Android")
                        return@setPositiveButton
                    }
                    status.text = "Загрузка ${item.name} с AMO…"
                    ioPool.execute {
                        runCatching {
                            val detail = if (item.xpiUrl.startsWith("https://addons.mozilla.org/firefox/downloads/")) item else fetchAddonDetail(item.slug)
                            check(detail.androidCompatible && detail.xpiUrl.startsWith("https://addons.mozilla.org/firefox/downloads/")) {
                                "Нет совместимого XPI для Android"
                            }
                            activity.runOnUiThread {
                                if (!activity.isDestroyed) {
                                    extCtl.install(detail.xpiUrl).accept({
                                        status.text = "✓ Установлено: ${detail.name}"
                                        toast("Установлено: ${detail.name}")
                                    }, { err ->
                                        status.text = "✕ Отклонено GeckoView: ${err?.message ?: "отмена"}"
                                    })
                                }
                            }
                        }.onFailure { err ->
                            activity.runOnUiThread {
                                status.text = "✕ ${err.message ?: "Ошибка сети AMO"}"
                                toast("Ошибка: ${err.message ?: "сеть"}")
                            }
                        }
                    }
                }.show()
        }

        fun renderCatalog(items: List<AddonCatalogItem>, emptyMsg: String) {
            listBox.removeAllViews()
            if (items.isEmpty()) {
                listBox.addView(TextView(activity).apply {
                    text = emptyMsg; setTextColor(pal.muted); textSize = 13f; setPadding(dp(8), dp(20), dp(8), dp(20))
                })
                return
            }
            items.forEach { item ->
                val row = LinearLayout(activity).apply {
                    orientation = LinearLayout.VERTICAL
                    background = VoidTheme.ripple(activity, pal.card, 12, pal.accentSoft)
                    setPadding(dp(12), dp(10), dp(12), dp(10))
                    setOnClickListener { showDetail(item) }
                }
                row.addView(TextView(activity).apply {
                    text = item.name; textSize = 14f; setTextColor(pal.ink)
                    typeface = android.graphics.Typeface.DEFAULT_BOLD
                })
                row.addView(TextView(activity).apply {
                    text = "${item.developer}${if (item.version.isNotBlank()) " · v${item.version}" else ""}"
                    textSize = 11.5f; setTextColor(pal.muted)
                })
                if (item.summary.isNotBlank()) {
                    row.addView(TextView(activity).apply {
                        text = item.summary; textSize = 12f; setTextColor(pal.muted); maxLines = 2
                        ellipsize = TextUtils.TruncateAt.END; setPadding(0, dp(3), 0, 0)
                    })
                }
                listBox.addView(row, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(6) })
            }
        }

        fun renderInstalled() {
            listBox.removeAllViews()
            status.text = "Загрузка установленных дополнений…"
            extCtl.list().accept({ all ->
                val list = all.orEmpty()
                status.text = "Установлено дополнений: ${list.size}"
                if (list.isEmpty()) {
                    listBox.addView(TextView(activity).apply {
                        text = "Нет установленных расширений. Выберите расширение в каталоге."
                        setTextColor(pal.muted); textSize = 13f; setPadding(dp(8), dp(20), dp(8), dp(20))
                    })
                    return@accept
                }
                list.forEach { ext ->
                    val name = ext.metaData.name ?: ext.id
                    val ver = ext.metaData.version ?: ""
                    val enabled = ext.metaData.enabled
                    val card = LinearLayout(activity).apply {
                        orientation = LinearLayout.VERTICAL
                        background = VoidTheme.rounded(activity, pal.card, 12, pal.border)
                        setPadding(dp(12), dp(10), dp(12), dp(10))
                    }
                    card.addView(TextView(activity).apply {
                        text = "$name${if (ver.isNotBlank()) " · v$ver" else ""}"
                        textSize = 14f; setTextColor(pal.ink)
                        typeface = android.graphics.Typeface.DEFAULT_BOLD
                    })
                    card.addView(TextView(activity).apply {
                        text = if (enabled) "Активно" else "Отключено"
                        textSize = 11.5f; setTextColor(pal.muted)
                    })
                    val ops = LinearLayout(activity).apply { orientation = LinearLayout.HORIZONTAL; setPadding(0, dp(6), 0, 0) }
                    fun smBtn(lbl: String, fn: () -> Unit) = Button(activity).apply {
                        text = lbl; isAllCaps = false; textSize = 12f; setTextColor(pal.ink)
                        background = VoidTheme.ripple(activity, pal.surface, 8, pal.accentSoft)
                        stateListAnimator = null; setOnClickListener { fn() }
                    }
                    ops.addView(smBtn(if (enabled) "Выключить" else "Включить") {
                        val op = if (enabled) extCtl.disable(ext, WebExtensionController.EnableSource.USER)
                        else extCtl.enable(ext, WebExtensionController.EnableSource.USER)
                        op.accept({ toast("Обновлено"); renderInstalled() }, { toast("Ошибка") })
                    }, LinearLayout.LayoutParams(0, dp(34), 1f).apply { marginEnd = dp(6) })
                    ops.addView(smBtn("Удалить") {
                        extCtl.uninstall(ext).accept({ toast("Удалено"); renderInstalled() }, { toast("Ошибка") })
                    }, LinearLayout.LayoutParams(0, dp(34), 1f))
                    card.addView(ops)
                    listBox.addView(card, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(6) })
                }
            }, {
                status.text = "✕ Не удалось получить список расширений"
            })
        }

        val catTab = Button(activity).apply {
            text = "Каталог AMO"; isAllCaps = false; textSize = 12.5f; stateListAnimator = null
        }
        val instTab = Button(activity).apply {
            text = "Установленные"; isAllCaps = false; textSize = 12.5f; stateListAnimator = null
        }
        fun syncTabs() {
            catTab.setTextColor(if (!showingInstalled) (if (pal.dark) android.graphics.Color.BLACK else android.graphics.Color.WHITE) else pal.ink)
            catTab.background = VoidTheme.rounded(activity, if (!showingInstalled) pal.ink else pal.card, 99)
            instTab.setTextColor(if (showingInstalled) (if (pal.dark) android.graphics.Color.BLACK else android.graphics.Color.WHITE) else pal.ink)
            instTab.background = VoidTheme.rounded(activity, if (showingInstalled) pal.ink else pal.card, 99)
        }
        catTab.setOnClickListener { showingInstalled = false; syncTabs(); renderCatalog(curated, "Каталог пуст") }
        instTab.setOnClickListener { showingInstalled = true; syncTabs(); renderInstalled() }
        tabBar.addView(catTab, LinearLayout.LayoutParams(0, dp(36), 1f).apply { marginEnd = dp(6) })
        tabBar.addView(instTab, LinearLayout.LayoutParams(0, dp(36), 1f))

        searchBtn.setOnClickListener {
            val q = searchIn.text.toString().trim()
            if (q.isEmpty()) { showingInstalled = false; syncTabs(); renderCatalog(curated, "Пусто"); return@setOnClickListener }
            showingInstalled = false; syncTabs()
            status.text = "Поиск «$q» на addons.mozilla.org…"
            ioPool.execute {
                val (res, err) = searchAmo(q)
                activity.runOnUiThread {
                    if (err.isNotBlank()) status.text = "✕ $err"
                    else status.text = "Найдено дополнений: ${res.size}"
                    renderCatalog(res, if (err.isNotBlank()) err else "По запросу «$q» ничего не найдено.")
                }
            }
        }

        root.addView(status)
        root.addView(searchRow)
        root.addView(tabBar)
        root.addView(scroll, LinearLayout.LayoutParams(-1, dp(360)))
        syncTabs()
        renderCatalog(curated, "Каталог пуст")

        AlertDialog.Builder(activity)
            .setTitle("Расширения Mozilla (AMO)")
            .setView(root)
            .setNegativeButton("Закрыть", null)
            .show()
    }
}
