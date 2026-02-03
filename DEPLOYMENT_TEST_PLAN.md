# Tribe Tracker Firebase Deployment - Test Plan

## 🚀 Deployment Status

**Service**: parigam-app  
**Region**: asia-south2  
**Project**: fabled-sector-485007-i9  
**Status**: ⏳ Deploying (in progress)  
**Service URL**: https://parigam-app-501549692036.asia-south2.run.app

---

## ✅ Deployment Configuration

### Environment Variables Set
```
✅ NODE_ENV=production
✅ FIREBASE_API_KEY=AIzaSyC3nD4B7J6wb7lRfb9Wa-1brT00ARrcKMk
✅ FIREBASE_AUTH_DOMAIN=parigamauth.firebaseapp.com
✅ FIREBASE_PROJECT_ID=parigamauth
✅ FIREBASE_STORAGE_BUCKET=parigamauth.firebasestorage.app
✅ FIREBASE_MESSAGING_SENDER_ID=623806480222
✅ FIREBASE_APP_ID=1:623806480222:web:ae34bc0147a5856ba019cf
✅ FIREBASE_SERVICE_ACCOUNT_PATH=/run/secrets/firebase-service-account.json
✅ Cloud Secret: firebase-service-account (mounted at /run/secrets/)
```

### Database Configuration
```
✅ DB_HOST=/cloudsql/parigamtest
✅ DB_PORT=5432
✅ DB_USER=postgres
✅ DB_NAME=tribe_tracker
```

### Email Configuration
```
✅ EMAIL_USER=parigamapp@gmail.com
✅ EMAIL_FROM=Parigam <noreply@parigam.com>
```

---

## 🧪 Testing Checklist

Once deployment completes, test the following:

### 1. Service Health ✅
```bash
curl https://parigam-app-501549692036.asia-south2.run.app/health
Expected Response: { "status": "ok" }
```

### 2. Login Page with Google Sign-In
```
1. Visit: https://parigam-app-501549692036.asia-south2.run.app/
2. Look for:
   - ✅ "Sign in with Google" button (blue with Google icon)
   - ✅ "Sign up with Google" button on signup form
   - ✅ Email/Password login form (traditional method)
   - ✅ OTP verification form
```

### 3. Google Sign-In Flow
```
1. Click "Sign in with Google" button
2. Complete Google authentication popup
3. Verify:
   - ✅ Redirects to /menu after login
   - ✅ Session is created
   - ✅ User appears in database
```

### 4. Email/OTP Flow (Unchanged)
```
1. Enter email: admin@example.com
2. Enter password: password
3. Verify:
   - ✅ Traditional login still works
   - ✅ OTP email is sent
   - ✅ OTP verification works
```

### 5. Firebase Console Check
```
Firebase Console > Authentication
Verify:
- ✅ Users created from Google Sign-In appear in Firebase Console
- ✅ User claims show correct email and display name
```

### 6. Database Check
```
Query: SELECT * FROM "user" WHERE "firebaseUid" IS NOT NULL;
Verify:
- ✅ Users logged in with Google have firebaseUid set
- ✅ firebaseUid is unique for each user
```

### 7. Mobile Responsiveness
```
1. Test on mobile device or mobile browser view
2. Verify:
   - ✅ Google button is visible and clickable
   - ✅ Login form is responsive
   - ✅ No horizontal scrolling
   - ✅ Footer/header positioning correct
```

### 8. Cross-Browser Testing
```
Test on:
- ✅ Chrome/Chromium
- ✅ Firefox
- ✅ Safari
- ✅ Edge

Verify:
- ✅ Google Sign-In button appears
- ✅ OAuth popup opens correctly
- ✅ No console errors
```

---

## 🔍 Verification Commands

### Check Deployment Status
```bash
gcloud run services describe parigam-app \
  --region asia-south2 \
  --project fabled-sector-485007-i9 \
  --format='table(status.conditions[].message)'
```

### View Deployment Logs
```bash
gcloud run logs read parigam-app \
  --region asia-south2 \
  --project fabled-sector-485007-i9 \
  --limit=50
```

### Check Environment Variables
```bash
gcloud run services describe parigam-app \
  --region asia-south2 \
  --project fabled-sector-485007-i9 \
  --format='table(spec.template.spec.containers[].env)'
```

### Get Service URL
```bash
gcloud run services describe parigam-app \
  --region asia-south2 \
  --project fabled-sector-485007-i9 \
  --format='value(status.url)'
```

---

## 🐛 Troubleshooting

### Issue: "Firebase not initialized"
**Check:**
- All 6 Firebase environment variables are set
- Service account secret is mounted
- View logs: `gcloud run logs read parigam-app`

### Issue: Google button not visible
**Check:**
- All Firebase env vars must be set for button to appear
- Open browser DevTools (F12) > Console
- Verify: `window.firebase` should exist
- Check Network tab: Firebase SDK should load

### Issue: "Invalid ID token"
**Check:**
- Service account has correct permissions
- Verify Firebase project and service account match
- Check: `gcloud secrets versions list firebase-service-account`

### Issue: Database connection error
**Check:**
- Cloud SQL proxy is running
- VPC connector attached to Cloud Run
- Database credentials are correct

---

## 📊 Test Results Template

```markdown
## Firebase Deployment - Test Results

**Date**: [Fill in]
**Tester**: [Fill in]
**Environment**: Production Cloud Run

### Health Check
- [ ] /health endpoint responds with 200

### Login Page
- [ ] Google Sign-In button visible
- [ ] Google Sign-Up button visible
- [ ] Email/password form visible
- [ ] OTP form visible

### Google Sign-In
- [ ] OAuth popup opens
- [ ] Can complete authentication
- [ ] Redirects to /menu
- [ ] User created in database
- [ ] User created in Firebase Console

### Email/OTP Flow
- [ ] Email login still works
- [ ] OTP email is sent
- [ ] OTP verification works

### Account Linking
- [ ] Existing user with same email auto-links Firebase
- [ ] User can switch between auth methods

### Mobile Testing
- [ ] Responsive on mobile screen
- [ ] Google button visible and clickable
- [ ] OAuth popup works on mobile

### Browser Compatibility
- [ ] Works on Chrome
- [ ] Works on Firefox
- [ ] Works on Safari
- [ ] Works on Edge

### Errors
- [ ] No 500 errors in logs
- [ ] No JavaScript errors in console
- [ ] No Firebase initialization errors

### Performance
- [ ] Page loads in <3 seconds
- [ ] Google button appears within 2 seconds
- [ ] OAuth popup opens instantly
- [ ] Login completes in <5 seconds
```

---

## 🎉 Success Criteria

Deployment is successful when:
- ✅ Service deployed to Cloud Run
- ✅ Health check returns 200 status
- ✅ Google Sign-In button visible on login page
- ✅ Can authenticate with Google
- ✅ User created in both database and Firebase
- ✅ Email/OTP authentication still works
- ✅ No errors in Cloud Run logs
- ✅ Mobile responsive

---

## 📋 Next Steps After Testing

1. **Monitor Logs**
   ```bash
   gcloud run logs read parigam-app --follow
   ```

2. **Update Firebase Authorized Domains**
   - Firebase Console > Settings > Authorized Domains
   - Add: `parigam-app-501549692036.asia-south2.run.app`

3. **Configure Custom Domain** (Optional)
   - Set up custom domain in Cloud Run service settings

4. **Enable Cloud Monitoring** (Optional)
   - Set up alerts for errors and latency

5. **Performance Tuning** (If needed)
   - Monitor Cloud Run metrics dashboard
   - Adjust memory/CPU if needed

---

## 📞 Support

**Firebase Setup**: See FIREBASE_SETUP.md  
**Implementation Details**: See FIREBASE_IMPLEMENTATION.md  
**Deployment Guide**: See FIREBASE_DEPLOYMENT.md  
**Quick Reference**: See FIREBASE_QUICKSTART.md  

---

**Deployment Status**: IN PROGRESS  
**Last Updated**: 2026-01-31  
**Expected Completion**: ~5-10 minutes from deployment start
