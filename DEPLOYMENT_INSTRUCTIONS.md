# Manual Google Cloud Run Deployment Instructions

Since the automated deployment requires interactive authentication, follow these manual steps:

## Step 1: Open Google Cloud Console

1. Go to [Google Cloud Console](https://console.cloud.google.com)
2. Log in with your Google account
3. Make sure you're in project: **fabled-sector-485007-i9**

## Step 2: Manually Deploy Using Console (Easiest)

### Option A: Using Cloud Run Deploy (Recommended)

1. Go to **Cloud Run** in the left menu
2. Click **Create Service**
3. Configure:
   - **Service name**: `parigam-app`
   - **Region**: `asia-south2`
   - **Authentication**: Allow unauthenticated invocations
   - **Click "Create"**
4. Then go back and click **Edit & Deploy New Revision**
5. Select **Deploy one revision from an image**
6. Click **Create a new service from source code**
7. Configure:
   - **Repository**: GitHub/Cloud Source (or Cloud Build)
   - **Branch**: main (or your branch)
   - **Runtime**: Node.js 20
   - **Build settings**: Auto-detect Dockerfile
8. Set **Environment variables**:
   ```
   DB_HOST=34.131.248.137
   DB_PORT=5432
   DB_USER=postgres
   DB_PASSWORD=password
   DB_NAME=tribe_tracker
   NODE_ENV=production
   ```
9. Click **Deploy**

### Option B: Using `gcloud` CLI

If you want to use command line, here are the full steps:

1. **Open Terminal/PowerShell and navigate to your project:**
   ```powershell
   cd "d:\Codetest\hello-ts"
   ```

2. **Build and push Docker image:**
   ```powershell
   # First, authenticate
   C:\Google\Cloud\google-cloud-sdk\bin\gcloud auth login
   
   # Then run this:
   C:\Google\Cloud\google-cloud-sdk\bin\gcloud builds submit --tag gcr.io/fabled-sector-485007-i9/parigam-app
   ```

3. **Deploy to Cloud Run:**
   ```powershell
   C:\Google\Cloud\google-cloud-sdk\bin\gcloud run deploy parigam-app `
     --image gcr.io/fabled-sector-485007-i9/parigam-app `
     --platform managed `
     --region asia-south2 `
     --allow-unauthenticated `
     --port 3000 `
     --set-env-vars DB_HOST=34.131.248.137,DB_PORT=5432,DB_USER=postgres,DB_PASSWORD=password,DB_NAME=tribe_tracker,NODE_ENV=production
   ```

4. **Get your service URL:**
   ```powershell
   C:\Google\Cloud\google-cloud-sdk\bin\gcloud run services describe parigam-app --region asia-south2 --format="value(status.url)"
   ```

   This will output something like:
   ```
   https://parigam-app-xxxxx.run.app
   ```

## Step 3: Test Your Deployment

Once deployed, you'll receive a URL like: `https://parigam-app-xxxxx.run.app`

1. **Test on desktop browser**: Open the URL in your browser
2. **Test on mobile browser**: Open the same URL on your phone
3. **Test all features**:
   - [ ] User login
   - [ ] Send/receive messages
   - [ ] Create tribes
   - [ ] Upload media
   - [ ] View expenses

## Step 4: Create Mobile APK

Once you have the live URL, you can create a native APK using Capacitor.

### Install Capacitor:
```powershell
cd "d:\Codetest\hello-ts"
npm install @capacitor/core @capacitor/cli @capacitor/android
npx cap init parigam "Parigam"
npx cap add android
```

### Update Capacitor config to point to your live URL:
In `capacitor.config.json`:
```json
{
  "appId": "com.parigam.app",
  "appName": "Parigam",
  "webDir": "dist",
  "server": {
    "url": "https://parigam-app-xxxxx.run.app",
    "cleartext": false
  }
}
```

### Build APK:
```powershell
npx cap build android
```

APK will be at:
```
android/app/release/app-release.apk
```

## Troubleshooting

### If deployment fails due to authentication:
1. Open [Google Cloud Console](https://console.cloud.google.com) directly
2. Use the console UI to deploy (Option A above)

### If you get permission errors:
1. Make sure you're the owner of the GCP project
2. Go to **IAM & Admin** → **Service Accounts**
3. Grant yourself necessary roles:
   - Cloud Run Admin
   - Service Account User

### Check deployment logs:
```powershell
C:\Google\Cloud\google-cloud-sdk\bin\gcloud run services logs read parigam-app --region=asia-south2 --limit=50
```

## Your Service Details

| Item | Value |
|------|-------|
| Project ID | fabled-sector-485007-i9 |
| Service Name | parigam-app |
| Region | asia-south2 |
| Port | 3000 |
| Database IP | 34.131.248.137 |
| Database | tribe_tracker |

## Files Ready for Deployment

✅ **Dockerfile** - Container configuration  
✅ **.dockerignore** - Build exclusions  
✅ **dist/** - Built TypeScript files  
✅ **package.json** - Dependencies  
✅ **src/views/** - EJS templates  

Everything is ready to deploy!
