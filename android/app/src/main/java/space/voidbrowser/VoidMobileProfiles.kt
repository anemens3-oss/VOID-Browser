package space.voidbrowser

import android.graphics.Color

enum class BarLayout {
    TOP_PILL_BOTTOM_5,       // Chrome: top rounded address pill + bottom 5-icon nav
    BOTTOM_PILL_ONLY,        // Firefox: bottom floating pill + [N] + ⋮
    TOP_OMNIBOX_BOTTOM_AI,   // Edge: top omnibox + bottom nav with elevated center AI button
    SAFARI_CAPSULE_DUAL,     // Safari: floating bottom capsule (AA|url|↻) + toolbar (or top single)
    OPERA_BOTTOM_SPEED,      // Opera: clean bottom 5-icon nav
    BRAVE_BOTTOM_SHIELDS,    // Brave: bottom white pill + Lion shields + triangle + 5-icon nav
    VIVALDI_TOP_TABS_PANEL,  // Vivaldi: scrollable top tab strip + bottom panel bar
    GX_CHAMFER_FAB,          // Opera GX: chamfered top bar + centered neon FAB
    ARC_FLOATING_DOCK,       // Arc: minimal 3-slot bottom floating dock
    ZEN_FLOATING_PILL,       // Zen: maximized viewport + floating compact pill
    VOID_UNIFIED_DOCK        // VOID: crisp monochrome bottom omnibox + single-row dock
}

enum class TabLayoutStyle {
    CARD_GRID,       // Chrome / Brave / Edge
    VERTICAL_LIST,   // Firefox / Zen
    HORIZONTAL_DECK, // Opera
    SAFARI_GRID,     // Safari
    CHAMFER_GRID,    // Opera GX
    SPACES_STACK,    // Arc
    MONOCHROME_GRID  // VOID
}

data class MobileProfileSpec(
    val id: MobileProfileId,
    val name: String,
    val shortName: String,
    val tagline: String,
    val anatomyBadge: String,
    val barLayout: BarLayout,
    val tabLayout: TabLayoutStyle,
    val privateName: String,
    val accent: Int,
    val accentSoft: Int,
    val bgLight: Int,
    val bgDark: Int,
    val surfaceLight: Int,
    val surfaceDark: Int,
    val cardLight: Int,
    val cardDark: Int,
    val borderLight: Int,
    val borderDark: Int,
    val inkLight: Int,
    val inkDark: Int,
    val mutedLight: Int,
    val mutedDark: Int,
    val cornerDp: Int,
    val chamfered: Boolean = false,
    val preferDark: Boolean = false,
    val forceDark: Boolean = false,
    val preferLight: Boolean = false
)

object VoidMobileProfiles {
    val all: List<MobileProfileSpec> = listOf(
        MobileProfileSpec(
            id = MobileProfileId.CHROME,
            name = "Google Chrome",
            shortName = "Chrome",
            tagline = "Верхняя капсула адреса, нижняя панель 5 кнопок, карточки вкладок и выпадающее меню.",
            anatomyBadge = "Top pill · Dropdown menu",
            barLayout = BarLayout.TOP_PILL_BOTTOM_5,
            tabLayout = TabLayoutStyle.CARD_GRID,
            privateName = "Инкогнито",
            accent = Color.parseColor("#1A73E8"),
            accentSoft = Color.parseColor("#261A73E8"),
            bgLight = Color.parseColor("#FFFFFF"),
            bgDark = Color.parseColor("#202124"),
            surfaceLight = Color.parseColor("#F1F3F4"),
            surfaceDark = Color.parseColor("#292A2D"),
            cardLight = Color.parseColor("#F1F3F4"),
            cardDark = Color.parseColor("#35363A"),
            borderLight = Color.parseColor("#DADCE0"),
            borderDark = Color.parseColor("#3C4043"),
            inkLight = Color.parseColor("#202124"),
            inkDark = Color.parseColor("#E8EAED"),
            mutedLight = Color.parseColor("#5F6368"),
            mutedDark = Color.parseColor("#9AA0A6"),
            cornerDp = 24,
            preferLight = true
        ),
        MobileProfileSpec(
            id = MobileProfileId.FIREFOX,
            name = "Mozilla Firefox",
            shortName = "Firefox",
            tagline = "Волновой лавандовый фон, круглые ярлыки с пинами, щит защиты и нижняя строка поиска.",
            anatomyBadge = "Bottom pill · Wave home",
            barLayout = BarLayout.BOTTOM_PILL_ONLY,
            tabLayout = TabLayoutStyle.VERTICAL_LIST,
            privateName = "Приватный просмотр",
            accent = Color.parseColor("#7542E5"),
            accentSoft = Color.parseColor("#287542E5"),
            bgLight = Color.parseColor("#F4EEFF"),
            bgDark = Color.parseColor("#1C1B22"),
            surfaceLight = Color.parseColor("#FFFFFF"),
            surfaceDark = Color.parseColor("#2B2A33"),
            cardLight = Color.parseColor("#FFFFFF"),
            cardDark = Color.parseColor("#32313B"),
            borderLight = Color.parseColor("#DDD6F3"),
            borderDark = Color.parseColor("#42414D"),
            inkLight = Color.parseColor("#1C1B22"),
            inkDark = Color.parseColor("#FBFBFE"),
            mutedLight = Color.parseColor("#5B5B66"),
            mutedDark = Color.parseColor("#B8B5C8"),
            cornerDp = 26,
            preferLight = true
        ),
        MobileProfileSpec(
            id = MobileProfileId.EDGE,
            name = "Microsoft Edge",
            shortName = "Edge",
            tagline = "Верхняя строка, центральная кнопка AI в нижней панели и меню в виде сетки иконок.",
            anatomyBadge = "Center AI · Grid menu",
            barLayout = BarLayout.TOP_OMNIBOX_BOTTOM_AI,
            tabLayout = TabLayoutStyle.CARD_GRID,
            privateName = "InPrivate",
            accent = Color.parseColor("#0078D4"),
            accentSoft = Color.parseColor("#260078D4"),
            bgLight = Color.parseColor("#F3F6FA"),
            bgDark = Color.parseColor("#1B1F24"),
            surfaceLight = Color.parseColor("#FFFFFF"),
            surfaceDark = Color.parseColor("#242930"),
            cardLight = Color.parseColor("#FFFFFF"),
            cardDark = Color.parseColor("#2D333B"),
            borderLight = Color.parseColor("#D8E0EB"),
            borderDark = Color.parseColor("#3B424D"),
            inkLight = Color.parseColor("#1A1F26"),
            inkDark = Color.parseColor("#F2F5F9"),
            mutedLight = Color.parseColor("#5E6A79"),
            mutedDark = Color.parseColor("#9BA7B8"),
            cornerDp = 16
        ),
        MobileProfileSpec(
            id = MobileProfileId.SAFARI,
            name = "Apple Safari",
            shortName = "Safari",
            tagline = "Нижняя капсула AA · адрес · обновить, сетка Избранного и настройки с переключателем панели.",
            anatomyBadge = "Bottom capsule · iOS settings",
            barLayout = BarLayout.SAFARI_CAPSULE_DUAL,
            tabLayout = TabLayoutStyle.SAFARI_GRID,
            privateName = "Частный доступ",
            accent = Color.parseColor("#007AFF"),
            accentSoft = Color.parseColor("#24007AFF"),
            bgLight = Color.parseColor("#F2F2F7"),
            bgDark = Color.parseColor("#000000"),
            surfaceLight = Color.parseColor("#FFFFFF"),
            surfaceDark = Color.parseColor("#1C1C1E"),
            cardLight = Color.parseColor("#FFFFFF"),
            cardDark = Color.parseColor("#2C2C2E"),
            borderLight = Color.parseColor("#D8D8DF"),
            borderDark = Color.parseColor("#3A3A3C"),
            inkLight = Color.parseColor("#000000"),
            inkDark = Color.parseColor("#FFFFFF"),
            mutedLight = Color.parseColor("#6E6E73"),
            mutedDark = Color.parseColor("#98989D"),
            cornerDp = 14,
            preferLight = true
        ),
        MobileProfileSpec(
            id = MobileProfileId.OPERA,
            name = "Opera",
            shortName = "Opera",
            tagline = "Пастельный фон, тонкий логотип Opera, круглые Speed Dial, карусель карточек и категории.",
            anatomyBadge = "Speed Dial · Feed tabs",
            barLayout = BarLayout.OPERA_BOTTOM_SPEED,
            tabLayout = TabLayoutStyle.HORIZONTAL_DECK,
            privateName = "Приватный режим",
            accent = Color.parseColor("#FF1B2D"),
            accentSoft = Color.parseColor("#22FF1B2D"),
            bgLight = Color.parseColor("#F6F3FA"),
            bgDark = Color.parseColor("#16171E"),
            surfaceLight = Color.parseColor("#FFFFFF"),
            surfaceDark = Color.parseColor("#1F212B"),
            cardLight = Color.parseColor("#FFFFFF"),
            cardDark = Color.parseColor("#272A36"),
            borderLight = Color.parseColor("#E3DEEC"),
            borderDark = Color.parseColor("#35394A"),
            inkLight = Color.parseColor("#1C1E26"),
            inkDark = Color.parseColor("#F5F6FA"),
            mutedLight = Color.parseColor("#666B7A"),
            mutedDark = Color.parseColor("#9CA2B5"),
            cornerDp = 22,
            preferLight = true
        ),
        MobileProfileSpec(
            id = MobileProfileId.BRAVE,
            name = "Brave",
            shortName = "Brave",
            tagline = "Живые обои, карточка Privacy Hub с реальными счётчиками и нижняя строка со щитом.",
            anatomyBadge = "Privacy Hub · Shields bar",
            barLayout = BarLayout.BRAVE_BOTTOM_SHIELDS,
            tabLayout = TabLayoutStyle.CARD_GRID,
            privateName = "Приватная вкладка",
            accent = Color.parseColor("#FB542B"),
            accentSoft = Color.parseColor("#29FB542B"),
            bgLight = Color.parseColor("#FFFFFF"),
            bgDark = Color.parseColor("#17181C"),
            surfaceLight = Color.parseColor("#FFFFFF"),
            surfaceDark = Color.parseColor("#1E1F24"),
            cardLight = Color.parseColor("#F4F5F7"),
            cardDark = Color.parseColor("#2A2C34"),
            borderLight = Color.parseColor("#DFE1E6"),
            borderDark = Color.parseColor("#393B45"),
            inkLight = Color.parseColor("#1C1E21"),
            inkDark = Color.parseColor("#F0F2F5"),
            mutedLight = Color.parseColor("#5E636B"),
            mutedDark = Color.parseColor("#A0A5B1"),
            cornerDp = 16,
            preferLight = true
        ),
        MobileProfileSpec(
            id = MobileProfileId.VIVALDI,
            name = "Vivaldi",
            shortName = "Vivaldi",
            tagline = "Верхняя прокручиваемая лента вкладок, папки Speed Dial и нижняя панель инструментов.",
            anatomyBadge = "Top tab strip · Panel bar",
            barLayout = BarLayout.VIVALDI_TOP_TABS_PANEL,
            tabLayout = TabLayoutStyle.CARD_GRID,
            privateName = "Приватное окно",
            accent = Color.parseColor("#EF3939"),
            accentSoft = Color.parseColor("#26EF3939"),
            bgLight = Color.parseColor("#F4F5F7"),
            bgDark = Color.parseColor("#1E1F24"),
            surfaceLight = Color.parseColor("#FFFFFF"),
            surfaceDark = Color.parseColor("#282A31"),
            cardLight = Color.parseColor("#FFFFFF"),
            cardDark = Color.parseColor("#32343D"),
            borderLight = Color.parseColor("#D6D9DF"),
            borderDark = Color.parseColor("#424552"),
            inkLight = Color.parseColor("#212329"),
            inkDark = Color.parseColor("#F3F4F6"),
            mutedLight = Color.parseColor("#606570"),
            mutedDark = Color.parseColor("#A2A7B5"),
            cornerDp = 8
        ),
        MobileProfileSpec(
            id = MobileProfileId.OPERA_GX,
            name = "Opera GX",
            shortName = "Opera GX",
            tagline = "Угловатая геометрия со скошенными углами, календарь релизов и плавающая кнопка FAB.",
            anatomyBadge = "Chamfer tiles · Pink FAB",
            barLayout = BarLayout.GX_CHAMFER_FAB,
            tabLayout = TabLayoutStyle.CHAMFER_GRID,
            privateName = "GX Stealth",
            accent = Color.parseColor("#FA1E4E"),
            accentSoft = Color.parseColor("#30FA1E4E"),
            bgLight = Color.parseColor("#0D090E"),
            bgDark = Color.parseColor("#09070B"),
            surfaceLight = Color.parseColor("#150D16"),
            surfaceDark = Color.parseColor("#120A12"),
            cardLight = Color.parseColor("#1C121D"),
            cardDark = Color.parseColor("#1A1019"),
            borderLight = Color.parseColor("#4D192B"),
            borderDark = Color.parseColor("#4D192B"),
            inkLight = Color.parseColor("#FFFFFF"),
            inkDark = Color.parseColor("#FFFFFF"),
            mutedLight = Color.parseColor("#B59AA6"),
            mutedDark = Color.parseColor("#B59AA6"),
            cornerDp = 2,
            chamfered = true,
            forceDark = true
        ),
        MobileProfileSpec(
            id = MobileProfileId.ARC,
            name = "Arc",
            shortName = "Arc",
            tagline = "Воздушные пространства (Spaces), минимальный 3-кнопочный док и фокус на Ask VOID AI.",
            anatomyBadge = "Spaces stack · 3-slot dock",
            barLayout = BarLayout.ARC_FLOATING_DOCK,
            tabLayout = TabLayoutStyle.SPACES_STACK,
            privateName = "Incognito",
            accent = Color.parseColor("#C76D7E"),
            accentSoft = Color.parseColor("#2BC76D7E"),
            bgLight = Color.parseColor("#F4ECEA"),
            bgDark = Color.parseColor("#19141C"),
            surfaceLight = Color.parseColor("#FFFFFF"),
            surfaceDark = Color.parseColor("#261F2A"),
            cardLight = Color.parseColor("#FAF4F3"),
            cardDark = Color.parseColor("#312836"),
            borderLight = Color.parseColor("#E1D2CF"),
            borderDark = Color.parseColor("#44384B"),
            inkLight = Color.parseColor("#221C24"),
            inkDark = Color.parseColor("#F7F0F2"),
            mutedLight = Color.parseColor("#6E5F64"),
            mutedDark = Color.parseColor("#B3A2AE"),
            cornerDp = 20
        ),
        MobileProfileSpec(
            id = MobileProfileId.ZEN,
            name = "Zen Browser",
            shortName = "Zen",
            tagline = "Максимум пространства для страниц и компактная плавающая пилюля адреса внизу.",
            anatomyBadge = "Floating pill · Focus mode",
            barLayout = BarLayout.ZEN_FLOATING_PILL,
            tabLayout = TabLayoutStyle.VERTICAL_LIST,
            privateName = "Приватный режим",
            accent = Color.parseColor("#E85D4A"),
            accentSoft = Color.parseColor("#28E85D4A"),
            bgLight = Color.parseColor("#F4F4F6"),
            bgDark = Color.parseColor("#101012"),
            surfaceLight = Color.parseColor("#FFFFFF"),
            surfaceDark = Color.parseColor("#1A1A1E"),
            cardLight = Color.parseColor("#EAEAEF"),
            cardDark = Color.parseColor("#242429"),
            borderLight = Color.parseColor("#D5D5DC"),
            borderDark = Color.parseColor("#34343B"),
            inkLight = Color.parseColor("#141416"),
            inkDark = Color.parseColor("#F5F5F7"),
            mutedLight = Color.parseColor("#63636B"),
            mutedDark = Color.parseColor("#9A9AA3"),
            cornerDp = 18,
            preferDark = true
        ),
        MobileProfileSpec(
            id = MobileProfileId.VOID,
            name = "VOID Original",
            shortName = "VOID",
            tagline = "Фирменный чёрно-белый минимализм VOID: точные отступы, единый док и ноль шума.",
            anatomyBadge = "Monochrome · Unified dock",
            barLayout = BarLayout.VOID_UNIFIED_DOCK,
            tabLayout = TabLayoutStyle.MONOCHROME_GRID,
            privateName = "Stealth Mode",
            accent = Color.parseColor("#F5F5F7"),
            accentSoft = Color.parseColor("#24FFFFFF"),
            bgLight = Color.parseColor("#F7F7F8"),
            bgDark = Color.parseColor("#08080A"),
            surfaceLight = Color.parseColor("#FFFFFF"),
            surfaceDark = Color.parseColor("#111114"),
            cardLight = Color.parseColor("#ECECEF"),
            cardDark = Color.parseColor("#18181C"),
            borderLight = Color.parseColor("#D5D5DA"),
            borderDark = Color.parseColor("#2A2A30"),
            inkLight = Color.parseColor("#0C0C0E"),
            inkDark = Color.parseColor("#F5F5F7"),
            mutedLight = Color.parseColor("#64646C"),
            mutedDark = Color.parseColor("#8E8E93"),
            cornerDp = 14,
            preferDark = true
        )
    )

    fun spec(id: MobileProfileId): MobileProfileSpec = all.firstOrNull { it.id == id } ?: all.last()

    fun isDark(spec: MobileProfileSpec, themeMode: Int, systemDark: Boolean): Boolean = when {
        spec.forceDark -> true
        themeMode == 1 -> true
        themeMode == 2 -> false
        spec.preferDark -> true
        spec.preferLight -> false
        else -> systemDark
    }

    fun paletteFor(spec: MobileProfileSpec, dark: Boolean): VoidPalette {
        val accent = if (spec.id == MobileProfileId.VOID && !dark) Color.parseColor("#111114") else spec.accent
        val accentSoft = if (spec.id == MobileProfileId.VOID && !dark) Color.parseColor("#1A000000") else spec.accentSoft
        val surface = if (dark) spec.surfaceDark else spec.surfaceLight
        val glass = (surface and 0x00FFFFFF) or (if (dark) 0xD9000000.toInt() else 0xE6000000.toInt())
        return VoidPalette(
            dark = dark,
            bg = if (dark) spec.bgDark else spec.bgLight,
            surface = surface,
            surfaceGlass = glass,
            card = if (dark) spec.cardDark else spec.cardLight,
            border = if (dark) spec.borderDark else spec.borderLight,
            ink = if (dark) spec.inkDark else spec.inkLight,
            muted = if (dark) spec.mutedDark else spec.mutedLight,
            accent = accent,
            accentSoft = accentSoft,
            danger = Color.parseColor(if (dark) "#F87171" else "#DC2626")
        )
    }
}
