# Google Cloud Run Deployment Guide

## Prerequisites

1. **Google Cloud CLI installed**: [Install gcloud](https://cloud.google.com/sdk/docs/install)
2. **Docker installed** (optional, Cloud Run can build for you)
3. **Project ID**: `fabled-sector-485007-i9`
4. **Region**: `asia-south2`

---

## Step 1: Build the Application

```powershell
cd "d:\Codetest\hello-ts"
npm run build
```

---

## Step 2: Authenticate with Google Cloud

```powershell
gcloud auth login
```

Set your project:

```powershell
gcloud config set project fabled-sector-485007-i9
```

---

## Step 3: Enable Required APIs

```powershell
gcloud services enable run.googleapis.com
gcloud services enable cloudbuild.googleapis.com
gcloud services enable containerregistry.googleapis.com
```

---

## Step 4: Deploy to Cloud Run

### Option A: Using Source Code (Easiest) ⭐

Cloud Run will automatically build your Docker image:

```powershell
gcloud run deploy parigam-app `
  --source . `
  --platform managed `
  --region asia-south2 `
  --allow-unauthenticated `
  --port 3000 `
  --set-env-vars=DB_HOST=34.131.248.137,DB_PORT=5432,DB_USER=postgres,DB_PASSWORD=password,DB_NAME=tribe_tracker,NODE_ENV=production
```

**This command will:**
- Build your Docker image automatically
- Deploy to Cloud Run
- Create a public URL (e.g., `https://parigam-app-xxxxx.run.app`)
- Set all environment variables
- Allow unauthenticated access

**Wait 3-5 minutes for deployment to complete.**

### Option B: Manual Docker Build (If you have Docker)

```powershell
# Build Docker image
docker build -t gcr.io/fabled-sector-485007-i9/parigam-app:latest .

# Push to Google Container Registry
docker push gcr.io/fabled-sector-485007-i9/parigam-app:latest

# Deploy
gcloud run deploy parigam-app `
  --image gcr.io/fabled-sector-485007-i9/parigam-app:latest `
  --platform managed `
  --region asia-south2 `
  --allow-unauthenticated `
  --port 3000 `
  --set-env-vars=DB_HOST=34.131.248.137,DB_PORT=5432,DB_USER=postgres,DB_PASSWORD=password,DB_NAME=tribe_tracker,NODE_ENV=production
```

---

## Step 5: Get Your Deployment URL

After deployment completes, you'll see output like:

```
Service URL: https://parigam-app-xxxxx.run.app
```

Copy this URL - this is your public application link!

Or retrieve it with:

```powershell
gcloud run services describe parigam-app --region asia-south2 --format 'value(status.url)'
```

---

## Step 6: Test Your Deployment

Open the service URL in your browser:
```
https://parigam-app-xxxxx.run.app
```

Test key features:
- [ ] User login
- [ ] Send/receive messages
- [ ] Create tribes
- [ ] Upload media
- [ ] View expenses

---

## Step 7: Access on Mobile

1. **Mobile Browser**: Open the Cloud Run URL on your phone's browser
2. **Test Features**: All features should work like the desktop version
3. **Responsive Design**: The app already supports mobile (EJS templates are responsive)

---

## Troubleshooting

### Check Deployment Status

```powershell
gcloud run services describe parigam-app --region asia-south2
```

### View Logs

```powershell
gcloud run services logs read parigam-app --region asia-south2 --limit 50
```

### Common Issues

**Error: "Permission denied"**
```powershell
gcloud auth application-default login
```

**Error: "Database connection failed"**
- Verify `DB_HOST` IP is correct (34.131.248.137)
- Check if your Cloud Run IP is whitelisted in Cloud SQL
- Add Cloud Run service IP to Cloud SQL firewall:
  ```powershell
  gcloud sql instances describe parigamtest --format 'value(ipAddresses[0].ipAddress)'
  ```

**Error: "Container failed to start"**
```powershell
gcloud run services logs read parigam-app --region asia-south2 --limit 100
```

---

## Update Deployment

After making code changes:

```powershell
npm run build
gcloud run deploy parigam-app `
  --source . `
  --platform managed `
  --region asia-south2 `
  --allow-unauthenticated `
  --port 3000
```

---

## Cloud Run Configuration Details

| Setting | Value |
|---------|-------|
| Service Name | parigam-app |
| Platform | Managed |
| Region | asia-south2 |
| Port | 3000 |
| Memory | 256 MB (default) |
| CPU | 1 (default) |
| Timeout | 300 seconds (default) |
| Concurrency | 80 (default) |

To increase resources:

```powershell
gcloud run deploy parigam-app `
  --memory 512Mi `
  --cpu 2 `
  --region asia-south2 `
  --update-env-vars=...
```

---

## Networking Configuration

### Connect Cloud Run to Cloud SQL

Currently using public IP. For production, use Cloud SQL Auth Proxy:

```powershell
gcloud run deploy parigam-app `
  --source . `
  --region asia-south2 `
  --add-cloudsql-instances=fabled-sector-485007-i9:asia-south2:parigamtest `
  --set-env-vars=DB_HOST=/cloudsql/fabled-sector-485007-i9:asia-south2:parigamtest,DB_USER=postgres,DB_PASSWORD=password,DB_NAME=tribe_tracker
```

Update code to use socket path:
```typescript
host: process.env.DB_HOST || "localhost",
```

---

## Monitoring

In Google Cloud Console:

1. Go to **Cloud Run** → **parigam-app**
2. Monitor:
   - Invocations
   - Error rate
   - Latency
   - Memory usage
   - CPU usage

Set up alerts:
1. **Monitoring** → **Alerting** → **Create Policy**
2. Condition: Error rate > 5%
3. Notification: Email

---

## Cost Estimation

| Resource | Pricing | Monthly Cost |
|----------|---------|--------------|
| Cloud Run (2M requests) | First 2M free | $0 |
| Compute (512 MB) | ~$0.00001667/sec | ~$0.50 |
| Cloud SQL | | ~$44 |
| **Total** | | **~$44/month** |

---

## Rollback to Previous Version

```powershell
gcloud run deploy parigam-app `
  --image=gcr.io/fabled-sector-485007-i9/parigam-app:previous `
  --region asia-south2
```

---

## Cleaning Up

If you want to delete the deployment:

```powershell
gcloud run services delete parigam-app --region asia-south2
```

---

## Next Steps

1. ✅ Deploy to Cloud Run
2. ✅ Test on mobile browser
3. 🔄 Create APK for native app (optional)
4. 📊 Set up monitoring and logging
5. 🔒 Enable authentication/authorization
6. 🚀 Production: Use Cloud SQL Auth Proxy

