package com.cypher.etclient

import android.content.Intent
import android.graphics.Color
import android.net.Uri
import android.os.Build
import android.view.WindowManager
import android.webkit.WebSettings
import androidx.biometric.BiometricManager
import androidx.biometric.BiometricPrompt
import androidx.core.content.ContextCompat
import androidx.fragment.app.FragmentActivity
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * Native Android security controls:
 * - BiometricPrompt (fingerprint / face + device PIN/pattern fallback)
 * - FLAG_SECURE (Hide in Recents privacy toggle)
 * - Window background tint matching Light/Dark frosted themes for older WebViews
 * - Payment-safe external HTTPS portal launcher
 */
@CapacitorPlugin(name = "AppSecurity")
class AppSecurityPlugin : Plugin() {

    companion object {
        @Volatile
        var secureScreenEnabled: Boolean = false
    }

    @PluginMethod
    fun canUseBiometric(call: PluginCall) {
        val manager = BiometricManager.from(context)
        val authenticators = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            BiometricManager.Authenticators.BIOMETRIC_STRONG or
                BiometricManager.Authenticators.DEVICE_CREDENTIAL
        } else {
            BiometricManager.Authenticators.BIOMETRIC_WEAK or
                BiometricManager.Authenticators.DEVICE_CREDENTIAL
        }
        val status = manager.canAuthenticate(authenticators)
        val ret = JSObject()
        when (status) {
            BiometricManager.BIOMETRIC_SUCCESS -> {
                ret.put("available", true)
            }
            BiometricManager.BIOMETRIC_ERROR_NONE_ENROLLED -> {
                ret.put("available", false)
                ret.put("reason", "No biometric or screen lock credential is enrolled.")
            }
            BiometricManager.BIOMETRIC_ERROR_NO_HARDWARE -> {
                ret.put("available", false)
                ret.put("reason", "This device has no supported biometric or lock hardware.")
            }
            else -> {
                ret.put("available", false)
                ret.put("reason", "Biometric authentication is currently unavailable.")
            }
        }
        call.resolve(ret)
    }

    @PluginMethod
    fun authenticateBiometric(call: PluginCall) {
        val host = activity as? FragmentActivity
        if (host == null) {
            call.reject("Activity unavailable.")
            return
        }

        val title = call.getString("title", "Unlock Unofficial EtLab") ?: "Unlock Unofficial EtLab"
        val subtitle = call.getString("subtitle", "Verify your identity") ?: "Verify your identity"
        val description = call.getString("description", "") ?: ""

        host.runOnUiThread {
            val executor = ContextCompat.getMainExecutor(host)
            val callback = object : BiometricPrompt.AuthenticationCallback() {
                override fun onAuthenticationSucceeded(result: BiometricPrompt.AuthenticationResult) {
                    val ret = JSObject()
                    ret.put("authenticated", true)
                    call.resolve(ret)
                }

                override fun onAuthenticationError(errorCode: Int, errString: CharSequence) {
                    val ret = JSObject()
                    ret.put("authenticated", false)
                    ret.put(
                        "cancelled",
                        errorCode == BiometricPrompt.ERROR_USER_CANCELED ||
                            errorCode == BiometricPrompt.ERROR_NEGATIVE_BUTTON ||
                            errorCode == BiometricPrompt.ERROR_CANCELED
                    )
                    ret.put("error", errString.toString())
                    call.resolve(ret)
                }

                override fun onAuthenticationFailed() {
                    // Prompt stays visible for retry
                }
            }

            val prompt = BiometricPrompt(host, executor, callback)
            val builder = BiometricPrompt.PromptInfo.Builder()
                .setTitle(title)
                .setSubtitle(subtitle)
            if (description.isNotBlank()) builder.setDescription(description)

            if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
                builder.setAllowedAuthenticators(
                    BiometricManager.Authenticators.BIOMETRIC_STRONG or
                        BiometricManager.Authenticators.DEVICE_CREDENTIAL
                )
            } else {
                builder.setDeviceCredentialAllowed(true)
            }

            try {
                prompt.authenticate(builder.build())
            } catch (e: Exception) {
                val ret = JSObject()
                ret.put("authenticated", false)
                ret.put("error", e.message ?: "Unable to show biometric prompt.")
                call.resolve(ret)
            }
        }
    }

    @PluginMethod
    fun setSecureScreen(call: PluginCall) {
        val enabled = call.getBoolean("enabled", false) ?: false
        secureScreenEnabled = enabled
        activity?.runOnUiThread {
            if (enabled) {
                activity.window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
            } else {
                activity.window.clearFlags(WindowManager.LayoutParams.FLAG_SECURE)
            }
            val ret = JSObject()
            ret.put("enabled", enabled)
            call.resolve(ret)
        } ?: run {
            val ret = JSObject()
            ret.put("enabled", false)
            call.resolve(ret)
        }
    }

    @PluginMethod
    fun setWindowBackground(call: PluginCall) {
        val colorStr = call.getString("color", "#eef3f9") ?: "#eef3f9"
        activity?.runOnUiThread {
            try {
                activity.window.decorView.setBackgroundColor(Color.parseColor(colorStr))
            } catch (_: Exception) {
                // Ignore invalid color strings
            }
            call.resolve()
        } ?: call.resolve()
    }

    @PluginMethod
    fun getWebViewInfo(call: PluginCall) {
        val ua = try {
            WebSettings.getDefaultUserAgent(context)
        } catch (_: Exception) {
            ""
        }
        val match = Regex("""Chrome/(\d+)""").find(ua)
        val major = match?.groupValues?.getOrNull(1)?.toIntOrNull() ?: 0
        val ret = JSObject()
        ret.put("userAgent", ua)
        ret.put("chromeMajor", major)
        call.resolve(ret)
    }

    @PluginMethod
    fun openExternalPortal(call: PluginCall) {
        val rawUrl = call.getString("url") ?: ""
        val ret = JSObject()
        if (SurveySecurity.isPaymentBlocked(rawUrl)) {
            ret.put("opened", false)
            ret.put("blocked", true)
            call.resolve(ret)
            return
        }
        val uri = try {
            Uri.parse(rawUrl)
        } catch (_: Exception) {
            call.reject("Invalid URL.")
            return
        }
        if (uri.scheme?.lowercase() != "https") {
            call.reject("Only HTTPS links are allowed.")
            return
        }
        try {
            val intent = Intent(Intent.ACTION_VIEW, uri).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            context.startActivity(intent)
            ret.put("opened", true)
            call.resolve(ret)
        } catch (e: Exception) {
            call.reject("Unable to open link.", e)
        }
    }
}
