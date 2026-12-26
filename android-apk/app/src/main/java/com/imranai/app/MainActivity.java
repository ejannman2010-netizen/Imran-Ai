package com.imranai.app;

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.DownloadManager;
import android.content.Context;
import android.content.Intent;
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

public class MainActivity extends AppCompatActivity {
    private static final long SLOW_LOAD_TIMEOUT_MS = 12000L;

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
    private String appOriginHost = "";
    private boolean pageFailed = false;
    private boolean initialLoadDone = false;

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

        appUrl = getString(R.string.app_url);
        Uri parsed = Uri.parse(appUrl);
        appOriginHost = parsed.getHost() != null ? parsed.getHost() : "";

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
                showContent();
            }
        } else {
            loadAppSafely(false);
        }
    }

    @SuppressLint("SetJavaScriptEnabled")
    private void configureWebView(@NonNull WebView wv) {
        wv.setBackgroundColor(Color.parseColor("#09090B"));
        // Do NOT force View.LAYER_TYPE_HARDWARE on WebView: Android 9/10 budget GPUs and TV boxes
        // frequently render an all-black surface when wrapped in an extra hardware FBO layer.
        // Application-level android:hardwareAccelerated="true" already accelerates Chromium safely.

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
                pageFailed = false;
                super.onPageStarted(view, url, favicon);
            }

            @Override
            public void onPageFinished(WebView view, String url) {
                super.onPageFinished(view, url);
                if (pageFailed) return;
                // Verify the loaded page actually contains visible content instead of a 0-byte or blank screen
                view.evaluateJavascript(
                        "(function(){var t=(document.body&&document.body.innerText||'').trim();var h=(document.getElementById('root')&&document.getElementById('root').innerHTML||'').length;return t.length>0||h>40;})()",
                        result -> {
                            if (pageFailed) return;
                            if ("true".equals(result)) {
                                initialLoadDone = true;
                                mainHandler.removeCallbacks(slowLoadRunnable);
                                showContent();
                            } else {
                                // Give SPA a brief extra grace period before showing retry screen
                                mainHandler.postDelayed(() -> {
                                    if (pageFailed || initialLoadDone || webView == null) return;
                                    webView.evaluateJavascript(
                                            "(function(){var t=(document.body&&document.body.innerText||'').trim();return t.length>0;})()",
                                            retryResult -> {
                                                if (pageFailed) return;
                                                if ("true".equals(retryResult)) {
                                                    initialLoadDone = true;
                                                    mainHandler.removeCallbacks(slowLoadRunnable);
                                                    showContent();
                                                } else {
                                                    pageFailed = true;
                                                    mainHandler.removeCallbacks(slowLoadRunnable);
                                                    showErrorScreen(
                                                            "Halaman Kosong Dikesan",
                                                            "Pelayan tidak memulangkan paparan aplikasi yang lengkap. Sila tekan Cuba Semula atau kemas kini Android System WebView."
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
                    pageFailed = true;
                    mainHandler.removeCallbacks(slowLoadRunnable);
                    if (code == 404) {
                        showErrorScreen(
                                "Pelayan Aplikasi Belum Tersedia (404)",
                                "Alamat pelayan IMRAN AI belum aktif atau sedang dikemas kini. Sila pastikan aplikasi telah diterbitkan (Publish), kemudian tekan Cuba Semula."
                        );
                    } else if (code >= 500) {
                        showErrorScreen(
                                "Pelayan Sedang Diselenggara (" + code + ")",
                                "Pelayan memulangkan ralat sementara (" + code + "). Sila cuba semula sebentar lagi."
                        );
                    } else {
                        showErrorScreen(
                                "Akses Pelayan Gagal (" + code + ")",
                                "Pelayan menolak permintaan (" + code + "). Sila semak sambungan atau log masuk semula, kemudian tekan Cuba Semula."
                        );
                    }
                }
            }

            @Override
            public void onReceivedSslError(WebView view, SslErrorHandler handler, SslError error) {
                // Never bypass SSL errors in production for user security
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
                // Recover cleanly from Android 9+ low-memory renderer kill instead of showing a permanent black screen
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
                if (newProgress < 100) {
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
        if (errorOverlay != null) errorOverlay.setVisibility(View.GONE);
        if (loadingOverlay != null) loadingOverlay.setVisibility(View.VISIBLE);
        if (loadingStatus != null) loadingStatus.setText("Memuatkan ruang sembang...");
        if (slowRetryButton != null) slowRetryButton.setVisibility(View.GONE);
        webView.setVisibility(View.INVISIBLE);

        mainHandler.removeCallbacks(slowLoadRunnable);
        mainHandler.postDelayed(slowLoadRunnable, SLOW_LOAD_TIMEOUT_MS);

        if (forceReload && webView.getUrl() != null && !webView.getUrl().isEmpty() && !"about:blank".equals(webView.getUrl())) {
            webView.reload();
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
        if (webView != null) webView.setVisibility(View.GONE);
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
            return caps != null && (
                    caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET) &&
                    caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_VALIDATED)
            ) || (caps != null && caps.hasCapability(NetworkCapabilities.NET_CAPABILITY_INTERNET));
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
