# IMRAN AI

Aplikasi pembantu AI bersepadu milik **IMRAN AI Technologies** (`imranaitechnologies@gmail.com`).

- **URL Rasmi Web & PWA:** [https://imran-ai-technology.ai.studio](https://imran-ai-technology.ai.studio)
- **Keserasian Android:** Android 9.0 (API 28) dan ke atas (telefon, tablet, foldable & Android TV Box)

## Muat Turun Terus APK (Tanpa Ekstrak ZIP)

Klik pautan di bawah pada telefon Android untuk memuat turun dan memasang **IMRAN-AI.apk** terus tanpa perlu ekstrak fail ZIP:

- **[Muat Turun IMRAN-AI.apk (Terus)](https://github.com/ejannman2010-netizen/Imran-Ai/releases/latest/download/IMRAN-AI.apk)**

Pilihan lain:
- [Halaman Releases (Semua Versi)](https://github.com/ejannman2010-netizen/Imran-Ai/releases/latest)
- [Muat Turun IMRAN-AI-APK.zip (Sandaran)](https://github.com/ejannman2010-netizen/Imran-Ai/releases/latest/download/IMRAN-AI-APK.zip)

## Cara Guna & Bina Automatik

Setiap kali kod dihantar ke cabang `main` atau workflow **Bina APK IMRAN AI** dijalankan di tab **Actions**, GitHub Actions akan:
1. Menguji & membina Web PWA (`npm ci`, `npm run lint`, `npm run build`).
2. Membina **Debug APK** (`android-apk/`, `minSdk 28`, `targetSdk 35`, Java 17).
3. Menerbitkan fail **`IMRAN-AI.apk`** terus ke **GitHub Releases (`latest`)** supaya pautan muat turun terus sentiasa aktif.
