package com.trfweb.terminal

import android.annotation.SuppressLint
import android.app.Activity
import android.app.AlertDialog
import android.content.Context
import android.graphics.Color
import android.os.Build
import android.os.Bundle
import android.text.InputType
import android.view.KeyEvent
import android.view.View
import android.view.WindowInsets
import android.view.WindowInsetsController
import android.view.WindowManager
import android.webkit.WebResourceError
import android.webkit.WebResourceRequest
import android.webkit.WebSettings
import android.webkit.WebView
import android.webkit.WebViewClient
import android.widget.EditText

/**
 * Full-screen WebView kiosk for TRF Web.
 *
 * - Loads the saved server URL (asked on first start).
 * - Back key/gesture and the hardware ESC key send ESC to the page (host "back");
 *   hold either ~1 s to change the URL.
 * - Physical scanners in keyboard-wedge mode (Zebra DataWedge keystroke output) type into the page.
 */
class MainActivity : Activity() {

    private lateinit var webView: WebView
    private var backDownAt = 0L
    private var backLongHandled = false
    private var dialogOpen = false
    private val rehideBars = Runnable { if (!dialogOpen) hideSystemBars() }

    @SuppressLint("SetJavaScriptEnabled")
    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        window.addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON)

        webView = WebView(this)
        webView.setBackgroundColor(Color.parseColor("#14171a"))
        with(webView.settings) {
            javaScriptEnabled = true
            domStorageEnabled = true          // sessionStorage keeps the Telnet session id
            mediaPlaybackRequiresUserGesture = false // error beep
            textZoom = 100                    // device font scale must not break the 40x25 layout
            setSupportZoom(false)
            cacheMode = WebSettings.LOAD_DEFAULT
        }
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView, request: WebResourceRequest) = false

            override fun onReceivedError(view: WebView, request: WebResourceRequest, error: WebResourceError) {
                if (request.isForMainFrame) showConnectionError(error.description.toString())
            }
        }
        setContentView(webView)
        keepBarsHidden()
        webView.requestFocus()

        val url = savedUrl()
        if (url.isEmpty()) askUrl(firstRun = true) else webView.loadUrl(url)
    }

    override fun onWindowFocusChanged(hasFocus: Boolean) {
        super.onWindowFocusChanged(hasFocus)
        if (hasFocus) hideSystemBars()
    }

    // Back and the hardware ESC key are intercepted before the WebView sees them:
    // short press = ESC to the host (sent on release), long press = change the server URL.
    override fun dispatchKeyEvent(event: KeyEvent): Boolean {
        if (!isBackOrEsc(event.keyCode)) return super.dispatchKeyEvent(event)
        when (event.action) {
            KeyEvent.ACTION_DOWN -> {
                if (event.repeatCount == 0) {
                    backDownAt = event.eventTime
                    backLongHandled = false
                } else if (!backLongHandled && event.eventTime - backDownAt >= LONG_PRESS_MS) {
                    backLongHandled = true
                    askUrl(firstRun = false)
                }
            }
            KeyEvent.ACTION_UP -> {
                if (!backLongHandled && !event.isCanceled) sendEsc()
            }
        }
        return true
    }

    private fun isBackOrEsc(keyCode: Int) =
        keyCode == KeyEvent.KEYCODE_BACK || keyCode == KeyEvent.KEYCODE_ESCAPE

    private fun sendEsc() {
        webView.evaluateJavascript(ESC_JS, null)
    }

    // Whatever brings the navigation bar back (a dialog, the soft keyboard closing, an
    // edge swipe that drops immersive mode), hide it again shortly after.
    private fun keepBarsHidden() {
        val decor = window.decorView
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            decor.setOnApplyWindowInsetsListener { v, insets ->
                if (insets.isVisible(WindowInsets.Type.navigationBars()) && !insets.isVisible(WindowInsets.Type.ime())) {
                    v.removeCallbacks(rehideBars)
                    v.postDelayed(rehideBars, REHIDE_MS)
                }
                v.onApplyWindowInsets(insets)
            }
        } else {
            @Suppress("DEPRECATION")
            decor.setOnSystemUiVisibilityChangeListener { visibility ->
                if ((visibility and View.SYSTEM_UI_FLAG_HIDE_NAVIGATION) == 0) {
                    decor.removeCallbacks(rehideBars)
                    decor.postDelayed(rehideBars, REHIDE_MS)
                }
            }
        }
    }

    private fun hideSystemBars() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.R) {
            window.insetsController?.let {
                it.hide(WindowInsets.Type.systemBars())
                it.systemBarsBehavior = WindowInsetsController.BEHAVIOR_SHOW_TRANSIENT_BARS_BY_SWIPE
            }
        } else {
            @Suppress("DEPRECATION")
            window.decorView.systemUiVisibility = (View.SYSTEM_UI_FLAG_IMMERSIVE_STICKY
                or View.SYSTEM_UI_FLAG_FULLSCREEN
                or View.SYSTEM_UI_FLAG_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_STABLE
                or View.SYSTEM_UI_FLAG_LAYOUT_HIDE_NAVIGATION
                or View.SYSTEM_UI_FLAG_LAYOUT_FULLSCREEN)
        }
    }

    private fun prefs() = getSharedPreferences("terminal_rf", Context.MODE_PRIVATE)
    private fun savedUrl() = prefs().getString(KEY_URL, "") ?: ""

    private fun askUrl(firstRun: Boolean) {
        if (dialogOpen) return
        dialogOpen = true
        val input = EditText(this).apply {
            inputType = InputType.TYPE_CLASS_TEXT or InputType.TYPE_TEXT_VARIATION_URI
            setText(savedUrl().ifEmpty { "http://" })
            setSelection(text.length)
        }
        val dialog = AlertDialog.Builder(this)
            .setTitle("Dirección del servidor")
            .setMessage("Ejemplo: http://192.168.1.50:8000/modern")
            .setView(input)
            .setCancelable(!firstRun)
            .setPositiveButton("Guardar") { _, _ ->
                val url = normalizeUrl(input.text.toString())
                if (url.isNotEmpty()) { // blank: keep the old URL (or ask again on first run)
                    prefs().edit().putString(KEY_URL, url).apply()
                    webView.loadUrl(url)
                }
            }
            // Swallow Back/ESC: a long press opens this dialog with the key still held, and its
            // release would otherwise cancel it at once. "Cancelar" closes it.
            .setOnKeyListener { _, keyCode, _ -> isBackOrEsc(keyCode) }
            .setOnDismissListener {
                dialogOpen = false
                hideSystemBars()
                if (savedUrl().isEmpty()) askUrl(firstRun = true) // no URL yet: keep asking
            }
        if (!firstRun) dialog.setNegativeButton("Cancelar", null)
        dialog.show()
    }

    private fun showConnectionError(detail: String) {
        if (dialogOpen) return
        dialogOpen = true
        AlertDialog.Builder(this)
            .setTitle("Sin conexión con el servidor")
            .setMessage("${savedUrl()}\n\n$detail")
            .setCancelable(false)
            .setPositiveButton("Reintentar") { _, _ -> webView.loadUrl(savedUrl()) }
            .setNegativeButton("Cambiar dirección") { _, _ -> webView.post { askUrl(firstRun = false) } }
            .setOnDismissListener { dialogOpen = false; hideSystemBars() }
            .show()
    }

    override fun onResume() {
        super.onResume()
        webView.onResume()
        hideSystemBars()
    }

    override fun onPause() {
        webView.onPause()
        super.onPause()
    }

    companion object {
        private const val KEY_URL = "server_url"
        private const val LONG_PRESS_MS = 800L
        private const val REHIDE_MS = 1500L

        // Same keydown the pages already map to {type:"key",name:"ESC"} (app.js, modern.js).
        // Checked against /, /modern and /modern2 by tests/android_esc.js.
        const val ESC_JS = "(function(){var t=document.activeElement||document.body||document;" +
            "t.dispatchEvent(new KeyboardEvent('keydown',{key:'Escape',code:'Escape',bubbles:true,cancelable:true}));})()"

        fun normalizeUrl(raw: String): String {
            val url = raw.trim()
            if (url.isEmpty() || url == "http://" || url == "https://") return ""
            return if (url.startsWith("http://") || url.startsWith("https://")) url else "http://$url"
        }
    }
}
