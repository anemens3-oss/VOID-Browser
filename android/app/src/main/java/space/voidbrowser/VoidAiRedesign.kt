package space.voidbrowser

import android.app.Activity
import android.app.Dialog
import android.graphics.Color
import android.graphics.Typeface
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.widget.*
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import java.util.concurrent.ExecutorService

/**
 * Completely redesigned VOID AI Assistant (minimalist monochrome editorial aesthetic).
 * Zero purple gradients, zero glowing borders, clean message separators,
 * copyable code blocks, real encrypted provider integration, honest error feedback.
 */
object VoidAiRedesign {
    fun show(
        activity: Activity,
        aiEngine: VoidAiEngine,
        store: VoidStore,
        history: MutableList<AiChatMessage>,
        activeUrl: String,
        activeTitle: String,
        initialPrompt: String = "",
        ioPool: ExecutorService,
        onCommand: (cmd: String, arg: String) -> Unit,
        onOpenUrl: (String) -> Unit,
        onOpenSettings: () -> Unit,
        onVoice: ((String) -> Unit) -> Unit,
        onSpeak: (String) -> Unit,
        onCopy: (String, String) -> Unit
    ) {
        if (activity.isFinishing || activity.isDestroyed) return
        val dark = true // Signature monochrome editorial VOID AI sheet
        val bg = Color.parseColor("#0A0A0C")
        val surface = Color.parseColor("#131316")
        val hairline = 0x20FFFFFF
        val ink = Color.parseColor("#F5F5F7")
        val muted = Color.parseColor("#8E8E93")
        fun dp(v: Int) = VoidTheme.dp(activity, v)

        val dlg = Dialog(activity, android.R.style.Theme_Black_NoTitleBar_Fullscreen)
        val root = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(bg)
        }

        // Minimal editorial header
        val preset = aiEngine.activePreset()
        val header = LinearLayout(activity).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(16), dp(12), dp(10), dp(12))
        }
        val titleCol = LinearLayout(activity).apply { orientation = LinearLayout.VERTICAL }
        titleCol.addView(TextView(activity).apply {
            text = "VOID AI"
            textSize = 15f
            letterSpacing = 0.08f
            typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
            setTextColor(ink)
        })
        titleCol.addView(TextView(activity).apply {
            text = "${preset.name}  ·  ${aiEngine.activeModel(preset)}"
            textSize = 11.5f
            setTextColor(muted)
        })
        header.addView(titleCol, LinearLayout.LayoutParams(0, -2, 1f))

        fun hBtn(iconName: String, cd: String, fn: () -> Unit) = ImageButton(activity).apply {
            setImageDrawable(VoidProfileIcons.icon(iconName, ink, dp(20)))
            contentDescription = cd
            background = VoidTheme.flatRipple(0x28FFFFFF)
            scaleType = ImageView.ScaleType.CENTER_INSIDE
            setOnClickListener { fn() }
        }
        header.addView(hBtn("settings", "Настройки AI") { dlg.dismiss(); onOpenSettings() }, LinearLayout.LayoutParams(dp(40), dp(40)))
        header.addView(hBtn("close", "Закрыть") { dlg.dismiss() }, LinearLayout.LayoutParams(dp(40), dp(40)))
        root.addView(header)
        root.addView(View(activity).apply { setBackgroundColor(hairline) }, LinearLayout.LayoutParams(-1, 1))

        // Compact quick page action strip
        val msgList = LinearLayout(activity).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(16), dp(14), dp(16), dp(14))
        }
        val scroll = ScrollView(activity).apply { addView(msgList) }
        var running = false
        lateinit var sendAction: (String, Boolean) -> Unit

        val quickRow = LinearLayout(activity).apply {
            orientation = LinearLayout.HORIZONTAL
            setPadding(dp(16), dp(8), dp(16), dp(8))
        }
        listOf(
            "Пересказать" to "Кратко перескажи основную суть текущей страницы.",
            "Перевести" to "Переведи ключевое содержимое этой страницы на русский язык.",
            "Объяснить" to "Объясни простыми словами, о чём эта страница."
        ).forEachIndexed { idx, (lbl, pmt) ->
            quickRow.addView(TextView(activity).apply {
                text = lbl
                textSize = 12f
                gravity = Gravity.CENTER
                setTextColor(ink)
                background = VoidTheme.ripple(activity, surface, 8, 0x28FFFFFF)
                setPadding(dp(10), dp(7), dp(10), dp(7))
                setOnClickListener { if (!running) sendAction(pmt, activeUrl.isNotBlank()) }
            }, LinearLayout.LayoutParams(0, -2, 1f).apply { if (idx < 2) marginEnd = dp(6) })
        }
        root.addView(quickRow)
        root.addView(View(activity).apply { setBackgroundColor(hairline) }, LinearLayout.LayoutParams(-1, 1))
        root.addView(scroll, LinearLayout.LayoutParams(-1, 0, 1f))

        fun renderMessages() {
            msgList.removeAllViews()
            if (history.isEmpty()) {
                val empty = LinearLayout(activity).apply {
                    orientation = LinearLayout.VERTICAL
                    setPadding(0, dp(36), 0, dp(24))
                }
                empty.addView(TextView(activity).apply {
                    text = "Чем помочь?"
                    textSize = 24f
                    typeface = Typeface.create(Typeface.DEFAULT, Typeface.BOLD)
                    setTextColor(ink)
                })
                empty.addView(TextView(activity).apply {
                    text = "Локальные команды браузера работают без ключа. Для чата и анализа страниц подключите провайдер в настройках."
                    textSize = 13.5f
                    setLineSpacing(4f, 1.25f)
                    setTextColor(muted)
                    setPadding(0, dp(6), 0, dp(18))
                })
                listOf(
                    "Открой YouTube",
                    "Найди видео о Kotlin и Android",
                    "Создай новую вкладку"
                ).forEach { prompt ->
                    empty.addView(TextView(activity).apply {
                        text = prompt
                        textSize = 13f
                        setTextColor(ink)
                        setPadding(dp(14), dp(11), dp(14), dp(11))
                        background = VoidTheme.ripple(activity, surface, 10, 0x28FFFFFF)
                        setOnClickListener { if (!running) sendAction(prompt, false) }
                    }, LinearLayout.LayoutParams(-1, -2).apply { bottomMargin = dp(6) })
                }
                msgList.addView(empty)
                return
            }

            history.forEachIndexed { idx, m ->
                val isUser = m.role == "user"
                val block = LinearLayout(activity).apply {
                    orientation = LinearLayout.VERTICAL
                    setPadding(0, if (idx == 0) 0 else dp(14), 0, dp(14))
                }
                block.addView(TextView(activity).apply {
                    text = if (isUser) "ВЫ" else if (m.isError) "ОШИБКА" else "VOID AI"
                    textSize = 10.5f
                    letterSpacing = 0.14f
                    setTextColor(if (m.isError) Color.parseColor("#F87171") else muted)
                    setPadding(0, 0, 0, dp(4))
                })

                // Split markdown code fences cleanly
                val parts = m.text.split("```")
                parts.forEachIndexed { pi, seg ->
                    if (pi % 2 == 1) {
                        val codeText = seg.substringAfter('\n', seg).trimEnd()
                        val codeCard = LinearLayout(activity).apply {
                            orientation = LinearLayout.VERTICAL
                            background = VoidTheme.rounded(activity, Color.parseColor("#16161B"), 10, hairline)
                            setPadding(dp(12), dp(10), dp(12), dp(10))
                        }
                        codeCard.addView(TextView(activity).apply {
                            text = codeText
                            textSize = 12f
                            typeface = Typeface.MONOSPACE
                            setTextColor(ink)
                            setTextIsSelectable(true)
                        })
                        codeCard.addView(TextView(activity).apply {
                            text = "Копировать код"
                            textSize = 11f
                            setTextColor(muted)
                            setPadding(0, dp(6), 0, 0)
                            setOnClickListener { onCopy(codeText, "Код скопирован") }
                        })
                        block.addView(codeCard, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(6); bottomMargin = dp(6) })
                    } else if (seg.isNotBlank()) {
                        block.addView(TextView(activity).apply {
                            text = seg.trim()
                            textSize = 14.5f
                            setLineSpacing(5f, 1.25f)
                            setTextColor(if (m.isError) Color.parseColor("#FCA5A5") else ink)
                            setTextIsSelectable(true)
                        })
                    }
                }

                if (m.ytResults.isNotEmpty()) {
                    m.ytResults.forEach { yt ->
                        block.addView(TextView(activity).apply {
                            text = "▶  ${yt.title}\n${yt.channel}"
                            textSize = 12.5f
                            setTextColor(ink)
                            setPadding(dp(12), dp(9), dp(12), dp(9))
                            background = VoidTheme.ripple(activity, surface, 10, 0x28FFFFFF)
                            setOnClickListener { dlg.dismiss(); onOpenUrl(yt.url) }
                        }, LinearLayout.LayoutParams(-1, -2).apply { topMargin = dp(6) })
                    }
                }

                if (!isUser && m.text.isNotBlank() && m.text != "Думаю…") {
                    val foot = LinearLayout(activity).apply {
                        orientation = LinearLayout.HORIZONTAL
                        gravity = Gravity.CENTER_VERTICAL
                        setPadding(0, dp(6), 0, 0)
                    }
                    if (m.meta.isNotBlank()) {
                        foot.addView(TextView(activity).apply {
                            text = m.meta; textSize = 11f; setTextColor(muted)
                        }, LinearLayout.LayoutParams(0, -2, 1f))
                    } else {
                        foot.addView(View(activity), LinearLayout.LayoutParams(0, 1, 1f))
                    }
                    foot.addView(TextView(activity).apply {
                        text = "Копировать"; textSize = 11f; setTextColor(muted); setPadding(dp(8), dp(2), dp(8), dp(2))
                        setOnClickListener { onCopy(m.text, "Ответ скопирован") }
                    })
                    foot.addView(TextView(activity).apply {
                        text = "Озвучить"; textSize = 11f; setTextColor(muted); setPadding(dp(8), dp(2), 0, dp(2))
                        setOnClickListener { onSpeak(m.text) }
                    })
                    block.addView(foot)
                }

                msgList.addView(block)
                msgList.addView(View(activity).apply { setBackgroundColor(hairline) }, LinearLayout.LayoutParams(-1, 1))
            }
            scroll.post { scroll.fullScroll(View.FOCUS_DOWN) }
        }

        // Composer
        val composerWrap = LinearLayout(activity).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(12), dp(10), dp(12), dp(12))
            background = VoidTheme.rounded(activity, bg, 0)
        }
        val input = EditText(activity).apply {
            hint = "Спросите или дайте команду…"
            setTextColor(ink)
            setHintTextColor(muted)
            textSize = 14f
            maxLines = 4
            setPadding(dp(14), dp(10), dp(14), dp(10))
            background = VoidTheme.rounded(activity, surface, 14, hairline)
        }
        val micBtn = hBtn("mic", "Голосовой ввод") {
            onVoice { spoken ->
                input.setText(spoken)
                if (!running) sendAction(spoken, activeUrl.isNotBlank())
            }
        }
        val sendBtn = TextView(activity).apply {
            text = "↑"
            textSize = 18f
            typeface = Typeface.DEFAULT_BOLD
            gravity = Gravity.CENTER
            setTextColor(Color.BLACK)
            background = VoidTheme.rounded(activity, ink, 99)
            setOnClickListener {
                val txt = input.text.toString().trim()
                if (txt.isNotEmpty() && !running) {
                    input.setText("")
                    sendAction(txt, activeUrl.isNotBlank())
                }
            }
        }
        composerWrap.addView(input, LinearLayout.LayoutParams(0, -2, 1f).apply { marginEnd = dp(6) })
        composerWrap.addView(micBtn, LinearLayout.LayoutParams(dp(40), dp(40)).apply { marginEnd = dp(4) })
        composerWrap.addView(sendBtn, LinearLayout.LayoutParams(dp(40), dp(40)))
        root.addView(View(activity).apply { setBackgroundColor(hairline) }, LinearLayout.LayoutParams(-1, 1))
        root.addView(composerWrap)

        sendAction = { prompt, withPage ->
            running = true
            history.add(AiChatMessage("user", prompt))
            history.add(AiChatMessage("assistant", "Думаю…"))
            renderMessages()
            val pUrl = activeUrl
            val pTitle = activeTitle
            ioPool.execute {
                val pageText = if (withPage && VoidUrls.isSafeUrl(pUrl)) {
                    VoidReader.fetchHtml(pUrl)?.let { VoidReader.extractPlainText(it).take(5000) }.orEmpty()
                } else ""
                val res = aiEngine.chat(history.dropLast(1), pTitle, pUrl, pageText)
                activity.runOnUiThread {
                    running = false
                    if (history.isNotEmpty() && history.last().text == "Думаю…") history.removeAt(history.lastIndex)
                    if (!res.ok) {
                        history.add(AiChatMessage("assistant", res.error, isError = true))
                    } else {
                        history.add(AiChatMessage("assistant", res.reply, res.model, res.ytResults))
                        if (store.aiAutoSpeak && res.reply.isNotBlank()) onSpeak(res.reply)
                        if (res.command.isNotBlank()) onCommand(res.command, res.commandArg)
                    }
                    if (!activity.isFinishing && !activity.isDestroyed && dlg.isShowing) renderMessages()
                }
            }
        }

        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout() or WindowInsetsCompat.Type.ime())
            v.setPadding(bars.left, bars.top, bars.right, bars.bottom)
            insets
        }
        dlg.setContentView(root)
        runCatching {
            dlg.window?.apply {
                setLayout(ViewGroup.LayoutParams.MATCH_PARENT, ViewGroup.LayoutParams.MATCH_PARENT)
                addFlags(WindowManager.LayoutParams.FLAG_DRAWS_SYSTEM_BAR_BACKGROUNDS)
                WindowCompat.getInsetsController(this, root).apply {
                    isAppearanceLightStatusBars = false
                    isAppearanceLightNavigationBars = false
                }
            }
        }
        renderMessages()
        runCatching { dlg.show() }
        if (initialPrompt.isNotBlank()) sendAction(initialPrompt, activeUrl.isNotBlank())
    }
}
