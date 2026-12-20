package space.voidbrowser

import android.app.Activity
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.RectF
import android.graphics.Typeface
import android.graphics.drawable.BitmapDrawable
import android.graphics.drawable.GradientDrawable
import android.text.TextUtils
import android.view.Gravity
import android.view.View
import android.widget.*

/**
 * Callbacks linking the 11 profile UI shells back to VOID Browser Core (MainActivity).
 */
interface VoidMobileCallbacks {
    val activeUrl: String
    val activeTitle: String
    val activeIncognito: Boolean
    val canGoBack: Boolean
    val canGoForward: Boolean
    val tabCount: Int
    val tabsSummary: List<Triple<String, Boolean, Boolean>> // (label, isActive, isIncognito)
    fun navigate(raw: String)
    fun focusAddress()
    fun goBack()
    fun goForward()
    fun reload()
    fun shareCurrent()
    fun openTabSwitcher()
    fun openNewTab(incognito: Boolean = false)
    fun selectTabAt(index: Int)
    fun closeTabAt(index: Int)
    fun openMenu()
    fun openAi()
    fun openBookmarks()
    fun openReadingList()
    fun openHistory()
    fun openDownloads()
    fun openAddons()
    fun openSettings()
    fun openProfilePicker()
    fun openPermissions()
    fun openSearchEngines()
    fun openQuickLinkEditor(existing: QuickLink? = null)
    fun toggleIncognito()
    fun refreshHome()
    fun voiceSearch()
}

/**
 * Renders 11 genuinely distinct mobile home screens, top/bottom toolbars, and navigation docks.
 * Lazy by design: ONLY the currently selected profile's views are inflated into memory!
 */
object VoidMobileChrome {
    private fun dp(ctx: Activity, v: Int) = VoidTheme.dp(ctx, v)

    private fun vecBtn(ctx: Activity, iconName: String, color: Int, cd: String, badge: String = "", onClick: () -> Unit): ImageButton =
        ImageButton(ctx).apply {
            setImageDrawable(VoidProfileIcons.icon(iconName, color, dp(ctx, 22), badge))
            contentDescription = cd
            scaleType = ImageView.ScaleType.CENTER_INSIDE
            background = VoidTheme.flatRipple(0x22FFFFFF and ((color and 0x00FFFFFF) or 0x33000000))
            setOnClickListener { onClick() }
        }

    private fun siteTileView(
        ctx: Activity,
        ql: QuickLink,
        sizeDp: Int,
        radiusDp: Int,
        chamfered: Boolean,
        showPinDot: Boolean,
        labelColor: Int,
        onClick: () -> Unit,
        onLongClick: () -> Unit
    ): LinearLayout {
        val (bgCol, glyph) = VoidProfileIcons.siteTileBg(ql.url)
        val col = LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER_HORIZONTAL
            setOnClickListener { onClick() }
            setOnLongClickListener { onLongClick(); true }
        }
        val box = FrameLayout(ctx)
        val iconTile = TextView(ctx).apply {
            text = glyph
            gravity = Gravity.CENTER
            textSize = if (glyph.length > 1) 14f else 19f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            setTextColor(if (bgCol == Color.parseColor("#F5F5F7")) Color.parseColor("#111114") else Color.WHITE)
            background = if (chamfered) VoidProfileIcons.chamferedBox(ctx, bgCol, 0x33FA1E4E, 7)
            else VoidTheme.rounded(ctx, bgCol, radiusDp, 0x1A000000)
        }
        box.addView(iconTile, FrameLayout.LayoutParams(dp(ctx, sizeDp), dp(ctx, sizeDp), Gravity.CENTER))
        if (showPinDot) {
            box.addView(View(ctx).apply {
                background = GradientDrawable().apply { shape = GradientDrawable.OVAL; setColor(Color.parseColor("#8A8A93")) }
            }, FrameLayout.LayoutParams(dp(ctx, 7), dp(ctx, 7), Gravity.TOP or Gravity.START).apply {
                leftMargin = dp(ctx, 2); topMargin = dp(ctx, 2)
            })
        }
        col.addView(box, LinearLayout.LayoutParams(dp(ctx, sizeDp + 6), dp(ctx, sizeDp + 4)))
        col.addView(TextView(ctx).apply {
            text = ql.title
            textSize = 11.5f
            maxLines = 1
            ellipsize = TextUtils.TruncateAt.END
            gravity = Gravity.CENTER
            setTextColor(labelColor)
            setPadding(0, dp(ctx, 5), 0, 0)
        }, LinearLayout.LayoutParams(-1, -2))
        return col
    }

    /**
     * Inflates the active profile's unique Home Screen directly into [container] + sets [scrollBg].
     */
    fun populateHome(
        ctx: Activity,
        spec: MobileProfileSpec,
        pal: VoidPalette,
        store: VoidStore,
        scrollBg: ScrollView,
        container: LinearLayout,
        cb: VoidMobileCallbacks
    ) {
        container.removeAllViews()
        val dark = pal.dark
        val links = store.getQuickLinks()
        val stats = store.getPrivacyStats()
        val recent = if (cb.activeIncognito) emptyList() else store.getHistory().take(4)

        // Set profile-specific atmospheric wallpaper
        if (spec.id == MobileProfileId.BRAVE) {
            val wallIdx = store.wallpaperIndex
            if (scrollBg.tag != "brave_$wallIdx") {
                scrollBg.tag = "brave_$wallIdx"
                runCatching {
                    val bmp = ctx.assets.open("bg$wallIdx.jpg").use {
                        BitmapFactory.decodeStream(it, null, BitmapFactory.Options().apply { inSampleSize = 2 })
                    }
                    if (bmp != null) {
                        scrollBg.background = object : BitmapDrawable(ctx.resources, bmp) {
                            override fun draw(c: Canvas) {
                                val r = maxOf(bounds.width().toFloat() / bmp.width, bounds.height().toFloat() / bmp.height)
                                val w = r * bmp.width; val h = r * bmp.height
                                c.drawBitmap(bmp, null, RectF((bounds.width() - w) / 2f, (bounds.height() - h) / 2f, (bounds.width() + w) / 2f, (bounds.height() + h) / 2f), paint)
                                c.drawColor(0x1E000000)
                            }
                        }
                    }
                }.onFailure { scrollBg.background = VoidProfileIcons.profileBackdrop(spec.id, dark) }
            }
        } else {
            val tag = "${spec.id.id}_$dark"
            if (scrollBg.tag != tag) {
                scrollBg.tag = tag
                scrollBg.background = VoidProfileIcons.profileBackdrop(spec.id, dark)
            }
        }

        fun quickRow(items: List<Pair<String, () -> Unit>>, bgCol: Int, txtCol: Int, radius: Int = 14) {
            val row = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL; setPadding(0, dp(ctx, 10), 0, dp(ctx, 6)) }
            items.forEachIndexed { idx, (lbl, fn) ->
                row.addView(TextView(ctx).apply {
                    text = lbl; textSize = 12f; gravity = Gravity.CENTER; setTextColor(txtCol)
                    background = VoidTheme.ripple(ctx, bgCol, radius, pal.accentSoft)
                    setPadding(dp(ctx, 6), dp(ctx, 10), dp(ctx, 6), dp(ctx, 10))
                    setOnClickListener { fn() }
                }, LinearLayout.LayoutParams(0, -2, 1f).apply { if (idx < items.lastIndex) marginEnd = dp(ctx, 6) })
            }
            container.addView(row)
        }

        fun tileGrid(list: List<QuickLink>, cols: Int, tileSize: Int, rad: Int, chamfer: Boolean, pins: Boolean, labelColor: Int) {
            val grid = GridLayout(ctx).apply { columnCount = cols }
            list.forEach { ql ->
                grid.addView(
                    siteTileView(ctx, ql, tileSize, rad, chamfer, pins, labelColor,
                        onClick = { cb.navigate(ql.url) },
                        onLongClick = { cb.openQuickLinkEditor(ql) }
                    ),
                    GridLayout.LayoutParams().apply {
                        width = 0; columnSpec = GridLayout.spec(GridLayout.UNDEFINED, 1f)
                        setMargins(dp(ctx, 4), dp(ctx, 8), dp(ctx, 4), dp(ctx, 8))
                    }
                )
            }
            container.addView(grid)
        }

        when (spec.id) {
            MobileProfileId.BRAVE -> {
                // 1) Frosted Privacy Hub card (matches uploaded Brave ref #1!)
                val hub = LinearLayout(ctx).apply {
                    orientation = LinearLayout.VERTICAL
                    background = VoidTheme.rounded(ctx, 0xA820242C.toInt(), 18, 0x26FFFFFF)
                    setPadding(dp(ctx, 16), dp(ctx, 14), dp(ctx, 16), dp(ctx, 14))
                    setOnClickListener { cb.openPermissions() }
                }
                val hTop = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL }
                hTop.addView(ImageView(ctx).apply {
                    setImageDrawable(VoidProfileIcons.icon("shield", Color.WHITE, dp(ctx, 18)))
                }, LinearLayout.LayoutParams(dp(ctx, 18), dp(ctx, 18)).apply { marginEnd = dp(ctx, 6) })
                hTop.addView(TextView(ctx).apply {
                    text = "Privacy Hub"; textSize = 14f; typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD); setTextColor(Color.WHITE)
                }, LinearLayout.LayoutParams(0, -2, 1f))
                hTop.addView(TextView(ctx).apply { text = "•••"; setTextColor(0xCCFFFFFF.toInt()); textSize = 14f })
                hub.addView(hTop)
                val statRow = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL; setPadding(0, dp(ctx, 12), 0, 0) }
                listOf(
                    Triple("${stats.totalBlocked}", "Trackers & Ads\nBlocked", Color.parseColor("#FB542B")),
                    Triple(VoidUrls.formatBytesKb(stats.estimatedDataKb), "Est. Data\nSaved", Color.parseColor("#A594F9")),
                    Triple("${stats.estimatedTimeSec}s", "Est. Time\nSaved", Color.WHITE)
                ).forEach { (num, lbl, col) ->
                    val cell = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL }
                    cell.addView(TextView(ctx).apply {
                        text = num; textSize = 24f; gravity = Gravity.CENTER; typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD); setTextColor(col)
                    })
                    cell.addView(TextView(ctx).apply {
                        text = lbl; textSize = 11f; gravity = Gravity.CENTER; setTextColor(0xDDFFFFFF.toInt())
                    })
                    statRow.addView(cell, LinearLayout.LayoutParams(0, -2, 1f))
                }
                hub.addView(statRow)
                container.addView(hub, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(ctx, 8) })

                val shown = if (store.favoritesExpanded) links else links.take(4)
                tileGrid(shown, 4, 52, 14, false, false, Color.WHITE)
                container.addView(TextView(ctx).apply {
                    text = if (store.favoritesExpanded) "Show Less" else "Show More"
                    textSize = 12f; gravity = Gravity.CENTER; setTextColor(Color.WHITE)
                    background = VoidTheme.rounded(ctx, 0x55FFFFFF, 99)
                    setPadding(dp(ctx, 18), dp(ctx, 7), dp(ctx, 18), dp(ctx, 7))
                    setOnClickListener { store.favoritesExpanded = !store.favoritesExpanded; cb.refreshHome() }
                }, LinearLayout.LayoutParams(-2, -2).apply { gravity = Gravity.CENTER_HORIZONTAL; topMargin = dp(ctx, 6) })

                container.addView(View(ctx), LinearLayout.LayoutParams(1, dp(ctx, 160)))
                container.addView(TextView(ctx).apply {
                    text = "VOID Scenic Wallpaper · Profile: Brave"
                    textSize = 11f; setTextColor(Color.WHITE)
                    background = VoidTheme.rounded(ctx, 0x8020242C.toInt(), 8)
                    setPadding(dp(ctx, 10), dp(ctx, 5), dp(ctx, 10), dp(ctx, 5))
                    setOnClickListener { cb.openProfilePicker() }
                }, LinearLayout.LayoutParams(-2, -2))
            }

            MobileProfileId.FIREFOX -> {
                // Matches uploaded Firefox mobile ref #3 & #4!
                val topRow = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.END }
                topRow.addView(vecBtn(ctx, "mask", pal.ink, "Приватный режим") { cb.toggleIncognito() },
                    LinearLayout.LayoutParams(dp(ctx, 42), dp(ctx, 42)))
                container.addView(topRow)

                val brand = LinearLayout(ctx).apply {
                    orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER; setPadding(0, dp(ctx, 20), 0, dp(ctx, 26))
                }
                brand.addView(ImageView(ctx).apply { setImageDrawable(VoidProfileIcons.brandBadge(spec.id, dp(ctx, 42))) },
                    LinearLayout.LayoutParams(dp(ctx, 42), dp(ctx, 42)).apply { marginEnd = dp(ctx, 10) })
                brand.addView(TextView(ctx).apply {
                    text = "Firefox"; textSize = 30f; typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD); setTextColor(pal.ink)
                })
                container.addView(brand)

                val hScroll = HorizontalScrollView(ctx).apply { isHorizontalScrollBarEnabled = false }
                val strip = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL; setPadding(dp(ctx, 4), 0, dp(ctx, 4), 0) }
                links.forEach { ql ->
                    strip.addView(
                        siteTileView(ctx, ql, 54, 99, false, true, pal.ink,
                            onClick = { cb.navigate(ql.url) }, onLongClick = { cb.openQuickLinkEditor(ql) }),
                        LinearLayout.LayoutParams(dp(ctx, 74), -2).apply { marginEnd = dp(ctx, 8) }
                    )
                }
                val addCol = LinearLayout(ctx).apply {
                    orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL
                    setOnClickListener { cb.openQuickLinkEditor(null) }
                }
                addCol.addView(TextView(ctx).apply {
                    text = "+"; textSize = 24f; gravity = Gravity.CENTER; setTextColor(pal.ink)
                    background = VoidTheme.rounded(ctx, pal.surface, 99)
                }, LinearLayout.LayoutParams(dp(ctx, 54), dp(ctx, 54)))
                addCol.addView(TextView(ctx).apply {
                    text = "Add shortcut"; textSize = 11f; setTextColor(pal.ink); gravity = Gravity.CENTER; setPadding(0, dp(ctx, 5), 0, 0)
                })
                strip.addView(addCol, LinearLayout.LayoutParams(dp(ctx, 78), -2))
                hScroll.addView(strip)
                container.addView(hScroll)

                // Shield status pill ("You're protected" / "N trackers blocked")
                val pillTxt = if (stats.totalBlocked > 0) "${stats.totalBlocked} trackers blocked" else "You're protected"
                val shieldPill = LinearLayout(ctx).apply {
                    orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
                    background = VoidTheme.rounded(ctx, pal.surface, 99, pal.border)
                    setPadding(dp(ctx, 18), dp(ctx, 10), dp(ctx, 18), dp(ctx, 10))
                    setOnClickListener { cb.openPermissions() }
                }
                shieldPill.addView(ImageView(ctx).apply {
                    setImageDrawable(VoidProfileIcons.icon("shield", Color.parseColor("#7542E5"), dp(ctx, 18)))
                }, LinearLayout.LayoutParams(dp(ctx, 18), dp(ctx, 18)).apply { marginEnd = dp(ctx, 8) })
                shieldPill.addView(TextView(ctx).apply { text = pillTxt; textSize = 13.5f; setTextColor(pal.ink) })
                container.addView(shieldPill, LinearLayout.LayoutParams(-2, -2).apply {
                    gravity = Gravity.CENTER_HORIZONTAL; topMargin = dp(ctx, 26)
                })
                quickRow(listOf("Профили" to { cb.openProfilePicker() }, "VOID AI" to { cb.openAi() }, "Расширения" to { cb.openAddons() }), pal.surface, pal.ink, 99)
            }

            MobileProfileId.OPERA -> {
                // Matches uploaded Opera mobile ref #2 right!
                container.addView(TextView(ctx).apply {
                    text = "Opera"
                    textSize = 44f
                    typeface = Typeface.create("sans-serif-thin", Typeface.NORMAL)
                    gravity = Gravity.CENTER
                    setTextColor(pal.ink)
                    setPadding(0, dp(ctx, 26), 0, dp(ctx, 18))
                })
                val searchPill = LinearLayout(ctx).apply {
                    orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
                    background = VoidTheme.rounded(ctx, pal.surface, 99, pal.border)
                    setPadding(dp(ctx, 14), dp(ctx, 12), dp(ctx, 14), dp(ctx, 12))
                    setOnClickListener { cb.focusAddress() }
                }
                searchPill.addView(TextView(ctx).apply {
                    text = "G"; textSize = 16f; typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
                    setTextColor(Color.parseColor("#4285F4")); setPadding(0, 0, dp(ctx, 10), 0)
                })
                searchPill.addView(TextView(ctx).apply { text = "Search or enter an address"; textSize = 15f; setTextColor(pal.muted) })
                container.addView(searchPill, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(ctx, 18) })

                tileGrid(links.take(4), 4, 54, 99, false, false, pal.ink)

                // Horizontal quick cards carousel
                val cardsScroll = HorizontalScrollView(ctx).apply { isHorizontalScrollBarEnabled = false }
                val cardsRow = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL; setPadding(0, dp(ctx, 14), 0, dp(ctx, 10)) }
                listOf(
                    Triple("Privacy Shield", "${stats.totalBlocked} blocked", { cb.openPermissions() }),
                    Triple("VOID AI", "Ask or summarize page", { cb.openAi() }),
                    Triple("Profiles (11)", "Switch browser UI", { cb.openProfilePicker() })
                ).forEach { (title, sub, fn) ->
                    val card = LinearLayout(ctx).apply {
                        orientation = LinearLayout.VERTICAL
                        background = VoidTheme.rounded(ctx, pal.surface, 16, pal.border)
                        setPadding(dp(ctx, 14), dp(ctx, 12), dp(ctx, 14), dp(ctx, 12))
                        setOnClickListener { fn() }
                    }
                    card.addView(TextView(ctx).apply { text = title; textSize = 13.5f; typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD); setTextColor(pal.ink) })
                    card.addView(TextView(ctx).apply { text = sub; textSize = 12f; setTextColor(pal.muted); setPadding(0, dp(ctx, 3), 0, 0) })
                    cardsRow.addView(card, LinearLayout.LayoutParams(dp(ctx, 210), dp(ctx, 74)).apply { marginEnd = dp(ctx, 10) })
                }
                cardsScroll.addView(cardsRow)
                container.addView(cardsScroll)

                // Category tabs
                val cats = listOf("For you", "Politics", "Sports", "Tech")
                val catRow = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL; setPadding(0, dp(ctx, 8), 0, dp(ctx, 6)) }
                cats.forEach { cat ->
                    val active = store.operaFeedCategory == cat
                    catRow.addView(TextView(ctx).apply {
                        text = cat; textSize = 13f
                        typeface = if (active) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
                        setTextColor(if (active) pal.ink else pal.muted)
                        setPadding(dp(ctx, 8), dp(ctx, 6), dp(ctx, 12), dp(ctx, 6))
                        setOnClickListener { store.operaFeedCategory = cat; cb.refreshHome() }
                    })
                }
                container.addView(catRow)
                recent.take(3).forEach { h ->
                    container.addView(TextView(ctx).apply {
                        text = "${h.title.ifBlank { VoidUrls.hostOf(h.url) }}\n${VoidUrls.hostOf(h.url)}"
                        textSize = 13f; setTextColor(pal.ink)
                        background = VoidTheme.rounded(ctx, pal.surface, 12, pal.border)
                        setPadding(dp(ctx, 14), dp(ctx, 10), dp(ctx, 14), dp(ctx, 10))
                        setOnClickListener { cb.navigate(h.url) }
                    }, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(ctx, 6) })
                }
            }

            MobileProfileId.OPERA_GX -> {
                // Matches uploaded Opera GX mobile ref #7!
                val logoWrap = LinearLayout(ctx).apply {
                    orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL; setPadding(0, dp(ctx, 18), 0, dp(ctx, 18))
                }
                logoWrap.addView(ImageView(ctx).apply { setImageDrawable(VoidProfileIcons.brandBadge(spec.id, dp(ctx, 56))) },
                    LinearLayout.LayoutParams(dp(ctx, 56), dp(ctx, 56)))
                logoWrap.addView(TextView(ctx).apply {
                    text = "Opera GX"; textSize = 24f; gravity = Gravity.CENTER; typeface = Typeface.create("sans-serif-light", Typeface.NORMAL)
                    letterSpacing = 0.06f; setTextColor(Color.WHITE); setPadding(0, dp(ctx, 6), 0, 0)
                })
                container.addView(logoWrap)

                val addr = LinearLayout(ctx).apply {
                    orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
                    background = VoidProfileIcons.chamferedBox(ctx, Color.parseColor("#1B0F17"), 0x55FA1E4E, 8, Color.parseColor("#FA1E4E"))
                    setPadding(dp(ctx, 14), dp(ctx, 12), dp(ctx, 14), dp(ctx, 12))
                    setOnClickListener { cb.focusAddress() }
                }
                addr.addView(TextView(ctx).apply {
                    text = "G"; textSize = 15f; typeface = Typeface.DEFAULT_BOLD; setTextColor(Color.parseColor("#FA1E4E")); setPadding(0, 0, dp(ctx, 10), 0)
                })
                addr.addView(TextView(ctx).apply { text = "Search or enter address"; textSize = 14.5f; setTextColor(0xFFB59AA6.toInt()) })
                container.addView(addr, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(ctx, 18) })

                container.addView(TextView(ctx).apply {
                    text = "Top Sites"; textSize = 16f; typeface = Typeface.DEFAULT_BOLD; setTextColor(Color.WHITE)
                })
                tileGrid(links.take(7), 4, 52, 4, true, false, Color.WHITE)

                container.addView(TextView(ctx).apply {
                    text = "Release Calendar"; textSize = 16f; typeface = Typeface.DEFAULT_BOLD; setTextColor(Color.WHITE)
                    setPadding(0, dp(ctx, 14), 0, dp(ctx, 8))
                })
                val filterRow = HorizontalScrollView(ctx).apply { isHorizontalScrollBarEnabled = false }
                val pills = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL }
                listOf("ALL", "PC", "CONSOLE", "MOBILE", "WEB").forEach { f ->
                    val on = store.gxReleaseFilter == f
                    pills.addView(TextView(ctx).apply {
                        text = f; textSize = 11f; letterSpacing = 0.06f
                        setTextColor(if (on) Color.parseColor("#FA1E4E") else 0xFFB59AA6.toInt())
                        background = VoidProfileIcons.chamferedBox(ctx, if (on) 0x33FA1E4E else 0x18FFFFFF, if (on) Color.parseColor("#FA1E4E") else 0x44FFFFFF, 5)
                        setPadding(dp(ctx, 10), dp(ctx, 5), dp(ctx, 10), dp(ctx, 5))
                        setOnClickListener { store.gxReleaseFilter = f; cb.refreshHome() }
                    }, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = dp(ctx, 6) })
                }
                filterRow.addView(pills); container.addView(filterRow)
                quickRow(listOf("GX Profiles" to { cb.openProfilePicker() }, "VOID AI" to { cb.openAi() }, "Shields" to { cb.openPermissions() }), 0xFF1A1019.toInt(), Color.WHITE, 4)
            }

            MobileProfileId.SAFARI -> {
                // Matches uploaded Safari Start Page ref #6!
                val favHead = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(0, dp(ctx, 18), 0, dp(ctx, 8)) }
                favHead.addView(TextView(ctx).apply {
                    text = "Favorites"; textSize = 22f; typeface = Typeface.DEFAULT_BOLD; setTextColor(pal.ink)
                }, LinearLayout.LayoutParams(0, -2, 1f))
                favHead.addView(TextView(ctx).apply {
                    text = if (store.favoritesExpanded) "Show Less ⌃" else "Show More ⌄"
                    textSize = 13.5f; setTextColor(Color.parseColor("#007AFF"))
                    setOnClickListener { store.favoritesExpanded = !store.favoritesExpanded; cb.refreshHome() }
                })
                container.addView(favHead)
                tileGrid(if (store.favoritesExpanded) links else links.take(4), 4, 58, 14, false, false, pal.ink)

                // Privacy Report card
                container.addView(TextView(ctx).apply {
                    text = "Privacy Report"; textSize = 20f; typeface = Typeface.DEFAULT_BOLD; setTextColor(pal.ink)
                    setPadding(0, dp(ctx, 18), 0, dp(ctx, 8))
                })
                container.addView(LinearLayout(ctx).apply {
                    orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
                    background = VoidTheme.rounded(ctx, pal.surface, 14, pal.border)
                    setPadding(dp(ctx, 14), dp(ctx, 14), dp(ctx, 14), dp(ctx, 14))
                    setOnClickListener { cb.openPermissions() }
                    addView(ImageView(ctx).apply { setImageDrawable(VoidProfileIcons.icon("shield", Color.parseColor("#007AFF"), dp(ctx, 24))) },
                        LinearLayout.LayoutParams(dp(ctx, 24), dp(ctx, 24)).apply { marginEnd = dp(ctx, 12) })
                    addView(TextView(ctx).apply {
                        text = if (stats.totalBlocked > 0) "Safari prevented ${stats.totalBlocked} trackers from profiling you."
                        else "Enhanced Tracking Protection is active."
                        textSize = 13.5f; setTextColor(pal.ink)
                    }, LinearLayout.LayoutParams(0, -2, 1f))
                })

                container.addView(TextView(ctx).apply {
                    text = "Frequently Visited"; textSize = 20f; typeface = Typeface.DEFAULT_BOLD; setTextColor(pal.ink)
                    setPadding(0, dp(ctx, 20), 0, dp(ctx, 8))
                })
                if (recent.isEmpty()) {
                    container.addView(TextView(ctx).apply {
                        text = "Visited sites will appear here."; textSize = 13.5f; setTextColor(pal.muted)
                    })
                } else {
                    recent.forEach { h ->
                        container.addView(TextView(ctx).apply {
                            text = "${h.title.ifBlank { VoidUrls.hostOf(h.url) }}  ·  ${VoidUrls.hostOf(h.url)}"
                            textSize = 13.5f; setTextColor(pal.ink); maxLines = 1; ellipsize = TextUtils.TruncateAt.END
                            background = VoidTheme.rounded(ctx, pal.surface, 12, pal.border)
                            setPadding(dp(ctx, 14), dp(ctx, 11), dp(ctx, 14), dp(ctx, 11))
                            setOnClickListener { cb.navigate(h.url) }
                        }, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(ctx, 6) })
                    }
                }
                quickRow(listOf("Profiles" to { cb.openProfilePicker() }, "Reading List" to { cb.openReadingList() }, "VOID AI" to { cb.openAi() }), pal.surface, Color.parseColor("#007AFF"), 12)
            }

            MobileProfileId.CHROME -> {
                val brand = LinearLayout(ctx).apply {
                    orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER; setPadding(0, dp(ctx, 32), 0, dp(ctx, 20))
                }
                brand.addView(ImageView(ctx).apply { setImageDrawable(VoidProfileIcons.brandBadge(spec.id, dp(ctx, 38))) },
                    LinearLayout.LayoutParams(dp(ctx, 38), dp(ctx, 38)).apply { marginEnd = dp(ctx, 10) })
                brand.addView(TextView(ctx).apply {
                    text = "Chrome"; textSize = 32f; typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
                    setTextColor(pal.ink)
                })
                container.addView(brand)
                val pill = LinearLayout(ctx).apply {
                    orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
                    background = VoidTheme.rounded(ctx, pal.card, 99)
                    setPadding(dp(ctx, 18), dp(ctx, 14), dp(ctx, 16), dp(ctx, 14))
                    setOnClickListener { cb.focusAddress() }
                }
                pill.addView(TextView(ctx).apply { text = "Search or type URL"; textSize = 16f; setTextColor(pal.muted) }, LinearLayout.LayoutParams(0, -2, 1f))
                pill.addView(ImageView(ctx).apply {
                    setImageDrawable(VoidProfileIcons.icon("mic", pal.ink, dp(ctx, 20)))
                    setOnClickListener { cb.voiceSearch() }
                }, LinearLayout.LayoutParams(dp(ctx, 24), dp(ctx, 24)))
                container.addView(pill, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(ctx, 18) })
                tileGrid(links.take(8), 4, 48, 99, false, false, pal.ink)
                quickRow(listOf("Bookmarks" to { cb.openBookmarks() }, "Reading List" to { cb.openReadingList() }, "Profiles" to { cb.openProfilePicker() }), pal.card, pal.ink, 99)
                container.addView(TextView(ctx).apply {
                    text = "Discover"; textSize = 13f; typeface = Typeface.DEFAULT_BOLD; setTextColor(pal.muted); setPadding(0, dp(ctx, 16), 0, dp(ctx, 6))
                })
                recent.forEach { h ->
                    container.addView(TextView(ctx).apply {
                        text = "${h.title.ifBlank { VoidUrls.hostOf(h.url) }}\n${VoidUrls.hostOf(h.url)}"
                        textSize = 13.5f; setTextColor(pal.ink)
                        background = VoidTheme.rounded(ctx, pal.surface, 16, pal.border)
                        setPadding(dp(ctx, 14), dp(ctx, 12), dp(ctx, 14), dp(ctx, 12))
                        setOnClickListener { cb.navigate(h.url) }
                    }, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(ctx, 8) })
                }
            }

            MobileProfileId.EDGE -> {
                val head = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(0, dp(ctx, 14), 0, dp(ctx, 14)) }
                head.addView(ImageView(ctx).apply { setImageDrawable(VoidProfileIcons.brandBadge(spec.id, dp(ctx, 32))) },
                    LinearLayout.LayoutParams(dp(ctx, 32), dp(ctx, 32)).apply { marginEnd = dp(ctx, 10) })
                head.addView(TextView(ctx).apply { text = "Microsoft Edge · VOID"; textSize = 18f; typeface = Typeface.DEFAULT_BOLD; setTextColor(pal.ink) }, LinearLayout.LayoutParams(0, -2, 1f))
                head.addView(TextView(ctx).apply {
                    text = "AI"; textSize = 12f; typeface = Typeface.DEFAULT_BOLD; setTextColor(Color.WHITE)
                    background = VoidTheme.rounded(ctx, pal.accent, 99); setPadding(dp(ctx, 12), dp(ctx, 6), dp(ctx, 12), dp(ctx, 6))
                    setOnClickListener { cb.openAi() }
                })
                container.addView(head)
                tileGrid(links.take(8), 4, 48, 12, false, false, pal.ink)
                quickRow(listOf("Collections" to { cb.openBookmarks() }, "Downloads" to { cb.openDownloads() }, "InPrivate" to { cb.toggleIncognito() }, "Profiles" to { cb.openProfilePicker() }), pal.surface, pal.ink, 12)
                recent.forEach { h ->
                    container.addView(TextView(ctx).apply {
                        text = "${h.title.ifBlank { VoidUrls.hostOf(h.url) }}  ·  ${VoidUrls.hostOf(h.url)}"
                        textSize = 13f; setTextColor(pal.ink)
                        background = VoidTheme.rounded(ctx, pal.surface, 12, pal.border)
                        setPadding(dp(ctx, 14), dp(ctx, 11), dp(ctx, 14), dp(ctx, 11))
                        setOnClickListener { cb.navigate(h.url) }
                    }, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(ctx, 6) })
                }
            }

            MobileProfileId.VIVALDI -> {
                val folders = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL; setPadding(0, dp(ctx, 8), 0, dp(ctx, 10)) }
                listOf("Speed Dial", "Bookmarks", "Reading List").forEach { f ->
                    val on = store.vivaldiFolder == f
                    folders.addView(TextView(ctx).apply {
                        text = f; textSize = 12.5f
                        typeface = if (on) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
                        setTextColor(if (on) Color.WHITE else pal.ink)
                        background = VoidTheme.rounded(ctx, if (on) pal.accent else pal.surface, 6, pal.border)
                        setPadding(dp(ctx, 12), dp(ctx, 7), dp(ctx, 12), dp(ctx, 7))
                        setOnClickListener { store.vivaldiFolder = f; cb.refreshHome() }
                    }, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = dp(ctx, 6) })
                }
                container.addView(folders)
                when (store.vivaldiFolder) {
                    "Bookmarks" -> {
                        val bms = store.getBookmarks()
                        if (bms.isEmpty()) container.addView(TextView(ctx).apply { text = "Закладки пусты"; setTextColor(pal.muted); setPadding(0, dp(ctx, 20), 0, 0) })
                        bms.take(12).forEach { bm ->
                            container.addView(TextView(ctx).apply {
                                text = "${bm.title}\n${VoidUrls.hostOf(bm.url)}"
                                textSize = 13f; setTextColor(pal.ink)
                                background = VoidTheme.rounded(ctx, pal.surface, 6, pal.border)
                                setPadding(dp(ctx, 12), dp(ctx, 10), dp(ctx, 12), dp(ctx, 10))
                                setOnClickListener { cb.navigate(bm.url) }
                            }, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(ctx, 6) })
                        }
                    }
                    "Reading List" -> {
                        val rl = store.getReadingList()
                        if (rl.isEmpty()) container.addView(TextView(ctx).apply { text = "Список чтения пуст"; setTextColor(pal.muted); setPadding(0, dp(ctx, 20), 0, 0) })
                        rl.take(12).forEach { r ->
                            container.addView(TextView(ctx).apply {
                                text = "${r.title}\n${VoidUrls.hostOf(r.url)}"
                                textSize = 13f; setTextColor(pal.ink)
                                background = VoidTheme.rounded(ctx, pal.surface, 6, pal.border)
                                setPadding(dp(ctx, 12), dp(ctx, 10), dp(ctx, 12), dp(ctx, 10))
                                setOnClickListener { cb.navigate(r.url) }
                            }, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(ctx, 6) })
                        }
                    }
                    else -> tileGrid(links, 3, 62, 6, false, false, pal.ink)
                }
                quickRow(listOf("Profiles" to { cb.openProfilePicker() }, "Extensions" to { cb.openAddons() }, "VOID AI" to { cb.openAi() }), pal.surface, pal.ink, 6)
            }

            MobileProfileId.ARC -> {
                val spRow = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER; setPadding(0, dp(ctx, 18), 0, dp(ctx, 24)) }
                listOf("Personal", "Work", "Media").forEach { sp ->
                    val on = store.arcSpace == sp
                    spRow.addView(TextView(ctx).apply {
                        text = sp; textSize = 12.5f
                        typeface = if (on) Typeface.DEFAULT_BOLD else Typeface.DEFAULT
                        setTextColor(if (on) Color.WHITE else pal.ink)
                        background = VoidTheme.rounded(ctx, if (on) pal.accent else 0x1A000000, 99)
                        setPadding(dp(ctx, 14), dp(ctx, 7), dp(ctx, 14), dp(ctx, 7))
                        setOnClickListener { store.arcSpace = sp; cb.refreshHome() }
                    }, LinearLayout.LayoutParams(-2, -2).apply { setMargins(dp(ctx, 4), 0, dp(ctx, 4), 0) })
                }
                container.addView(spRow)
                container.addView(TextView(ctx).apply {
                    text = store.arcSpace; textSize = 30f; typeface = Typeface.DEFAULT_BOLD; gravity = Gravity.CENTER; setTextColor(pal.ink)
                    setPadding(0, 0, 0, dp(ctx, 18))
                })
                container.addView(LinearLayout(ctx).apply {
                    orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER
                    background = VoidTheme.rounded(ctx, pal.accent, 22)
                    setPadding(dp(ctx, 18), dp(ctx, 14), dp(ctx, 18), dp(ctx, 14))
                    setOnClickListener { cb.openAi() }
                    addView(ImageView(ctx).apply { setImageDrawable(VoidProfileIcons.icon("spark", Color.WHITE, dp(ctx, 18))) },
                        LinearLayout.LayoutParams(dp(ctx, 18), dp(ctx, 18)).apply { marginEnd = dp(ctx, 8) })
                    addView(TextView(ctx).apply { text = "Browse for Me · VOID AI"; textSize = 14.5f; typeface = Typeface.DEFAULT_BOLD; setTextColor(Color.WHITE) })
                }, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(ctx, 16) })
                tileGrid(links.take(6), 3, 52, 18, false, false, pal.ink)
                quickRow(listOf("Profiles" to { cb.openProfilePicker() }, "Tabs" to { cb.openTabSwitcher() }, "Library" to { cb.openBookmarks() }), pal.surface, pal.ink, 18)
            }

            MobileProfileId.ZEN -> {
                container.addView(View(ctx), LinearLayout.LayoutParams(1, dp(ctx, 44)))
                container.addView(ImageView(ctx).apply { setImageDrawable(VoidProfileIcons.brandBadge(spec.id, dp(ctx, 50))) },
                    LinearLayout.LayoutParams(dp(ctx, 50), dp(ctx, 50)).apply { gravity = Gravity.CENTER_HORIZONTAL })
                if (store.showClock) {
                    container.addView(TextClock(ctx).apply {
                        format24Hour = "HH:mm"; format12Hour = "h:mm"; textSize = 52f; gravity = Gravity.CENTER; setTextColor(pal.ink)
                        typeface = Typeface.create("sans-serif-thin", Typeface.NORMAL)
                        setPadding(0, dp(ctx, 10), 0, dp(ctx, 6))
                    })
                }
                container.addView(TextView(ctx).apply {
                    text = if (cb.activeIncognito) "Zen · Private" else "Zen Focus"
                    textSize = 13f; letterSpacing = 0.22f; gravity = Gravity.CENTER; setTextColor(pal.muted)
                    setPadding(0, 0, 0, dp(ctx, 24))
                })
                container.addView(TextView(ctx).apply {
                    text = "Поиск или адрес сайта…"
                    textSize = 15f; setTextColor(pal.muted); gravity = Gravity.CENTER_VERTICAL
                    background = VoidTheme.rounded(ctx, pal.surface, 99, pal.border)
                    setPadding(dp(ctx, 20), dp(ctx, 14), dp(ctx, 20), dp(ctx, 14))
                    setOnClickListener { cb.focusAddress() }
                }, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(ctx, 20) })
                tileGrid(links.take(4), 4, 46, 14, false, false, pal.muted)
                quickRow(listOf("Profiles" to { cb.openProfilePicker() }, "VOID AI" to { cb.openAi() }, "Settings" to { cb.openSettings() }), pal.surface, pal.ink, 99)
            }

            MobileProfileId.VOID -> {
                // Signature VOID monochrome editorial minimalist home screen
                val logoBox = LinearLayout(ctx).apply { orientation = LinearLayout.VERTICAL; gravity = Gravity.CENTER_HORIZONTAL; setPadding(0, dp(ctx, 32), 0, dp(ctx, 16)) }
                logoBox.addView(ImageView(ctx).apply { setImageResource(VoidBranding.logoRes(store.voidLogo)); scaleType = ImageView.ScaleType.FIT_CENTER },
                    LinearLayout.LayoutParams(dp(ctx, 56), dp(ctx, 56)))
                logoBox.addView(TextView(ctx).apply {
                    text = if (cb.activeIncognito) "VOID · STEALTH" else "VOID"
                    textSize = 16f; gravity = Gravity.CENTER; letterSpacing = 0.34f; setTextColor(pal.ink); setPadding(0, dp(ctx, 10), 0, 0)
                })
                if (store.showClock) {
                    logoBox.addView(TextClock(ctx).apply {
                        format24Hour = "HH:mm"; format12Hour = "h:mm"; textSize = 54f; gravity = Gravity.CENTER
                        typeface = Typeface.create("sans-serif-thin", Typeface.NORMAL); setTextColor(pal.ink)
                        setPadding(0, dp(ctx, 6), 0, 0)
                    })
                }
                container.addView(logoBox)

                container.addView(LinearLayout(ctx).apply {
                    orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
                    background = VoidTheme.rounded(ctx, pal.surface, 14, pal.border)
                    setPadding(dp(ctx, 16), dp(ctx, 13), dp(ctx, 14), dp(ctx, 13))
                    setOnClickListener { cb.focusAddress() }
                    addView(ImageView(ctx).apply { setImageDrawable(VoidProfileIcons.icon("search", pal.muted, dp(ctx, 18))) },
                        LinearLayout.LayoutParams(dp(ctx, 18), dp(ctx, 18)).apply { marginEnd = dp(ctx, 10) })
                    addView(TextView(ctx).apply { text = "Поиск (${store.searchEngine}) или адрес"; textSize = 15f; setTextColor(pal.muted) }, LinearLayout.LayoutParams(0, -2, 1f))
                }, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(ctx, 12) })

                quickRow(
                    listOf(
                        "AI" to { cb.openAi() },
                        "Профили (11)" to { cb.openProfilePicker() },
                        "Закладки" to { cb.openBookmarks() },
                        "Загрузки" to { cb.openDownloads() }
                    ),
                    pal.card, pal.ink, 12
                )

                val grid = GridLayout(ctx).apply { columnCount = 2 }
                links.take(6).forEach { ql ->
                    grid.addView(TextView(ctx).apply {
                        text = ql.title; textSize = 14f; setTextColor(pal.ink); maxLines = 1; ellipsize = TextUtils.TruncateAt.END
                        gravity = Gravity.CENTER_VERTICAL
                        background = VoidTheme.ripple(ctx, pal.surface, 12, pal.accentSoft)
                        setPadding(dp(ctx, 16), dp(ctx, 14), dp(ctx, 16), dp(ctx, 14))
                        setOnClickListener { cb.navigate(ql.url) }
                        setOnLongClickListener { cb.openQuickLinkEditor(ql); true }
                    }, GridLayout.LayoutParams().apply {
                        width = 0; columnSpec = GridLayout.spec(GridLayout.UNDEFINED, 1f); setMargins(dp(ctx, 3), dp(ctx, 4), dp(ctx, 3), dp(ctx, 4))
                    })
                }
                container.addView(grid)

                if (recent.isNotEmpty()) {
                    container.addView(TextView(ctx).apply {
                        text = "НЕДАВНИЕ"; textSize = 11f; letterSpacing = 0.14f; setTextColor(pal.muted)
                        setPadding(dp(ctx, 4), dp(ctx, 18), 0, dp(ctx, 6))
                    })
                    recent.forEach { h ->
                        container.addView(TextView(ctx).apply {
                            text = "${h.title.ifBlank { VoidUrls.hostOf(h.url) }}  ·  ${VoidUrls.hostOf(h.url)}"
                            textSize = 13f; setTextColor(pal.ink); maxLines = 1; ellipsize = TextUtils.TruncateAt.END
                            background = VoidTheme.ripple(ctx, pal.surface, 10, pal.accentSoft)
                            setPadding(dp(ctx, 14), dp(ctx, 11), dp(ctx, 14), dp(ctx, 11))
                            setOnClickListener { cb.navigate(h.url) }
                        }, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(ctx, 4) })
                    }
                }
            }
        }
    }

    /** Builds the profile-specific TOP chrome (returns null if the profile has no top bar!). */
    fun buildTopChrome(
        ctx: Activity,
        spec: MobileProfileSpec,
        pal: VoidPalette,
        store: VoidStore,
        cb: VoidMobileCallbacks
    ): View? {
        val urlText = if (cb.activeUrl.isNotBlank()) VoidUrls.hostOf(cb.activeUrl).ifBlank { cb.activeUrl } else "Search or enter address"
        val isHttps = cb.activeUrl.startsWith("https://")
        val showOnHome = cb.activeUrl.isEmpty()

        return when (spec.barLayout) {
            BarLayout.TOP_PILL_BOTTOM_5 -> if (showOnHome) null else addressPillRow(ctx, pal, urlText, isHttps, true, true, cb) // Chrome
            BarLayout.TOP_OMNIBOX_BOTTOM_AI -> addressPillRow(ctx, pal, urlText, isHttps, false, false, cb) // Edge
            BarLayout.SAFARI_CAPSULE_DUAL -> if (!store.safariTabBarBottom) safariCapsule(ctx, pal, urlText, isHttps, cb) else null
            BarLayout.VIVALDI_TOP_TABS_PANEL -> vivaldiTopStripAndBar(ctx, pal, urlText, isHttps, cb)
            BarLayout.GX_CHAMFER_FAB -> if (showOnHome) null else gxTopBar(ctx, pal, urlText, cb)
            else -> null
        }
    }

    /** Builds the profile-specific BOTTOM chrome (dock / floating pill / capsule / FAB). */
    fun buildBottomChrome(
        ctx: Activity,
        spec: MobileProfileSpec,
        pal: VoidPalette,
        store: VoidStore,
        cb: VoidMobileCallbacks
    ): View {
        val urlText = if (cb.activeUrl.isNotBlank()) VoidUrls.hostOf(cb.activeUrl).ifBlank { cb.activeUrl } else "Search or enter address"
        val isHttps = cb.activeUrl.startsWith("https://")
        val tabBadge = cb.tabCount.toString()

        return when (spec.barLayout) {
            BarLayout.TOP_PILL_BOTTOM_5 -> toolbarRow(ctx, pal.surface, pal.border, listOf(
                vecBtn(ctx, "back", if (cb.canGoBack) pal.ink else pal.muted, "Назад") { cb.goBack() },
                vecBtn(ctx, "forward", if (cb.canGoForward) pal.ink else pal.muted, "Вперёд") { cb.goForward() },
                vecBtn(ctx, "search", pal.ink, "Поиск") { cb.focusAddress() },
                vecBtn(ctx, "tabs_box", pal.ink, "Вкладки", tabBadge) { cb.openTabSwitcher() },
                vecBtn(ctx, "menu_dots_h", pal.ink, "Меню") { cb.openMenu() }
            ))

            BarLayout.BOTTOM_PILL_ONLY -> LinearLayout(ctx).apply { // Firefox
                orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
                setBackgroundColor(pal.surface)
                setPadding(dp(ctx, 10), dp(ctx, 8), dp(ctx, 6), dp(ctx, 8))
                val pill = LinearLayout(ctx).apply {
                    orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
                    background = VoidTheme.rounded(ctx, pal.card, 99, pal.border)
                    setPadding(dp(ctx, 12), dp(ctx, 8), dp(ctx, 8), dp(ctx, 8))
                    setOnClickListener { cb.focusAddress() }
                    addView(TextView(ctx).apply {
                        text = "${store.searchEngine.first()} ⌄"; textSize = 13f; typeface = Typeface.DEFAULT_BOLD
                        setTextColor(pal.accent); setPadding(0, 0, dp(ctx, 8), 0)
                        setOnClickListener { cb.openSearchEngines() }
                    })
                    addView(TextView(ctx).apply {
                        text = if (cb.activeUrl.isNotBlank()) urlText else "Search"
                        textSize = 14.5f; maxLines = 1; ellipsize = TextUtils.TruncateAt.END; setTextColor(if (cb.activeUrl.isNotBlank()) pal.ink else pal.muted)
                    }, LinearLayout.LayoutParams(0, -2, 1f))
                    addView(vecBtn(ctx, "mic", pal.ink, "Голосовой поиск") { cb.voiceSearch() }, LinearLayout.LayoutParams(dp(ctx, 32), dp(ctx, 32)))
                }
                addView(pill, LinearLayout.LayoutParams(0, dp(ctx, 44), 1f).apply { marginEnd = dp(ctx, 4) })
                addView(vecBtn(ctx, "tabs_box", pal.ink, "Вкладки", tabBadge) { cb.openTabSwitcher() }, LinearLayout.LayoutParams(dp(ctx, 42), dp(ctx, 42)))
                addView(vecBtn(ctx, "menu_dots_v", pal.ink, "Меню") { cb.openMenu() }, LinearLayout.LayoutParams(dp(ctx, 38), dp(ctx, 42)))
            }

            BarLayout.TOP_OMNIBOX_BOTTOM_AI -> LinearLayout(ctx).apply { // Edge (with center elevated AI!)
                orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
                setBackgroundColor(pal.surface)
                setPadding(dp(ctx, 6), dp(ctx, 6), dp(ctx, 6), dp(ctx, 6))
                addView(vecBtn(ctx, "back", if (cb.canGoBack) pal.ink else pal.muted, "Назад") { cb.goBack() }, LinearLayout.LayoutParams(0, dp(ctx, 46), 1f))
                addView(vecBtn(ctx, "tabs_box", pal.ink, "Вкладки", tabBadge) { cb.openTabSwitcher() }, LinearLayout.LayoutParams(0, dp(ctx, 46), 1f))
                addView(ImageButton(ctx).apply {
                    setImageDrawable(VoidProfileIcons.icon("spark", Color.WHITE, dp(ctx, 22)))
                    contentDescription = "VOID AI"
                    background = VoidTheme.rounded(ctx, pal.accent, 99)
                    setOnClickListener { cb.openAi() }
                }, LinearLayout.LayoutParams(dp(ctx, 50), dp(ctx, 50)).apply { setMargins(dp(ctx, 4), 0, dp(ctx, 4), 0) })
                addView(vecBtn(ctx, "reload", pal.ink, "Обновить") { cb.reload() }, LinearLayout.LayoutParams(0, dp(ctx, 46), 1f))
                addView(vecBtn(ctx, "menu_bars", pal.ink, "Меню") { cb.openMenu() }, LinearLayout.LayoutParams(0, dp(ctx, 46), 1f))
            }

            BarLayout.SAFARI_CAPSULE_DUAL -> LinearLayout(ctx).apply { // Safari bottom capsule + 5-icon toolbar
                orientation = LinearLayout.VERTICAL
                setBackgroundColor(if (pal.dark) 0xEB1C1C1E.toInt() else 0xF0F8F8FA.toInt())
                if (store.safariTabBarBottom) {
                    addView(safariCapsule(ctx, pal, urlText, isHttps, cb), LinearLayout.LayoutParams(-1, -2).apply {
                        setMargins(dp(ctx, 12), dp(ctx, 6), dp(ctx, 12), dp(ctx, 2))
                    })
                }
                addView(toolbarRow(ctx, Color.TRANSPARENT, 0, listOf(
                    vecBtn(ctx, "back", if (cb.canGoBack) Color.parseColor("#007AFF") else pal.muted, "Назад") { cb.goBack() },
                    vecBtn(ctx, "forward", if (cb.canGoForward) Color.parseColor("#007AFF") else pal.muted, "Вперёд") { cb.goForward() },
                    vecBtn(ctx, "share", Color.parseColor("#007AFF"), "Поделиться") { cb.shareCurrent() },
                    vecBtn(ctx, "book", Color.parseColor("#007AFF"), "Закладки") { cb.openBookmarks() },
                    vecBtn(ctx, "tabs_stack", Color.parseColor("#007AFF"), "Вкладки") { cb.openTabSwitcher() }
                )))
            }

            BarLayout.OPERA_BOTTOM_SPEED -> toolbarRow(ctx, pal.surface, pal.border, listOf(
                vecBtn(ctx, "back", if (cb.canGoBack) pal.ink else pal.muted, "Назад") { cb.goBack() },
                vecBtn(ctx, "forward", if (cb.canGoForward) pal.ink else pal.muted, "Вперёд") { cb.goForward() },
                vecBtn(ctx, "search", pal.ink, "Поиск") { cb.focusAddress() },
                vecBtn(ctx, "tabs_stack", pal.ink, "Вкладки") { cb.openTabSwitcher() },
                vecBtn(ctx, "menu_bars", pal.ink, "Меню") { cb.openMenu() }
            ))

            BarLayout.BRAVE_BOTTOM_SHIELDS -> LinearLayout(ctx).apply { // Brave address+shields above 5-icon nav
                orientation = LinearLayout.VERTICAL
                setBackgroundColor(pal.surface)
                val row = LinearLayout(ctx).apply {
                    orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
                    setPadding(dp(ctx, 10), dp(ctx, 6), dp(ctx, 10), dp(ctx, 2))
                }
                row.addView(TextView(ctx).apply {
                    text = if (cb.activeUrl.isNotBlank()) urlText else "Search or enter address"
                    textSize = 14.5f; maxLines = 1; ellipsize = TextUtils.TruncateAt.END; gravity = Gravity.CENTER_VERTICAL
                    setTextColor(if (cb.activeUrl.isNotBlank()) Color.parseColor("#1C1E21") else Color.parseColor("#757A84"))
                    background = VoidTheme.rounded(ctx, Color.WHITE, 99, pal.border)
                    setPadding(dp(ctx, 16), 0, dp(ctx, 16), 0)
                    setOnClickListener { cb.focusAddress() }
                }, LinearLayout.LayoutParams(0, dp(ctx, 42), 1f).apply { marginEnd = dp(ctx, 6) })
                row.addView(vecBtn(ctx, "shield", Color.parseColor("#FB542B"), "Shields") { cb.openPermissions() }, LinearLayout.LayoutParams(dp(ctx, 36), dp(ctx, 36)))
                row.addView(vecBtn(ctx, "triangle", Color.parseColor("#9B51E0"), "Профили") { cb.openProfilePicker() }, LinearLayout.LayoutParams(dp(ctx, 34), dp(ctx, 36)))
                addView(row)
                addView(toolbarRow(ctx, Color.TRANSPARENT, 0, listOf(
                    vecBtn(ctx, "back", if (cb.canGoBack) pal.ink else pal.muted, "Назад") { cb.goBack() },
                    vecBtn(ctx, "share", pal.ink, "Поделиться") { cb.shareCurrent() },
                    vecBtn(ctx, "search", pal.ink, "Поиск") { cb.focusAddress() },
                    vecBtn(ctx, "tabs_box", pal.ink, "Вкладки", tabBadge) { cb.openTabSwitcher() },
                    vecBtn(ctx, "menu_dots_h", pal.ink, "Меню") { cb.openMenu() }
                )))
            }

            BarLayout.VIVALDI_TOP_TABS_PANEL -> toolbarRow(ctx, pal.surface, pal.border, listOf(
                vecBtn(ctx, "panel", pal.accent, "Панель") { cb.openBookmarks() },
                vecBtn(ctx, "back", if (cb.canGoBack) pal.ink else pal.muted, "Назад") { cb.goBack() },
                vecBtn(ctx, "forward", if (cb.canGoForward) pal.ink else pal.muted, "Вперёд") { cb.goForward() },
                vecBtn(ctx, "search", pal.ink, "Поиск") { cb.focusAddress() },
                vecBtn(ctx, "tabs_box", pal.ink, "Вкладки", tabBadge) { cb.openTabSwitcher() }
            ))

            BarLayout.GX_CHAMFER_FAB -> FrameLayout(ctx).apply { // Opera GX centered neon-pink FAB!
                setBackgroundColor(Color.TRANSPARENT)
                setPadding(0, dp(ctx, 4), 0, dp(ctx, 10))
                val fab = ImageButton(ctx).apply {
                    setImageDrawable(VoidProfileIcons.icon("menu_bars", Color.WHITE, dp(ctx, 24)))
                    contentDescription = "GX Fast Action Button"
                    background = VoidTheme.rounded(ctx, Color.parseColor("#FA1E4E"), 99)
                    setOnClickListener { cb.openMenu() }
                }
                addView(fab, FrameLayout.LayoutParams(dp(ctx, 56), dp(ctx, 56), Gravity.CENTER))
            }

            BarLayout.ARC_FLOATING_DOCK -> LinearLayout(ctx).apply { // Arc minimal 3-slot dock
                orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
                setBackgroundColor(Color.TRANSPARENT)
                setPadding(dp(ctx, 18), dp(ctx, 6), dp(ctx, 18), dp(ctx, 12))
                val dock = LinearLayout(ctx).apply {
                    orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
                    background = VoidTheme.rounded(ctx, pal.surfaceGlass, 99, pal.border)
                    setPadding(dp(ctx, 8), dp(ctx, 4), dp(ctx, 8), dp(ctx, 4))
                    addView(vecBtn(ctx, "grid", pal.ink, "Spaces & Tabs") { cb.openTabSwitcher() }, LinearLayout.LayoutParams(dp(ctx, 44), dp(ctx, 40)))
                    addView(TextView(ctx).apply {
                        text = if (cb.activeUrl.isNotBlank()) urlText else "Ask or search…"
                        textSize = 14f; gravity = Gravity.CENTER; maxLines = 1; ellipsize = TextUtils.TruncateAt.END
                        setTextColor(pal.ink)
                        setOnClickListener { cb.focusAddress() }
                    }, LinearLayout.LayoutParams(0, dp(ctx, 40), 1f))
                    addView(vecBtn(ctx, "plus", pal.accent, "New Tab / Menu") { cb.openMenu() }, LinearLayout.LayoutParams(dp(ctx, 44), dp(ctx, 40)))
                }
                addView(dock, LinearLayout.LayoutParams(-1, -2))
            }

            BarLayout.ZEN_FLOATING_PILL -> FrameLayout(ctx).apply { // Zen fixed centered vertical text!
                setBackgroundColor(Color.TRANSPARENT)
                setPadding(dp(ctx, 16), dp(ctx, 6), dp(ctx, 16), dp(ctx, 12))
                val pill = LinearLayout(ctx).apply {
                    orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
                    background = VoidTheme.rounded(ctx, if (pal.dark) 0xE61A1A1F.toInt() else 0xF0FFFFFF.toInt(), 99, pal.border)
                    setPadding(dp(ctx, 14), dp(ctx, 4), dp(ctx, 6), dp(ctx, 4))
                    addView(ImageView(ctx).apply {
                        setImageDrawable(VoidProfileIcons.icon(if (isHttps) "lock" else "search", pal.muted, dp(ctx, 15)))
                    }, LinearLayout.LayoutParams(dp(ctx, 16), dp(ctx, 16)).apply { marginEnd = dp(ctx, 8) })
                    addView(TextView(ctx).apply {
                        text = if (cb.activeUrl.isNotBlank()) urlText else "Zen · Search or URL"
                        textSize = 13.5f; maxLines = 1; ellipsize = TextUtils.TruncateAt.END
                        gravity = Gravity.CENTER_VERTICAL
                        setTextColor(pal.ink)
                        setOnClickListener { cb.focusAddress() }
                    }, LinearLayout.LayoutParams(0, dp(ctx, 38), 1f))
                    addView(vecBtn(ctx, "spark", pal.ink, "VOID AI") { cb.openAi() }, LinearLayout.LayoutParams(dp(ctx, 38), dp(ctx, 38)))
                    addView(vecBtn(ctx, "menu_dots_v", pal.ink, "Меню") { cb.openMenu() }, LinearLayout.LayoutParams(dp(ctx, 36), dp(ctx, 38)))
                }
                addView(pill, FrameLayout.LayoutParams(-1, -2, Gravity.CENTER))
            }

            BarLayout.VOID_UNIFIED_DOCK -> LinearLayout(ctx).apply { // VOID clean monochrome dock
                orientation = LinearLayout.VERTICAL
                setBackgroundColor(pal.surface)
                addView(View(ctx).apply { setBackgroundColor(pal.border) }, LinearLayout.LayoutParams(-1, 1))
                val addrRow = LinearLayout(ctx).apply {
                    orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
                    setPadding(dp(ctx, 10), dp(ctx, 7), dp(ctx, 10), dp(ctx, 3))
                    addView(LinearLayout(ctx).apply {
                        orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
                        background = VoidTheme.rounded(ctx, pal.card, 12, pal.border)
                        setPadding(dp(ctx, 12), 0, dp(ctx, 12), 0)
                        setOnClickListener { cb.focusAddress() }
                        addView(ImageView(ctx).apply {
                            setImageDrawable(VoidProfileIcons.icon(if (isHttps) "lock" else "search", pal.muted, dp(ctx, 16)))
                        }, LinearLayout.LayoutParams(dp(ctx, 16), dp(ctx, 16)).apply { marginEnd = dp(ctx, 8) })
                        addView(TextView(ctx).apply {
                            text = if (cb.activeUrl.isNotBlank()) urlText else "Поиск или адрес"
                            textSize = 14.5f; maxLines = 1; ellipsize = TextUtils.TruncateAt.END
                            gravity = Gravity.CENTER_VERTICAL
                            setTextColor(if (cb.activeUrl.isNotBlank()) pal.ink else pal.muted)
                        }, LinearLayout.LayoutParams(0, -1, 1f))
                    }, LinearLayout.LayoutParams(-1, dp(ctx, 42)))
                }
                addView(addrRow)
                addView(toolbarRow(ctx, Color.TRANSPARENT, 0, listOf(
                    vecBtn(ctx, "back", if (cb.canGoBack) pal.ink else pal.muted, "Назад") { cb.goBack() },
                    vecBtn(ctx, "forward", if (cb.canGoForward) pal.ink else pal.muted, "Вперёд") { cb.goForward() },
                    vecBtn(ctx, "spark", pal.ink, "VOID AI") { cb.openAi() },
                    vecBtn(ctx, "grid", pal.ink, "11 профилей") { cb.openProfilePicker() },
                    vecBtn(ctx, "tabs_box", pal.ink, "Вкладки", tabBadge) { cb.openTabSwitcher() },
                    vecBtn(ctx, "menu_dots_v", pal.ink, "Меню") { cb.openMenu() }
                )))
            }
        }
    }

    private fun toolbarRow(ctx: Activity, bg: Int, topLine: Int, buttons: List<View>): LinearLayout =
        LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(bg)
            if (topLine != 0) addView(View(ctx).apply { setBackgroundColor(topLine) }, LinearLayout.LayoutParams(-1, 1))
            val r = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL; setPadding(dp(ctx, 4), dp(ctx, 2), dp(ctx, 4), dp(ctx, 4)) }
            buttons.forEach { b -> r.addView(b, LinearLayout.LayoutParams(0, dp(ctx, 46), 1f)) }
            addView(r)
        }

    private fun addressPillRow(ctx: Activity, pal: VoidPalette, text: String, isHttps: Boolean, showShare: Boolean, showLock: Boolean, cb: VoidMobileCallbacks): View =
        LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(pal.surface)
            setPadding(dp(ctx, 12), dp(ctx, 8), dp(ctx, 12), dp(ctx, 8))
            val pill = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
                background = VoidTheme.rounded(ctx, pal.card, 99, pal.border)
                setPadding(dp(ctx, 14), 0, dp(ctx, 10), 0)
                setOnClickListener { cb.focusAddress() }
                if (showLock) addView(ImageView(ctx).apply {
                    setImageDrawable(VoidProfileIcons.icon(if (isHttps) "lock" else "search", pal.muted, dp(ctx, 15)))
                }, LinearLayout.LayoutParams(dp(ctx, 16), dp(ctx, 16)).apply { marginEnd = dp(ctx, 8) })
                addView(TextView(ctx).apply {
                    this.text = text; textSize = 14.5f; maxLines = 1; ellipsize = TextUtils.TruncateAt.END
                    gravity = Gravity.CENTER_VERTICAL; setTextColor(pal.ink)
                }, LinearLayout.LayoutParams(0, -1, 1f))
                if (showShare) addView(vecBtn(ctx, "share", pal.muted, "Поделиться") { cb.shareCurrent() }, LinearLayout.LayoutParams(dp(ctx, 34), dp(ctx, 34)))
            }
            addView(pill, LinearLayout.LayoutParams(-1, dp(ctx, 40)))
        }

    private fun safariCapsule(ctx: Activity, pal: VoidPalette, text: String, isHttps: Boolean, cb: VoidMobileCallbacks): View =
        LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            background = VoidTheme.rounded(ctx, pal.surface, 14, pal.border)
            setPadding(dp(ctx, 12), dp(ctx, 2), dp(ctx, 8), dp(ctx, 2))
            addView(TextView(ctx).apply {
                this.text = "AA"; textSize = 13.5f; setTextColor(pal.ink); setPadding(dp(ctx, 4), 0, dp(ctx, 8), 0)
                setOnClickListener { cb.openSettings() }
            })
            val mid = LinearLayout(ctx).apply {
                orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER
                setOnClickListener { cb.focusAddress() }
                if (isHttps) addView(ImageView(ctx).apply {
                    setImageDrawable(VoidProfileIcons.icon("lock", pal.muted, dp(ctx, 13)))
                }, LinearLayout.LayoutParams(dp(ctx, 14), dp(ctx, 14)).apply { marginEnd = dp(ctx, 5) })
                addView(TextView(ctx).apply {
                    this.text = text; textSize = 14.5f; maxLines = 1; ellipsize = TextUtils.TruncateAt.END; setTextColor(pal.ink)
                })
            }
            addView(mid, LinearLayout.LayoutParams(0, dp(ctx, 40), 1f))
            addView(vecBtn(ctx, "reload", pal.ink, "Обновить") { cb.reload() }, LinearLayout.LayoutParams(dp(ctx, 34), dp(ctx, 36)))
        }

    private fun vivaldiTopStripAndBar(ctx: Activity, pal: VoidPalette, text: String, isHttps: Boolean, cb: VoidMobileCallbacks): View =
        LinearLayout(ctx).apply {
            orientation = LinearLayout.VERTICAL; setBackgroundColor(pal.surface)
            val hs = HorizontalScrollView(ctx).apply { isHorizontalScrollBarEnabled = false }
            val strip = LinearLayout(ctx).apply { orientation = LinearLayout.HORIZONTAL; setPadding(dp(ctx, 6), dp(ctx, 6), dp(ctx, 6), dp(ctx, 2)) }
            cb.tabsSummary.forEachIndexed { idx, (lbl, active, incog) ->
                val tabChip = LinearLayout(ctx).apply {
                    orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
                    background = VoidTheme.rounded(ctx, if (active) pal.card else Color.TRANSPARENT, 6, if (active) pal.accent else pal.border)
                    setPadding(dp(ctx, 10), dp(ctx, 5), dp(ctx, 6), dp(ctx, 5))
                    setOnClickListener { cb.selectTabAt(idx) }
                }
                tabChip.addView(TextView(ctx).apply {
                    this.text = (if (incog) "◐ " else "") + lbl; textSize = 12f; maxLines = 1; ellipsize = TextUtils.TruncateAt.END
                    setTextColor(if (active) pal.ink else pal.muted); maxWidth = dp(ctx, 130)
                })
                tabChip.addView(TextView(ctx).apply {
                    this.text = " ×"; textSize = 13f; setTextColor(pal.muted)
                    setOnClickListener { cb.closeTabAt(idx) }
                })
                strip.addView(tabChip, LinearLayout.LayoutParams(-2, dp(ctx, 30)).apply { marginEnd = dp(ctx, 4) })
            }
            strip.addView(TextView(ctx).apply {
                this.text = "+"; textSize = 16f; gravity = Gravity.CENTER; setTextColor(pal.ink)
                background = VoidTheme.rounded(ctx, pal.card, 6)
                setOnClickListener { cb.openNewTab() }
            }, LinearLayout.LayoutParams(dp(ctx, 32), dp(ctx, 30)))
            hs.addView(strip); addView(hs)
            addView(addressPillRow(ctx, pal, text, isHttps, false, true, cb))
        }

    private fun gxTopBar(ctx: Activity, pal: VoidPalette, text: String, cb: VoidMobileCallbacks): View =
        LinearLayout(ctx).apply {
            orientation = LinearLayout.HORIZONTAL; gravity = Gravity.CENTER_VERTICAL
            setBackgroundColor(Color.parseColor("#0D090E"))
            setPadding(dp(ctx, 10), dp(ctx, 8), dp(ctx, 10), dp(ctx, 8))
            addView(TextView(ctx).apply {
                this.text = text; textSize = 14f; maxLines = 1; ellipsize = TextUtils.TruncateAt.END; gravity = Gravity.CENTER_VERTICAL
                setTextColor(Color.WHITE)
                background = VoidProfileIcons.chamferedBox(ctx, Color.parseColor("#1A1019"), 0x55FA1E4E, 7, Color.parseColor("#FA1E4E"))
                setPadding(dp(ctx, 14), 0, dp(ctx, 14), 0)
                setOnClickListener { cb.focusAddress() }
            }, LinearLayout.LayoutParams(0, dp(ctx, 40), 1f).apply { marginEnd = dp(ctx, 8) })
            addView(vecBtn(ctx, "tabs_box", Color.parseColor("#FA1E4E"), "Вкладки", cb.tabCount.toString()) { cb.openTabSwitcher() }, LinearLayout.LayoutParams(dp(ctx, 38), dp(ctx, 38)))
        }
}
