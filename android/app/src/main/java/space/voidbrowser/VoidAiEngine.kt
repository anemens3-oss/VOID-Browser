package space.voidbrowser

import android.net.Uri
import org.json.JSONArray
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.net.HttpURLConnection
import java.net.URL

data class AiExecutionResult(
    val ok: Boolean,
    val reply: String,
    val model: String = "",
    val command: String = "",
    val commandArg: String = "",
    val ytResults: List<YouTubeResult> = emptyList(),
    val error: String = ""
)

/**
 * Multi-provider VOID AI Engine for Android (OpenAI-compatible, Anthropic Messages, Google Gemini).
 * Sends Gemini & YouTube keys strictly via HTTP headers — never query strings.
 * Executes browser actions only via a strict allowlist (zero shell/code execution).
 */
class VoidAiEngine(
    private val keyStore: VoidKeyStore,
    private val store: VoidStore
) {
    val catalog: List<AiProviderPreset> = listOf(
        AiProviderPreset("openai", "OpenAI", "openai", "https://api.openai.com/v1", "gpt-4o-mini", true),
        AiProviderPreset("openrouter", "OpenRouter", "openai", "https://openrouter.ai/api/v1", "openrouter/free", true, false, mapOf("X-Title" to "VOID Browser Android")),
        AiProviderPreset("gemini", "Google Gemini", "gemini", "https://generativelanguage.googleapis.com/v1beta", "gemini-2.5-flash", true),
        AiProviderPreset("anthropic", "Anthropic Claude", "anthropic", "https://api.anthropic.com/v1", "claude-haiku-4-5", true, false, mapOf("anthropic-version" to "2023-06-01")),
        AiProviderPreset("groq", "Groq", "openai", "https://api.groq.com/openai/v1", "llama-3.3-70b-versatile", true),
        AiProviderPreset("deepseek", "DeepSeek", "openai", "https://api.deepseek.com/v1", "deepseek-chat", true),
        AiProviderPreset("ollama", "Ollama (Local)", "openai", "http://127.0.0.1:11434/v1", "llama3.2", false, true),
        AiProviderPreset("custom", "Custom OpenAI-compatible", "openai", "", "", false, false)
    )

    val allowedCommands: Set<String> = setOf(
        "open_url", "search_web", "search_youtube", "open_youtube_video",
        "new_tab", "close_tab", "switch_tab_prev", "switch_tab_next",
        "switch_mode_classic", "switch_mode_zen", "reload",
        "translate_page", "summarize_page", "reader_mode"
    )

    fun activePreset(): AiProviderPreset {
        val id = store.aiProviderId
        val base = catalog.find { it.id == id } ?: catalog.first()
        return if (base.id == "custom" || base.isLocal) {
            val customUrl = store.aiCustomBaseUrl.trimEnd('/')
            if (customUrl.isNotEmpty() && VoidUrls.isSafeUrl(customUrl)) base.copy(baseUrl = customUrl) else base
        } else base
    }

    fun activeModel(preset: AiProviderPreset = activePreset()): String =
        store.aiModel.ifBlank { preset.defaultModel }

    fun apiKeyFor(preset: AiProviderPreset = activePreset()): String =
        keyStore.getSecret("ai_${preset.id}")

    fun youtubeApiKey(): String = keyStore.getSecret("yt_api_key")

    private fun readBody(conn: HttpURLConnection): String {
        val stream = if (conn.responseCode in 200..299) conn.inputStream else (conn.errorStream ?: conn.inputStream)
        return BufferedReader(InputStreamReader(stream, Charsets.UTF_8)).use { it.readText() }
    }

    private fun applyAuth(conn: HttpURLConnection, preset: AiProviderPreset, key: String) {
        conn.setRequestProperty("Content-Type", "application/json; charset=utf-8")
        preset.extraHeaders.forEach { (k, v) -> conn.setRequestProperty(k, v) }
        if (key.isNotEmpty()) {
            when (preset.apiFormat) {
                "anthropic" -> conn.setRequestProperty("x-api-key", key)
                "gemini" -> conn.setRequestProperty("x-goog-api-key", key)
                else -> conn.setRequestProperty("Authorization", "Bearer $key")
            }
        }
    }

    fun testConnection(): AiExecutionResult {
        val preset = activePreset()
        val key = apiKeyFor(preset)
        if (preset.baseUrl.isBlank() || !VoidUrls.isSafeUrl(preset.baseUrl)) {
            return AiExecutionResult(false, "", error = "Укажите корректный Base URL провайдера.")
        }
        if (preset.needsKey && key.isBlank()) {
            return AiExecutionResult(false, "", error = "API-ключ для ${preset.name} не задан.")
        }
        return chat(
            messages = listOf(AiChatMessage("user", "Ответь одним словом: OK")),
            pageTitle = "",
            pageUrl = "",
            pageText = ""
        )
    }

    fun fetchModels(): Pair<List<String>, String> {
        val preset = activePreset()
        val key = apiKeyFor(preset)
        if (preset.baseUrl.isBlank() || !VoidUrls.isSafeUrl(preset.baseUrl)) {
            return emptyList<String>() to "Укажите Base URL"
        }
        return try {
            val endpoint = if (preset.id == "ollama") {
                preset.baseUrl.replace(Regex("/v1/?$"), "") + "/api/tags"
            } else {
                preset.baseUrl.trimEnd('/') + "/models"
            }
            val conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 10000
                readTimeout = 12000
            }
            applyAuth(conn, preset, key)
            val code = conn.responseCode
            val body = readBody(conn)
            conn.disconnect()
            if (code !in 200..299) {
                return emptyList<String>() to keyStore.redact("HTTP $code: ${body.take(180)}", listOf(key))
            }
            val json = JSONObject(body)
            val names = mutableListOf<String>()
            val arr = json.optJSONArray("data") ?: json.optJSONArray("models") ?: JSONArray()
            for (i in 0 until arr.length()) {
                val item = arr.optJSONObject(i) ?: continue
                val name = item.optString("id").ifBlank { item.optString("name") }.removePrefix("models/")
                if (name.isNotBlank()) names.add(name)
            }
            names.distinct().sorted() to ""
        } catch (e: Exception) {
            emptyList<String>() to keyStore.redact(e.message ?: "Ошибка сети", listOf(key))
        }
    }

    /**
     * Direct local browser command intent parser — works instantly even WITHOUT an API key!
     */
    fun tryLocalIntent(prompt: String): AiExecutionResult? {
        val q = prompt.trim()
        val low = q.lowercase()
        when {
            Regex("^(открой|open)\\s+(youtube|ютуб)$").matches(low) ->
                return AiExecutionResult(true, "Открываю YouTube.", command = "open_url", commandArg = "https://www.youtube.com")
            Regex("^(открой|open)\\s+(github|гитхаб)$").matches(low) ->
                return AiExecutionResult(true, "Открываю GitHub.", command = "open_url", commandArg = "https://github.com")
            Regex("^(создай|открой)\\s+новую\\s+вкладку|^new\\s+tab$").matches(low) ->
                return AiExecutionResult(true, "Создаю новую вкладку.", command = "new_tab")
            Regex("^закрой\\s+вкладку|^close\\s+tab$").matches(low) ->
                return AiExecutionResult(true, "Закрываю текущую вкладку.", command = "close_tab")
            Regex("переключи.*предыдущ|предыдущая вкладка|prev tab").containsMatchIn(low) ->
                return AiExecutionResult(true, "Переключаюсь на предыдущую вкладку.", command = "switch_tab_prev")
            Regex("переключи.*следующ|следующая вкладка|next tab").containsMatchIn(low) ->
                return AiExecutionResult(true, "Переключаюсь на следующую вкладку.", command = "switch_tab_next")
            Regex("режим\\s+zen|включи\\s+zen").containsMatchIn(low) ->
                return AiExecutionResult(true, "Переключаю в VOID Zen.", command = "switch_mode_zen")
            Regex("режим\\s+classic|включи\\s+classic").containsMatchIn(low) ->
                return AiExecutionResult(true, "Переключаю в VOID Classic.", command = "switch_mode_classic")
            Regex("переведи.*страниц|translate").containsMatchIn(low) ->
                return AiExecutionResult(true, "Перевожу текущую страницу.", command = "translate_page")
            Regex("режим\\s+чтения|reader\\s+mode").containsMatchIn(low) ->
                return AiExecutionResult(true, "Включаю режим чтения.", command = "reader_mode")
            Regex("обнови.*страниц|reload").containsMatchIn(low) ->
                return AiExecutionResult(true, "Обновляю страницу.", command = "reload")
        }
        val ytMatch = Regex("(?:найди|поищи|search).*?(?:видео|video|youtube|ютуб)\\s*(?:о|про|об|по|about|for)?\\s*(.+)", RegexOption.IGNORE_CASE).find(q)
        if (ytMatch != null) {
            val query = ytMatch.groupValues[1].trim()
            if (query.isNotEmpty()) {
                val results = searchYouTube(query)
                return if (results.isNotEmpty()) {
                    AiExecutionResult(
                        true,
                        "Нашёл ${results.size} видео на YouTube по запросу «$query»:",
                        command = "search_youtube",
                        commandArg = query,
                        ytResults = results
                    )
                } else {
                    AiExecutionResult(
                        true,
                        "Открываю поиск YouTube по запросу «$query».",
                        command = "open_url",
                        commandArg = "https://www.youtube.com/results?search_query=" + Uri.encode(query)
                    )
                }
            }
        }
        val openUrlMatch = Regex("^(?:открой|open)\\s+(https?://\\S+|[a-z0-9-]+\\.[a-z]{2,}\\S*)$", RegexOption.IGNORE_CASE).find(q)
        if (openUrlMatch != null) {
            val target = VoidUrls.resolveNavigationInput(openUrlMatch.groupValues[1], store.searchEngine)
            if (target != null) return AiExecutionResult(true, "Открываю $target", command = "open_url", commandArg = target)
        }
        return null
    }

    /**
     * Legitimate YouTube Search: uses YouTube Data API v3 (X-Goog-Api-Key header) when key is set,
     * otherwise falls back to YouTube public search HTML ytInitialData extraction (no API bypasses).
     */
    fun searchYouTube(query: String): List<YouTubeResult> {
        val key = youtubeApiKey()
        if (key.isNotEmpty()) {
            runCatching {
                val u = "https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&maxResults=6&q=" + Uri.encode(query)
                val conn = (URL(u).openConnection() as HttpURLConnection).apply {
                    requestMethod = "GET"
                    connectTimeout = 10000
                    readTimeout = 12000
                    setRequestProperty("X-Goog-Api-Key", key)
                }
                if (conn.responseCode in 200..299) {
                    val json = JSONObject(readBody(conn))
                    conn.disconnect()
                    val items = json.optJSONArray("items") ?: JSONArray()
                    val out = mutableListOf<YouTubeResult>()
                    for (i in 0 until items.length()) {
                        val it = items.optJSONObject(i) ?: continue
                        val vid = it.optJSONObject("id")?.optString("videoId").orEmpty()
                        val sn = it.optJSONObject("snippet") ?: continue
                        if (vid.isNotEmpty()) {
                            out.add(YouTubeResult(sn.optString("title"), sn.optString("channelTitle"), "https://www.youtube.com/watch?v=$vid"))
                        }
                    }
                    if (out.isNotEmpty()) return out
                }
                conn.disconnect()
            }
        }
        // Public YouTube search results page parsing (same data rendered to user browser)
        return runCatching {
            val u = "https://www.youtube.com/results?search_query=" + Uri.encode(query)
            val conn = (URL(u).openConnection() as HttpURLConnection).apply {
                requestMethod = "GET"
                connectTimeout = 10000
                readTimeout = 12000
                setRequestProperty("User-Agent", "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Mobile Safari/537.36")
                setRequestProperty("Accept-Language", "ru-RU,ru;q=0.9,en;q=0.8")
            }
            val html = readBody(conn)
            conn.disconnect()
            val out = mutableListOf<YouTubeResult>()
            val rx = Regex("\"videoRenderer\":\\{\"videoId\":\"([A-Za-z0-9_-]{11})\".*?\"title\":\\{\"runs\":\\[\\{\"text\":\"([^\"]{1,140})\"")
            val seen = mutableSetOf<String>()
            for (m in rx.findAll(html)) {
                val vid = m.groupValues[1]
                if (!seen.add(vid)) continue
                val title = m.groupValues[2].replace("\\u0026", "&").replace("\\\"", "\"")
                out.add(YouTubeResult(title, "YouTube", "https://www.youtube.com/watch?v=$vid"))
                if (out.size >= 6) break
            }
            out
        }.getOrDefault(emptyList())
    }

    fun chat(
        messages: List<AiChatMessage>,
        pageTitle: String,
        pageUrl: String,
        pageText: String
    ): AiExecutionResult {
        val lastUser = messages.lastOrNull { it.role == "user" }?.text.orEmpty()
        tryLocalIntent(lastUser)?.let { return it }

        val preset = activePreset()
        val key = apiKeyFor(preset)
        val model = activeModel(preset)
        if (preset.baseUrl.isBlank() || !VoidUrls.isSafeUrl(preset.baseUrl)) {
            return AiExecutionResult(false, "", error = "Настройте AI-провайдер и Base URL в VOID AI → Настройки.")
        }
        if (preset.needsKey && key.isBlank()) {
            return AiExecutionResult(
                false, "",
                error = "Для ${preset.name} нужен API-ключ (хранится в Android Keystore). Локальные команды («Открой YouTube», «Найди видео…», «Новая вкладка») работают и без ключа."
            )
        }
        val sysPrompt = buildString {
            append("Ты — VOID AI, встроенный ассистент мобильного браузера VOID. Отвечай кратко и по делу на языке пользователя.")
            append("\nЕсли пользователь просит выполнить действие браузера, добавь в конце ОДНУ строку JSON: ")
            append("{\"cmd\":\"<allowed>\",\"arg\":\"<value>\"}. Разрешённые команды: ")
            append(allowedCommands.joinToString(", "))
            append(". Никогда не выдумывай системные/shell команды.")
            if (pageUrl.isNotBlank()) append("\nТекущая страница: $pageTitle ($pageUrl)")
            if (pageText.isNotBlank()) append("\nФрагмент текста страницы:\n${pageText.take(6000)}")
        }
        return try {
            val (endpoint, payload) = when (preset.apiFormat) {
                "anthropic" -> {
                    val arr = JSONArray()
                    messages.takeLast(10).forEach {
                        if (it.role == "user" || it.role == "assistant") {
                            arr.put(JSONObject().put("role", it.role).put("content", it.text))
                        }
                    }
                    (preset.baseUrl.trimEnd('/') + "/messages") to JSONObject()
                        .put("model", model)
                        .put("max_tokens", 1024)
                        .put("system", sysPrompt)
                        .put("messages", arr)
                }
                "gemini" -> {
                    val contents = JSONArray()
                    messages.takeLast(10).forEach {
                        if (it.role == "user" || it.role == "assistant") {
                            contents.put(
                                JSONObject()
                                    .put("role", if (it.role == "assistant") "model" else "user")
                                    .put("parts", JSONArray().put(JSONObject().put("text", it.text)))
                            )
                        }
                    }
                    (preset.baseUrl.trimEnd('/') + "/models/$model:generateContent") to JSONObject()
                        .put("systemInstruction", JSONObject().put("parts", JSONArray().put(JSONObject().put("text", sysPrompt))))
                        .put("contents", contents)
                }
                else -> {
                    val arr = JSONArray().put(JSONObject().put("role", "system").put("content", sysPrompt))
                    messages.takeLast(10).forEach {
                        if (it.role == "user" || it.role == "assistant") {
                            arr.put(JSONObject().put("role", it.role).put("content", it.text))
                        }
                    }
                    (preset.baseUrl.trimEnd('/') + "/chat/completions") to JSONObject()
                        .put("model", model)
                        .put("messages", arr)
                        .put("temperature", 0.4)
                }
            }
            val conn = (URL(endpoint).openConnection() as HttpURLConnection).apply {
                requestMethod = "POST"
                doOutput = true
                connectTimeout = 15000
                readTimeout = 35000
            }
            applyAuth(conn, preset, key)
            conn.outputStream.use { it.write(payload.toString().toByteArray(Charsets.UTF_8)) }
            val code = conn.responseCode
            val raw = readBody(conn)
            conn.disconnect()
            if (code !in 200..299) {
                return AiExecutionResult(false, "", error = keyStore.redact("Ошибка API (HTTP $code): ${raw.take(240)}", listOf(key)))
            }
            val json = JSONObject(raw)
            val replyText = when (preset.apiFormat) {
                "anthropic" -> json.optJSONArray("content")?.optJSONObject(0)?.optString("text").orEmpty()
                "gemini" -> json.optJSONArray("candidates")?.optJSONObject(0)?.optJSONObject("content")?.optJSONArray("parts")?.optJSONObject(0)?.optString("text").orEmpty()
                else -> json.optJSONArray("choices")?.optJSONObject(0)?.optJSONObject("message")?.optString("content").orEmpty()
            }.trim()
            val (cleanReply, cmd, arg) = extractAllowedCommand(replyText)
            AiExecutionResult(true, cleanReply, model = "${preset.name} · $model", command = cmd, commandArg = arg)
        } catch (e: Exception) {
            AiExecutionResult(false, "", error = keyStore.redact(e.message ?: "Ошибка соединения с AI", listOf(key)))
        }
    }

    private fun extractAllowedCommand(text: String): Triple<String, String, String> {
        val m = Regex("\\{\\s*\"cmd\"\\s*:\\s*\"([a-z_]+)\"\\s*(?:,\\s*\"arg\"\\s*:\\s*\"([^\"]*)\")?\\s*\\}").find(text)
            ?: return Triple(text, "", "")
        val cmd = m.groupValues[1]
        val arg = m.groupValues[2]
        val cleaned = text.removeRange(m.range).trim()
        return if (cmd in allowedCommands) Triple(cleaned, cmd, arg) else Triple(text, "", "")
    }
}
