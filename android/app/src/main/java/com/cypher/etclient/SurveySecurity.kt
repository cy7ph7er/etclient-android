package com.cypher.etclient

import android.net.Uri

/**
 * Shared native HTTPS host allowlist & payment gateway blocker.
 */
object SurveySecurity {

    const val DEFAULT_PAYMENT_MESSAGE =
        "Payments are disabled in this unofficial app for your security. Please install the official EtLab app or use your college's web portal to complete payments."

    private val DEFAULT_BLOCKED_PAYMENT_HOSTS = listOf(
        "razorpay.com", "payu.in", "billdesk.com", "ccavenue.com", "easebuzz.in",
        "cashfree.com", "paytm.in", "paytm.com", "phonepe.com", "sabpaisa.in",
        "worldline-solutions.com", "atomtech.in", "zaakpay.com", "instamojo.com",
        "juspay.in", "eazypay.icicibank.com", "onlinesbi.sbi", "onlinesbi.com",
        "hdfcbank.com", "qfixinfo.com", "grayquest.com", "flywire.com", "payphi.com",
        "stripe.com", "paypal.com", "airpay.co.in", "tpsl-india.in", "paynimo.com",
        "federalbank.co.in", "southindianbank.com", "canarabank.in", "axisbank.com", "kotak.com"
    )

    private val BLOCKED_PAYMENT_PATH_REGEX = Regex(
        """(/fees/payment|/transport/payment|/hostel/payment|/subjectregistration/payment|/fee/paydue|/fee/pay|academicfeepay|feepay|paydue|/paynow|/pay-now|/checkout|/payment-?gateway|/pgredirect|/initiate-?payment|/make-?payment|/online-?payment|/process-?payment|/payment/confirm|/payment/start|/razorpay|/billdesk|/ccavenue|/easebuzz|/paytm|/cashfree|/payu|/eazypay|/sabpaisa|/qfix|upi://|intent://pay)""",
        RegexOption.IGNORE_CASE
    )

    private val RETIRED_HOSTS = setOf(
        "api.students.etlab.app",
        "studentsappgo.onrender.com"
    )

    fun isPaymentBlocked(rawUrl: String, extraBlockedHosts: List<String> = emptyList()): Boolean {
        val trimmed = rawUrl.trim()
        if (trimmed.isEmpty()) return false
        val lower = trimmed.lowercase()
        if (lower.startsWith("upi:") || lower.startsWith("paytmmp:") || lower.startsWith("tez:") ||
            lower.startsWith("phonepe:") || lower.startsWith("gpay:")
        ) {
            return true
        }
        val uri = try {
            Uri.parse(trimmed)
        } catch (_: Exception) {
            return BLOCKED_PAYMENT_PATH_REGEX.containsMatchIn(trimmed)
        }
        val host = uri.host?.lowercase()?.trimEnd('.') ?: ""
        val blockedHosts = DEFAULT_BLOCKED_PAYMENT_HOSTS + extraBlockedHosts.map { it.lowercase() }
        if (host.isNotEmpty() && blockedHosts.any { host == it || host.endsWith(".$it") }) {
            return true
        }
        val combined = "${uri.path ?: ""}?${uri.query ?: ""}#${uri.fragment ?: ""}"
        return BLOCKED_PAYMENT_PATH_REGEX.containsMatchIn(combined)
    }

    fun isAllowedHttpsNavigation(rawUrl: String, allowedHosts: List<String>): Boolean {
        val uri = try {
            Uri.parse(rawUrl.trim())
        } catch (_: Exception) {
            return false
        }
        if (uri.scheme?.lowercase() != "https") return false
        val host = uri.host?.lowercase()?.trimEnd('.') ?: return false
        if (host in RETIRED_HOSTS) return false
        if (host == "api2.students.etlab.app" || host == "students.etlab.app") return true
        if (host.endsWith(".etlab.in") || host.endsWith(".etlab.app")) return true
        return allowedHosts.any { pattern ->
            val clean = pattern.trim().lowercase()
            if (clean.startsWith("*.")) {
                val suffix = clean.removePrefix("*")
                host.endsWith(suffix)
            } else {
                host == clean || host.endsWith(".$clean")
            }
        }
    }
}
