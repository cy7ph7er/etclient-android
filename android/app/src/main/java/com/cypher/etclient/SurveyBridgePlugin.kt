package com.cypher.etclient

import android.app.Activity
import android.content.Intent
import android.webkit.CookieManager
import android.webkit.WebStorage
import androidx.activity.result.ActivityResult
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.ActivityCallback
import com.getcapacitor.annotation.CapacitorPlugin

/**
 * Custom Capacitor plugin launching the isolated native Android WebView
 * SurveyActivity (NOT @capacitor/browser / Chrome Custom Tabs).
 */
@CapacitorPlugin(name = "SurveyBridge")
class SurveyBridgePlugin : Plugin() {

    @PluginMethod
    fun openSurvey(call: PluginCall) {
        val url = call.getString("url")
        if (url.isNullOrBlank()) {
            call.reject("Survey URL is required.")
            return
        }

        val allowedHostsArray = call.getArray("allowedHosts")
        val allowedHosts = ArrayList<String>()
        if (allowedHostsArray != null) {
            for (i in 0 until allowedHostsArray.length()) {
                val host = allowedHostsArray.optString(i, "").trim()
                if (host.isNotEmpty()) allowedHosts.add(host)
            }
        }

        val blockedHostsArray = call.getArray("blockedPaymentHosts")
        val blockedHosts = ArrayList<String>()
        if (blockedHostsArray != null) {
            for (i in 0 until blockedHostsArray.length()) {
                val host = blockedHostsArray.optString(i, "").trim()
                if (host.isNotEmpty()) blockedHosts.add(host)
            }
        }

        if (SurveySecurity.isPaymentBlocked(url, blockedHosts)) {
            val ret = JSObject()
            ret.put("closed", true)
            ret.put("completedCount", 0)
            ret.put("blockedPaymentAttempt", true)
            ret.put("disclaimerDismissedForSession", call.getBoolean("sessionDisclaimerDismissed", false))
            call.resolve(ret)
            return
        }

        val intent = Intent(context, SurveyActivity::class.java).apply {
            putExtra(SurveyActivity.EXTRA_URL, url)
            putExtra(SurveyActivity.EXTRA_FALLBACK_URL, call.getString("fallbackUrl"))
            putExtra(SurveyActivity.EXTRA_TITLE, call.getString("title", "Survey Helper"))
            putExtra(SurveyActivity.EXTRA_THEME, call.getString("theme", "light"))
            putStringArrayListExtra(SurveyActivity.EXTRA_ALLOWED_HOSTS, allowedHosts)
            putStringArrayListExtra(SurveyActivity.EXTRA_BLOCKED_PAYMENT_HOSTS, blockedHosts)
            putExtra(
                SurveyActivity.EXTRA_DISCLAIMER_DISMISSED,
                call.getBoolean("sessionDisclaimerDismissed", false) ?: false
            )
            putExtra(
                SurveyActivity.EXTRA_QUICKFILL_DISCLAIMER,
                call.getString(
                    "quickFillDisclaimer",
                    "Pre-selects your chosen rating as a starting point. Review and adjust any answer before submitting."
                )
            )
            putExtra(
                SurveyActivity.EXTRA_PAYMENT_MESSAGE,
                call.getString(
                    "paymentBlockedMessage",
                    SurveySecurity.DEFAULT_PAYMENT_MESSAGE
                )
            )
            putExtra(
                SurveyActivity.EXTRA_TEACHER_QUEUE_JSON,
                call.getArray("teacherQueue")?.toString() ?: "[]"
            )
        }

        startActivityForResult(call, intent, "handleSurveyResult")
    }

    @ActivityCallback
    private fun handleSurveyResult(call: PluginCall?, result: ActivityResult) {
        if (call == null) return
        val data = result.data
        val ret = JSObject()
        ret.put("closed", true)
        ret.put("completedCount", data?.getIntExtra(SurveyActivity.RESULT_COMPLETED_COUNT, 0) ?: 0)
        ret.put(
            "blockedPaymentAttempt",
            data?.getBooleanExtra(SurveyActivity.RESULT_BLOCKED_PAYMENT, false) ?: false
        )
        ret.put(
            "disclaimerDismissedForSession",
            data?.getBooleanExtra(SurveyActivity.RESULT_DISCLAIMER_DISMISSED, false) ?: false
        )
        if (result.resultCode == Activity.RESULT_OK || result.resultCode == Activity.RESULT_CANCELED) {
            call.resolve(ret)
        } else {
            call.resolve(ret)
        }
    }

    @PluginMethod
    fun clearWebViewData(call: PluginCall) {
        activity?.runOnUiThread {
            try {
                CookieManager.getInstance().removeAllCookies(null)
                CookieManager.getInstance().flush()
                WebStorage.getInstance().deleteAllData()
                bridge?.webView?.clearCache(true)
            } catch (_: Exception) {
                // Ignore
            }
            call.resolve()
        } ?: call.resolve()
    }
}
