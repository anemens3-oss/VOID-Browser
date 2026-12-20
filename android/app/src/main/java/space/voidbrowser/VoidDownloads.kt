package space.voidbrowser

import android.content.ContentValues
import android.content.Context
import android.content.Intent
import android.net.Uri
import android.os.Build
import android.os.Environment
import android.provider.MediaStore
import androidx.core.content.FileProvider
import java.io.File
import java.io.FileOutputStream
import java.io.InputStream
import java.net.HttpURLConnection
import java.net.URL
import java.util.concurrent.ConcurrentHashMap
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * Real Android Downloads Manager with progress, cancel, pause/resume (HTTP Range),
 * retry, MediaStore export (API 29+), app-private fallback (API 26-28), FileProvider open/share.
 * Zero legacy broad storage permissions requested.
 */
class VoidDownloads(
    private val context: Context,
    private val store: VoidStore,
    private val onChanged: (List<DownloadEntry>) -> Unit
) {
    private val executor = Executors.newFixedThreadPool(3)
    private val items = store.getDownloads().toMutableList()
    private val cancelFlags = ConcurrentHashMap<Long, AtomicBoolean>()
    private val pauseFlags = ConcurrentHashMap<Long, AtomicBoolean>()
    private val downloadDir = File(context.filesDir, "downloads").apply { mkdirs() }

    @Synchronized
    fun snapshot(): List<DownloadEntry> = items.map { it.copy() }

    private fun notifyUi() {
        val snap = snapshot()
        store.saveDownloads(snap)
        onChanged(snap)
    }

    fun uniqueFile(name: String): File {
        val clean = VoidUrls.sanitizeFileName(name)
        val dot = clean.lastIndexOf('.')
        val base = if (dot > 0) clean.substring(0, dot) else clean
        val ext = if (dot > 0) clean.substring(dot) else ""
        var candidate = File(downloadDir, clean)
        var i = 1
        while (candidate.exists()) {
            candidate = File(downloadDir, "$base ($i)$ext")
            i++
        }
        return candidate
    }

    fun saveFromStream(
        name: String,
        url: String,
        mimeType: String,
        stream: InputStream,
        totalBytes: Long = -1L,
        onDone: (DownloadEntry) -> Unit = {}
    ): DownloadEntry {
        val target = uniqueFile(name)
        val entry = DownloadEntry(
            id = System.currentTimeMillis() + (Math.random() * 1000).toLong(),
            name = target.name,
            url = if (VoidUrls.isSafeUrl(url)) url else "",
            mimeType = mimeType.ifBlank { "application/octet-stream" },
            localPath = target.absolutePath,
            totalBytes = totalBytes,
            status = DownloadStatus.RUNNING
        )
        val cancelFlag = AtomicBoolean(false)
        cancelFlags[entry.id] = cancelFlag
        synchronized(items) { items.add(0, entry) }
        notifyUi()

        executor.execute {
            try {
                stream.use { input ->
                    FileOutputStream(target).use { out ->
                        val buf = ByteArray(16384)
                        var lastEmit = 0L
                        while (true) {
                            if (cancelFlag.get()) {
                                entry.status = DownloadStatus.CANCELLED
                                target.delete()
                                break
                            }
                            val n = input.read(buf)
                            if (n <= 0) break
                            out.write(buf, 0, n)
                            entry.bytesDownloaded += n
                            val now = System.currentTimeMillis()
                            if (now - lastEmit > 250) {
                                lastEmit = now
                                notifyUi()
                            }
                        }
                    }
                }
                if (entry.status != DownloadStatus.CANCELLED) {
                    entry.status = DownloadStatus.COMPLETED
                    entry.contentUri = exportToPublicDownloads(target, entry.name, entry.mimeType)
                }
            } catch (e: Exception) {
                entry.status = DownloadStatus.FAILED
                entry.error = e.message ?: "Ошибка записи файла"
            } finally {
                cancelFlags.remove(entry.id)
                notifyUi()
                onDone(entry.copy())
            }
        }
        return entry
    }

    fun startUrlDownload(url: String, suggestedName: String = "", resumeEntry: DownloadEntry? = null): DownloadEntry? {
        if (!VoidUrls.isSafeUrl(url)) return null
        val target = if (resumeEntry != null && resumeEntry.localPath.isNotBlank()) {
            File(resumeEntry.localPath)
        } else {
            uniqueFile(suggestedName.ifBlank { VoidUrls.sanitizeFileName(url) })
        }
        val entry = resumeEntry?.apply {
            status = DownloadStatus.RUNNING
            error = ""
        } ?: DownloadEntry(
            id = System.currentTimeMillis() + (Math.random() * 1000).toLong(),
            name = target.name,
            url = url,
            localPath = target.absolutePath,
            status = DownloadStatus.RUNNING
        ).also {
            synchronized(items) { items.add(0, it) }
        }
        val cancelFlag = AtomicBoolean(false)
        val pauseFlag = AtomicBoolean(false)
        cancelFlags[entry.id] = cancelFlag
        pauseFlags[entry.id] = pauseFlag
        notifyUi()

        executor.execute {
            var conn: HttpURLConnection? = null
            try {
                val existingLen = if (target.exists() && resumeEntry != null && entry.supportsRange) target.length() else 0L
                conn = (URL(url).openConnection() as HttpURLConnection).apply {
                    connectTimeout = 15000
                    readTimeout = 30000
                    instanceFollowRedirects = true
                    if (existingLen > 0L) setRequestProperty("Range", "bytes=$existingLen-")
                }
                val code = conn.responseCode
                if (code !in 200..299 && code != 206) {
                    entry.status = DownloadStatus.FAILED
                    entry.error = "Сервер вернул HTTP $code"
                    return@execute
                }
                val appending = code == 206 && existingLen > 0L
                entry.supportsRange = conn.getHeaderField("Accept-Ranges")?.contains("bytes", true) == true || code == 206
                val contentLen = conn.contentLengthLong
                if (contentLen > 0) entry.totalBytes = if (appending) existingLen + contentLen else contentLen
                if (!appending) entry.bytesDownloaded = 0L else entry.bytesDownloaded = existingLen

                conn.inputStream.use { input ->
                    FileOutputStream(target, appending).use { out ->
                        val buf = ByteArray(16384)
                        var lastEmit = 0L
                        while (true) {
                            if (cancelFlag.get()) {
                                entry.status = DownloadStatus.CANCELLED
                                target.delete()
                                break
                            }
                            if (pauseFlag.get()) {
                                entry.status = DownloadStatus.PAUSED
                                break
                            }
                            val n = input.read(buf)
                            if (n <= 0) break
                            out.write(buf, 0, n)
                            entry.bytesDownloaded += n
                            val now = System.currentTimeMillis()
                            if (now - lastEmit > 250) {
                                lastEmit = now
                                notifyUi()
                            }
                        }
                    }
                }
                if (entry.status == DownloadStatus.RUNNING) {
                    entry.status = DownloadStatus.COMPLETED
                    entry.contentUri = exportToPublicDownloads(target, entry.name, entry.mimeType)
                }
            } catch (e: Exception) {
                if (cancelFlag.get()) entry.status = DownloadStatus.CANCELLED
                else if (pauseFlag.get()) entry.status = DownloadStatus.PAUSED
                else {
                    entry.status = DownloadStatus.FAILED
                    entry.error = e.message ?: "Ошибка сети"
                }
            } finally {
                conn?.disconnect()
                cancelFlags.remove(entry.id)
                pauseFlags.remove(entry.id)
                notifyUi()
            }
        }
        return entry
    }

    fun pause(id: Long) { pauseFlags[id]?.set(true) }
    fun cancel(id: Long) { cancelFlags[id]?.set(true) }

    fun resumeOrRetry(id: Long) {
        val entry = synchronized(items) { items.find { it.id == id } } ?: return
        if (entry.url.isBlank() || !VoidUrls.isSafeUrl(entry.url)) return
        startUrlDownload(entry.url, entry.name, entry)
    }

    fun remove(id: Long) {
        cancel(id)
        val removed = synchronized(items) {
            val e = items.find { it.id == id }
            if (e != null) items.remove(e)
            e
        }
        if (removed?.localPath?.isNotBlank() == true) File(removed.localPath).delete()
        notifyUi()
    }

    fun openUriFor(entry: DownloadEntry): Uri? {
        if (entry.contentUri.isNotBlank()) return Uri.parse(entry.contentUri)
        val f = File(entry.localPath)
        if (!f.exists()) return null
        return runCatching {
            FileProvider.getUriForFile(context, "${context.packageName}.fileprovider", f)
        }.getOrNull()
    }

    fun openIntent(entry: DownloadEntry): Intent? {
        val uri = openUriFor(entry) ?: return null
        return Intent(Intent.ACTION_VIEW).apply {
            setDataAndType(uri, entry.mimeType.ifBlank { "*/*" })
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
    }

    fun shareIntent(entry: DownloadEntry): Intent? {
        val uri = openUriFor(entry) ?: return null
        return Intent(Intent.ACTION_SEND).apply {
            type = entry.mimeType.ifBlank { "*/*" }
            putExtra(Intent.EXTRA_STREAM, uri)
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
    }

    private fun exportToPublicDownloads(file: File, name: String, mime: String): String {
        if (Build.VERSION.SDK_INT < 29) return ""
        return runCatching {
            val values = ContentValues().apply {
                put(MediaStore.MediaColumns.DISPLAY_NAME, name)
                put(MediaStore.MediaColumns.MIME_TYPE, mime.ifBlank { "application/octet-stream" })
                put(MediaStore.MediaColumns.RELATIVE_PATH, Environment.DIRECTORY_DOWNLOADS + "/VOID")
                put(MediaStore.MediaColumns.IS_PENDING, 1)
            }
            val dest = context.contentResolver.insert(MediaStore.Downloads.EXTERNAL_CONTENT_URI, values) ?: return ""
            file.inputStream().use { input ->
                context.contentResolver.openOutputStream(dest)?.use { out -> input.copyTo(out) }
            }
            context.contentResolver.update(dest, ContentValues().apply { put(MediaStore.MediaColumns.IS_PENDING, 0) }, null, null)
            dest.toString()
        }.getOrDefault("")
    }
}
