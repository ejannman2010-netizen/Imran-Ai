import JSZip from 'jszip';

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    a.remove();
    URL.revokeObjectURL(url);
  }, 500);
}

function escapeXml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

function sanitizeUrl(raw: string): string {
  const trimmed = raw.trim();
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol === 'https:' || parsed.protocol === 'http:') {
      return parsed.toString().replace(/\/$/, '');
    }
  } catch {
    // fallback handled below
  }
  return 'https://imran-ai-technology.ai.studio';
}

export async function downloadAndroidApkZip(opts: {
  appUrl: string;
  appName?: string;
  packageId?: string;
}): Promise<{ filename: string; size: number; fileCount: number }> {
  const appUrl = sanitizeUrl(opts.appUrl);
  const appName = (opts.appName || 'IMRAN AI').trim().slice(0, 40) || 'IMRAN AI';
  const packageId = /^[a-z][a-z0-9_]*(\.[a-z][a-z0-9_]*){2,}$/.test(opts.packageId || '')
    ? (opts.packageId as string)
    : 'com.imranai.app';
  const pkgPath = packageId.replace(/\./g, '/');

  const zip = new JSZip();

  zip.file(
    'settings.gradle',
    `pluginManagement {
    repositories {
        google()
        maven {
            name = 'GoogleMavenCentralEU'
            url = uri('https://maven-central-eu.storage-download.googleapis.com/maven2/')
        }
        maven {
            name = 'GoogleMavenCentralUS'
            url = uri('https://maven-central.storage-download.googleapis.com/maven2/')
        }
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
        maven {
            name = 'GoogleMavenCentralEU'
            url = uri('https://maven-central-eu.storage-download.googleapis.com/maven2/')
        }
        maven {
            name = 'GoogleMavenCentralUS'
            url = uri('https://maven-central.storage-download.googleapis.com/maven2/')
        }
        mavenCentral()
    }
}
rootProject.name = "IMRAN-AI"
include ':app'
`
  );

  zip.file(
    'build.gradle',
    `plugins {
    id 'com.android.application' version '8.7.3' apply false
}
`
  );

  zip.file(
    'gradle.properties',
    `org.gradle.jvmargs=-Xmx2048m -Dfile.encoding=UTF-8
org.gradle.caching=true
org.gradle.parallel=true
android.useAndroidX=true
android.nonTransitiveRClass=true
systemProp.org.gradle.internal.http.connectionTimeout=60000
systemProp.org.gradle.internal.http.socketTimeout=60000
`
  );

  zip.file(
    'app/build.gradle',
    `plugins {
    id 'com.android.application'
}

android {
    namespace '${packageId}'
    compileSdk 35

    defaultConfig {
        applicationId '${packageId}'
        minSdk 28
        targetSdk 35
        versionCode 4
        versionName '1.3.0'
    }

    buildTypes {
        release {
            minifyEnabled false
            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'
        }
        debug {
            applicationIdSuffix ''
            debuggable true
        }
    }

    compileOptions {
        sourceCompatibility JavaVersion.VERSION_17
        targetCompatibility JavaVersion.VERSION_17
    }

    lint {
        abortOnError false
        checkReleaseBuilds false
    }
}

dependencies {
    implementation 'androidx.appcompat:appcompat:1.7.0'
    implementation 'com.google.android.material:material:1.12.0'
    implementation 'androidx.webkit:webkit:1.12.1'
}
`
  );

  zip.file(
    'app/proguard-rules.pro',
    `# IMRAN AI WebView ProGuard Rules
-keepclassmembers class * {
    @android.webkit.JavascriptInterface <methods>;
}
`
  );

  zip.file(
    'app/src/main/res/xml/network_security_config.xml',
    `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
    <base-config cleartextTrafficPermitted="false">
        <trust-anchors>
            <certificates src="system" />
        </trust-anchors>
    </base-config>
</network-security-config>
`
  );

  zip.file(
    'app/src/main/AndroidManifest.xml',
    `<?xml version="1.0" encoding="utf-8"?>
<manifest xmlns:android="http://schemas.android.com/apk/res/android">

    <uses-permission android:name="android.permission.INTERNET" />
    <uses-permission android:name="android.permission.ACCESS_NETWORK_STATE" />
    <uses-permission android:name="android.permission.RECORD_AUDIO" />
    <uses-permission android:name="android.permission.MODIFY_AUDIO_SETTINGS" />
    <uses-permission android:name="android.permission.CAMERA" />

    <uses-feature android:name="android.hardware.camera" android:required="false" />
    <uses-feature android:name="android.hardware.microphone" android:required="false" />
    <uses-feature android:name="android.hardware.touchscreen" android:required="false" />
    <uses-feature android:name="android.software.leanback" android:required="false" />

    <supports-screens
        android:smallScreens="true"
        android:normalScreens="true"
        android:largeScreens="true"
        android:xlargeScreens="true"
        android:anyDensity="true" />

    <application
        android:allowBackup="true"
        android:hardwareAccelerated="true"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:networkSecurityConfig="@xml/network_security_config"
        android:resizeableActivity="true"
        android:supportsRtl="true"
        android:theme="@style/Theme.ImranAI"
        android:usesCleartextTraffic="false">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:resizeableActivity="true"
            android:launchMode="singleTask"
            android:configChanges="orientation|screenSize|keyboardHidden|smallestScreenSize|screenLayout|density|uiMode"
            android:windowSoftInputMode="adjustResize">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
                <category android:name="android.intent.category.LEANBACK_LAUNCHER" />
            </intent-filter>
        </activity>
    </application>
</manifest>
`
  );

  zip.file(
    'app/src/main/res/values/strings.xml',
    `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <string name="app_name">${escapeXml(appName)}</string>
    <string name="app_url">${escapeXml(appUrl)}</string>
</resources>
`
  );

  zip.file(
    'app/src/main/res/values/styles.xml',
    `<?xml version="1.0" encoding="utf-8"?>
<resources>
    <style name="Theme.ImranAI" parent="Theme.Material3.Dark.NoActionBar">
        <item name="android:windowBackground">#09090B</item>
        <item name="android:statusBarColor">#09090B</item>
        <item name="android:navigationBarColor">#09090B</item>
        <item name="colorPrimary">#7C3AED</item>
        <item name="colorSecondary">#A78BFA</item>
    </style>
</resources>
`
  );

  zip.file(
    'app/src/main/res/layout/activity_main.xml',
    `<?xml version="1.0" encoding="utf-8"?>
<FrameLayout xmlns:android="http://schemas.android.com/apk/res/android"
    android:id="@+id/rootContainer"
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="#09090B"
    android:fitsSystemWindows="true">

    <WebView
        android:id="@+id/webview"
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:background="#09090B"
        android:visibility="invisible" />

    <ProgressBar
        android:id="@+id/progressBar"
        style="?android:attr/progressBarStyleHorizontal"
        android:layout_width="match_parent"
        android:layout_height="3dp"
        android:indeterminate="false"
        android:max="100"
        android:progressTint="#8B5CF6"
        android:progressBackgroundTint="#18181B"
        android:visibility="gone" />

    <LinearLayout
        android:id="@+id/loadingOverlay"
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:background="#09090B"
        android:gravity="center"
        android:orientation="vertical"
        android:padding="28dp">

        <ImageView
            android:layout_width="76dp"
            android:layout_height="76dp"
            android:contentDescription="@string/app_name"
            android:src="@mipmap/ic_launcher" />

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginTop="16dp"
            android:text="${escapeXml(appName)}"
            android:textColor="#FFFFFF"
            android:textSize="22sp"
            android:textStyle="bold" />

        <TextView
            android:id="@+id/loadingStatus"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginTop="6dp"
            android:text="Memuatkan ruang sembang..."
            android:textColor="#A78BFA"
            android:textSize="13sp" />

        <ProgressBar
            android:layout_width="32dp"
            android:layout_height="32dp"
            android:layout_marginTop="18dp"
            android:indeterminateTint="#8B5CF6" />

        <Button
            android:id="@+id/slowRetryButton"
            android:layout_width="wrap_content"
            android:layout_height="44dp"
            android:layout_marginTop="20dp"
            android:backgroundTint="#7C3AED"
            android:paddingStart="24dp"
            android:paddingEnd="24dp"
            android:text="Cuba Semula"
            android:textAllCaps="false"
            android:textColor="#FFFFFF"
            android:visibility="gone" />
    </LinearLayout>

    <LinearLayout
        android:id="@+id/errorOverlay"
        android:layout_width="match_parent"
        android:layout_height="match_parent"
        android:background="#09090B"
        android:gravity="center"
        android:orientation="vertical"
        android:padding="28dp"
        android:visibility="gone">

        <ImageView
            android:layout_width="64dp"
            android:layout_height="64dp"
            android:contentDescription="@string/app_name"
            android:src="@mipmap/ic_launcher" />

        <TextView
            android:id="@+id/errorTitle"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginTop="18dp"
            android:gravity="center"
            android:text="Sambungan Internet Gagal"
            android:textColor="#FFFFFF"
            android:textSize="20sp"
            android:textStyle="bold" />

        <TextView
            android:id="@+id/errorMessage"
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginTop="8dp"
            android:gravity="center"
            android:maxWidth="340dp"
            android:text="Tidak dapat membuka IMRAN AI buat masa ini. Sila pastikan Wi-Fi atau data mudah alih anda aktif, kemudian cuba semula."
            android:textColor="#A1A1AA"
            android:textSize="14sp" />

        <LinearLayout
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginTop="22dp"
            android:gravity="center"
            android:orientation="horizontal">

            <Button
                android:id="@+id/retryButton"
                android:layout_width="wrap_content"
                android:layout_height="46dp"
                android:backgroundTint="#7C3AED"
                android:focusable="true"
                android:paddingStart="24dp"
                android:paddingEnd="24dp"
                android:text="Cuba Semula"
                android:textAllCaps="false"
                android:textColor="#FFFFFF" />

            <Button
                android:id="@+id/settingsButton"
                android:layout_width="wrap_content"
                android:layout_height="46dp"
                android:layout_marginStart="10dp"
                android:backgroundTint="#27272A"
                android:focusable="true"
                android:paddingStart="18dp"
                android:paddingEnd="18dp"
                android:text="Tetapan Wi-Fi"
                android:textAllCaps="false"
                android:textColor="#E4E4E7" />
        </LinearLayout>

        <Button
            android:id="@+id/changeUrlButton"
            android:layout_width="wrap_content"
            android:layout_height="40dp"
            android:layout_marginTop="10dp"
            android:backgroundTint="#18181B"
            android:focusable="true"
            android:paddingStart="18dp"
            android:paddingEnd="18dp"
            android:text="Tukar URL Pelayan"
            android:textAllCaps="false"
            android:textColor="#A78BFA"
            android:textSize="13sp" />

        <TextView
            android:layout_width="wrap_content"
            android:layout_height="wrap_content"
            android:layout_marginTop="24dp"
            android:text="IMRAN AI Technologies · imranaitechnologies@gmail.com"
            android:textColor="#52525B"
            android:textSize="11sp" />
    </LinearLayout>
</FrameLayout>
`
  );

  zip.file(
    `app/src/main/java/${pkgPath}/MainActivity.java`,
    `package ${packageId};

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
`
  );

  zip.file(
    '.github/workflows/build-apk.yml',
    `name: Bina APK IMRAN AI

on:
  push:
    branches: [ main, master ]
    tags: [ 'v*' ]
  workflow_dispatch:

permissions:
  contents: write

jobs:
  build-android-apk:
    runs-on: ubuntu-latest
    steps:
      - name: Checkout Kod
        uses: actions/checkout@v4

      - name: Sediakan Java 17
        uses: actions/setup-java@v4
        with:
          distribution: 'temurin'
          java-version: '17'

      - name: Sediakan Android SDK (cmdline-tools, platform-tools, API 35)
        uses: android-actions/setup-android@v4
        with:
          packages: 'platform-tools platforms;android-35 build-tools;35.0.0'

      - name: Terima Lesen & Sahkan Android SDK
        run: |
          yes | sdkmanager --licenses > /dev/null 2>&1 || true
          sdkmanager --list_installed

      - name: Sediakan Gradle 8.9
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: '8.9'
          cache-read-only: \${{ github.ref != 'refs/heads/main' && github.ref != 'refs/heads/master' }}

      - name: Bina Debug APK (Android 9+ / minSdk 28)
        run: gradle assembleDebug --no-daemon --build-cache

      - name: Sahkan Fail APK & Bina IMRAN-AI-APK.zip
        run: |
          mkdir -p dist-apk
          test -s app/build/outputs/apk/debug/app-debug.apk || exit 1
          cp app/build/outputs/apk/debug/app-debug.apk dist-apk/IMRAN-AI.apk
          cd dist-apk
          zip -9 IMRAN-AI-APK.zip IMRAN-AI.apk
          unzip -t IMRAN-AI-APK.zip

      - name: Muat Naik Artifak APK Terus (Tanpa ZIP / Tanpa Ekstrak)
        uses: actions/upload-artifact@v7
        with:
          path: dist-apk/IMRAN-AI.apk
          archive: false
          retention-days: 30

      - name: Muat Naik Artifak APK & ZIP
        uses: actions/upload-artifact@v4
        with:
          name: IMRAN-AI-APK
          path: |
            dist-apk/IMRAN-AI.apk
            dist-apk/IMRAN-AI-APK.zip
          retention-days: 30

      - name: Terbit Pautan Muat Turun Terus APK (GitHub Releases)
        uses: softprops/action-gh-release@v2
        with:
          tag_name: \${{ startsWith(github.ref, 'refs/tags/v') && github.ref_name || 'latest' }}
          name: \${{ startsWith(github.ref, 'refs/tags/v') && format('IMRAN AI {0}', github.ref_name) || format('IMRAN AI APK Terkini (#{0})', github.run_number) }}
          target_commitish: \${{ github.sha }}
          make_latest: 'true'
          files: |
            dist-apk/IMRAN-AI.apk
            dist-apk/IMRAN-AI-APK.zip
          body: |
            **Muat turun terus fail APK tanpa perlu ekstrak ZIP:**
            - [Muat Turun IMRAN-AI.apk (Terus)](https://github.com/\${{ github.repository }}/releases/latest/download/IMRAN-AI.apk)

            Pilihan sandaran (ZIP):
            - [Muat Turun IMRAN-AI-APK.zip](https://github.com/\${{ github.repository }}/releases/latest/download/IMRAN-AI-APK.zip)
          generate_release_notes: false
`
  );

  zip.file(
    'README-PANDUAN-APK.md',
    `# Panduan Bina & Muat Turun APK ${appName}

Organisasi: **IMRAN AI Technologies** (imranaitechnologies@gmail.com)
- **URL Aplikasi:** \`${appUrl}\`
- **Package ID:** \`${packageId}\`
- **Keserasian:** Android 9.0 (API 28) dan ke atas (telefon, tablet, foldable & Android TV Box)

## Cara 1: Pautan Muat Turun Terus APK di GitHub (Tanpa Ekstrak ZIP)
1. Ekstrak fail \`IMRAN-AI-Android-APK.zip\` dan muat naik semua fail & folder (termasuk \`.github/workflows/build-apk.yml\`) ke repositori GitHub anda.
2. Buka tab **Actions** > **Bina APK IMRAN AI** dan tunggu tanda hijau selesai.
3. Fail **IMRAN-AI.apk** akan diterbitkan terus di **Releases > Latest** — kongsi pautan terus ini untuk muat turun tanpa ekstrak:
   \`https://github.com/NAMA-PENGGUNA/NAMA-REPO/releases/latest/download/IMRAN-AI.apk\`

## Cara 2: Bina Melalui Android Studio
1. Ekstrak ZIP ini ke komputer anda.
2. Buka folder di Android Studio > tunggu Gradle Sync selesai.
3. Pilih **Build > Build Bundle(s) / APK(s) > Build APK(s)**.
`
  );

  const iconTargets = [
    { src: '/pwa-192x192.png', dest: 'app/src/main/res/mipmap-mdpi/ic_launcher.png' },
    { src: '/pwa-192x192.png', dest: 'app/src/main/res/mipmap-hdpi/ic_launcher.png' },
    { src: '/pwa-192x192.png', dest: 'app/src/main/res/mipmap-xhdpi/ic_launcher.png' },
    { src: '/pwa-512x512.png', dest: 'app/src/main/res/mipmap-xxhdpi/ic_launcher.png' },
    { src: '/pwa-512x512.png', dest: 'app/src/main/res/mipmap-xxxhdpi/ic_launcher.png' },
  ];
  for (const icon of iconTargets) {
    try {
      const resp = await fetch(icon.src);
      if (resp.ok) {
        const buf = await resp.arrayBuffer();
        zip.file(icon.dest, buf);
      }
    } catch {
      // skip if offline
    }
  }

  const blob = await zip.generateAsync({ type: 'blob', compression: 'DEFLATE' });
  const filename = 'IMRAN-AI-Android-APK.zip';
  triggerDownload(blob, filename);

  return {
    filename,
    size: blob.size,
    fileCount: Object.keys(zip.files).length,
  };
}
