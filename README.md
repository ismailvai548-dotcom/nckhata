# NC Khata — v1.1.0

An offline-first **Bangla + English** personal finance, shop cashbox, and customer *baki/due* ledger app packaged as a **PWA (Web)** and **Android App (Capacitor)**, with **Dual-Cloud Synchronization** across **Google Drive (`drive.appdata`)** and **Direct Telegram MTProto Cloud Vault**.

- **Live Web App (PWA):** <https://nc-khata.netlify.app>
- **Privacy Policy:** <https://nc-khata.netlify.app/privacy.html>
- **Android APK Releases:** <https://github.com/ismailvai548-dotcom/nckhata/releases>

---

## Core Features

1. **Personal & Business Modes**
   - Separate tailored ledger workflows for personal income/expense tracking and full shop/business sales, cashbox, supplier payables, and customer *baki* (*পাবো / দিবো*).
2. **Offline-First Storage + Dual-Cloud Sync (Google Drive & Telegram)**
   - Works offline immediately with local IndexedDB persistence.
   - **Continue with Google:** Stores your encrypted-in-transit ledger backup (`nckhata-vault-v1.json`) inside your private hidden Google Drive **`appDataFolder`** (`drive.appdata`) without touching any other Drive files.
   - **Telegram Login (Phone OTP / 2FA or QR Scan):** Syncs directly with your private creator-owned **`NC Khata Data`** Telegram channel (`@mtcute/web`).
   - **Simultaneous Dual-Cloud Sync:** Connect Google Drive, Telegram, or **both at once** — the two-way item-level merge engine automatically keeps both clouds 100% synchronized with identical data.
3. **Custom Background & Auto-Contrast Color Studio**
   - Pick any background color in **Settings > Preferences** via an Illustrator-style 2D SV canvas picker, hue slider, hex code input, or swatches.
   - Automatically calculates a 180° complementary accent color and WCAG-compliant foreground text & accounting signal colors (`>= 4.5:1` contrast).
4. **App Lock, Reports & Exports**
   - Optional 4-digit App PIN Lock (PBKDF2-SHA256 salted) inside Settings, with provider sign-out reset and cloud restore.
   - Period filters, payment-method splits (`Cash`, `bKash`, `Nagad`, `Bank`), visual 14-day sparkline & 6-month bar charts.
   - Printable vouchers, shareable PNG receipts/customer statements, JSON full backup/restore, and CSV export.

---

## Project Structure

- `android_app/` — Main application frontend (`Vite` + vanilla JS + `@mtcute/web` + Google Drive API sync) and Capacitor Android wrapper (`android_app/android/`).
- `backend/` — Lightweight Python `FastAPI` server for local/self-hosted PWA preview (`android_app/dist/`) and optional Telethon backend API.

---

## 1. Web / PWA Setup (`android_app/`)

### Prerequisites
- Node.js 18+

### Configure Environment
Obtain Telegram API credentials at <https://my.telegram.org/apps> and Google OAuth Client IDs at <https://console.cloud.google.com/>, then copy `.env.example` to `.env`:

```powershell
cd android_app
copy .env.example .env
# Set VITE_TG_API_ID, VITE_TG_API_HASH, VITE_GOOGLE_WEB_CLIENT_ID, and VITE_GOOGLE_ANDROID_CLIENT_ID in .env
npm install
```

### Development & Production Build
```powershell
# Run local Vite dev server
npm run dev

# Build production web & PWA assets (outputs to android_app/dist/)
npm run build
```

---

## 2. Android APK / AAB Build (`android_app/android/`)

### Prerequisites
- JDK 17 (`JAVA_HOME` pointed to JDK 17)
- Android SDK (API 34+)

### Configure Release Signing
Copy `android_app/android/keystore.properties.example` to `android_app/android/keystore.properties` and provide your own `.jks` release keystore path, alias, and passwords (**never commit `keystore.properties` or `.jks` files**).

### Sync & Build Release APK / AAB
```powershell
cd android_app
npm run build
npx cap sync android

cd android
.\gradlew.bat assembleRelease bundleRelease --no-daemon
```

Signed outputs are written to:
- `android_app/android/app/build/outputs/apk/release/app-release.apk`
- `android_app/android/app/build/outputs/bundle/release/app-release.aab`

---

## 3. Optional Web Server & Backend (`backend/`)

The FastAPI server serves the built PWA from `android_app/dist/` and exposes health/backend sync endpoints:

```powershell
cd backend
copy .env.example .env
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
.\.venv\Scripts\python.exe -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```

Run backend tests:

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```
