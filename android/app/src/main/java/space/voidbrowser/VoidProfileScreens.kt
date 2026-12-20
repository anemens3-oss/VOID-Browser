package space.voidbrowser

import android.app.Activity
import android.app.AlertDialog
import android.app.Dialog
import android.graphics.*
import android.graphics.drawable.GradientDrawable
import android.graphics.drawable.StateListDrawable
import android.text.TextUtils
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.*
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import org.mozilla.geckoview.GeckoRuntime
import org.mozilla.geckoview.StorageController

/**
 * Full-screen & modal core screens shared across all 11 mobile design profiles:
 * 1) 11-Profile Gallery Picker (real miniature phone mockups!)
 * 2) Profile-aware Settings (Safari renders authentic iOS inset switches + Tab Bar wireframe!)
 * 3) Search Engine Manager
 * 4) Site Permissions & Privacy Report
 * 5) About / Browser Info
 */
object VoidProfileScreens {
    private fun dp(ctx: Activity, v: Int) = VoidTheme.dp(ctx, v)

    /** Authentic iOS-style rounded pill Switch with green active track (used in Safari & modern menus). */
    fun iosToggleRow(
        ctx: Activity,
        label: String,
        initial: Boolean,
        pal: VoidPalette,
        activeColor: Int = Color.parseColor("#34C759"),
        onToggle: (Boolean) -> Unit
    ): LinearLayout {
        val row = LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(ctx, 14), dp(ctx, 11), dp(ctx, 14), dp(ctx, 11))
        }
        row.addView(TextView(ctx).apply {
            text = label; textSize = 15f; setTextColor(pal.ink)
        }, LinearLayout.LayoutParams(0, -2, 1f))
        val sw = Switch(ctx).apply {
            isChecked = initial
            trackDrawable = StateListDrawable().apply {
                addState(intArrayOf(android.R.attr.state_checked), GradientDrawable().apply {
                    setColor(activeColor); cornerRadius = dp(ctx, 99).toFloat(); setSize(dp(ctx, 48), dp(ctx, 28))
                })
                addState(intArrayOf(), GradientDrawable().apply {
                    setColor(if (pal.dark) 0xFF39393D.toInt() else 0xFFE5E5EA.toInt())
                    cornerRadius = dp(ctx, 99).toFloat(); setSize(dp(ctx, 48), dp(ctx, 28))
                })
            }
            thumbDrawable = GradientDrawable().apply {
                shape = GradientDrawable.OVAL; setColor(Color.WHITE)
                setSize(dp(ctx, 24), dp(ctx, 24))
            }
            setOnCheckedChangeListener { _, checked -> onToggle(checked) }
        }
        row.addView(sw)
        return row
    }

    /** Phone wireframe card used in Safari Settings (Tab Bar bottom vs Single Tab top!). */
    private fun wireframeChoice(
        ctx: Activity,
        label: String,
        barAtBottom: Boolean,
        selected: Boolean,
        pal: VoidPalette,
        onClick: () -> Unit
    ): LinearLayout {
        val col = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setPadding(dp(ctx, 8), dp(ctx, 8), dp(ctx, 8), dp(ctx, 8))
            setOnClickListener { onClick() }
        }
        val phone = object : View(ctx) {
            private val p = Paint(Paint.ANTI_ALIAS_FLAG)
            override fun onDraw(c: Canvas) {
                val w = width.toFloat(); val h = height.toFloat()
                p.style = Paint.Style.FILL; p.color = if (pal.dark) 0xFF2C2C2E.toInt() else 0xFFEFEFF4.toInt()
                c.drawRoundRect(RectF(3f, 3f, w - 3f, h - 3f), 14f, 14f, p)
                p.color = Color.parseColor("#007AFF")
                if (barAtBottom) c.drawRoundRect(RectF(8f, h - 22f, w - 8f, h - 8f), 6f, 6f, p)
                else c.drawRoundRect(RectF(8f, 10f, w - 8f, 24f), 6f, 6f, p)
                p.style = Paint.Style.STROKE; p.strokeWidth = 3f
                p.color = if (selected) Color.parseColor("#007AFF") else pal.border
                c.drawRoundRect(RectF(3f, 3f, w - 3f, h - 3f), 14f, 14f, p)
            }
        }
        col.addView(phone, LinearLayout.LayoutParams(dp(ctx, 56), dp(ctx, 92)))
        col.addView(TextView(ctx).apply {
            text = label; textSize = 12.5f; setTextColor(pal.ink); setPadding(0, dp(ctx, 6), 0, dp(ctx, 4))
        })
        val radio = View(ctx).apply {
            background = GradientDrawable().apply {
                shape = GradientDrawable.OVAL
                setColor(if (selected) Color.parseColor("#007AFF") else Color.TRANSPARENT)
                setStroke(dp(ctx, 2), if (selected) Color.parseColor("#007AFF") else pal.muted)
            }
        }
        col.addView(radio, LinearLayout.LayoutParams(dp(ctx, 20), dp(ctx, 20)))
        return col
    }

    /** Full-screen 11-profile selector with real Canvas phone mockup previews. */
    fun showProfilePicker(
        activity: Activity,
        store: VoidStore,
        systemDark: Boolean,
        onSelected: (MobileProfileId) -> Unit
    ) {
        if (activity.isFinishing || activity.isDestroyed) return
        val activeId = store.mobileProfile
        val bg = Color.parseColor("#0A0A0D")
        val cardBg = Color.parseColor("#141418")
        val ink = Color.parseColor("#F5F5F7")
        val muted = Color.parseColor("#9A9AA3")
        val dlg = Dialog(activity, android.R.style.Theme_Black_NoTitleBar_Fullscreen)
        val root = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(bg)
        }
        val head = LinearLayout(activity).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(activity, 18), dp(activity, 14), dp(activity, 10), dp(activity, 10))
        }
        val tCol = LinearLayout(activity).apply { orientation = LinearLayout.VERTICAL }
        tCol.addView(TextView(activity).apply {
            text = "Профили интерфейса (11)"
            textSize = 19f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            setTextColor(ink)
        })
        tCol.addView(TextView(activity).apply {
            text = "Каждый профиль меняет компоновку, панели, вкладки и меню. Данные общие."
            textSize = 12f; setTextColor(muted)
        })
        head.addView(tCol, LinearLayout.LayoutParams(0, -2, 1f))
        head.addView(ImageButton(activity).apply {
            setImageDrawable(VoidProfileIcons.icon("close", ink, dp(activity, 20)))
            contentDescription = "Закрыть"
            background = VoidTheme.flatRipple(0x28FFFFFF)
            setOnClickListener { dlg.dismiss() }
        }, LinearLayout.LayoutParams(dp(activity, 40), dp(activity, 40)))
        root.addView(head)

        val gridBox = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(activity, 14), dp(activity, 6), dp(activity, 14), dp(activity, 24))
        }
        VoidMobileProfiles.all.forEach { spec ->
            val selected = spec.id == activeId
            val previewDark = VoidMobileProfiles.isDark(spec, store.themeMode, systemDark)
            val card = LinearLayout(activity).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                background = VoidTheme.rounded(activity, cardBg, 16, if (selected) spec.accent else 0x1FFFFFFF, if (selected) 2 else 1)
                setPadding(dp(activity, 12), dp(activity, 12), dp(activity, 12), dp(activity, 12))
                setOnClickListener {
                    store.mobileProfile = spec.id
                    runCatching { dlg.dismiss() }
                    onSelected(spec.id)
                }
            }
            card.addView(
                VoidProfilePreview(activity, spec, previewDark),
                LinearLayout.LayoutParams(dp(activity, 58), dp(activity, 108)).apply { marginEnd = dp(activity, 14) }
            )
            val info = LinearLayout(activity).apply { orientation = LinearLayout.VERTICAL }
            val titleRow = LinearLayout(activity).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
            titleRow.addView(ImageView(activity).apply {
                setImageDrawable(VoidProfileIcons.brandBadge(spec.id, dp(activity, 24)))
            }, LinearLayout.LayoutParams(dp(activity, 24), dp(activity, 24)).apply { marginEnd = dp(activity, 8) })
            titleRow.addView(TextView(activity).apply {
                text = spec.name; textSize = 15.5f; setTextColor(ink)
                typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            }, LinearLayout.LayoutParams(0, -2, 1f))
            if (selected) {
                titleRow.addView(TextView(activity).apply {
                    text = "АКТИВЕН"; textSize = 9.5f; letterSpacing = 0.08f
                    setTextColor(Color.BLACK)
                    setPadding(dp(activity, 7), dp(activity, 3), dp(activity, 7), dp(activity, 3))
                    background = VoidTheme.rounded(activity, Color.WHITE, 99)
                })
            }
            info.addView(titleRow)
            info.addView(TextView(activity).apply {
                text = spec.anatomyBadge; textSize = 11f; setTextColor(spec.accent)
                setPadding(0, dp(activity, 3), 0, dp(activity, 4))
            })
            info.addView(TextView(activity).apply {
                text = spec.tagline; textSize = 12f; setTextColor(muted); maxLines = 2
                ellipsize = TextUtils.TruncateAt.END
            })
            info.addView(TextView(activity).apply {
                text = if (selected) "Выбран" else "Активировать →"
                textSize = 12f
                typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
                setTextColor(if (selected) muted else ink)
                setPadding(0, dp(activity, 8), 0, 0)
            })
            card.addView(info, LinearLayout.LayoutParams(0, -2, 1f))
            gridBox.addView(card, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(activity, 10) })
        }

        root.addView(ScrollView(activity).apply { addView(gridBox) }, LinearLayout.LayoutParams(-1, 0, 1f))
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }
        dlg.setContentView(root)
        runCatching {
            dlg.window?.apply {
                setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
                addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS)
                @Suppress("DEPRECATION")
                run { statusBarColor = bg; navigationBarColor = bg }
                WindowCompat.getInsetsController(this, root).apply {
                    isAppearanceLightStatusBars = false
                    isAppearanceLightNavigationBars = false
                }
            }
            dlg.show()
        }
    }

    /** Profile-aware Settings screen (Safari uses authentic iOS grouped inset design!). */
    fun showSettings(
        activity: Activity,
        spec: MobileProfileSpec,
        pal: VoidPalette,
        store: VoidStore,
        onProfileChanged: () -> Unit,
        onThemeChanged: () -> Unit,
        onOpenSearchEngines: () -> Unit,
        onOpenPermissions: () -> Unit,
        onOpenBranding: () -> Unit,
        onOpenHotkeys: () -> Unit,
        onOpenAddons: () -> Unit,
        onOpenTutorial: () -> Unit,
        onOpenAbout: () -> Unit,
        onOpenAiSettings: () -> Unit
    ) {
        if (activity.isFinishing || activity.isDestroyed) return
        val dlg = Dialog(activity, android.R.style.Theme_Black_NoTitleBar_Fullscreen)
        val isSafari = spec.id == MobileProfileId.SAFARI
        val root = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(pal.bg)
        }
        val topBar = LinearLayout(activity).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(if (isSafari) pal.bg else pal.surface)
            setPadding(dp(activity, 10), dp(activity, 12), dp(activity, 14), dp(activity, 12))
        }
        topBar.addView(TextView(activity).apply {
            text = if (isSafari) "‹ Настройки" else "←"
            textSize = if (isSafari) 15f else 20f
            setTextColor(if (isSafari) Color.parseColor("#007AFF") else pal.ink)
            setPadding(dp(activity, 8), dp(activity, 4), dp(activity, 12), dp(activity, 4))
            setOnClickListener { dlg.dismiss() }
        })
        topBar.addView(TextView(activity).apply {
            text = if (isSafari) "Safari · VOID" else "Настройки · ${spec.shortName}"
            textSize = 17f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            setTextColor(pal.ink)
            gravity = if (isSafari) Gravity.CENTER else Gravity.START
        }, LinearLayout.LayoutParams(0, -2, 1f))
        root.addView(topBar)

        val body = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(activity, 16), dp(activity, 8), dp(activity, 16), dp(activity, 28))
        }

        fun sectionHeader(t: String) = body.addView(TextView(activity).apply {
            text = t.uppercase(); textSize = 11.5f; letterSpacing = 0.08f
            setTextColor(pal.muted); setPadding(dp(activity, 8), dp(activity, 16), dp(activity, 8), dp(activity, 6))
        })

        fun groupCard(): LinearLayout = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            background = VoidTheme.rounded(activity, pal.surface, if (isSafari) 12 else 14, if (isSafari) 0 else pal.border)
        }

        fun divider() = View(activity).apply {
            setBackgroundColor(if (pal.dark) 0x22FFFFFF else 0x1A000000)
        }

        fun navRow(title: String, value: String = "", onClick: () -> Unit): LinearLayout {
            return LinearLayout(activity).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
                setPadding(dp(activity, 14), dp(activity, 13), dp(activity, 14), dp(activity, 13))
                setOnClickListener { onClick() }
                addView(TextView(activity).apply { text = title; textSize = 15f; setTextColor(pal.ink) }, LinearLayout.LayoutParams(0, -2, 1f))
                if (value.isNotBlank()) {
                    addView(TextView(activity).apply { text = value; textSize = 14f; setTextColor(pal.muted); setPadding(0, 0, dp(activity, 6), 0) })
                }
                addView(TextView(activity).apply { text = "›"; textSize = 18f; setTextColor(pal.muted) })
            }
        }

        // Safari authentic visual Tab Bar wireframe selector (matches uploaded ref #5!)
        if (isSafari) {
            sectionHeader("Tabs")
            val wfCard = groupCard()
            val wfRow = LinearLayout(activity).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER
                setPadding(dp(activity, 12), dp(activity, 14), dp(activity, 12), dp(activity, 10))
            }
            wfRow.addView(wireframeChoice(activity, "Tab Bar", true, store.safariTabBarBottom, pal) {
                store.safariTabBarBottom = true; dlg.dismiss(); onProfileChanged()
            }, LinearLayout.LayoutParams(0, -2, 1f))
            wfRow.addView(wireframeChoice(activity, "Single Tab", false, !store.safariTabBarBottom, pal) {
                store.safariTabBarBottom = false; dlg.dismiss(); onProfileChanged()
            }, LinearLayout.LayoutParams(0, -2, 1f))
            wfCard.addView(wfRow)
            wfCard.addView(divider(), LinearLayout.LayoutParams(-1, 1))
            wfCard.addView(iosToggleRow(activity, "Landscape Tab Bar", store.landscapeTabBar, pal) { store.landscapeTabBar = it })
            wfCard.addView(divider(), LinearLayout.LayoutParams(-1, 1))
            wfCard.addView(iosToggleRow(activity, "Allow Website Tinting", store.websiteTinting, pal) { store.websiteTinting = it })
            body.addView(wfCard)
        }

        sectionHeader("Внешний вид и профиль")
        val uiCard = groupCard()
        uiCard.addView(navRow("Профиль интерфейса", spec.shortName) { dlg.dismiss(); onProfileChanged() })
        uiCard.addView(divider(), LinearLayout.LayoutParams(-1, 1))
        val themeLbl = when (store.themeMode) { 1 -> "Тёмная"; 2 -> "Светлая"; else -> "Авто (профиль)" }
        uiCard.addView(navRow("Тема оформления", themeLbl) {
            AlertDialog.Builder(activity).setTitle("Тема")
                .setItems(arrayOf("Авто (стиль профиля)", "Тёмная", "Светлая")) { _, i ->
                    store.themeMode = i; dlg.dismiss(); onThemeChanged()
                }.show()
        })
        uiCard.addView(divider(), LinearLayout.LayoutParams(-1, 1))
        uiCard.addView(iosToggleRow(activity, "Часы на главном экране", store.showClock, pal, if (isSafari) Color.parseColor("#34C759") else pal.accent) {
            store.showClock = it
        })
        uiCard.addView(divider(), LinearLayout.LayoutParams(-1, 1))
        uiCard.addView(navRow("Логотип и анимация запуска") { onOpenBranding() })
        body.addView(uiCard)

        sectionHeader("Поиск и функции")
        val genCard = groupCard()
        genCard.addView(navRow("Поисковая система", store.searchEngine) { onOpenSearchEngines() })
        genCard.addView(divider(), LinearLayout.LayoutParams(-1, 1))
        genCard.addView(navRow("VOID AI (провайдеры и ключи)") { onOpenAiSettings() })
        genCard.addView(divider(), LinearLayout.LayoutParams(-1, 1))
        genCard.addView(navRow("Расширения Mozilla (AMO)") { onOpenAddons() })
        genCard.addView(divider(), LinearLayout.LayoutParams(-1, 1))
        genCard.addView(navRow("Горячие клавиши (Bluetooth/USB)") { onOpenHotkeys() })
        genCard.addView(divider(), LinearLayout.LayoutParams(-1, 1))
        genCard.addView(navRow("Интерактивное обучение (8 уроков)") { dlg.dismiss(); onOpenTutorial() })
        body.addView(genCard)

        sectionHeader("Приватность и безопасность")
        val secCard = groupCard()
        val accentSw = if (isSafari) Color.parseColor("#34C759") else pal.accent
        secCard.addView(iosToggleRow(activity, "Prevent Cross-Site Tracking", store.trackingProtection, pal, accentSw) {
            store.trackingProtection = it
        })
        secCard.addView(divider(), LinearLayout.LayoutParams(-1, 1))
        secCard.addView(iosToggleRow(activity, "Блокировать всплывающие окна", store.blockPopups, pal, accentSw) {
            store.blockPopups = it
        })
        secCard.addView(divider(), LinearLayout.LayoutParams(-1, 1))
        secCard.addView(iosToggleRow(activity, "Блокировать уведомления сайтов", store.blockNotifications, pal, accentSw) {
            store.blockNotifications = it
        })
        secCard.addView(divider(), LinearLayout.LayoutParams(-1, 1))
        secCard.addView(iosToggleRow(activity, "Блокировать автовоспроизведение", store.blockAutoplay, pal, accentSw) {
            store.blockAutoplay = it
        })
        secCard.addView(divider(), LinearLayout.LayoutParams(-1, 1))
        secCard.addView(iosToggleRow(activity, "Block All Cookies", store.blockAllCookies, pal, accentSw) {
            store.blockAllCookies = it
        })
        secCard.addView(divider(), LinearLayout.LayoutParams(-1, 1))
        secCard.addView(iosToggleRow(activity, "Fraudulent Website Warning", store.fraudWarning, pal, accentSw) {
            store.fraudWarning = it
        })
        secCard.addView(divider(), LinearLayout.LayoutParams(-1, 1))
        secCard.addView(navRow("Разрешения сайтов и очистка данных") { onOpenPermissions() })
        body.addView(secCard)

        sectionHeader("О браузере")
        val abCard = groupCard()
        abCard.addView(navRow("Информация о VOID Browser", "0.8.0-alpha.1") { onOpenAbout() })
        body.addView(abCard)

        root.addView(ScrollView(activity).apply { addView(body) }, LinearLayout.LayoutParams(-1, 0, 1f))
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }
        dlg.setContentView(root)
        runCatching {
            dlg.window?.apply {
                setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
                addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS)
                @Suppress("DEPRECATION")
                run { statusBarColor = pal.bg; navigationBarColor = pal.bg }
                WindowCompat.getInsetsController(this, root).apply {
                    isAppearanceLightStatusBars = !pal.dark
                    isAppearanceLightNavigationBars = !pal.dark
                }
            }
            dlg.show()
        }
    }

    /** Dedicated Search Engine Manager screen. */
    fun showSearchEngines(activity: Activity, store: VoidStore, onChanged: () -> Unit, toast: (String) -> Unit) {
        val names = VoidUrls.searchEngines.keys.toList() + "Custom"
        val cur = names.indexOf(store.searchEngine).coerceAtLeast(0)
        AlertDialog.Builder(activity)
            .setTitle("Поисковая система")
            .setSingleChoiceItems(names.toTypedArray(), cur) { d, i ->
                val chosen = names[i]
                if (chosen == "Custom") {
                    d.dismiss()
                    val inp = EditText(activity).apply {
                        hint = "https://search.example/?q=%s"
                        setText(store.customSearchTemplate)
                        setSingleLine()
                    }
                    AlertDialog.Builder(activity)
                        .setTitle("Свой поисковик (HTTPS + %s)")
                        .setView(inp)
                        .setPositiveButton("Сохранить") { _, _ ->
                            val t = inp.text.toString().trim()
                            if (t.startsWith("https://") && t.contains("%s")) {
                                store.customSearchTemplate = t
                                store.searchEngine = "Custom"
                                onChanged()
                                toast("Свой поисковик сохранён")
                            } else toast("Нужен https:// URL с %s")
                        }
                        .setNegativeButton("Отмена", null).show()
                } else {
                    store.searchEngine = chosen
                    onChanged()
                    d.dismiss()
                    toast("Поисковик: $chosen")
                }
            }
            .setNegativeButton("Закрыть", null)
            .show()
    }

    /** Site Permissions & Privacy Report screen. */
    fun showSitePermissions(
        activity: Activity,
        store: VoidStore,
        activeUrl: String,
        rt: GeckoRuntime?,
        toast: (String) -> Unit
    ) {
        val stats = store.getPrivacyStats()
        val host = VoidUrls.hostOf(activeUrl)
        val scheme = if (activeUrl.startsWith("https://")) "HTTPS (защищено)"
        else if (activeUrl.startsWith("http://")) "HTTP (не защищено)"
        else "Локальный экран"
        val opts = mutableListOf<Pair<String, () -> Unit>>(
            "Сводка: трекеров/рекламы заблокировано: ${stats.totalBlocked}" to {
                toast("Сэкономлено ≈ ${VoidUrls.formatBytesKb(stats.estimatedDataKb)}")
            },
            "Сбросить счётчики блокировки" to { store.resetPrivacyStats(); toast("Счётчики сброшены") },
            "Защита от трекеров: ${if (store.trackingProtection) "Вкл" else "Выкл"}" to {
                store.trackingProtection = !store.trackingProtection; toast("Применится к новым вкладкам")
            },
            "Очистить cookies" to {
                rt?.storageController?.clearData(StorageController.ClearFlags.COOKIES)
                    ?.accept({ toast("Cookies очищены") }, { toast("Ошибка") }) ?: toast("Движок не готов")
            },
            "Очистить кэш" to {
                rt?.storageController?.clearData(StorageController.ClearFlags.ALL_CACHES)
                    ?.accept({ toast("Кэш очищен") }, { toast("Ошибка") }) ?: toast("Движок не готов")
            },
            "Очистить все данные сайтов" to {
                rt?.storageController?.clearData(StorageController.ClearFlags.ALL)
                    ?.accept({ toast("Все данные очищены") }, { toast("Ошибка") }) ?: toast("Движок не готов")
            }
        )
        if (host.isNotBlank()) {
            val cur = store.getSitePermissions().find { it.host == host } ?: SitePermissionEntry(host)
            opts.add(0, "[$host] Автоплей: ${if (cur.autoplayAllowed) "Разрешён" else "По умолчанию"}" to {
                store.saveSitePermission(cur.copy(autoplayAllowed = !cur.autoplayAllowed)); toast("Сохранено для $host")
            })
            opts.add(1, "[$host] Всплывающие окна: ${if (cur.popupsAllowed) "Разрешены" else "По умолчанию"}" to {
                store.saveSitePermission(cur.copy(popupsAllowed = !cur.popupsAllowed)); toast("Сохранено для $host")
            })
        }
        AlertDialog.Builder(activity)
            .setTitle("Разрешения сайтов · $scheme")
            .setItems(opts.map { it.first }.toTypedArray()) { _, i -> opts[i].second() }
            .setNegativeButton("Закрыть", null)
            .show()
    }

    /** About / Browser Info screen. */
    fun showAbout(activity: Activity, spec: MobileProfileSpec) {
        val msg = buildString {
            append("VOID Browser Mobile\n")
            append("Версия: 0.8.0-alpha.1 (build 8)\n")
            append("Движок: Mozilla GeckoView 162\n")
            append("Активный профиль: ${spec.name} (${spec.anatomyBadge})\n")
            append("Всего профилей: 11 (общие данные, вкладки, история, закладки)\n\n")
            append("Приватность:\n")
            append("• Не запрашивает камеру, микрофон, геолокацию и контакты.\n")
            append("• Ключи API шифруются в Android Keystore (AES-256-GCM).\n")
            append("• Поддерживаются реальные расширения Firefox/GeckoView Android (AMO XPI).\n\n")
            append("Лицензии: открытые исходники в assets/LICENSES.md.")
        }
        AlertDialog.Builder(activity)
            .setTitle("О браузере VOID")
            .setMessage(msg)
            .setPositiveButton("Закрыть", null)
            .show()
    }
}
