# Parigam Firebase Deployment - Test Plan

## ðŸš€ Deployment Status

**Service**: parigam-app  
**Region**: asia-south2  
**Project**: fabled-sector-485007-i9  
**Status**: â³ Deploying (in progress)  
**Service URL**: https://parigam-app-501549692036.asia-south2.run.app

---

## âœ… Deployment Configuration

### Environment Variables Set
```
âœ… NODE_ENV=production
âœ… FIREBASE_API_KEY=AIzaSyC3nD4B7J6wb7lRfb9Wa-1brT00ARrcKMk
âœ… FIREBASE_AUTH_DOMAIN=parigamauth.firebaseapp.com
âœ… FIREBASE_PROJECT_ID=parigamauth
âœ… FIREBASE_STORAGE_BUCKET=parigamauth.firebasestorage.app
âœ… FIREBASE_MESSAGING_SENDER_ID=623806480222
âœ… FIREBASE_APP_ID=1:623806480222:web:ae34bc0147a5856ba019cf
âœ… FIREBASE_SERVICE_ACCOUNT_PATH=/run/secrets/firebase-service-account.json
âœ… Cloud Secret: firebase-service-account (mounted at /run/secrets/)
```

### Database Configuration
```
âœ… DB_HOST=/cloudsql/parigamtest
âœ… DB_PORT=5432
âœ… DB_USER=postgres
âœ… DB_NAME=tribe_tracker
```

### Email Configuration
```
âœ… EMAIL_USER=parigamapp@gmail.com
âœ… EMAIL_FROM=Parigam <noreply@parigam.com>
```

---

## ðŸ§ª Testing Checklist

Once deployment completes, test the following:

### 1. Service Health âœ…
```bash
curl https://parigam-app-501549692036.asia-south2.run.app/health
Expected Response: { "status": "ok" }
```

### 2. Login Page with Google Sign-In
```
1. Visit: https://parigam-app-501549692036.asia-south2.run.app/
2. Look for:
   - âœ… "Sign in with Google" button (blue with Google icon)
   - âœ… "Sign up with Google" button on signup form
   - âœ… Email/Password login form (traditional method)
   - âœ… OTP verification form
```

### 3. Google Sign-In Flow
```
1. Click "Sign in with Google" button
2. Complete Google authentication popup
3. Verify:
   - âœ… Redirects to /menu after login
   - âœ… Session is created
   - âœ… User appears in database
```

### 4. Email/OTP Flow (Unchanged)
```
1. Enter email: admin@example.com
2. Enter password: password
3. Verify:
   - âœ… Traditional login still works
   - âœ… OTP email is sent
   - âœ… OTP verification works
```

### 5. Firebase Console Check
```
Firebase Console > Authentication
Verify:
- âœ… Users created from Google Sign-In appear in Firebase Console
- âœ… User claims show correct email and display name
```

### 6. Database Check
```
Query: SELECT * FROM "user" WHERE "firebaseUid" IS NOT NULL;
Verify:
- âœ… Users logged in with Google have firebaseUid set
- âœ… firebaseUid is unique for each user
```

### 7. Mobile Responsiveness
```
1. Test on mobile device or mobile browser view
2. Verify:
   - âœ… Google button is visible and clickable
   - âœ… Login form is responsive
   - âœ… No horizontal scrolling
   - âœ… Footer/header positioning correct
```

### 8. Cross-Browser Testing
```
Test on:
- âœ… Chrome/Chromium
- âœ… Firefox
- âœ… Safari
- âœ… Edge

Verify:
- âœ… Google Sign-In button appears
- âœ… OAuth popup opens correctly
- âœ… No console errors
```

---

## ðŸ” Verification Commands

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

## ðŸ› Troubleshooting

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

## ðŸ“Š Test Results Template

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

## ðŸŽ‰ Success Criteria

Deployment is successful when:
- âœ… Service deployed to Cloud Run
- âœ… Health check returns 200 status
- âœ… Google Sign-In button visible on login page
- âœ… Can authenticate with Google
- âœ… User created in both database and Firebase
- âœ… Email/OTP authentication still works
- âœ… No errors in Cloud Run logs
- âœ… Mobile responsive

---

## ðŸ“‹ Next Steps After Testing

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

## ðŸ“ž Support

**Firebase Setup**: See FIREBASE_SETUP.md  
**Implementation Details**: See FIREBASE_IMPLEMENTATION.md  
**Deployment Guide**: See FIREBASE_DEPLOYMENT.md  
**Quick Reference**: See FIREBASE_QUICKSTART.md  

---

**Deployment Status**: IN PROGRESS  
**Last Updated**: 2026-01-31  
**Expected Completion**: ~5-10 minutes from deployment start

