package space.voidbrowser

import android.app.Activity
import android.app.AlertDialog
import android.app.Dialog
import android.graphics.Color
import android.graphics.Typeface
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.widget.*

/**
 * Profile-distinct overflow Menus (Chrome dropdown, Edge 2x4 icon grid, Firefox action strip + list,
 * Opera GX Fast Action sheet, Safari AA sheet, etc.) and shared Actions contract.
 */
object VoidProfileMenus {
    private fun dp(ctx: Activity, v: Int) = VoidTheme.dp(ctx, v)

    fun show(
        ctx: Activity,
        spec: MobileProfileSpec,
        pal: VoidPalette,
        store: VoidStore,
        cb: VoidMobileCallbacks,
        onAddBookmark: () -> Unit,
        onAddReadingList: () -> Unit,
        onFindInPage: () -> Unit,
        onReader: () -> Unit,
        onTranslate: () -> Unit,
        onQr: () -> Unit,
        onScreenshot: () -> Unit,
        onOffline: () -> Unit,
        onToggleDesktopUa: () -> Unit
    ) {
        if (ctx.isFinishing || ctx.isDestroyed) return
        val dlg = Dialog(ctx, android.R.style.Theme_Translucent_NoTitleBar)
        val rlCount = store.getReadingList().size

        val scrim = FrameLayout(ctx).apply {
            setBackgroundColor(0x66000000)
            setOnClickListener { dlg.dismiss() }
        }
        val panel = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            isClickable = true
            isFocusable = true
            val bg = if (spec.id == MobileProfileId.OPERA_GX) Color.parseColor("#140B12") else pal.surface
            background = if (spec.chamfered) VoidProfileIcons.chamferedBox(ctx, bg, 0x88FA1E4E.toInt(), 10, Color.parseColor("#FA1E4E"))
            else VoidTheme.rounded(ctx, bg, if (spec.id == MobileProfileId.CHROME) 18 else 22, pal.border)
            setPadding(dp(ctx, 10), dp(ctx, 10), dp(ctx, 10), dp(ctx, 12))
        }

        fun iconAction(iconName: String, label: String, tint: Int = pal.ink, badge: String = "", fn: () -> Unit) {
            val row = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
                background = VoidTheme.flatRipple(pal.accentSoft)
                setPadding(dp(ctx, 12), dp(ctx, 10), dp(ctx, 12), dp(ctx, 10))
                setOnClickListener { dlg.dismiss(); fn() }
            }
            row.addView(ImageView(ctx).apply {
                setImageDrawable(VoidProfileIcons.icon(iconName, tint, dp(ctx, 20)))
            }, LinearLayout.LayoutParams(dp(ctx, 22), dp(ctx, 22)).apply { marginEnd = dp(ctx, 14) })
            row.addView(TextView(ctx).apply {
                text = label; textSize = 14.5f; setTextColor(pal.ink)
            }, LinearLayout.LayoutParams(0, -2, 1f))
            if (badge.isNotBlank()) {
                row.addView(TextView(ctx).apply {
                    text = badge; textSize = 11f; setTextColor(Color.WHITE)
                    background = VoidTheme.rounded(ctx, spec.accent, 99)
                    setPadding(dp(ctx, 7), dp(ctx, 2), dp(ctx, 7), dp(ctx, 2))
                })
            }
            panel.addView(row)
        }

        fun divider() = panel.addView(View(ctx).apply { setBackgroundColor(pal.border) },
            LinearLayout.LayoutParams(-1, 1).apply { setMargins(dp(ctx, 10), dp(ctx, 4), dp(ctx, 10), dp(ctx, 4)) })

        when (spec.id) {
            MobileProfileId.CHROME -> {
                // Authentic Chrome iOS/Android dropdown menu (matches uploaded ref #2 left!)
                val blue = Color.parseColor("#1A73E8")
                iconAction("reload", "Reload", blue) { cb.reload() }
                iconAction("plus", "New Tab", blue) { cb.openNewTab(false) }
                iconAction("mask", "New Incognito Tab", blue) { cb.openNewTab(true) }
                divider()
                iconAction("bookmark", "Bookmarks", blue) { cb.openBookmarks() }
                iconAction("book", "Reading List", blue, if (rlCount > 0) "$rlCount" else "") { cb.openReadingList() }
                iconAction("tabs_box", "Recent Tabs", blue) { cb.openTabSwitcher() }
                iconAction("history", "History", blue) { cb.openHistory() }
                iconAction("download", "Downloads", blue) { cb.openDownloads() }
                iconAction("extension", "Extensions (AMO)", blue) { cb.openAddons() }
                iconAction("spark", "VOID AI", blue) { cb.openAi() }
                iconAction("grid", "11 профилей", blue) { cb.openProfilePicker() }
                divider()
                iconAction("settings", "Settings", blue) { cb.openSettings() }
                iconAction("plus", "Read Later", blue) { onAddReadingList() }
                val lp = FrameLayout.LayoutParams(dp(ctx, 265), -2, Gravity.BOTTOM or Gravity.END).apply {
                    rightMargin = dp(ctx, 12); bottomMargin = dp(ctx, 64)
                }
                scrim.addView(ScrollView(ctx).apply { addView(panel) }, lp)
            }

            MobileProfileId.EDGE -> {
                // Signature Edge 2x4 rounded action tile grid bottom drawer!
                panel.addView(TextView(ctx).apply {
                    text = "Microsoft Edge · VOID"; textSize = 12f; setTextColor(pal.muted)
                    gravity = Gravity.CENTER; setPadding(0, dp(ctx, 2), 0, dp(ctx, 10))
                })
                val grid = GridLayout(ctx).apply { columnCount = 4 }
                val tiles = listOf(
                    Triple("bookmark", "Закладки") { cb.openBookmarks() },
                    Triple("history", "История") { cb.openHistory() },
                    Triple("download", "Загрузки") { cb.openDownloads() },
                    Triple("extension", "Расширения") { cb.openAddons() },
                    Triple("book", "Чтение") { onReader() },
                    Triple("share", "Поделиться") { cb.shareCurrent() },
                    Triple("mask", "InPrivate") { cb.openNewTab(true) },
                    Triple("settings", "Настройки") { cb.openSettings() }
                )
                tiles.forEach { (ico, lbl, fn) ->
                    val cell = LinearLayout(ctx).apply {
                        orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL
                        background = VoidTheme.ripple(ctx, pal.card, 14, pal.accentSoft)
                        setPadding(dp(ctx, 4), dp(ctx, 12), dp(ctx, 4), dp(ctx, 10))
                        setOnClickListener { dlg.dismiss(); fn() }
                    }
                    cell.addView(ImageView(ctx).apply { setImageDrawable(VoidProfileIcons.icon(ico, pal.ink, dp(ctx, 22))) },
                        LinearLayout.LayoutParams(dp(ctx, 24), dp(ctx, 24)))
                    cell.addView(TextView(ctx).apply {
                        text = lbl; textSize = 10.5f; setTextColor(pal.ink); gravity = Gravity.CENTER; setPadding(0, dp(ctx, 6), 0, 0)
                    })
                    grid.addView(cell, GridLayout.LayoutParams().apply {
                        width = 0; columnSpec = GridLayout.spec(GridLayout.UNDEFINED, 1f); setMargins(dp(ctx, 4), dp(ctx, 4), dp(ctx, 4), dp(ctx, 4))
                    })
                }
                panel.addView(grid)
                divider()
                iconAction("grid", "Сменить профиль (11)", pal.accent) { cb.openProfilePicker() }
                iconAction("spark", "VOID AI", pal.accent) { cb.openAi() }
                iconAction("search", "Поиск по странице", pal.ink) { onFindInPage() }
                val lp = FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM).apply {
                    setMargins(dp(ctx, 10), 0, dp(ctx, 10), dp(ctx, 14))
                }
                scrim.addView(panel, lp)
            }

            MobileProfileId.FIREFOX -> {
                // Top 5-icon navigation row + clean structured actions
                val navStrip = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL; setPadding(dp(ctx, 4), dp(ctx, 4), dp(ctx, 4), dp(ctx, 8)) }
                listOf(
                    Triple("back", "Назад") { cb.goBack() },
                    Triple("forward", "Вперёд") { cb.goForward() },
                    Triple("reload", "Обновить") { cb.reload() },
                    Triple("bookmark", "В закладки") { onAddBookmark() },
                    Triple("share", "Поделиться") { cb.shareCurrent() }
                ).forEach { (ico, cd, fn) ->
                    navStrip.addView(ImageButton(ctx).apply {
                        setImageDrawable(VoidProfileIcons.icon(ico, pal.ink, dp(ctx, 20)))
                        contentDescription = cd; background = VoidTheme.flatRipple(pal.accentSoft)
                        setOnClickListener { dlg.dismiss(); fn() }
                    }, LinearLayout.LayoutParams(0, dp(ctx, 40), 1f))
                }
                panel.addView(navStrip)
                divider()
                iconAction("plus", "Новая вкладка", pal.ink) { cb.openNewTab(false) }
                iconAction("extension", "Add-ons (AMO)", spec.accent) { cb.openAddons() }
                iconAction("bookmark", "Закладки", pal.ink) { cb.openBookmarks() }
                iconAction("history", "История", pal.ink) { cb.openHistory() }
                iconAction("download", "Загрузки", pal.ink) { cb.openDownloads() }
                iconAction("spark", "VOID AI", spec.accent) { cb.openAi() }
                iconAction("grid", "Профили интерфейса (11)", pal.ink) { cb.openProfilePicker() }
                iconAction("search", "Найти на странице", pal.ink) { onFindInPage() }
                iconAction("settings", "Настройки", pal.ink) { cb.openSettings() }
                scrim.addView(panel, FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM).apply {
                    setMargins(dp(ctx, 10), 0, dp(ctx, 10), dp(ctx, 14))
                })
            }

            MobileProfileId.OPERA_GX -> {
                // Fast Action Sheet with crimson chamfered buttons!
                panel.addView(TextView(ctx).apply {
                    text = "FAST ACTION MENU"; textSize = 11.5f; letterSpacing = 0.16f
                    setTextColor(Color.parseColor("#FA1E4E")); gravity = Gravity.CENTER
                    setPadding(0, dp(ctx, 4), 0, dp(ctx, 10))
                })
                val grid = GridLayout(ctx).apply { columnCount = 3 }
                listOf(
                    Triple("plus", "New Tab") { cb.openNewTab(false) },
                    Triple("mask", "Stealth") { cb.openNewTab(true) },
                    Triple("spark", "VOID AI") { cb.openAi() },
                    Triple("bookmark", "Bookmarks") { cb.openBookmarks() },
                    Triple("history", "History") { cb.openHistory() },
                    Triple("download", "Downloads") { cb.openDownloads() },
                    Triple("extension", "Add-ons") { cb.openAddons() },
                    Triple("grid", "11 Profiles") { cb.openProfilePicker() },
                    Triple("settings", "Settings") { cb.openSettings() }
                ).forEach { (ico, lbl, fn) ->
                    val tile = LinearLayout(ctx).apply {
                        orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER
                        background = VoidProfileIcons.chamferedBox(ctx, Color.parseColor("#21121B"), 0x55FA1E4E, 6)
                        setPadding(dp(ctx, 6), dp(ctx, 12), dp(ctx, 6), dp(ctx, 10))
                        setOnClickListener { dlg.dismiss(); fn() }
                    }
                    tile.addView(ImageView(ctx).apply { setImageDrawable(VoidProfileIcons.icon(ico, Color.WHITE, dp(ctx, 20))) },
                        LinearLayout.LayoutParams(dp(ctx, 22), dp(ctx, 22)))
                    tile.addView(TextView(ctx).apply { text = lbl; textSize = 11f; setTextColor(Color.WHITE); setPadding(0, dp(ctx, 6), 0, 0) })
                    grid.addView(tile, GridLayout.LayoutParams().apply {
                        width = 0; columnSpec = GridLayout.spec(GridLayout.UNDEFINED, 1f); setMargins(dp(ctx, 4), dp(ctx, 4), dp(ctx, 4), dp(ctx, 4))
                    })
                }
                panel.addView(grid)
                scrim.addView(panel, FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM).apply {
                    setMargins(dp(ctx, 14), 0, dp(ctx, 14), dp(ctx, 76))
                })
            }

            else -> {
                // Clean structured sheet adapted to Safari, Opera, Brave, Vivaldi, Arc, Zen, VOID
                panel.addView(TextView(ctx).apply {
                    text = "${spec.name} · VOID"; textSize = 12f; letterSpacing = 0.08f
                    setTextColor(pal.muted); setPadding(dp(ctx, 12), dp(ctx, 4), dp(ctx, 12), dp(ctx, 6))
                })
                iconAction("grid", "Сменить профиль (11)", spec.accent) { cb.openProfilePicker() }
                iconAction("spark", "VOID AI", pal.ink) { cb.openAi() }
                divider()
                iconAction("plus", "Новая вкладка", pal.ink) { cb.openNewTab(false) }
                iconAction("mask", spec.privateName, pal.ink) { cb.openNewTab(true) }
                if (cb.activeUrl.isNotBlank()) {
                    iconAction("bookmark", "Добавить в закладки", pal.ink) { onAddBookmark() }
                    iconAction("book", "Добавить в список чтения", pal.ink) { onAddReadingList() }
                }
                iconAction("bookmark", "Закладки", pal.ink) { cb.openBookmarks() }
                iconAction("history", "История", pal.ink) { cb.openHistory() }
                iconAction("download", "Загрузки", pal.ink) { cb.openDownloads() }
                iconAction("extension", "Расширения Mozilla (AMO)", pal.ink) { cb.openAddons() }
                divider()
                iconAction("search", "Поиск по странице", pal.ink) { onFindInPage() }
                iconAction("book", "Режим чтения", pal.ink) { onReader() }
                iconAction("share", "Перевести страницу", pal.ink) { onTranslate() }
                iconAction("grid", if (store.desktopUserAgent) "Мобильная версия сайта" else "Версия для ПК", pal.ink) { onToggleDesktopUa() }
                iconAction("shield", "Приватность и разрешения", pal.ink) { cb.openPermissions() }
                iconAction("settings", "Настройки", pal.ink) { cb.openSettings() }
                val scrollPanel = ScrollView(ctx).apply { addView(panel) }
                scrim.addView(scrollPanel, FrameLayout.LayoutParams(-1, -2, Gravity.BOTTOM).apply {
                    setMargins(dp(ctx, 10), dp(ctx, 60), dp(ctx, 10), dp(ctx, 14))
                })
            }
        }

        dlg.setContentView(scrim)
        runCatching { dlg.show() }
    }
}
