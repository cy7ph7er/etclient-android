package com.cypher.etclient

import android.annotation.SuppressLint
import android.app.Activity
import android.content.Intent
import android.graphics.Color
import android.graphics.Typeface
import android.graphics.drawable.GradientDrawable
import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.view.View
import android.view.ViewGroup
import android.view.WindowManager
import android.webkit.JavascriptInterface
import android.webkit.WebChromeClient
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.Button
import android.widget.CheckBox
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AlertDialog
import androidx.appcompat.app.AppCompatActivity
import androidx.core.view.ViewCompat
import androidx.core.view.WindowCompat
import androidx.core.view.WindowInsetsCompat
import org.json.JSONArray
import org.json.JSONObject
import kotlin.math.max

/**
 * Isolated native Android WebView Activity for EtLab surveys (classic HTML + JS SPAs).
 * Features:
 * - Edge-to-edge safe-area + IME handling with corner buffers
 * - Strict HTTPS EtLab host allowlist & payment gateway blocker
 * - Local asset JS helper (never transmits answers externally)
 * - In-memory teacher queue (never hardcodes teacher/question counts)
 * - Frosted Manual / Quick Fill overlay with per-session disclaimer, dynamic ratings,
 *   amber reversed-question warnings, and mandatory manual Confirm & Submit
 */
class SurveyActivity : AppCompatActivity() {

    companion object {
        const val EXTRA_URL = "survey_url"
        const val EXTRA_FALLBACK_URL = "survey_fallback_url"
        const val EXTRA_TITLE = "survey_title"
        const val EXTRA_THEME = "survey_theme"
        const val EXTRA_ALLOWED_HOSTS = "survey_allowed_hosts"
        const val EXTRA_BLOCKED_PAYMENT_HOSTS = "survey_blocked_payment_hosts"
        const val EXTRA_DISCLAIMER_DISMISSED = "survey_disclaimer_dismissed"
        const val EXTRA_QUICKFILL_DISCLAIMER = "survey_quickfill_disclaimer"
        const val EXTRA_PAYMENT_MESSAGE = "survey_payment_message"
        const val EXTRA_TEACHER_QUEUE_JSON = "survey_teacher_queue_json"

        const val RESULT_COMPLETED_COUNT = "completed_count"
        const val RESULT_BLOCKED_PAYMENT = "blocked_payment"
        const val RESULT_DISCLAIMER_DISMISSED = "disclaimer_dismissed"
    }

    private data class TeacherEntry(val id: String, val name: String, val subject: String, val url: String)

    private lateinit var webView: WebView
    private lateinit var statusText: TextView
    private lateinit var queueText: TextView
    private lateinit var manualBtn: Button
    private lateinit var quickFillBtn: Button
    private lateinit var pickRatingBtn: Button
    private lateinit var confirmSubmitBtn: Button
    private lateinit var nextTeacherBtn: Button

    private var allowedHosts: List<String> = emptyList()
    private var blockedPaymentHosts: List<String> = emptyList()
    private var paymentBlockedMsg: String = SurveySecurity.DEFAULT_PAYMENT_MESSAGE
    private var quickFillDisclaimerMsg: String =
        "Pre-selects your chosen rating as a starting point. Review and adjust any answer before submitting."

    private var disclaimerDismissed = false
    private var isQuickFillMode = false
    private var completedCount = 0
    private var blockedPaymentAttempt = false
    private var fallbackUrl: String? = null
    private var currentUrl: String = ""
    private var isDark = false

    private val teacherQueue = mutableListOf<TeacherEntry>()
    private var queueIndex = 0
    private val discoveredOptions = mutableListOf<String>()
    private var lastQuestionCount = 0
    private var helperScriptCache: String = ""

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)

        if (AppSecurityPlugin.secureScreenEnabled) {
            window.addFlags(WindowManager.LayoutParams.FLAG_SECURE)
        }
        WindowCompat.setDecorFitsSystemWindows(window, false)

        val startUrl = intent.getStringExtra(EXTRA_URL) ?: "https://students.etlab.app/surveys"
        fallbackUrl = intent.getStringExtra(EXTRA_FALLBACK_URL)
        currentUrl = startUrl
        val title = intent.getStringExtra(EXTRA_TITLE) ?: "Survey Helper"
        isDark = intent.getStringExtra(EXTRA_THEME) == "dark"
        allowedHosts = intent.getStringArrayListExtra(EXTRA_ALLOWED_HOSTS) ?: emptyList()
        blockedPaymentHosts = intent.getStringArrayListExtra(EXTRA_BLOCKED_PAYMENT_HOSTS) ?: emptyList()
        disclaimerDismissed = intent.getBooleanExtra(EXTRA_DISCLAIMER_DISMISSED, false)
        paymentBlockedMsg = intent.getStringExtra(EXTRA_PAYMENT_MESSAGE) ?: SurveySecurity.DEFAULT_PAYMENT_MESSAGE
        quickFillDisclaimerMsg = intent.getStringExtra(EXTRA_QUICKFILL_DISCLAIMER) ?: quickFillDisclaimerMsg
        parseTeacherQueue(intent.getStringExtra(EXTRA_TEACHER_QUEUE_JSON) ?: "[]")

        helperScriptCache = try {
            assets.open("survey_helper.js").bufferedReader().use { it.readText() }
        } catch (_: Exception) {
            ""
        }

        val bgColor = Color.parseColor(if (isDark) "#000000" else "#f2f2f4")
        val cardColor = Color.parseColor(if (isDark) "#14ffffff" else "#ccffffff")
        val strokeColor = Color.parseColor(if (isDark) "#24ffffff" else "#1f000000")
        val textPrimary = Color.parseColor(if (isDark) "#ffffff" else "#111111")
        val textMuted = Color.parseColor(if (isDark) "#99ffffff" else "#666666")
        val accentColor = Color.parseColor(if (isDark) "#e5e5e5" else "#171717")

        WindowCompat.getInsetsController(window, window.decorView)?.apply {
            isAppearanceLightStatusBars = !isDark
            isAppearanceLightNavigationBars = !isDark
        }

        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setBackgroundColor(bgColor)
        }

        // Apply full edge-to-edge + cutout + IME safe padding
        ViewCompat.setOnApplyWindowInsetsListener(root) { v, insets ->
            val bars = insets.getInsets(
                WindowInsetsCompat.Type.systemBars() or WindowInsetsCompat.Type.displayCutout()
            )
            val ime = insets.getInsets(WindowInsetsCompat.Type.ime())
            val padBuf = dp(10)
            v.setPadding(
                max(padBuf, bars.left),
                max(padBuf, bars.top),
                max(padBuf, bars.right),
                max(padBuf, max(bars.bottom, ime.bottom))
            )
            insets
        }

        // Top Frosted Header Bar
        val header = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(dp(12), dp(8), dp(12), dp(8))
            background = frostedShape(cardColor, strokeColor, dp(18).toFloat())
        }

        val titleCol = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            layoutParams = LinearLayout.LayoutParams(0, ViewGroup.LayoutParams.WRAP_CONTENT, 1f)
        }
        val titleTv = TextView(this).apply {
            text = title
            setTextColor(textPrimary)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 15f)
            setTypeface(typeface, Typeface.BOLD)
            maxLines = 1
        }
        queueText = TextView(this).apply {
            setTextColor(textMuted)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f)
            maxLines = 1
        }
        titleCol.addView(titleTv)
        titleCol.addView(queueText)

        header.addView(titleCol)

        if (!fallbackUrl.isNullOrBlank()) {
            val switchBtn = makeSmallButton(
                if (startUrl.contains("students.etlab.app")) "Classic" else "SPA",
                accentColor,
                Color.WHITE
            ) {
                val target = fallbackUrl ?: return@makeSmallButton
                if (SurveySecurity.isPaymentBlocked(target, blockedPaymentHosts)) {
                    showPaymentBlockedDialog()
                    return@makeSmallButton
                }
                if (SurveySecurity.isAllowedHttpsNavigation(target, allowedHosts)) {
                    val prev = currentUrl
                    currentUrl = target
                    fallbackUrl = prev
                    (it as? Button)?.text = if (target.contains("students.etlab.app")) "Classic" else "SPA"
                    webView.loadUrl(target)
                }
            }
            header.addView(switchBtn, LinearLayout.LayoutParams(
                ViewGroup.LayoutParams.WRAP_CONTENT,
                dp(36)
            ).apply { marginEnd = dp(6) })
        }

        val closeBtn = makeSmallButton("Close", Color.parseColor(if (isDark) "#22ffffff" else "#14000000"), textPrimary) {
            finishWithResult()
        }
        header.addView(closeBtn, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(36)))

        root.addView(header, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ).apply { bottomMargin = dp(8) })

        // Middle Isolated WebView inside rounded frosted frame
        val webWrap = FrameLayout(this).apply {
            background = frostedShape(
                if (isDark) Color.parseColor("#0a0a0a") else Color.WHITE,
                strokeColor,
                dp(18).toFloat()
            )
            clipToOutline = true
        }
        webView = WebView(this).apply {
            settings.javaScriptEnabled = true
            settings.domStorageEnabled = true
            settings.mixedContentMode = WebSettings.MIXED_CONTENT_NEVER_ALLOW
            settings.allowFileAccess = false
            settings.allowContentAccess = false
            settings.setSupportZoom(true)
            settings.builtInZoomControls = true
            settings.displayZoomControls = false
            settings.useWideViewPort = true
            settings.loadWithOverviewMode = true
            addJavascriptInterface(HelperBridge(), "EtClientBridge")

            webChromeClient = object : WebChromeClient() {}
            webViewClient = object : WebViewClient() {
                override fun shouldOverrideUrlLoading(
                    view: WebView?,
                    request: WebResourceRequest?
                ): Boolean {
                    val target = request?.url?.toString() ?: return true
                    if (SurveySecurity.isPaymentBlocked(target, blockedPaymentHosts)) {
                        blockedPaymentAttempt = true
                        showPaymentBlockedDialog()
                        return true
                    }
                    if (!SurveySecurity.isAllowedHttpsNavigation(target, allowedHosts)) {
                        statusText.text = "Blocked non-EtLab or insecure link."
                        return true
                    }
                    currentUrl = target
                    return false
                }

                override fun onPageFinished(view: WebView?, url: String?) {
                    super.onPageFinished(view, url)
                    if (url != null) currentUrl = url
                    injectLocalHelper()
                }
            }
        }
        webWrap.addView(webView, FrameLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.MATCH_PARENT
        ))
        root.addView(webWrap, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            0,
            1f
        ).apply { bottomMargin = dp(8) })

        // Bottom Frosted Manual / Quick Fill Control Bar
        val footer = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(12), dp(10), dp(12), dp(10))
            background = frostedShape(cardColor, strokeColor, dp(20).toFloat())
        }

        statusText = TextView(this).apply {
            text = "Manual mode active • Local helper ready"
            setTextColor(textMuted)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 11.5f)
            setPadding(0, 0, 0, dp(6))
        }
        footer.addView(statusText)

        val modeRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
        }

        manualBtn = makeSmallButton("Manual", accentColor, if (isDark) Color.BLACK else Color.WHITE) {
            isQuickFillMode = false
            updateOverlayUi(accentColor, textPrimary)
            statusText.text = "Manual mode — interact directly with the survey."
        }
        quickFillBtn = makeSmallButton("Quick Fill", Color.parseColor(if (isDark) "#18ffffff" else "#12000000"), textPrimary) {
            if (!disclaimerDismissed) {
                showQuickFillDisclaimer {
                    isQuickFillMode = true
                    updateOverlayUi(accentColor, textPrimary)
                    requestScanAndPrompt()
                }
            } else {
                isQuickFillMode = true
                updateOverlayUi(accentColor, textPrimary)
                requestScanAndPrompt()
            }
        }
        nextTeacherBtn = makeSmallButton("Next", Color.parseColor(if (isDark) "#18ffffff" else "#12000000"), textPrimary) {
            advanceQueue()
        }

        modeRow.addView(manualBtn, LinearLayout.LayoutParams(0, dp(40), 1f).apply { marginEnd = dp(6) })
        modeRow.addView(quickFillBtn, LinearLayout.LayoutParams(0, dp(40), 1f).apply { marginEnd = dp(6) })
        modeRow.addView(nextTeacherBtn, LinearLayout.LayoutParams(ViewGroup.LayoutParams.WRAP_CONTENT, dp(40)))
        footer.addView(modeRow)

        val actionRow = LinearLayout(this).apply {
            orientation = LinearLayout.HORIZONTAL
            gravity = Gravity.CENTER_VERTICAL
            setPadding(0, dp(6), 0, 0)
        }
        pickRatingBtn = makeSmallButton("Pick Baseline", Color.parseColor("#d97706"), Color.WHITE) {
            showDynamicRatingPicker()
        }
        confirmSubmitBtn = makeSmallButton("Confirm & Submit", Color.parseColor("#10b981"), Color.WHITE) {
            webView.evaluateJavascript(
                "window.__etClientSurveyHelper && window.__etClientSurveyHelper.clickSubmit();",
                null
            )
        }
        actionRow.addView(pickRatingBtn, LinearLayout.LayoutParams(0, dp(42), 1f).apply { marginEnd = dp(6) })
        actionRow.addView(confirmSubmitBtn, LinearLayout.LayoutParams(0, dp(42), 1f))
        footer.addView(actionRow)

        root.addView(footer, LinearLayout.LayoutParams(
            ViewGroup.LayoutParams.MATCH_PARENT,
            ViewGroup.LayoutParams.WRAP_CONTENT
        ))

        setContentView(root)
        updateQueueLabel()
        updateOverlayUi(accentColor, textPrimary)

        if (SurveySecurity.isPaymentBlocked(startUrl, blockedPaymentHosts)) {
            blockedPaymentAttempt = true
            showPaymentBlockedDialog()
        } else if (SurveySecurity.isAllowedHttpsNavigation(startUrl, allowedHosts)) {
            webView.loadUrl(startUrl)
        } else {
            statusText.text = "Blocked unauthorized survey host."
        }
    }

    private fun parseTeacherQueue(json: String) {
        try {
            val arr = JSONArray(json)
            for (i in 0 until arr.length()) {
                val obj = arr.optJSONObject(i) ?: continue
                teacherQueue.add(
                    TeacherEntry(
                        id = obj.optString("id"),
                        name = obj.optString("name", "Teacher ${i + 1}"),
                        subject = obj.optString("subject", ""),
                        url = obj.optString("url", "")
                    )
                )
            }
        } catch (_: Exception) {
            // Queue stays empty until portal loads
        }
    }

    private fun updateQueueLabel() {
        queueText.text = if (teacherQueue.isNotEmpty()) {
            val entry = teacherQueue.getOrNull(queueIndex)
            "Queue ${queueIndex + 1}/${teacherQueue.size}${if (!entry?.name.isNullOrBlank()) " • ${entry?.name}" else ""}"
        } else {
            "Official HTTPS portal • Payment blocker active"
        }
        nextTeacherBtn.visibility = if (teacherQueue.size > 1) View.VISIBLE else View.GONE
    }

    private fun updateOverlayUi(accentColor: Int, textPrimary: Int) {
        val inactiveBg = Color.parseColor(if (isDark) "#18ffffff" else "#12000000")
        val activeFg = if (isDark) Color.BLACK else Color.WHITE
        manualBtn.background = pillShape(if (!isQuickFillMode) accentColor else inactiveBg)
        manualBtn.setTextColor(if (!isQuickFillMode) activeFg else textPrimary)
        quickFillBtn.background = pillShape(if (isQuickFillMode) accentColor else inactiveBg)
        quickFillBtn.setTextColor(if (isQuickFillMode) activeFg else textPrimary)
        pickRatingBtn.visibility = if (isQuickFillMode) View.VISIBLE else View.GONE
        confirmSubmitBtn.visibility = if (isQuickFillMode) View.VISIBLE else View.GONE
    }

    private fun injectLocalHelper() {
        if (helperScriptCache.isNotBlank()) {
            webView.evaluateJavascript(helperScriptCache, null)
        }
    }

    private fun requestScanAndPrompt() {
        injectLocalHelper()
        webView.evaluateJavascript(
            "window.__etClientSurveyHelper ? JSON.stringify(window.__etClientSurveyHelper.scan()) : '';"
        ) { raw ->
            try {
                if (!raw.isNullOrBlank() && raw != "null") {
                    val decoded = JSONObject(JSONObject("{\"v\":$raw}").getString("v"))
                    updateDiscoveredOptions(decoded)
                }
            } catch (_: Exception) {
                // Fallback to JS bridge callback
            }
            showDynamicRatingPicker()
        }
    }

    private fun updateDiscoveredOptions(obj: JSONObject) {
        lastQuestionCount = obj.optInt("questionCount", 0)
        val opts = obj.optJSONArray("options")
        discoveredOptions.clear()
        if (opts != null) {
            for (i in 0 until opts.length()) {
                val label = opts.optString(i, "").trim()
                if (label.isNotEmpty()) discoveredOptions.add(label)
            }
        }
    }

    private fun showDynamicRatingPicker() {
        if (discoveredOptions.isEmpty()) {
            statusText.text = "No rating options detected yet — open a teacher survey form, then tap Pick Baseline."
            AlertDialog.Builder(this)
                .setTitle("Waiting for Survey Form")
                .setMessage("Open an individual teacher's survey page first. Options are read dynamically from that teacher's form (never hardcoded).")
                .setPositiveButton("Rescan") { _, _ -> requestScanAndPrompt() }
                .setNegativeButton("Stay Manual", null)
                .show()
            return
        }

        val labels = discoveredOptions.toTypedArray()
        AlertDialog.Builder(this)
            .setTitle("Choose Baseline Rating ($lastQuestionCount questions found)")
            .setItems(labels) { _, which ->
                val chosen = labels[which]
                val escaped = JSONObject.quote(chosen)
                webView.evaluateJavascript(
                    "window.__etClientSurveyHelper && window.__etClientSurveyHelper.applyQuickFill($escaped);",
                    null
                )
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun showQuickFillDisclaimer(onContinue: () -> Unit) {
        val wrap = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(dp(20), dp(14), dp(20), dp(6))
        }
        val msg = TextView(this).apply {
            text = quickFillDisclaimerMsg
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 14f)
            setPadding(0, 0, 0, dp(10))
        }
        val cb = CheckBox(this).apply {
            text = "Don't show again for this session"
            isChecked = true
        }
        wrap.addView(msg)
        wrap.addView(cb)

        AlertDialog.Builder(this)
            .setTitle("Quick Fill Notice")
            .setView(wrap)
            .setPositiveButton("Continue") { _, _ ->
                if (cb.isChecked) disclaimerDismissed = true
                onContinue()
            }
            .setNegativeButton("Cancel", null)
            .show()
    }

    private fun showPaymentBlockedDialog() {
        runOnUiThread {
            AlertDialog.Builder(this)
                .setTitle("Payments Disabled")
                .setMessage(paymentBlockedMsg)
                .setPositiveButton("Understood", null)
                .show()
        }
    }

    private fun advanceQueue() {
        if (teacherQueue.isEmpty()) return
        queueIndex = (queueIndex + 1) % teacherQueue.size
        updateQueueLabel()
        val next = teacherQueue[queueIndex]
        if (next.url.isNotBlank() &&
            !SurveySecurity.isPaymentBlocked(next.url, blockedPaymentHosts) &&
            SurveySecurity.isAllowedHttpsNavigation(next.url, allowedHosts)
        ) {
            webView.loadUrl(next.url)
        }
        statusText.text = "Next teacher loaded — pick a fresh baseline rating."
        if (isQuickFillMode) {
            webView.postDelayed({ requestScanAndPrompt() }, 650)
        }
    }

    private fun finishWithResult() {
        val resultIntent = Intent().apply {
            putExtra(RESULT_COMPLETED_COUNT, completedCount)
            putExtra(RESULT_BLOCKED_PAYMENT, blockedPaymentAttempt)
            putExtra(RESULT_DISCLAIMER_DISMISSED, disclaimerDismissed)
        }
        setResult(Activity.RESULT_OK, resultIntent)
        finish()
    }

    @Deprecated("Deprecated in Java")
    override fun onBackPressed() {
        if (webView.canGoBack()) {
            webView.goBack()
        } else {
            finishWithResult()
        }
    }

    override fun onDestroy() {
        try {
            webView.destroy()
        } catch (_: Exception) {
            // Ignore
        }
        super.onDestroy()
    }

    inner class HelperBridge {
        @JavascriptInterface
        fun onHelperEvent(json: String) {
            runOnUiThread {
                try {
                    val obj = JSONObject(json)
                    when (obj.optString("type")) {
                        "scan" -> {
                            updateDiscoveredOptions(obj)
                            if (lastQuestionCount > 0 && !isQuickFillMode) {
                                statusText.text = "Detected $lastQuestionCount questions & ${discoveredOptions.size} rating options."
                            }
                        }
                        "filled" -> {
                            val filled = obj.optInt("filledCount", 0)
                            val skipped = obj.optInt("skippedCount", 0)
                            val emptyComments = obj.optInt("emptyRequiredComments", 0)
                            statusText.text =
                                "Filled $filled • Skipped $skipped (amber) • Empty comments: $emptyComments. Review, then tap Confirm & Submit."
                        }
                        "submitted" -> {
                            completedCount++
                            statusText.text = "Submitted! Review portal confirmation or advance to next teacher."
                            if (teacherQueue.size > 1 && queueIndex < teacherQueue.size - 1) {
                                webView.postDelayed({ advanceQueue() }, 900)
                            }
                        }
                        "submit_not_found" -> {
                            statusText.text = "Submit button not found automatically — tap the page's submit button directly."
                        }
                    }
                } catch (_: Exception) {
                    // Ignore malformed events
                }
            }
        }

        @JavascriptInterface
        fun onPaymentBlocked(@Suppress("UNUSED_PARAMETER") raw: String) {
            blockedPaymentAttempt = true
            showPaymentBlockedDialog()
        }
    }

    private fun dp(value: Int): Int {
        return TypedValue.applyDimension(
            TypedValue.COMPLEX_UNIT_DIP,
            value.toFloat(),
            resources.displayMetrics
        ).toInt()
    }

    private fun frostedShape(fill: Int, stroke: Int, radius: Float): GradientDrawable {
        return GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = radius
            setColor(fill)
            setStroke(dp(1), stroke)
        }
    }

    private fun pillShape(fill: Int): GradientDrawable {
        return GradientDrawable().apply {
            shape = GradientDrawable.RECTANGLE
            cornerRadius = dp(999).toFloat()
            setColor(fill)
        }
    }

    private fun makeSmallButton(label: String, bg: Int, fg: Int, onClick: (View) -> Unit): Button {
        return Button(this).apply {
            text = label
            isAllCaps = false
            setTextColor(fg)
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 12f)
            setTypeface(typeface, Typeface.BOLD)
            background = pillShape(bg)
            setPadding(dp(12), 0, dp(12), 0)
            minimumHeight = 0
            minimumWidth = 0
            setOnClickListener(onClick)
        }
    }
}
