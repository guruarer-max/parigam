# Native APK Build Guide - Parigam

## Current Status
✅ Capacitor initialized  
✅ Android platform added  
✅ Configuration pointing to Cloud Run URL  
✅ Ready for APK build

---

## Prerequisites for APK Building

You need to install these on your computer:

### 1. Java Development Kit (JDK) 11+

Download from: [Oracle JDK](https://www.oracle.com/java/technologies/downloads/)

```powershell
# Verify installation
java -version
```

### 2. Android SDK & Android Studio

Download from: [Android Studio](https://developer.android.com/studio)

During installation:
- Install Android SDK Platform 33+
- Install Android Build Tools 33+
- Install Android Emulator (optional, for testing)

Set environment variables after installation:
```powershell
$env:ANDROID_HOME = "C:\Users\YourUsername\AppData\Local\Android\Sdk"
$env:Path += ";$env:ANDROID_HOME\tools;$env:ANDROID_HOME\tools\bin;$env:ANDROID_HOME\platform-tools"
```

### 3. Gradle

Usually installed with Android Studio. Verify:
```powershell
gradle --version
```

---

## Option 1: Build APK Locally (If you install prerequisites)

Once Java and Android SDK are installed:

```powershell
cd "d:\Codetest\hello-ts"

# Build signed release APK
npx cap build android --keystorepath=./release-key.jks --keystorepass=password --keystorealias=release-key --keypassword=password --release
```

The APK will be at:
```
android/app/release/app-release.apk
```

---

## Option 2: Build APK via Google Cloud Build (Recommended) ⭐

No need to install Java/Android SDK locally. Use Google Cloud to build:

```powershell
# Create a Cloud Build configuration
$buildConfig = @"
steps:
  - name: 'gcr.io/cloud-builders/docker'
    args: ['build', '-t', 'gcr.io/fabled-sector-485007-i9/parigam-apk-builder', '.']
  - name: 'gcr.io/fabled-sector-485007-i9/parigam-apk-builder'
    args: ['npx', 'cap', 'build', 'android', '--release']
  - name: 'gcr.io/cloud-builders/gcs'
    args: ['cp', 'android/app/release/app-release.apk', 'gs://parigam-apk-builds/app.apk']
images:
  - 'gcr.io/fabled-sector-485007-i9/parigam-apk-builder'
"@

$buildConfig | Out-File cloudbuild.yaml

# Submit build to Google Cloud
gcloud builds submit --config=cloudbuild.yaml
```

The APK will be stored in Google Cloud Storage and available for download.

---

## Option 3: Use EAS Build (Easiest) ⭐⭐

Capacitor's managed build service (free tier available):

```powershell
npm install -D eas-cli

# Sign up
eas login

# Build APK in the cloud
eas build --platform android --type apk
```

Download your APK from the Expo dashboard.

---

## Option 4: Manual Build via Android Studio GUI

1. Open Android Studio
2. Go to **File** → **Open** → Select `android` folder
3. Wait for Gradle sync
4. Click **Build** → **Build Bundle(s)/APK(s)** → **Build APK(s)**
5. APK will be at `android/app/release/app-release.apk`

---

## Configuration Details

Your APK will:
- **App Name**: Parigam
- **Package ID**: com.parigam.app
- **Server URL**: https://parigam-app-501549692036.asia-south2.run.app
- **Target**: Android (can add iOS later)
- **Version**: 1.0.0 (configurable in `android/app/build.gradle`)

---

## Install APK on Device

### Via USB (Requires Android Debug Bridge)

```powershell
# List connected devices
adb devices

# Install APK
adb install -r android/app/release/app-release.apk

# Launch app
adb shell am start -n com.parigam.app/.MainActivity
```

### Via Email/Cloud Storage

1. Transfer APK to your phone
2. Open file manager on phone
3. Tap the APK file
4. Follow installation prompts

---

## Signed Release APK

For Google Play Store distribution, you need a signed APK.

### Generate Keystore:

```powershell
keytool -genkey -v -keystore release-key.jks -keyalg RSA -keysize 2048 -validity 10000 -alias release-key -storepass password -keypass password
```

### Build Signed APK:

```powershell
npx cap build android --keystorepath=./release-key.jks --keystorepass=password --keystorealias=release-key --keypassword=password --release
```

---

## Troubleshooting

### "Java not found"
```powershell
# Set JAVA_HOME environment variable
$env:JAVA_HOME = "C:\Program Files\Java\jdk-17"
```

### "Android SDK not found"
```powershell
# Download and install Android Studio
# Set ANDROID_HOME environment variable
$env:ANDROID_HOME = "$env:LOCALAPPDATA\Android\Sdk"
```

### Gradle build fails
```powershell
# Clean and rebuild
cd android
./gradlew clean build -x lint
cd ..
```

### APK won't install
- Device must have Android 8.0+ (API 26+)
- Enable "Unknown Sources" in device settings
- Check if app with same package ID already installed: `adb uninstall com.parigam.app`

---

## Next Steps

### Immediate:
1. Choose build method (Option 3/EAS is easiest)
2. Build APK
3. Test on Android device

### For Google Play Store:
1. Create Google Play developer account
2. Generate signed APK with your keystore
3. Upload to Play Store
4. Wait for review (~24 hours)

### For Testing:
1. Share APK directly with testers
2. They install via APK (no Google Play needed)
3. Collect feedback

---

## APK File Location & Info

Once built:
- **File**: `android/app/release/app-release.apk`
- **Size**: ~50-100 MB (contains embedded web assets)
- **Signature**: Can be signed or unsigned (unsigned for testing)
- **Compatibility**: Android 8.0+ (API 26+)

---

## Quick Start (EAS Method)

```powershell
# 1. Install EAS CLI
npm install -D eas-cli

# 2. Sign in (creates free account)
npx eas login

# 3. Build APK
npx eas build --platform android --type apk

# 4. Download from dashboard
# Visit: https://expo.dev/accounts/[your-username]/projects/parigam
```

That's it! No Java/Android SDK installation needed.

---

## Support & Resources

- [Capacitor Android Documentation](https://capacitorjs.com/docs/android)
- [Android Studio Setup Guide](https://developer.android.com/studio/install)
- [EAS Build Documentation](https://docs.expo.dev/build/introduction/)
- [Android Debug Bridge](https://developer.android.com/studio/command-line/adb)

