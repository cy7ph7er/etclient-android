package com.cypher.etclient

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import android.webkit.CookieManager
import android.webkit.WebStorage
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import java.nio.charset.StandardCharsets
import java.security.KeyStore
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/**
 * Encrypts session/JWT tokens locally using an AES-256-GCM key stored in
 * Android Keystore. Raw passwords are never persisted anywhere.
 */
@CapacitorPlugin(name = "SecureVault")
class SecureVaultPlugin : Plugin() {

    companion object {
        private const val KEYSTORE_PROVIDER = "AndroidKeyStore"
        private const val KEY_ALIAS = "com.cypher.etclient.vault_aes256"
        private const val PREFS_NAME = "etclient_secure_vault"
        private const val PREF_TOKEN_BLOB = "enc_session_token"
        private const val GCM_TAG_BITS = 128
        private const val IV_LEN_BYTES = 12
    }

    private fun getOrCreateKey(): SecretKey {
        val keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER)
        keyStore.load(null)
        val existing = keyStore.getKey(KEY_ALIAS, null)
        if (existing is SecretKey) return existing

        val generator = KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES, KEYSTORE_PROVIDER)
        val spec = KeyGenParameterSpec.Builder(
            KEY_ALIAS,
            KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT
        )
            .setBlockModes(KeyProperties.BLOCK_MODE_GCM)
            .setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE)
            .setKeySize(256)
            .setRandomizedEncryptionRequired(true)
            .build()
        generator.init(spec)
        return generator.generateKey()
    }

    private fun encrypt(plainText: String): String {
        val cipher = Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE, getOrCreateKey())
        val iv = cipher.iv
        val ciphertext = cipher.doFinal(plainText.toByteArray(StandardCharsets.UTF_8))
        val combined = ByteArray(iv.size + ciphertext.size)
        System.arraycopy(iv, 0, combined, 0, iv.size)
        System.arraycopy(ciphertext, 0, combined, iv.size, ciphertext.size)
        return Base64.encodeToString(combined, Base64.NO_WRAP)
    }

    private fun decrypt(encoded: String): String? {
        return try {
            val combined = Base64.decode(encoded, Base64.NO_WRAP)
            if (combined.size <= IV_LEN_BYTES) return null
            val iv = combined.copyOfRange(0, IV_LEN_BYTES)
            val ciphertext = combined.copyOfRange(IV_LEN_BYTES, combined.size)
            val cipher = Cipher.getInstance("AES/GCM/NoPadding")
            cipher.init(Cipher.DECRYPT_MODE, getOrCreateKey(), GCMParameterSpec(GCM_TAG_BITS, iv))
            String(cipher.doFinal(ciphertext), StandardCharsets.UTF_8)
        } catch (_: Exception) {
            null
        }
    }

    @PluginMethod
    fun setToken(call: PluginCall) {
        val token = call.getString("token")
        if (token.isNullOrBlank()) {
            call.reject("Token cannot be empty.")
            return
        }
        try {
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val encrypted = encrypt(token)
            val ok = prefs.edit().putString(PREF_TOKEN_BLOB, encrypted).commit()
            if (!ok) {
                call.reject("Android SharedPreferences failed to commit encrypted token.")
                return
            }
            call.resolve()
        } catch (e: Exception) {
            call.reject("Failed to encrypt token in Android Keystore: ${e.message ?: e.javaClass.simpleName}", e)
        }
    }

    @PluginMethod
    fun getToken(call: PluginCall) {
        val ret = JSObject()
        try {
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            val blob = prefs.getString(PREF_TOKEN_BLOB, null)
            ret.put("token", if (blob != null) decrypt(blob) else JSObject.NULL)
            call.resolve(ret)
        } catch (_: Exception) {
            ret.put("token", JSObject.NULL)
            call.resolve(ret)
        }
    }

    @PluginMethod
    fun clearToken(call: PluginCall) {
        val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
        prefs.edit().remove(PREF_TOKEN_BLOB).commit()
        call.resolve()
    }

    @PluginMethod
    fun clearAllAppData(call: PluginCall) {
        try {
            val prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE)
            prefs.edit().clear().apply()
            val keyStore = KeyStore.getInstance(KEYSTORE_PROVIDER)
            keyStore.load(null)
            if (keyStore.containsAlias(KEY_ALIAS)) {
                keyStore.deleteEntry(KEY_ALIAS)
            }
        } catch (_: Exception) {
            // Continue clearing WebView storage
        }

        activity?.runOnUiThread {
            try {
                CookieManager.getInstance().removeAllCookies(null)
                CookieManager.getInstance().flush()
                WebStorage.getInstance().deleteAllData()
                bridge?.webView?.clearCache(true)
                bridge?.webView?.clearHistory()
                bridge?.webView?.clearFormData()
            } catch (_: Exception) {
                // Ignore WebView cleanup edge cases
            }
            call.resolve()
        } ?: call.resolve()
    }
}
