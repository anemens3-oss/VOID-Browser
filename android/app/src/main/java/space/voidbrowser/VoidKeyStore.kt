package space.voidbrowser

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Hardware-backed / OS-managed AES-256-GCM encryption via AndroidKeyStore (API 26+).
 * Never stores API keys in plaintext SharedPreferences or logs.
 */
class VoidKeyStore(context: Context) {
    private val prefs = context.getSharedPreferences("void_secrets_enc", Context.MODE_PRIVATE)
    private val alias = "void_browser_ai_master_key_v1"

    private fun masterKey(): SecretKey {
        val ks = KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        val existing = ks.getKey(alias, null) as? SecretKey
        if (existing != null) return existing
        val gen = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, "AndroidKeyStore")
        val spec = KeyGenParameterSpec.Builder(
            alias,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .build()
        gen.init(spec)
        return gen.generateKey()
    }

    fun putSecret(id: String, plaintext: String) {
        val clean = plaintext.trim()
        if (clean.isEmpty()) {
            prefs.edit().remove("k_$id").apply()
            return
        }
        try {
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.ENCRYPT_MODE, masterKey())
            val iv = cipher.iv
            val enc = cipher.doFinal(clean.toByteArray(Charsets.UTF_8))
            val combined = ByteArray(1 + iv.size + enc.size)
            combined[0] = iv.size.toByte()
            System.arraycopy(iv, 0, combined, 1, iv.size)
            System.arraycopy(enc, 0, combined, 1 + iv.size, enc.size)
            prefs.edit().putString("k_$id", Base64.encodeToString(combined, Base64.NO_WRAP)).apply()
        } catch (_: Exception) {
            // Do not silently fall back to plaintext storage.
        }
    }

    fun getSecret(id: String): String {
        val raw = prefs.getString("k_$id", null) ?: return ""
        return try {
            val combined = Base64.decode(raw, Base64.NO_WRAP)
            val ivLen = combined[0].toInt() and 0xFF
            if (ivLen <= 0 || combined.size <= 1 + ivLen) return ""
            val iv = combined.copyOfRange(1, 1 + ivLen)
            val enc = combined.copyOfRange(1 + ivLen, combined.size)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, masterKey(), GCMParameterSpec(128, iv))
            String(cipher.doFinal(enc), Charsets.UTF_8)
        } catch (_: Exception) {
            ""
        }
    }

    fun hasSecret(id: String): Boolean = prefs.contains("k_$id")

    fun masked(id: String): String {
        val s = getSecret(id)
        if (s.isEmpty()) return "Не задан"
        return if (s.length <= 8) "••••" else "${s.take(4)}••••${s.takeLast(4)}"
    }

    fun redact(text: String, knownSecrets: List<String> = emptyList()): String {
        var out = text
        for (sec in knownSecrets) {
            if (sec.length >= 6) out = out.replace(sec, "[REDACTED]")
        }
        out = out.replace(Regex("(sk-[A-Za-z0-9_-]{12,}|AIza[A-Za-z0-9_-]{20,}|gsk_[A-Za-z0-9_-]{12,}|hf_[A-Za-z0-9_-]{12,})"), "[REDACTED]")
        out = out.replace(Regex("Bearer\\s+[A-Za-z0-9._-]+", RegexOption.IGNORE_CASE), "Bearer [REDACTED]")
        return out
    }
}
