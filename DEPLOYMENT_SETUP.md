# Deployment Setup - Local & Cloud Run

## Current Status: ✅ Both Deployments Active

Your application is now configured to run on **both local and remote** environments, sharing the same remote database.

---

## 🌍 Cloud Run Deployment

**Service:** `parigam-app`  
**Region:** `asia-south2`  
**Latest Revision:** `parigam-app-00234-szv`  
**Status:** ✅ Active (100% traffic)  
**URL:** https://parigam-app-501549692036.asia-south2.run.app  
**Deployed:** February 1, 2026 (Updated with profile photo fixes)

### Access Cloud Run Service:
```bash
# View service details
gcloud run services describe parigam-app --region=asia-south2 --project=fabled-sector-485007-i9

# View deployment logs
gcloud run services logs read parigam-app --region=asia-south2 --project=fabled-sector-485007-i9 --limit=50

# View recent revisions
gcloud run revisions list --service=parigam-app --region=asia-south2 --project=fabled-sector-485007-i9
```

---

## 💻 Local Development Deployment

**Server:** Running on `http://localhost:3000`  
**Start Command:** `npm start`  
**Status:** ✅ Connected to remote database  

### Start Local Server:
```bash
npm start
```

Expected output:
```
PostgreSQL Database connected successfully
Firebase initialized successfully
✅ Server running on http://localhost:3000
✅ Connected to remote database: 34.131.170.121:5432
```

---

## 🗄️ Shared Remote Database

**Host:** `34.131.170.121` (Cloud SQL Public IP)  
**Database:** `tribe_tracker`  
**Port:** `5432`  
**User:** `postgres`  
**Status:** ✅ Accessible from both local and Cloud Run

### Database Connection Details:
```env
DB_HOST=34.131.170.121
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=TempPassword123!
DB_NAME=tribe_tracker
```

---

## 🔧 Configuration Files

### `.env` (Local Development)
```env
# Database (Remote)
DB_HOST=34.131.170.121
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=TempPassword123!
DB_NAME=tribe_tracker

# Email Configuration
EMAIL_USER=parigamapp@gmail.com
EMAIL_PASSWORD=uogt sktw hsjp uqnm

# Session
SESSION_SECRET=your-secret-key-change-this-in-production
```

### Cloud Run (Automatic from Dockerfile)
- Uses the same `.env` file
- Environment variables inherited from local configuration
- Database connection verified on deployment

---

## 📊 Deployment Architecture

```
┌─────────────────────────────────────────────────────────┐
│         Shared Remote PostgreSQL Database              │
│      Cloud SQL: 34.131.170.121:5432                   │
│           tribe_tracker (9 entities)                   │
└─────────────────────────────────────────────────────────┘
           ↑                          ↑
           │                          │
    ┌──────────────┐          ┌──────────────────┐
    │   Local Dev  │          │  Google Cloud    │
    │ localhost:   │          │  Run Service     │
    │    3000      │          │  (asia-south2)   │
    │              │          │                  │
    │ npm start    │          │ parigam-app-     │
    │              │          │ 00233-ggd        │
    └──────────────┘          └──────────────────┘
   Windows Machine        Google Cloud Platform
```

---

## 🧪 Testing Both Deployments

### Test Local Server:
```bash
# Health check
curl http://localhost:3000/health

# Login page
curl http://localhost:3000/login

# Chat endpoint
curl http://localhost:3000/chat
```

### Test Cloud Run Service:
```bash
# Direct URL
https://parigam-app-501549692036.asia-south2.run.app

# Health check
curl https://parigam-app-501549692036.asia-south2.run.app/health

# View logs
gcloud run services logs read parigam-app --region=asia-south2 --project=fabled-sector-485007-i9
```

---

## 📝 Features Available

✅ User Authentication (Email/Password & Firebase)  
✅ Profile Management with Photo Upload  
✅ Tribes & Trip Management  
✅ Real-time Messaging (Socket.IO)  
✅ Friend System  
✅ Expense Tracking  
✅ Location Tracking  
✅ Email OTP Verification  

---

## 🔐 Security Notes

### Current Configuration (Development):
- ✅ CORS enabled
- ✅ Database accessible from 0.0.0.0/0
- ✅ Unauthenticated access allowed
- ⚠️ Passwords stored in plain text (for dev only)
- ⚠️ Session secret is generic

### Before Production:
1. Restrict database access to Cloud Run service only
2. Implement password hashing (bcrypt)
3. Change SESSION_SECRET to a strong random value
4. Enable HTTPS/SSL for all connections
5. Add authentication middleware for admin endpoints
6. Use Cloud SQL Proxy for secure connections
7. Store secrets in Google Cloud Secret Manager

---

## 📈 Monitoring & Logs

### Cloud Run Logs:
```bash
gcloud run services logs read parigam-app --region=asia-south2 --project=fabled-sector-485007-i9 --limit=100
```

### Local Development Logs:
Watch the terminal where `npm start` is running

### Database Monitoring:
```bash
gcloud sql instances describe parigamtest --project=fabled-sector-485007-i9
```

---

## 🚀 Deployment Process

### To Deploy New Changes:

1. **Make code changes locally**
   ```bash
   # Edit files
   ```

2. **Build and test locally**
   ```bash
   npm run build
   npm start
   ```

3. **Deploy to Cloud Run**
   ```bash
   gcloud run deploy parigam-app --source . --region asia-south2 --project fabled-sector-485007-i9 --allow-unauthenticated --quiet
   ```

4. **Verify deployment**
   ```bash
   gcloud run revisions list --service=parigam-app --region=asia-south2 --project=fabled-sector-485007-i9
   ```

---

## 📞 Quick Reference

| Service | URL | Status |
|---------|-----|--------|
| Local Dev | http://localhost:3000 | ✅ Running |
| Cloud Run | https://parigam-app-501549692036.asia-south2.run.app | ✅ Active |
| Database | 34.131.170.121:5432 | ✅ Connected |
| Firebase | parigamauth | ✅ Configured |

---

## ✨ Next Steps

1. ✅ Both deployments are live
2. ✅ Shared remote database configured
3. ⏭️ Test login functionality on both environments
4. ⏭️ Verify Socket.IO real-time features
5. ⏭️ Test file upload (profile photos)
6. ⏭️ Configure production-grade security
7. ⏭️ Set up monitoring and alerts

---

**Last Updated:** February 1, 2026  
**Deployment Revision:** parigam-app-00233-ggd  
**Database:** Cloud SQL (asia-south2)
