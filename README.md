# Unofficial EtLab (`com.cypher.etclient`)

An independent, **local-only**, multi-college Android client built with **Capacitor 8 + React + TypeScript + Vite** for compatibility with colleges running **EtLab** portals.

> **Disclaimer:** *Unofficial EtLab* is **NOT** affiliated with, endorsed by, or supported by Etuwa Concepts Pvt Ltd, Etlab Infotech Private Limited, or any college or university. Zero backend servers, zero third-party proxies, zero analytics or telemetry. Online payments are intentionally disabled and blocked for security.

## Architecture Overview
- **Direct HTTPS Only:** Uses native `CapacitorHttp` targeting official EtLab hosts (`https://api2.students.etlab.app/api/v1`, `https://students.etlab.app`, and authorized HTTPS college subdomains).
- **Encrypted Session Storage:** Custom Kotlin plugin (`SecureVaultPlugin`) stores session/JWT tokens encrypted with an **AES-256-GCM** key inside **Android Keystore**. Raw passwords are never stored.
- **Biometric App Lock & Screen Privacy:** Custom Kotlin plugin (`AppSecurityPlugin`) provides `BiometricPrompt` (with device PIN/pattern fallback) and `FLAG_SECURE` ("Hide in Recents").
- **In-App Survey Helper:** Custom Kotlin plugin (`SurveyBridgePlugin` + `SurveyActivity`) opens official EtLab survey pages in an isolated native Android **`WebView`** (not Chrome Custom Tabs) with strictly local asset injection (`survey_helper.js`), `Manual` / `Quick Fill` modes, per-session disclaimer, dynamic option discovery, amber warnings for reversed questions & empty required comment boxes, mandatory manual `Confirm & Submit`, responsive classic HTML styling, and payment URL blocking.
- **Hard Payment Block:** Removes all checkout/payment buttons and intercepts payment gateways/endpoints (`razorpay`, `billdesk`, `ccavenue`, `easebuzz`, `paytm`, `cashfree`, `upi://`, `/fees/payment`, etc.) across both native UI and embedded WebViews.

## Requirements for Building the Android APK
1. **Node.js 20+** and **npm**
2. **JDK 21** (`JAVA_HOME` pointing to OpenJDK 21 — required by Capacitor 8 / AGP 8.13 / Gradle 8.14.3)
3. **Android SDK** (`ANDROID_HOME` / `ANDROID_SDK_ROOT` set with Platform **API 36** and Build-Tools)

## Commands
```bash
# Install dependencies & build web bundle
npm install
npm run build

# Regenerate original geometric prism adaptive icons & sync Android
node scripts/generate-icons.mjs
npx cap sync android

# Build debug APK (from android/)
cd android
./gradlew assembleDebug

# Build signed release APK (after creating untracked android/keystore.properties)
./gradlew assembleRelease
```

## Release Signing (Never Commit Keys)
Copy `android/keystore.properties.example` to `android/keystore.properties` (already in `.gitignore`) or pass environment variables in CI:
- `KEYSTORE_PATH`
- `KEYSTORE_PASSWORD`
- `KEY_ALIAS`
- `KEY_PASSWORD`

If neither source is present, debug builds still succeed and release builds remain unsigned.

## GitHub Actions CI Note
Remember to provide the signing secrets above via GitHub Secrets if building signed APKs on CI.
