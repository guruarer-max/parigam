# Firebase Authentication Setup Guide

This guide walks through setting up Firebase for Google Sign-In authentication in the Tribe Tracker application.

## Overview

Firebase integration provides:
- **Google Sign-In**: One-click authentication with Google account
- **Hybrid Authentication**: Works alongside existing email/OTP verification
- **Auto User Creation**: Automatically creates users from Firebase authentication
- **Email Verification**: Firebase users are automatically marked as email-verified

## Prerequisites

- Firebase Project (free tier available at [firebase.google.com](https://firebase.google.com))
- Google Cloud Project
- Basic knowledge of Firebase Console

## Step 1: Create Firebase Project

1. Go to [Firebase Console](https://console.firebase.google.com)
2. Click **Add project**
3. Enter project name: `tribe-tracker` (or your preferred name)
4. Select your region (recommended: closest to your users)
5. Click **Create project**
6. Wait for project creation to complete

## Step 2: Enable Authentication

1. In Firebase Console, navigate to **Authentication** (left sidebar)
2. Click **Get started**
3. Click on **Google** provider
4. Toggle **Enable** to ON
5. Provide a support email
6. Click **Save**

## Step 3: Get Firebase Configuration

1. In Firebase Console, go to **Project Settings** (gear icon, top-right)
2. In the **General** tab, scroll down to **Your apps** section
3. Create a new Web app:
   - Click **Web** icon (looks like `</>`)
   - Enter app name: `tribe-tracker-web`
   - Click **Register app**
4. Copy the Firebase config object:

```javascript
const firebaseConfig = {
  apiKey: "YOUR_API_KEY",
  authDomain: "your-project.firebaseapp.com",
  projectId: "your-project-id",
  storageBucket: "your-project.appspot.com",
  messagingSenderId: "123456789",
  appId: "1:123456789:web:abcdef123456"
};
```

## Step 4: Create Service Account

1. Go to **Project Settings** > **Service Accounts** tab
2. Click **Generate New Private Key**
3. Save the JSON file securely (contains credentials)
4. You'll use this in Step 6

## Step 5: Set Environment Variables (Local Development)

Create a `.env` file in the project root with:

```
# Firebase Client Configuration
FIREBASE_API_KEY=YOUR_API_KEY
FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com
FIREBASE_PROJECT_ID=your-project-id
FIREBASE_STORAGE_BUCKET=your-project.appspot.com
FIREBASE_MESSAGING_SENDER_ID=123456789
FIREBASE_APP_ID=1:123456789:web:abcdef123456

# Firebase Admin Configuration
# Option 1: Path to service account JSON file
FIREBASE_SERVICE_ACCOUNT_PATH=./firebase-service-account.json

# Option 2: Inline JSON (for Cloud Run)
# FIREBASE_SERVICE_ACCOUNT_JSON={"type":"service_account","project_id":"..."}
```

## Step 6: Local Development Setup

1. Place your service account JSON file in the project root:
   ```
   cp ~/Downloads/tribe-tracker-firebase-key.json ./firebase-service-account.json
   ```

2. Install dependencies:
   ```
   npm install
   ```

3. Compile:
   ```
   npm run build
   ```

4. Run locally:
   ```
   npm start
   ```

5. Visit `http://localhost:3000` and test Google Sign-In

## Step 7: Cloud Run Deployment

### Option A: Using Secrets Manager (Recommended)

1. Store service account JSON in Google Cloud Secrets:
   ```bash
   gcloud secrets create firebase-service-account --data-file=./firebase-service-account.json
   ```

2. Update your Cloud Run deployment to mount the secret:
   ```bash
   gcloud run deploy tribe-tracker \
     --set-env-vars \
       FIREBASE_API_KEY=YOUR_API_KEY,\
       FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com,\
       FIREBASE_PROJECT_ID=your-project-id,\
       FIREBASE_STORAGE_BUCKET=your-project.appspot.com,\
       FIREBASE_MESSAGING_SENDER_ID=123456789,\
       FIREBASE_APP_ID=1:123456789:web:abcdef123456 \
     --secrets firebase-service-account=/run/secrets/firebase-service-account.json \
     ...
   ```

### Option B: Using Environment Variables

1. Base64 encode the service account JSON:
   ```bash
   cat firebase-service-account.json | base64
   ```

2. Set as environment variable:
   ```bash
   gcloud run deploy tribe-tracker \
     --set-env-vars \
       FIREBASE_SERVICE_ACCOUNT_JSON='{"type":"service_account",...}',\
       FIREBASE_API_KEY=YOUR_API_KEY,\
       ...
   ```

## Step 8: Configure OAuth Consent Screen

1. Go to **Google Cloud Console** > **APIs & Services** > **OAuth consent screen**
2. Select **External** user type
3. Fill in app information:
   - App name: `Tribe Tracker`
   - User support email: your-email@example.com
   - Developer contact: your-email@example.com
4. Add required scopes:
   - `profile`
   - `email`
5. Click **Save and continue**

## Step 9: Verify Database Schema

Firebase authentication adds a `firebaseUid` field to the User entity:

```sql
ALTER TABLE "user" ADD COLUMN "firebaseUid" varchar UNIQUE;
```

This happens automatically on first run with TypeORM `synchronize: true`.

## Testing

### Local Testing

1. Navigate to login page: `http://localhost:3000/`
2. Click **"Sign in with Google"** button
3. Complete Google authentication
4. You should be redirected to dashboard

### Production Testing

1. Add your Firebase domain to authorized origins:
   - Firebase Console > Settings > Authorized domains
   - Add your Cloud Run domain: `tribe-tracker-xxxxx.run.app`

2. Test at your Cloud Run URL
3. Check application logs: `gcloud run logs read tribe-tracker`

## Troubleshooting

### "Firebase not initialized" Error
- Check `.env` file has all required Firebase variables
- Verify service account JSON exists at the path specified
- Check Cloud Run secrets are correctly mounted

### Google Sign-In Button Not Appearing
- Verify `firebaseEnabled` is true in login.ejs
- Check browser console for JavaScript errors
- Ensure Firebase SDK loaded: `window.firebase` should exist

### "Invalid ID token" Error
- Token may have expired (wait 5 minutes, try again)
- Verify service account has correct permissions in Firebase Console
- Check Firebase Auth admin SDK can access the project

### User Created with Empty Password
- This is expected! Firebase users don't have passwords in your database
- They authenticate via Firebase, not traditional password
- Email/OTP still works for users who prefer it

## Advanced Configuration

### Auto-Link Existing Users

If a user already exists in your database with the same email, Firebase login automatically links their account:

```typescript
// From firebaseService.ts
if (user && !user.firebaseUid) {
  user.firebaseUid = uid;  // Link Firebase UID to existing user
}
```

### Custom Claims (Optional)

Add custom claims in Firebase to track user roles:

```typescript
await admin.auth().setCustomUserClaims(uid, {
  tribe_member: true,
  role: 'user'
});
```

### Email Verification Flow

Firebase users are automatically email-verified. If you want email verification for traditional signup:

1. Traditional email/password signup still uses OTP
2. Firebase sign-in skips OTP verification
3. Both authentication methods create users in the same database

## Security Best Practices

1. **Never commit `.env` or service account JSON to git**
   ```bash
   echo "firebase-service-account.json" >> .gitignore
   ```

2. **Use Cloud Secrets** in production instead of environment variables

3. **Enable Cloud Audit Logs** to monitor Firebase access

4. **Restrict Service Account Permissions** in IAM:
   - Only assign `Cloud Datastore User` role
   - Only assign `Firebase Authentication Admin` role (if managing Firebase users)

5. **Rotate Keys Periodically**
   - Delete old service account keys quarterly
   - Generate new keys and update Cloud Run secrets

## Environment Variables Summary

| Variable | Description | Required | Example |
|----------|-------------|----------|---------|
| `FIREBASE_API_KEY` | Web API Key | Yes | `AIzaSy...` |
| `FIREBASE_AUTH_DOMAIN` | Authentication domain | Yes | `tribe-tracker.firebaseapp.com` |
| `FIREBASE_PROJECT_ID` | Firebase project ID | Yes | `tribe-tracker-12345` |
| `FIREBASE_STORAGE_BUCKET` | Storage bucket | Yes | `tribe-tracker.appspot.com` |
| `FIREBASE_MESSAGING_SENDER_ID` | Cloud Messaging ID | Yes | `123456789` |
| `FIREBASE_APP_ID` | Firebase app ID | Yes | `1:123456789:web:abc...` |
| `FIREBASE_SERVICE_ACCOUNT_PATH` | Path to service account JSON | No (if using JSON env var) | `/run/secrets/firebase-service-account.json` |
| `FIREBASE_SERVICE_ACCOUNT_JSON` | Service account JSON (base64/JSON) | No (if using file path) | `{"type":"service_account",...}` |

## Support

For issues:
1. Check Firebase Console > Logs
2. Check Cloud Run logs: `gcloud run logs read tribe-tracker`
3. Enable Debug Mode in browser DevTools
4. Consult [Firebase Documentation](https://firebase.google.com/docs)

## Next Steps

1. ✅ Firebase Authentication is now integrated
2. Customize Google Sign-In button appearance (optional)
3. Add Firebase Analytics (optional)
4. Implement Firebase Realtime Database (optional)
5. Add Firebase Cloud Functions for email notifications (optional)

---

**Created**: 2024
**Firebase SDK Version**: 10.7.0
**Firebase Admin SDK Version**: 12.0.0
