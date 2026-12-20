package space.voidbrowser

import android.content.Context
import android.util.Log
import org.mozilla.geckoview.GeckoRuntime
import org.mozilla.geckoview.GeckoRuntimeSettings

/**
 * Process-scoped GeckoRuntime holder.
 * GeckoView allows only one GeckoRuntime per process, and throws
 * IllegalStateException if GeckoRuntime.create() is invoked twice.
 */
object VoidRuntime {
    private const val TAG = "VOID"

    @Volatile
    var current: GeckoRuntime? = null
        private set

    @Volatile
    var lastError: Throwable? = null
        private set

    @Synchronized
    fun getOrCreate(context: Context): Result<GeckoRuntime> {
        current?.let { return Result.success(it) }
        val appCtx = context.applicationContext
        return try {
            Log.i(TAG, "Initializing GeckoRuntime...")
            val settings = GeckoRuntimeSettings.Builder()
                .consoleOutput(false)
                .aboutConfigEnabled(false)
                .lowMemoryDetection(true)
                .build()
            val rt = GeckoRuntime.create(appCtx, settings)
            current = rt
            lastError = null
            Log.i(TAG, "GeckoRuntime initialized successfully")
            Result.success(rt)
        } catch (t: Throwable) {
            lastError = t
            Log.e(TAG, "GeckoRuntime initialization failed", t)
            Result.failure(t)
        }
    }
}
