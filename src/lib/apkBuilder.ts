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
  return 'https://ais-pre-uoskdpvuvwdkgyx5c6r552-1019937991973.asia-southeast1.run.app';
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

  // Root Gradle config
  zip.file(
    'settings.gradle',
    `pluginManagement {
    repositories {
        google()
        mavenCentral()
        gradlePluginPortal()
    }
}
dependencyResolutionManagement {
    repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS)
    repositories {
        google()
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
android.useAndroidX=true
android.nonTransitiveRClass=true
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
        minSdk 24
        targetSdk 35
        versionCode 1
        versionName '1.0.0'
    }

    buildTypes {
        release {
            minifyEnabled false
            proguardFiles getDefaultProguardFile('proguard-android-optimize.txt'), 'proguard-rules.pro'
        }
        debug {
            applicationIdSuffix ''
        }
    }

    compileOptions {
        sourceCompatibility JavaVersion.VERSION_17
        targetCompatibility JavaVersion.VERSION_17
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

    <application
        android:allowBackup="true"
        android:icon="@mipmap/ic_launcher"
        android:roundIcon="@mipmap/ic_launcher"
        android:label="@string/app_name"
        android:supportsRtl="true"
        android:theme="@style/Theme.ImranAI"
        android:usesCleartextTraffic="false">

        <activity
            android:name=".MainActivity"
            android:exported="true"
            android:configChanges="orientation|screenSize|keyboardHidden|smallestScreenSize|screenLayout"
            android:windowSoftInputMode="adjustResize">
            <intent-filter>
                <action android:name="android.intent.action.MAIN" />
                <category android:name="android.intent.category.LAUNCHER" />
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
    android:layout_width="match_parent"
    android:layout_height="match_parent"
    android:background="#09090B">

    <WebView
        android:id="@+id/webview"
        android:layout_width="match_parent"
        android:layout_height="match_parent" />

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
</FrameLayout>
`
  );

  zip.file(
    `app/src/main/java/${pkgPath}/MainActivity.java`,
    `package ${packageId};

import android.Manifest;
import android.annotation.SuppressLint;
import android.app.DownloadManager;
import android.content.Intent;
import android.content.pm.PackageManager;
import android.net.Uri;
import android.os.Bundle;
import android.os.Environment;
import android.view.View;
import android.webkit.CookieManager;
import android.webkit.PermissionRequest;
import android.webkit.URLUtil;
import android.webkit.ValueCallback;
import android.webkit.WebChromeClient;
import android.webkit.WebResourceRequest;
import android.webkit.WebSettings;
import android.webkit.WebView;
import android.webkit.WebViewClient;
import android.widget.ProgressBar;
import android.widget.Toast;

import androidx.activity.OnBackPressedCallback;
import androidx.activity.result.ActivityResultLauncher;
import androidx.activity.result.contract.ActivityResultContracts;
import androidx.annotation.NonNull;
import androidx.appcompat.app.AppCompatActivity;
import androidx.core.content.ContextCompat;

public class MainActivity extends AppCompatActivity {
    private WebView webView;
    private ProgressBar progressBar;
    private ValueCallback<Uri[]> filePathCallback;
    private PermissionRequest pendingWebPermission;
    private String appOriginHost;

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
                    if (granted) {
                        pendingWebPermission.grant(pendingWebPermission.getResources());
                    } else {
                        pendingWebPermission.deny();
                    }
                    pendingWebPermission = null;
                }
            });

    @SuppressLint("SetJavaScriptEnabled")
    @Override
    protected void onCreate(Bundle savedInstanceState) {
        super.onCreate(savedInstanceState);
        setContentView(R.layout.activity_main);

        webView = findViewById(R.id.webview);
        progressBar = findViewById(R.id.progressBar);

        String appUrl = getString(R.string.app_url);
        Uri parsed = Uri.parse(appUrl);
        appOriginHost = parsed.getHost() != null ? parsed.getHost() : "";

        CookieManager.getInstance().setAcceptCookie(true);
        CookieManager.getInstance().setAcceptThirdPartyCookies(webView, true);

        WebSettings settings = webView.getSettings();
        settings.setJavaScriptEnabled(true);
        settings.setDomStorageEnabled(true);
        settings.setDatabaseEnabled(true);
        settings.setAllowFileAccess(true);
        settings.setAllowContentAccess(true);
        settings.setMediaPlaybackRequiresUserGesture(false);
        settings.setLoadWithOverviewMode(true);
        settings.setUseWideViewPort(true);
        settings.setCacheMode(WebSettings.LOAD_DEFAULT);

        webView.setWebViewClient(new WebViewClient() {
            @Override
            public boolean shouldOverrideUrlLoading(WebView view, WebResourceRequest request) {
                Uri url = request.getUrl();
                String host = url.getHost() != null ? url.getHost() : "";
                if (host.equalsIgnoreCase(appOriginHost) || host.endsWith("firebaseapp.com") || host.endsWith("accounts.google.com")) {
                    return false;
                }
                try {
                    startActivity(new Intent(Intent.ACTION_VIEW, url));
                } catch (Exception ignored) {
                }
                return true;
            }
        });

        webView.setWebChromeClient(new WebChromeClient() {
            @Override
            public void onProgressChanged(WebView view, int newProgress) {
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
                    Toast.makeText(MainActivity.this, "Tidak dapat membuka pemilih fail.", Toast.LENGTH_SHORT).show();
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

        webView.setDownloadListener((url, userAgent, contentDisposition, mimeType, contentLength) -> {
            if (url == null || url.startsWith("blob:") || url.startsWith("data:")) {
                Toast.makeText(MainActivity.this, "Fail dijana dalam aplikasi.", Toast.LENGTH_SHORT).show();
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
                startActivity(new Intent(Intent.ACTION_VIEW, Uri.parse(url)));
            }
        });

        getOnBackPressedDispatcher().addCallback(this, new OnBackPressedCallback(true) {
            @Override
            public void handleOnBackPressed() {
                if (webView.canGoBack()) {
                    webView.goBack();
                } else {
                    setEnabled(false);
                    getOnBackPressedDispatcher().onBackPressed();
                }
            }
        });

        if (savedInstanceState != null) {
            webView.restoreState(savedInstanceState);
        } else {
            webView.loadUrl(appUrl);
        }
    }

    @Override
    protected void onSaveInstanceState(@NonNull Bundle outState) {
        super.onSaveInstanceState(outState);
        webView.saveState(outState);
    }
}
`
  );

  // Free automated APK build workflow on GitHub Actions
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

      - name: Sediakan JDK 17
        uses: actions/setup-java@v4
        with:
          distribution: 'temurin'
          java-version: '17'

      - name: Sediakan Android SDK
        uses: android-actions/setup-android@v3

      - name: Pasang Platform Android 35
        run: |
          yes | sdkmanager --licenses > /dev/null 2>&1 || true
          sdkmanager "platforms;android-35" "build-tools;35.0.0"

      - name: Sediakan Gradle
        uses: gradle/actions/setup-gradle@v4
        with:
          gradle-version: '8.9'

      - name: Bina Fail APK (IMRAN-AI.apk)
        run: gradle assembleDebug --no-daemon

      - name: Sediakan Fail APK untuk Muat Turun
        run: |
          mkdir -p dist-apk
          cp app/build/outputs/apk/debug/app-debug.apk dist-apk/IMRAN-AI.apk

      - name: Muat Naik IMRAN-AI-APK (ZIP Artifact)
        uses: actions/upload-artifact@v4
        with:
          name: IMRAN-AI-APK
          path: dist-apk/IMRAN-AI.apk
          retention-days: 30
`
  );

  // Bahasa Melayu step-by-step guide
  zip.file(
    'README-PANDUAN-APK.md',
    `# Panduan Bina & Muat Turun APK ${appName}

Pakej ZIP ini mengandungi projek Android WebView lengkap untuk **${appName}** yang menghala terus ke:
- **URL Aplikasi:** \`${appUrl}\`
- **Package ID:** \`${packageId}\`

---

## Cara 1: Bina & Muat Turun APK Secara PERCUMA di GitHub (Tiada Android Studio!)

1. **Ekstrak** semua fail daripada \`IMRAN-AI-Android-APK.zip\`.
2. Cipta repositori baharu di **https://github.com/new** (percuma).
3. Muat naik **semua fail & folder yang telah diekstrak** (termasuk folder \`.github/workflows/build-apk.yml\`).
4. Buka tab **Actions** pada repositori GitHub tersebut.
5. Pilih workflow **Bina APK IMRAN AI** (klik *Run workflow* jika perlu).
6. Selepas ~2 minit selesai (tanda hijau ✅), skrol ke bahagian **Artifacts** dan klik **IMRAN-AI-APK** untuk memuat turun fail \`app-debug.apk\`.
7. Ekstrak fail artifact tersebut, kemudian buka \`app-debug.apk\` di telefon Android anda untuk memasang aplikasi!

---

## Cara 2: Bina Melalui Android Studio

1. Ekstrak fail ZIP ini ke folder komputer anda.
2. Buka **Android Studio** > **Open** > pilih folder projek ini.
3. Tunggu Gradle selesai menyegerak (*Sync*).
4. Pilih menu **Build > Build Bundle(s) / APK(s) > Build APK(s)**.
5. Fail APK akan terhasil di: \`app/build/outputs/apk/debug/app-debug.apk\`.

---

## Cara 3: Pasang Terus di Android Tanpa Bina APK (PWA)

Buka \`${appUrl}\` di **Google Chrome (Android)** > tekan menu **⋮** > pilih **Tambah ke skrin utama / Install app**.
`
  );

  // Embed real app icon PNGs from public assets
  const iconTargets = [
    { src: '/pwa-512x512.png', dest: 'app/src/main/res/mipmap-xxxhdpi/ic_launcher.png' },
    { src: '/pwa-192x192.png', dest: 'app/src/main/res/mipmap-xhdpi/ic_launcher.png' },
  ];
  for (const icon of iconTargets) {
    try {
      const resp = await fetch(icon.src);
      if (resp.ok) {
        const buf = await resp.arrayBuffer();
        zip.file(icon.dest, buf);
      }
    } catch {
      // continue without failing ZIP download if asset fetch is offline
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
