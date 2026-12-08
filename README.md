# Apna Hisab Plus (`com.apnahisab.app`) — Complete Production Android & GitHub Actions Project

Complete **Apna Hisab Plus** application preserving the full green-and-white/orange UI, original green-and-white shield logo, 10 languages (Urdu, English, Arabic, Hindi, Bengali, Turkish, Indonesian, Malay, French, Spanish), offline savings/expenses/business/committee/udhaar/insights features, global total accounting across all 8 tools, server-verified owner-only App Update Management, Capacitor Android integration, Kotlin DSL Android Gradle project, and automated GitHub Actions APK/AAB build workflows.

## Verified Stack & Build Configuration

- **App Name**: `Apna Hisab Plus`
- **Package Name / Application ID**: `com.apnahisab.app`
- **Web & Backend Stack**: React 19 + TypeScript + Vite + Tailwind CSS + Express (`server.ts`) + Capacitor 8 (`capacitor.config.ts`)
- **Gradle Wrapper**: `8.14.3` (`android/gradle/wrapper/gradle-wrapper.jar`)
- **Android Gradle Plugin (AGP)**: `8.13.0`
- **Kotlin Plugin**: `2.0.21`
- **JDK**: `21`
- **compileSdk / targetSdk**: `36`
- **minSdk**: `24`
- **Main Activity**: `android/app/src/main/java/com/apnahisab/app/MainActivity.kt`

## Step-by-Step: Restore, GitHub Upload, Signing Keystore & APK/AAB Build

### 1. Download & Extract the ZIP
Download `Apna-Hisaab-Android-Project.zip` and extract it completely into a clean folder so `package.json`, `package-lock.json`, `server.ts`, `capacitor.config.ts`, `src/`, `public/`, `android/`, and `.github/` are at the folder root. Run `npm ci` to restore all exact dependencies cleanly, and copy `.env.example` to `.env` if configuring optional Google OAuth (`VITE_GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_ID`).

### 2. Upload the Complete Project to GitHub
Create a new GitHub repository and push the extracted project root to `main`:
```bash
git init
git add .
git commit -m "Initial Apna Hisab Android project"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```

### 3. Generate a Release Keystore (`.jks`)
**Never commit `.jks` keystores or passwords to Git.** Choose either option:

**Option A — Using Included GitHub Actions Keystore Generator (`.github/workflows/generate-keystore.yml`)**:
1. Open GitHub repo → **Settings → Secrets and variables → Actions**.
2. Add temporary secrets `KEYSTORE_PASSWORD` and `KEY_PASSWORD` (min 6 characters; recommended 16+ characters).
3. Go to **Actions → Generate Android Release Keystore → Run workflow**.
4. Download the `apna-hisab-release-keystore` artifact to obtain `apna-hisab-release.jks` (alias: `apnahisab`), back it up securely in two offline locations, and delete the artifact from the workflow run.

**Option B — Locally with `keytool` (JDK 21)**:
```bash
keytool -genkeypair -v -storetype JKS \
  -keystore apna-hisab-release.jks \
  -alias apnahisab \
  -keyalg RSA -keysize 4096 -sigalg SHA256withRSA -validity 10000
```

Convert your `.jks` file to a single-line Base64 string:
- Linux / macOS: `base64 -w 0 apna-hisab-release.jks` (or `base64 -i apna-hisab-release.jks | tr -d '\n'`)
- PowerShell (Windows): `[Convert]::ToBase64String([IO.File]::ReadAllBytes("apna-hisab-release.jks"))`

### 4. Add GitHub Repository Secrets for Signed Release Builds
In your GitHub repository → **Settings → Secrets and variables → Actions → New repository secret**, add all 4 secrets:

| Secret Name | Value |
| --- | --- |
| `ANDROID_KEYSTORE_BASE64` | Single-line Base64 string of `apna-hisab-release.jks` |
| `ANDROID_KEYSTORE_PASSWORD` | Your keystore password |
| `ANDROID_KEY_ALIAS` | `apnahisab` |
| `ANDROID_KEY_PASSWORD` | Your key password |

### 5. Run GitHub Actions
Go to **Actions → Android APK & AAB Build**:
- Runs automatically on every push to `main`, or click **Run workflow** (`workflow_dispatch`).
- The workflow installs Node.js (`npm ci`), builds the web app (`npm run build`), syncs Capacitor (`npx cap sync android`), compiles unit tests (`testDebugUnitTest`), builds the Debug APK (`assembleDebug`), and when the 4 signing secrets are set, builds the **signed Release APK** (`assembleRelease`) and **signed Release AAB** (`bundleRelease`).

### 6. Download APK and AAB Artifacts
Open the completed workflow run summary and scroll to **Artifacts**:
- **`apna-hisab-debug-apk`** → `app-debug.apk` (for testing on Android devices)
- **`apna-hisab-release-apk`** → signed `app-release.apk` (when signing secrets are configured)
- **`apna-hisab-release-aab`** → signed `app-release.aab` (for Google Play Console)

## Local Build Commands
```bash
npm ci
npm run lint
npm run build
npx cap sync android
cd android
./gradlew assembleDebug
```
For local signed release APK & AAB builds:
```bash
export ANDROID_KEYSTORE_PATH=/absolute/path/to/apna-hisab-release.jks
export ANDROID_KEYSTORE_PASSWORD="your-keystore-password"
export ANDROID_KEY_ALIAS="apnahisab"
export ANDROID_KEY_PASSWORD="your-key-password"
./gradlew assembleRelease bundleRelease
```
