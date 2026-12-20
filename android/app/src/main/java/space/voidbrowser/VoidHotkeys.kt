package space.voidbrowser

import android.view.KeyEvent

/**
 * Physical & Bluetooth keyboard shortcut manager with conflict detection
 * and safe allowlisted custom user actions.
 */
object VoidHotkeys {
    val defaultBindings: LinkedHashMap<String, String> = linkedMapOf(
        "new_tab" to "Ctrl+T",
        "close_tab" to "Ctrl+W",
        "restore_tab" to "Ctrl+Shift+T",
        "next_tab" to "Ctrl+Tab",
        "prev_tab" to "Ctrl+Shift+Tab",
        "address" to "Ctrl+L",
        "reload" to "Ctrl+R",
        "find" to "Ctrl+F",
        "bookmark" to "Ctrl+D",
        "bookmarks" to "Ctrl+Shift+O",
        "history" to "Ctrl+H",
        "downloads" to "Ctrl+J",
        "private_tab" to "Ctrl+Shift+N",
        "ai" to "Ctrl+Shift+I",
        "toggle_mode" to "Ctrl+Shift+Z",
        "back" to "Alt+DPAD_LEFT",
        "forward" to "Alt+DPAD_RIGHT"
    )

    val labels: Map<String, String> = mapOf(
        "new_tab" to "Новая вкладка",
        "close_tab" to "Закрыть вкладку",
        "restore_tab" to "Восстановить вкладку",
        "next_tab" to "Следующая вкладка",
        "prev_tab" to "Предыдущая вкладка",
        "address" to "Адресная строка",
        "reload" to "Обновить страницу",
        "find" to "Поиск на странице",
        "bookmark" to "Добавить в закладки",
        "bookmarks" to "Закладки",
        "history" to "История",
        "downloads" to "Загрузки",
        "private_tab" to "Вкладка инкогнито",
        "ai" to "VOID AI",
        "toggle_mode" to "Режим Classic ↔ Zen",
        "back" to "Назад",
        "forward" to "Вперёд"
    )

    val safeVoidCommands: List<Pair<String, String>> = listOf(
        "ai" to "Открыть VOID AI",
        "bookmarks" to "Открыть закладки",
        "history" to "Открыть историю",
        "downloads" to "Открыть загрузки",
        "settings" to "Открыть настройки",
        "toggle_mode" to "Переключить Classic ↔ Zen",
        "private_tab" to "Открыть инкогнито",
        "reader" to "Режим чтения",
        "qr" to "QR-код страницы",
        "screenshot" to "Скриншот страницы"
    )

    fun effectiveBindings(store: VoidStore): Map<String, String> {
        val overrides = store.getHotkeyOverrides()
        val out = LinkedHashMap<String, String>()
        defaultBindings.forEach { (id, def) ->
            out[id] = overrides[id] ?: def
        }
        return out
    }

    fun formatEvent(event: KeyEvent): String? {
        val code = event.keyCode
        if (code in setOf(
                KeyEvent.KEYCODE_CTRL_LEFT, KeyEvent.KEYCODE_CTRL_RIGHT,
                KeyEvent.KEYCODE_SHIFT_LEFT, KeyEvent.KEYCODE_SHIFT_RIGHT,
                KeyEvent.KEYCODE_ALT_LEFT, KeyEvent.KEYCODE_ALT_RIGHT,
                KeyEvent.KEYCODE_META_LEFT, KeyEvent.KEYCODE_META_RIGHT
            )
        ) return null
        val keyName = KeyEvent.keyCodeToString(code).removePrefix("KEYCODE_")
        val hasMod = event.isCtrlPressed || event.isAltPressed || event.isMetaPressed
        val isFn = keyName.startsWith("F") && keyName.drop(1).toIntOrNull() in 1..12
        if (!hasMod && !isFn) return null
        val parts = mutableListOf<String>()
        if (event.isCtrlPressed) parts.add("Ctrl")
        if (event.isAltPressed) parts.add("Alt")
        if (event.isShiftPressed) parts.add("Shift")
        if (event.isMetaPressed) parts.add("Meta")
        parts.add(keyName)
        return parts.joinToString("+")
    }

    fun findConflicts(store: VoidStore): Map<String, List<String>> {
        val owners = mutableMapOf<String, MutableList<String>>()
        effectiveBindings(store).forEach { (id, k) ->
            if (k.isNotBlank()) owners.getOrPut(k) { mutableListOf() }.add(labels[id] ?: id)
        }
        store.getCustomActions().forEach { a ->
            if (a.shortcut.isNotBlank()) owners.getOrPut(a.shortcut) { mutableListOf() }.add(a.label)
        }
        return owners.filter { it.value.size > 1 }
    }
}
