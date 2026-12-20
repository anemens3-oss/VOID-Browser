package space.voidbrowser

import android.app.Activity
import android.app.Dialog
import android.graphics.BitmapFactory
import android.graphics.Color
import android.graphics.ImageDecoder
import android.graphics.Typeface
import android.graphics.drawable.AnimatedImageDrawable
import android.os.Build
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.*
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import java.util.Locale

data class MobileTutorialLesson(
    val gifAsset: String,
    val eyebrow: String,
    val title: String,
    val desc: String,
    val steps: List<String>,
    val chips: List<Pair<String, String>>,
    val caption: String
)

/**
 * Full-screen minimalist black-and-white interactive tutorial for VOID Browser Android.
 * Displays the real recorded 16:9 GIFs from assets/tutorial/ via ImageDecoder (API 28+)
 * with graceful first-frame fallback on API 26–27.
 */
object VoidTutorial {
    private fun lessons(en: Boolean): List<MobileTutorialLesson> = listOf(
        MobileTutorialLesson(
            "tutorial/address-bar.gif",
            if (en) "Navigation" else "Навигация",
            if (en) "Address Bar" else "Адресная строка",
            if (en) "One unified bar to open websites, search the web, and pick your favorite search engine."
            else "Единая строка для открытия сайтов, поиска и выбора любимой поисковой системы.",
            if (en) listOf(
                "Tap the address bar at the bottom (Classic) or floating pill (Zen).",
                "Enter any domain (github.com) or search query.",
                "Pick from Google, DuckDuckGo, Bing, Brave, Startpage or Ecosia in Settings."
            ) else listOf(
                "Нажмите на адресную строку снизу (Classic) или плавающую пилюлю (Zen).",
                "Введите адрес сайта (github.com) или любой запрос.",
                "Выбирайте поисковик (Google, DuckDuckGo, Bing, Brave и др.) в настройках."
            ),
            listOf("Ctrl+L" to (if (en) "Focus bar" else "Фокус строки"), "Ctrl+R" to (if (en) "Reload" else "Обновить")),
            if (en) "One-handed bottom address bar & instant navigation" else "Удобная нижняя адресная строка под одну руку"
        ),
        MobileTutorialLesson(
            "tutorial/tabs.gif",
            if (en) "Multitasking" else "Многозадачность",
            if (en) "Tabs & Groups" else "Вкладки и группы",
            if (en) "Unlimited tabs with live previews, pinning, groups, recently closed restore, and low-RAM hibernation."
            else "Неограниченные вкладки с превью, закреплением, группами, восстановлением закрытых и выгрузкой из памяти.",
            if (en) listOf(
                "Tap the tab counter button to open the visual grid.",
                "Search open tabs, pin essentials, or assign Work / Personal groups.",
                "Restore closed tabs anytime from the top banner."
            ) else listOf(
                "Нажмите на счётчик вкладок, чтобы открыть сетку с миниатюрами.",
                "Ищите по вкладкам, закрепляйте важные и объединяйте их в группы.",
                "Восстанавливайте недавно закрытые вкладки в одно касание."
            ),
            listOf("Ctrl+T" to (if (en) "New tab" else "Новая"), "Ctrl+Shift+T" to (if (en) "Restore" else "Вернуть")),
            if (en) "Inactive tabs hibernate automatically under low memory" else "Фоновые вкладки автоматически выгружаются при нехватке ОЗУ"
        ),
        MobileTutorialLesson(
            "tutorial/image-saving.gif",
            if (en) "Quick Capture" else "Сохранение медиа",
            if (en) "Quick Image Saving" else "Сохранение изображений",
            if (en) "On Android, long-press any image to open the action menu. On Windows VOID, hold Alt + Left Click to open Save As."
            else "На Android зажмите изображение, чтобы открыть меню. В Windows VOID зажмите Alt + ЛКМ, чтобы открыть «Сохранить как».",
            if (en) listOf(
                "Long-press any image on a webpage.",
                "Tap «Save image» to download original quality to Download/VOID.",
                "Or open it in a new tab, copy its URL, or share it.",
                "On Windows desktop: Hover → Hold ALT → Left Click → confirm Save As."
            ) else listOf(
                "Нажмите и удерживайте любое изображение на странице.",
                "Выберите «Сохранить изображение» — файл попадёт в Download/VOID.",
                "Также можно открыть картинку, скопировать ссылку или поделиться.",
                "На Windows: наведите курсор → зажмите ALT → ЛКМ → подтвердите «Сохранить как»."
            ),
            listOf("Long-press" to "Android", "Alt + LMB" to "Windows"),
            if (en) "Uses Android MediaStore (API 29+) without broad storage permissions" else "Работает через MediaStore без лишних разрешений к памяти"
        ),
        MobileTutorialLesson(
            "tutorial/downloads.gif",
            if (en) "Files" else "Файлы",
            if (en) "Downloads Manager" else "Менеджер загрузок",
            if (en) "Track live progress, pause and resume Range-supported transfers, retry errors, open and share files."
            else "Отслеживайте прогресс, ставьте на паузу и докачивайте файлы, повторяйте ошибки, открывайте и делитесь через систему.",
            if (en) listOf(
                "Open Downloads from the home row or main menu.",
                "Monitor byte progress and cancel or pause active transfers.",
                "Open or share completed files safely via FileProvider."
            ) else listOf(
                "Открывайте «Загрузки» с главного экрана или из меню.",
                "Контролируйте прогресс, отменяйте или приостанавливайте скачивание.",
                "Открывайте и пересылайте файлы безопасно через FileProvider."
            ),
            listOf("Ctrl+J" to (if (en) "Downloads" else "Загрузки")),
            if (en) "Saved inside Download/VOID on Android 10+" else "Сохраняются в папку Download/VOID на Android 10+"
        ),
        MobileTutorialLesson(
            "tutorial/bookmarks-history.gif",
            if (en) "Library" else "Библиотека",
            if (en) "Bookmarks & History" else "Закладки и история",
            if (en) "Organize bookmarks in folders, import/export JSON or HTML, and search or clear history by time range."
            else "Храните закладки по папкам, импортируйте/экспортируйте JSON и HTML, ищите и очищайте историю за период.",
            if (en) listOf(
                "Save any site to Bookmarks from the menu or Ctrl+D.",
                "Import or export bookmarks using the Android system file picker.",
                "Filter History or clear the last hour, day, week, or everything."
            ) else listOf(
                "Добавляйте сайты в закладки через меню или Ctrl+D.",
                "Импортируйте и экспортируйте закладки через системный выбор файлов.",
                "Фильтруйте историю или очищайте за час, сутки, 7 дней или полностью."
            ),
            listOf("Ctrl+D" to (if (en) "Bookmark" else "В закладки"), "Ctrl+H" to (if (en) "History" else "История")),
            if (en) "Incognito tabs are never stored in history" else "Вкладки инкогнито никогда не попадают в историю"
        ),
        MobileTutorialLesson(
            "tutorial/void-ai.gif",
            if (en) "Assistant" else "Ассистент",
            if (en) "VOID AI" else "VOID AI",
            if (en) "Connect OpenAI, Gemini, Anthropic, OpenRouter, Groq, DeepSeek, Ollama or any compatible API with Android Keystore security."
            else "Подключайте OpenAI, Gemini, Anthropic, OpenRouter, Groq, DeepSeek, Ollama и любой совместимый API с ключами в Android Keystore.",
            if (en) listOf(
                "Tap AI on the toolbar or Home screen.",
                "Use voice input or type commands like «Open YouTube» or «New tab».",
                "Summarize, translate, or explain pages using your own encrypted key."
            ) else listOf(
                "Нажмите AI на нижней панели или главном экране.",
                "Используйте голос или команды: «Открой YouTube», «Новая вкладка».",
                "Пересказывайте, переводите и разбирайте страницы со своим ключом."
            ),
            listOf("Ctrl+Shift+I" to "VOID AI", "Voice" to (if (en) "Recognizer" else "Голосовой ввод")),
            if (en) "API keys are encrypted via Android Keystore (AES-256-GCM)" else "Ключи шифруются через Android Keystore (AES-256-GCM)"
        ),
        MobileTutorialLesson(
            "tutorial/privacy.gif",
            if (en) "Protection" else "Защита",
            if (en) "Privacy & Security" else "Приватность и безопасность",
            if (en) "Powered by Mozilla GeckoView with Enhanced Tracking Protection, Incognito tabs, popup blocking, and Mozilla Add-ons."
            else "На базе Mozilla GeckoView: защита от трекеров, приватные вкладки, блокировка всплывающих окон и расширения AMO.",
            if (en) listOf(
                "Open isolated Incognito tabs from the tab switcher or menu.",
                "Install uBlock Origin, Dark Reader or Privacy Badger from Mozilla Add-ons.",
                "Clear cookies, cache, or all site data anytime in Privacy."
            ) else listOf(
                "Открывайте изолированные вкладки инкогнито из меню вкладок.",
                "Устанавливайте uBlock Origin, Dark Reader и др. из Mozilla Add-ons.",
                "Очищайте cookies, кэш и данные сайтов в разделе «Приватность»."
            ),
            listOf("Ctrl+Shift+N" to (if (en) "Incognito" else "Инкогнито")),
            if (en) "Zero camera, microphone, location or contacts permissions" else "Не запрашивает доступ к камере, микрофону, геолокации и контактам"
        ),
        MobileTutorialLesson(
            "tutorial/customization.gif",
            if (en) "Personalization" else "Персонализация",
            if (en) "Customization" else "Настройка под себя",
            if (en) "Switch Classic ↔ Zen modes, Dark / Light / System themes, 4 VOID logos with startup animations, wallpapers, and hotkeys."
            else "Переключайте Classic ↔ Zen, темы, 4 логотипа VOID с анимациями запуска, обои и горячие клавиши Bluetooth-клавиатур.",
            if (en) listOf(
                "Toggle VOID Classic and VOID Zen anytime without losing tabs.",
                "Pick one of 4 VOID logos (Activity Alias) & matching startup videos.",
                "Customize Bluetooth/USB keyboard shortcuts in Settings."
            ) else listOf(
                "Переключайте Classic ↔ Zen без потери открытых вкладок.",
                "Выберите один из 4 логотипов VOID и соответствующую анимацию запуска.",
                "Настраивайте сочетания для Bluetooth/USB-клавиатур в настройках."
            ),
            listOf("Ctrl+Shift+Z" to "Classic ↔ Zen"),
            if (en) "Reopen this tutorial anytime from Settings" else "Открыть обучение повторно можно в разделе «Настройки»"
        )
    )

    fun show(activity: Activity, store: VoidStore, onClosed: () -> Unit = {}) {
        if (activity.isFinishing || activity.isDestroyed) return
        val dlg = Dialog(activity, android.R.style.Theme_Black_NoTitleBar_Fullscreen)
        var en = when (store.tutorialLang) {
            "en" -> true
            "ru" -> false
            else -> Locale.getDefault().language != "ru"
        }
        var idx = store.tutorialLastStep.coerceIn(0, 7)

        fun dp(v: Int): Int = VoidTheme.dp(activity, v)

        fun loadGifInto(img: ImageView, assetPath: String) {
            runCatching {
                if (Build.VERSION.SDK_INT >= 28) {
                    val src = ImageDecoder.createSource(activity.assets, assetPath)
                    val drawable = ImageDecoder.decodeDrawable(src)
                    img.setImageDrawable(drawable)
                    if (drawable is AnimatedImageDrawable) drawable.start()
                } else {
                    activity.assets.open(assetPath).use { inp ->
                        img.setImageBitmap(BitmapFactory.decodeStream(inp))
                    }
                }
            }.onFailure {
                img.setImageResource(VoidBranding.logoRes(store.voidLogo))
            }
        }

        val root = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(Color.parseColor("#08080A"))
            setPadding(dp(20), dp(18), dp(20), dp(18))
        }

        fun finish(skipped: Boolean) {
            store.tutorialCompleted = !skipped
            store.tutorialSkipped = skipped
            store.tutorialLastStep = 0
            store.tutorialSeenVersion = store.tutorialVersion
            runCatching { if (dlg.isShowing) dlg.dismiss() }
            if (!activity.isFinishing && !activity.isDestroyed) {
                runCatching { onClosed() }
            }
        }

        fun render() {
            root.removeAllViews()
            val list = lessons(en)
            val l = list[idx]
            val isLast = idx == list.lastIndex
            val tablet = activity.resources.configuration.screenWidthDp >= 600

            // Top bar
            val top = LinearLayout(activity).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
            }
            val brand = LinearLayout(activity).apply {
                orientation = LinearLayout.HORIZONTAL
                gravity = Gravity.CENTER_VERTICAL
            }
            brand.addView(ImageView(activity).apply {
                setImageResource(VoidBranding.logoRes(store.voidLogo))
                scaleType = ImageView.ScaleType.FIT_CENTER
            }, LinearLayout.LayoutParams(dp(24), dp(24)))
            brand.addView(TextView(activity).apply {
                text = "VOID   ${String.format("%02d", idx + 1)} / ${String.format("%02d", list.size)}"
                textSize = 12f
                letterSpacing = 0.16f
                setTextColor(Color.parseColor("#F5F5F7"))
                setPadding(dp(10), 0, 0, 0)
            })
            top.addView(brand, LinearLayout.LayoutParams(0, -2, 1f))

            val langBtn = Button(activity).apply {
                text = if (en) "RU" else "EN"
                isAllCaps = false
                textSize = 11f
                minWidth = 0; minimumWidth = 0; minHeight = 0; minimumHeight = 0
                setTextColor(Color.parseColor("#F5F5F7"))
                setPadding(dp(10), dp(4), dp(10), dp(4))
                background = VoidTheme.rounded(activity, 0x1AFFFFFF, 99, 0x26FFFFFF)
                stateListAnimator = null
                setOnClickListener {
                    en = !en
                    store.tutorialLang = if (en) "en" else "ru"
                    render()
                }
            }
            val skipBtn = Button(activity).apply {
                text = if (en) "Skip" else "Пропустить"
                isAllCaps = false
                textSize = 12f
                minWidth = 0; minimumWidth = 0; minHeight = 0; minimumHeight = 0
                setTextColor(Color.parseColor("#C7C7CC"))
                setPadding(dp(12), dp(5), dp(12), dp(5))
                background = VoidTheme.rounded(activity, Color.TRANSPARENT, 99, 0x29FFFFFF)
                stateListAnimator = null
                setOnClickListener { finish(skipped = true) }
            }
            top.addView(langBtn, LinearLayout.LayoutParams(-2, dp(32)).apply { marginEnd = dp(8) })
            top.addView(skipBtn, LinearLayout.LayoutParams(-2, dp(32)))
            root.addView(top)

            // Body (tablet: horizontal split; phone: vertical stack — instructions first, GIF below)
            val bodyContainer = LinearLayout(activity).apply {
                orientation = if (tablet) LinearLayout.HORIZONTAL else LinearLayout.VERTICAL
                gravity = if (tablet) Gravity.CENTER_VERTICAL else Gravity.TOP
            }

            val leftCol = LinearLayout(activity).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(0, dp(16), if (tablet) dp(24) else 0, dp(12))
            }
            leftCol.addView(TextView(activity).apply {
                text = l.eyebrow.uppercase()
                textSize = 11f; letterSpacing = 0.14f; setTextColor(Color.parseColor("#8E8E93"))
            })
            leftCol.addView(TextView(activity).apply {
                text = l.title; textSize = if (tablet) 30f else 26f; typeface = Typeface.DEFAULT_BOLD
                setTextColor(Color.parseColor("#F5F5F7"))
                setPadding(0, dp(6), 0, dp(6))
            })
            leftCol.addView(TextView(activity).apply {
                text = l.desc; textSize = 14f; setLineSpacing(4f, 1.25f)
                setTextColor(Color.parseColor("#A1A1A6"))
            })

            val stepsCard = LinearLayout(activity).apply {
                orientation = LinearLayout.VERTICAL
                background = VoidTheme.rounded(activity, 0x0DFFFFFF, 16, 0x1AFFFFFF)
                setPadding(dp(14), dp(12), dp(14), dp(12))
            }
            l.steps.forEachIndexed { i, st ->
                val row = LinearLayout(activity).apply {
                    orientation = LinearLayout.HORIZONTAL
                    gravity = Gravity.TOP
                    setPadding(0, if (i == 0) 0 else dp(8), 0, 0)
                }
                row.addView(TextView(activity).apply {
                    text = "${i + 1}"; textSize = 11f; gravity = Gravity.CENTER
                    setTextColor(Color.parseColor("#F5F5F7"))
                    background = VoidTheme.rounded(activity, 0x1FFFFFFF, 99)
                }, LinearLayout.LayoutParams(dp(22), dp(22)).apply { marginEnd = dp(10); topMargin = dp(1) })
                row.addView(TextView(activity).apply {
                    text = st; textSize = 13f; setTextColor(Color.parseColor("#E5E5EA"))
                }, LinearLayout.LayoutParams(0, -2, 1f))
                stepsCard.addView(row)
            }
            leftCol.addView(stepsCard, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(12) })

            val chipsRow = LinearLayout(activity).apply { orientation = LinearLayout.HORIZONTAL; setPadding(0, dp(10), 0, 0) }
            l.chips.forEach { (k, lbl) ->
                chipsRow.addView(TextView(activity).apply {
                    text = "$k  ·  $lbl"; textSize = 11f; setTextColor(Color.parseColor("#D1D1D6"))
                    setPadding(dp(10), dp(5), dp(10), dp(5))
                    background = VoidTheme.rounded(activity, 0x14FFFFFF, 10, 0x1FFFFFFF)
                }, LinearLayout.LayoutParams(-2, -2).apply { marginEnd = dp(8) })
            }
            leftCol.addView(chipsRow)

            // Right / bottom GIF demo
            val rightCol = LinearLayout(activity).apply { orientation = LinearLayout.VERTICAL }
            val gifView = ImageView(activity).apply {
                scaleType = ImageView.ScaleType.FIT_CENTER
                background = VoidTheme.rounded(activity, Color.parseColor("#111114"), 16, 0x24FFFFFF)
                clipToOutline = true
            }
            loadGifInto(gifView, l.gifAsset)
            val stageH = if (tablet) dp(300) else ((activity.resources.displayMetrics.widthPixels - dp(40)) * 9) / 16
            rightCol.addView(gifView, LinearLayout.LayoutParams(-1, stageH))
            rightCol.addView(TextView(activity).apply {
                text = l.caption; textSize = 11.5f; setTextColor(Color.parseColor("#8E8E93"))
                setPadding(dp(4), dp(8), dp(4), 0)
            })

            if (tablet) {
                bodyContainer.addView(leftCol, LinearLayout.LayoutParams(0, -2, 1f))
                bodyContainer.addView(rightCol, LinearLayout.LayoutParams(0, -2, 1.15f))
            } else {
                bodyContainer.addView(leftCol, LinearLayout.LayoutParams(-1, -2))
                bodyContainer.addView(rightCol, LinearLayout.LayoutParams(-1, -2))
            }

            val scroll = ScrollView(activity).apply { addView(bodyContainer) }
            root.addView(scroll, LinearLayout.LayoutParams(-1, 0, 1f))

            // Footer: progress bar + Back / Next (Finish)
            val foot = LinearLayout(activity).apply {
                orientation = LinearLayout.VERTICAL
                setPadding(0, dp(12), 0, 0)
            }
            val prog = ProgressBar(activity, null, android.R.attr.progressBarStyleHorizontal).apply {
                max = list.size; progress = idx + 1
                progressTintList = android.content.res.ColorStateList.valueOf(Color.parseColor("#F5F5F7"))
                progressBackgroundTintList = android.content.res.ColorStateList.valueOf(0x28FFFFFF)
            }
            foot.addView(prog, LinearLayout.LayoutParams(-1, dp(3)).apply { bottomMargin = dp(12) })

            val nav = LinearLayout(activity).apply { orientation = LinearLayout.HORIZONTAL }
            val backBtn = Button(activity).apply {
                text = if (en) "Back" else "Назад"
                isAllCaps = false; isEnabled = idx > 0; alpha = if (idx > 0) 1f else 0.35f
                setTextColor(Color.parseColor("#F5F5F7"))
                background = VoidTheme.rounded(activity, 0x1AFFFFFF, 99, 0x26FFFFFF)
                stateListAnimator = null
                setOnClickListener {
                    if (idx > 0) { idx--; store.tutorialLastStep = idx; render() }
                }
            }
            val nextBtn = Button(activity).apply {
                text = if (isLast) (if (en) "Start using VOID" else "Завершить") else (if (en) "Next" else "Далее")
                isAllCaps = false; typeface = Typeface.DEFAULT_BOLD
                setTextColor(Color.parseColor("#08080A"))
                background = VoidTheme.rounded(activity, Color.parseColor("#F5F5F7"), 99)
                stateListAnimator = null
                setOnClickListener {
                    if (isLast) finish(skipped = false)
                    else { idx++; store.tutorialLastStep = idx; render() }
                }
            }
            nav.addView(backBtn, LinearLayout.LayoutParams(0, dp(44), 1f).apply { marginEnd = dp(8) })
            nav.addView(nextBtn, LinearLayout.LayoutParams(0, dp(44), 1.3f))
            foot.addView(nav)
            root.addView(foot)

            VoidTheme.applyFadeSlideIn(bodyContainer, 12f, 200L)
        }

        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout())
            v.setPadding(dp(20) + bars.left, dp(18) + bars.top, dp(20) + bars.right, dp(18) + bars.bottom)
            insets
        }
        dlg.setContentView(root)
        runCatching {
            dlg.window?.apply {
                setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
                addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS)
                if (Build.VERSION.SDK_INT < 35) {
                    @Suppress("DEPRECATION")
                    statusBarColor = Color.parseColor("#08080A")
                    @Suppress("DEPRECATION")
                    navigationBarColor = Color.parseColor("#08080A")
                }
                WindowCompat.getInsetsController(this, root).apply {
                    isAppearanceLightStatusBars = false
                    isAppearanceLightNavigationBars = false
                }
            }
        }
        dlg.setOnCancelListener { finish(skipped = true) }
        render()
        runCatching {
            if (!activity.isFinishing && !activity.isDestroyed) dlg.show()
        }.onFailure {
            android.util.Log.w("VOID", "Tutorial dialog failed to show", it)
        }
    }
}
