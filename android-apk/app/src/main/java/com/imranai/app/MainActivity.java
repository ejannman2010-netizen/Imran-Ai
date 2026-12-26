package com.imranai.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.AlertDialog;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.PackageManager;
import android.graphics.Bitmap;
import android.graphics.Color;
import android.net.ConnectivityManager;
import android.net.Network;
import android.net.NetworkCapabilities;
import android.net.Uri;
import android.net.http.SslError;
import android.os.Bundle;
import android.os.Environment;
import android.os.Handler;
import android.os.Looper;
import android.provider.Settings;
import android.text.InputType;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.RenderProcessGoneDetail;
import android.webkit.SslErrorHandler;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceError;
import android.webkit.WebResourceRequest;
import android.webkit.WebResourceResponse;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.Button;
import android.widget.EditText;
import android.widget.LinearLayout;
import android.widget.ProgressBar;
import android.widget.TextView;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;
import androidx.core.view.WindowCompat;
import androidx.core.view.WindowInsetsControllerCompat;

public class MainActivity extends AppCompatActivity {
    private static final long SLOW_LOAD_TIMEOUT_MS = 12000L;
    private static final String PREFS_NAME = "imran_ai_prefs";
    private static final String KEY_CUSTOM_URL = "custom_app_url";

    private WebView webView;
    private ProgressBar progressBar;
    private LinearLayout loadingOverlay;
    private LinearLayout errorOverlay;
    private TextView loadingStatus;
    private TextView errorTitle;
    private TextView errorMessage;
    private Button slowRetryButton;

    private ValueCallback<Uri[]> filePathCallback;
    private PermissionRequest pendingWebPermission;
    private String appUrl = "";
    private String defaultAppUrl = "";
    private String appOriginHost = "";
    private boolean pageFailed = false;
    private boolean initialLoadDone = false;
    private int lastHttpStatus = 0;

    private final Handler mainHandler = new Handler(Looper.getMainLooper());
    private final Runnable slowLoadRunnable = () -> {
        if (!initialLoadDone && loadingOverlay != null && loadingOverlay.getVisibility() == View.VISIBLE) {
            if (loadingStatus != null) {
                loadingStatus.setText("Sambungan agak perlahan. Anda boleh tunggu atau cuba semula.");
            }
            if (slowRetryButton != null) {
                slowRetryButton.setVisibility(View.VISIBLE);
            }
        }
    };

    private final ActivityResultLauncher<Intent> fileChooserLauncher =
            registerForActivityResult(new ActivityResultContracts.StartActivityForResult(), result -> {
                if (filePathCallback == null) return;
                Uri[] results = null;
                if (result.getResultCode() == RESULT_OK && result.getData() != null) {
                    Intent data = result.getData();
                    if (data.getClipData() != null) {
                        int count = data.getClipData().getItemCount();
                        results = new Uri[count];
                        for (int i = 0; i < count; i++) {
                            results[i] = data.getClipData().getItemAt(i).getUri();
                        }
                    } else if (data.getData() != null) {
                        results = new Uri[]{data.getData()};
                    }
                }
                filePathCallback.onReceiveValue(results);
                filePathCallback = null;
            });

    private final ActivityResultLauncher<String[]> runtimePermLauncher =
            registerForActivityResult(new ActivityResultContracts.RequestMultiplePermissions(), grants -> {
                if (pendingWebPermission != null) {
                    boolean granted = false;
                    for (Boolean val : grants.values()) {
                        if (Boolean.TRUE.equals(val)) granted = true;
                    }
                    try {
                        if (granted) {
                            pendingWebPermission.grant(pendingWebPermission.getResources());
                        } else {
                            pendingWebPermission.deny();
                        }
                    } catch (Exception ignored) {
                    }
                    pendingWebPermission = null;
                }
            });

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        // Ensure white system bar icons on dark #09090B background and non-overlapping system bars
        WindowCompat.setDecorFitsSystemWindows(getWindow(), true);
        WindowInsetsControllerCompat controller = new WindowInsetsControllerCompat(getWindow(), getWindow().getDecorView());
        controller.setAppearanceLightStatusBars(false);
        controller.setAppearanceLightNavigationBars(false);

        try {
            setContentView(R.layout.activity_main);
        } catch (Throwable t) {
            showFallbackCrashError();
            return;
        }

        loadingOverlay = findViewById(R.id.loadingOverlay);
        errorOverlay = findViewById(R.id.errorOverlay);
        loadingStatus = findViewById(R.id.loadingStatus);
        errorTitle = findViewById(R.id.errorTitle);
        errorMessage = findViewById(R.id.errorMessage);
        slowRetryButton = findViewById(R.id.slowRetryButton);
        progressBar = findViewById(R.id.progressBar);
        Button retryButton = findViewById(R.id.retryButton);
        Button settingsButton = findViewById(R.id.settingsButton);
        Button changeUrlButton = findViewById(R.id.changeUrlButton);

        defaultAppUrl = getString(R.string.app_url);
        SharedPreferences prefs = getSharedPreferences(PREFS_NAME, MODE_PRIVATE);
        String savedUrl = prefs.getString(KEY_CUSTOM_URL, "");
        // Auto-migrate away from stale preview Cloud Run URLs saved in earlier versions
        if (savedUrl != null && (savedUrl.contains("ais-pre-uoskdpvuvwdkgyx5c6r552") || savedUrl.contains("ais-dev-uoskdpvuvwdkgyx5c6r552"))) {
            prefs.edit().remove(KEY_CUSTOM_URL).apply();
            savedUrl = "";
        }
        setActiveAppUrl(isValidHttpsUrl(savedUrl) ? savedUrl : defaultAppUrl);

        retryButton.setOnClickListener(v -> loadAppSafely(true));
        slowRetryButton.setOnClickListener(v -> loadAppSafely(true));
        settingsButton.setOnClickListener(v -> {
            try {
                startActivity(new Intent(Settings.ACTION_WIRELESS_SETTINGS));
            } catch (Exception e) {
                try {
                    startActivity(new Intent(Settings.ACTION_SETTINGS));
                } catch (Exception ignored) {
                }
            }
        });
        if (changeUrlButton != null) {
            changeUrlButton.setOnClickListener(v -> showChangeUrlDialog());
        }

        try {
            webView = findViewById(R.id.webview);
            configureWebView(webView);
        } catch (Throwable t) {
            showErrorScreen(
                    "Komponen Pelayar Tidak Tersedia",
                    "Sila kemas kini Android System WebView melalui Google Play Store, kemudian buka semula IMRAN AI."
            );
            return;
        }

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (webView != null && webView.getVisibility() == View.VISIBLE && webView.canGoBack()) {
                    webView.goBack();
                } else {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                }
            }
        });

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
            if (!isNetworkAvailable()) {
                showErrorScreen(
                        "Tiada Sambungan Internet",
                        "Sambungan rangkaian terputus. Sila hidupkan Wi-Fi atau data mudah alih anda, kemudian tekan Cuba Semula."
                );
            } else {
                String current = webView.getUrl();
                if (current == null || current.isEmpty() || "about:blank".equals(current)) {
                    loadAppSafely(false);
                } else {
                    showContent();
                }
            }
        } else {
            loadAppSafely(false);
        }
    }

    private void setActiveAppUrl(@NonNull String url) {
        appUrl = url.trim().replaceAll("/+$", "");
        Uri parsed = Uri.parse(appUrl);
        appOriginHost = parsed.getHost() != null ? parsed.getHost() : "";
    }

    private boolean isValidHttpsUrl(String url) {
        if (url == null) return false;
        String trimmed = url.trim();
        if (!trimmed.startsWith("https://")) return false;
        Uri u = Uri.parse(trimmed);
        return u.getHost() != null && !u.getHost().isEmpty();
    }

    private void showChangeUrlDialog() {
        final EditText input = new EditText(this);
        input.setInputType(InputType.TYPE_CLASS_TEXT | InputType.TYPE_TEXT_VARIATION_URI);
        input.setHint("https://imran-ai-technology.ai.studio");
        input.setText(appUrl);
        input.setTextColor(Color.WHITE);
        input.setHintTextColor(Color.parseColor("#71717A"));
        input.setSingleLine(true);

        int pad = (int) (20 * getResources().getDisplayMetrics().density);
        LinearLayout container = new LinearLayout(this);
        container.setOrientation(LinearLayout.VERTICAL);
        container.setPadding(pad, pad / 2, pad, 0);
        container.addView(input);

        new AlertDialog.Builder(this)
                .setTitle("Tukar URL Pelayan IMRAN AI")
                .setMessage("Masukkan alamat HTTPS aplikasi IMRAN AI yang aktif (selepas tekan Publish).")
                .setView(container)
                .setPositiveButton("Simpan & Buka", (dialog, which) -> {
                    String next = input.getText() != null ? input.getText().toString().trim() : "";
                    if (!isValidHttpsUrl(next)) {
                        Toast.makeText(this, "URL mesti bermula dengan https://", Toast.LENGTH_LONG).show();
                        return;
                    }
                    getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
                            .edit()
                            .putString(KEY_CUSTOM_URL, next)
                            .apply();
                    setActiveAppUrl(next);
                    loadAppSafely(false);
                })
                .setNeutralButton("Reset Asal", (dialog, which) -> {
                    getSharedPreferences(PREFS_NAME, MODE_PRIVATE)
                            .edit()
                            .remove(KEY_CUSTOM_URL)
                            .apply();
                    setActiveAppUrl(defaultAppUrl);
                    loadAppSafely(false);
                })
                .setNegativeButton("Batal", null)
                .show();
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void configureWebView(@NonNull WebView wv) {
        wv.setBackgroundColor(Color.parseColor("#09090B"));
        // Do NOT force View.LAYER_TYPE_HARDWARE on WebView: Android 9/10 budget GPUs and TV boxes
        // frequently render an all-black surface when wrapped in an extra hardware FBO layer.

        try {
            CookieManager cm = CookieManager.getInstance();
            cm.setAcceptCookie(true);
            cm.setAcceptThirdPartyCookies(wv, true);
        } catch (Exception ignored) {
        }

        WebSettings settings = wv.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);
        settings.setSupportMultipleWindows(false);
        settings.setTextZoom(100);
        settings.setDefaultTextEncodingName("UTF-8");
        settings.setMixedContentMode(WebSettings.MIXED_CONTENT_NEVER_ALLOW);

        wv.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                if (url == null) return false;
                String scheme = url.getScheme() != null ? url.getScheme().toLowerCase() : "";
                if ("mailto".equals(scheme) || "tel".equals(scheme)) {
                    try {
                        startActivity(new Intent(Intent.ACTION_VIEW, url));
                    } catch (Exception ignored) {
                    }
                    return true;
                }
                String host = url.getHost() != null ? url.getHost() : "";
                if (host.equalsIgnoreCase(appOriginHost)
                        || host.equalsIgnoreCase("imran-ai-technology.ai.studio")
                        || host.endsWith(".ai.studio")
                        || host.endsWith("firebaseapp.com")
                        || host.endsWith("accounts.google.com")
                        || host.endsWith("gstatic.com")) {
                    return false;
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, url));
                } catch (Exception ignored) {
                }
                return true;
            }

            @Override
            public void onPageStarted(WebView view, String url, Bitmap favicon) {
                if (url != null && url.startsWith("about:blank")) {
                    return;
                }
                pageFailed = false;
                super.onPageStarted(view, url, favicon);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (pageFailed || url == null || url.startsWith("about:blank")) return;
                // Detect empty body OR Chromium's built-in black-text error page (ERR_HTTP_RESPONSE_CODE_FAILURE)
                view.evaluateJavascript(
                        "(function(){var t=(document.body&&document.body.innerText||'').trim();var bad=t.indexOf('ERR_HTTP_RESPONSE_CODE_FAILURE')!==-1||t.indexOf('Halaman web tidak tersedia')!==-1||t.indexOf('Webpage not available')!==-1;var h=(document.getElementById('root')&&document.getElementById('root').innerHTML||'').length;return bad?'ERROR_PAGE':(t.length>0||h>40?'OK':'EMPTY');})()",
                        result -> {
                            if (pageFailed) return;
                            if ("\"OK\"".equals(result)) {
                                initialLoadDone = true;
                                mainHandler.removeCallbacks(slowLoadRunnable);
                                showContent();
                            } else if ("\"ERROR_PAGE\"".equals(result)) {
                                pageFailed = true;
                                mainHandler.removeCallbacks(slowLoadRunnable);
                                showErrorScreen(
                                        "Pelayan Aplikasi Tidak Tersedia",
                                        "Alamat pelayan memulangkan ralat atau belum diterbitkan (" + appOriginHost + "). Sila pastikan aplikasi telah di-Publish atau tekan Tukar URL Pelayan."
                                );
                            } else {
                                mainHandler.postDelayed(() -> {
                                    if (pageFailed || initialLoadDone || webView == null) return;
                                    webView.evaluateJavascript(
                                            "(function(){var t=(document.body&&document.body.innerText||'').trim();var bad=t.indexOf('ERR_HTTP_RESPONSE_CODE_FAILURE')!==-1||t.indexOf('Halaman web tidak tersedia')!==-1;return bad?'ERROR_PAGE':(t.length>0?'OK':'EMPTY');})()",
                                            retryResult -> {
                                                if (pageFailed) return;
                                                if ("\"OK\"".equals(retryResult)) {
                                                    initialLoadDone = true;
                                                    mainHandler.removeCallbacks(slowLoadRunnable);
                                                    showContent();
                                                } else {
                                                    if (lastHttpStatus >= 400) return;
                                                    pageFailed = true;
                                                    mainHandler.removeCallbacks(slowLoadRunnable);
                                                    showErrorScreen(
                                                            "Pelayan Tidak Memulangkan Aplikasi",
                                                            "Alamat " + appOriginHost + " memulangkan halaman kosong (mungkin belum di-Publish / HTTP 404). Tekan Tukar URL Pelayan dan masukkan URL selepas Publish."
                                                    );
                                                }
                                            }
                                    );
                                }, 1800L);
                            }
                        }
                );
            }

            @Override
            public void onReceivedError(WebView view, WebResourceRequest request, WebResourceError error) {
                super.onReceivedError(view, request, error);
                if (request != null && request.isForMainFrame()) {
                    pageFailed = true;
                    mainHandler.removeCallbacks(slowLoadRunnable);
                    showErrorScreen(
                            "Sambungan Internet Gagal",
                            "Tidak dapat mencapai pelayan IMRAN AI. Pastikan Wi-Fi atau data mudah alih anda berfungsi, kemudian tekan Cuba Semula."
                    );
                }
            }

            @Override
            public void onReceivedHttpError(WebView view, WebResourceRequest request, WebResourceResponse errorResponse) {
                super.onReceivedHttpError(view, request, errorResponse);
                if (request != null && request.isForMainFrame() && errorResponse != null && errorResponse.getStatusCode() >= 400) {
                    int code = errorResponse.getStatusCode();
                    lastHttpStatus = code;
                    pageFailed = true;
                    mainHandler.removeCallbacks(slowLoadRunnable);
                    if (code == 404) {
                        showErrorScreen(
                                "Pelayan Aplikasi Belum Tersedia (404)",
                                "Alamat " + appOriginHost + " belum aktif (HTTP 404). Sila tekan Publish pada aplikasi web IMRAN AI, kemudian tekan Cuba Semula atau Tukar URL Pelayan."
                        );
                    } else if (code >= 500) {
                        showErrorScreen(
                                "Pelayan Sedang Diselenggara (" + code + ")",
                                "Pelayan memulangkan ralat sementara (" + code + "). Sila cuba semula sebentar lagi."
                        );
                    } else {
                        showErrorScreen(
                                "Akses Pelayan Gagal (" + code + ")",
                                "Pelayan menolak permintaan (" + code + "). Sila semak sambungan atau tekan Tukar URL Pelayan."
                        );
                    }
                }
            }

            @Override
            public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                handler.cancel();
                pageFailed = true;
                mainHandler.removeCallbacks(slowLoadRunnable);
                showErrorScreen(
                        "Ralat Keselamatan Sambungan",
                        "Sambungan selamat HTTPS gagal disahkan. Sila semak tarikh dan masa peranti anda atau rangkaian Wi-Fi, kemudian cuba semula."
                );
            }

            @Override
            public boolean onRenderProcessGone(WebView view, RenderProcessGoneDetail detail) {
                mainHandler.post(() -> {
                    pageFailed = true;
                    initialLoadDone = false;
                    showErrorScreen(
                            "Aplikasi Perlu Dimuat Semula",
                            "Memori sistem telah membebaskan paparan buat sementara. Tekan Cuba Semula untuk membuka semula IMRAN AI."
                    );
                });
                return true;
            }
        });

        wv.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
                if (progressBar == null) return;
                if (newProgress < 100 && !pageFailed) {
                    progressBar.setVisibility(View.VISIBLE);
                    progressBar.setProgress(newProgress);
                } else {
                    progressBar.setVisibility(View.GONE);
                }
            }

            @Override
            public boolean onShowFileChooser(WebView view, ValueCallback<Uri[]> callback, FileChooserParams params) {
                if (filePathCallback != null) filePathCallback.onReceiveValue(null);
                filePathCallback = callback;
                try {
                    fileChooserLauncher.launch(params.createIntent());
                } catch (Exception e) {
                    filePathCallback = null;
                    Toast.makeText(MainActivity.this, "Pemilih fail tidak tersedia pada peranti ini.", Toast.LENGTH_SHORT).show();
                    return false;
                }
                return true;
            }

            @Override
            public void onPermissionRequest(@NonNull PermissionRequest request) {
                runOnUiThread(() -> {
                    boolean needMic = false;
                    boolean needCam = false;
                    for (String res : request.getResources()) {
                        if (PermissionRequest.RESOURCE_AUDIO_CAPTURE.equals(res)) needMic = true;
                        if (PermissionRequest.RESOURCE_VIDEO_CAPTURE.equals(res)) needCam = true;
                    }
                    boolean hasMic = !needMic || ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.RECORD_AUDIO) == PackageManager.PERMISSION_GRANTED;
                    boolean hasCam = !needCam || ContextCompat.checkSelfPermission(MainActivity.this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED;

                    if (hasMic && hasCam) {
                        request.grant(request.getResources());
                    } else {
                        pendingWebPermission = request;
                        runtimePermLauncher.launch(new String[]{
                                Manifest.permission.RECORD_AUDIO,
                                Manifest.permission.CAMERA
                        });
                    }
                });
            }
        });

        wv.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) -> {
            if (url == null || url.startsWith("blob:") || url.startsWith("data:")) {
                Toast.makeText(MainActivity.this, "Fail dijana terus di dalam aplikasi.", Toast.LENGTH_SHORT).show();
                return;
            }
            try {
                DownloadManager.Request req = new DownloadManager.Request(Uri.parse(url));
                req.setMimeType(mimeType);
                req.addRequestHeader("User-Agent", userAgent);
                String name = URLUtil.guessFileName(url, contentDisposition, mimeType);
                req.setTitle(name);
                req.setNotificationVisibility(DownloadManager.Request.VISIBILITY_VISIBLE_NOTIFY_COMPLETED);
                req.setDestinationInExternalPublicDir(Environment.DIRECTORY_DOWNLOADS, name);
                DownloadManager dm = (DownloadManager) getSystemService(DOWNLOAD_SERVICE);
                if (dm != null) dm.enqueue(req);
                Toast.makeText(MainActivity.this, "Memuat turun " + name, Toast.LENGTH_SHORT).show();
            } catch (Exception e) {
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
                } catch (Exception ignored) {
                }
            }
        });
    }

    private void loadAppSafely(boolean forceReload) {
        if (webView == null) return;
        if (!isNetworkAvailable()) {
            showErrorScreen(
                    "Tiada Sambungan Internet",
                    "Sila pastikan Wi-Fi atau data mudah alih anda aktif, kemudian tekan Cuba Semula untuk membuka IMRAN AI."
            );
            return;
        }
        pageFailed = false;
        initialLoadDone = false;
        lastHttpStatus = 0;
        if (errorOverlay != null) errorOverlay.setVisibility(View.GONE);
        if (loadingOverlay != null) loadingOverlay.setVisibility(View.VISIBLE);
        if (loadingStatus != null) loadingStatus.setText("Memuatkan ruang sembang...");
        if (slowRetryButton != null) slowRetryButton.setVisibility(View.GONE);
        webView.setVisibility(View.INVISIBLE);

        mainHandler.removeCallbacks(slowLoadRunnable);
        mainHandler.postDelayed(slowLoadRunnable, SLOW_LOAD_TIMEOUT_MS);

        if (forceReload) {
            try {
                webView.clearCache(false);
            } catch (Exception ignored) {
            }
            java.util.Map<String, String> headers = new java.util.HashMap<>();
            headers.put("Cache-Control", "no-cache");
            webView.loadUrl(appUrl, headers);
        } else {
            webView.loadUrl(appUrl);
        }
    }

    private void showContent() {
        if (errorOverlay != null) errorOverlay.setVisibility(View.GONE);
        if (loadingOverlay != null) loadingOverlay.setVisibility(View.GONE);
        if (webView != null) webView.setVisibility(View.VISIBLE);
    }

    private void showErrorScreen(String title, String message) {
        if (loadingOverlay != null) loadingOverlay.setVisibility(View.GONE);
        if (progressBar != null) progressBar.setVisibility(View.GONE);
        if (webView != null) {
            try {
                // Stop loading and clear Chromium's default black-text error page
                webView.stopLoading();
                webView.loadUrl("about:blank");
            } catch (Exception ignored) {
            }
            webView.setVisibility(View.GONE);
        }
        if (errorTitle != null) errorTitle.setText(title);
        if (errorMessage != null) errorMessage.setText(message);
        if (errorOverlay != null) errorOverlay.setVisibility(View.VISIBLE);
    }

    private void showFallbackCrashError() {
        TextView tv = new TextView(this);
        tv.setBackgroundColor(Color.parseColor("#09090B"));
        tv.setTextColor(Color.WHITE);
        tv.setPadding(64, 120, 64, 64);
        tv.setText("IMRAN AI tidak dapat dimulakan pada peranti ini. Sila kemas kini Android System WebView dan cuba semula.");
        setContentView(tv);
    }

    private boolean isNetworkAvailable() {
        try {
            ConnectivityManager cm = (ConnectivityManager) getSystemService(Context.CONNECTIVITY_SERVICE);
            if (cm == null) return false;
            Network active = cm.getActiveNetwork();
            if (active == null) return false;
            NetworkCapabilities caps = cm.getNetworkCapabilities(active);
            return caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET);
        } catch (Exception e) {
            return true;
        }
    }

    @Override
    protected void onSaveInstanceState(@NonNull Bundle outState) {
        super.onSaveInstanceState(outState);
        if (webView != null) webView.saveState(outState);
    }

    @Override
    protected void onResume() {
        super.onResume();
        if (webView != null) webView.onResume();
    }

    @Override
    protected void onPause() {
        try {
            CookieManager.getInstance().flush();
        } catch (Exception ignored) {
        }
        if (webView != null) webView.onPause();
        super.onPause();
    }

    @Override
    protected void onDestroy() {
        mainHandler.removeCallbacksAndMessages(null);
        if (webView != null) {
            try {
                webView.stopLoading();
                webView.destroy();
            } catch (Exception ignored) {
            }
            webView = null;
        }
        super.onDestroy();
    }
}
