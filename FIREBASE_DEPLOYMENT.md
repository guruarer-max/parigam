# Firebase + Google Cloud Run Deployment Guide

Quick reference for deploying Tribe Tracker with Firebase authentication to Google Cloud Run.

## Prerequisites

- Google Cloud Project with Cloud Run enabled
- Firebase project configured (see FIREBASE_SETUP.md)
- `gcloud` CLI installed
- Service account JSON file from Firebase

## Quick Deployment Steps

### 1. Prepare Firebase Service Account

```bash
# Download service account from Firebase Console
# Project Settings > Service Accounts > Generate New Private Key
# Save as firebase-service-account.json in project root
```

### 2. Create Cloud Run Secrets (Recommended)

```bash
# Store service account in Google Cloud Secrets
gcloud secrets create firebase-service-account \
  --data-file=./firebase-service-account.json \
  --project=YOUR_GCP_PROJECT
```

### 3. Build and Push Docker Image

```bash
# Build Docker image
docker build -t gcr.io/YOUR_GCP_PROJECT/tribe-tracker:latest .

# Push to Google Container Registry
docker push gcr.io/YOUR_GCP_PROJECT/tribe-tracker:latest
```

### 4. Deploy to Cloud Run

```bash
gcloud run deploy tribe-tracker \
  --image gcr.io/YOUR_GCP_PROJECT/tribe-tracker:latest \
  --platform managed \
  --region asia-south2 \
  --memory 2Gi \
  --cpu 2 \
  --timeout 3600 \
  --set-env-vars \
    FIREBASE_API_KEY=YOUR_API_KEY,\
    FIREBASE_AUTH_DOMAIN=your-project.firebaseapp.com,\
    FIREBASE_PROJECT_ID=your-project-id,\
    FIREBASE_STORAGE_BUCKET=your-project.appspot.com,\
    FIREBASE_MESSAGING_SENDER_ID=YOUR_SENDER_ID,\
    FIREBASE_APP_ID=YOUR_APP_ID,\
    FIREBASE_SERVICE_ACCOUNT_PATH=/run/secrets/firebase-service-account.json,\
    DB_HOST=YOUR_CLOUD_SQL_IP,\
    DB_PORT=5432,\
    DB_USER=postgres,\
    DB_PASSWORD=YOUR_DB_PASSWORD,\
    DB_NAME=tribe_tracker,\
    SESSION_SECRET=YOUR_SESSION_SECRET,\
    GROQ_API_KEY=YOUR_GROQ_KEY,\
    GOOGLE_MAPS_API_KEY=YOUR_MAPS_KEY,\
    AWS_REGION=ap-south-1,\
    AWS_ACCESS_KEY_ID=YOUR_AWS_KEY,\
    AWS_SECRET_ACCESS_KEY=YOUR_AWS_SECRET,\
    S3_BUCKET_NAME=YOUR_S3_BUCKET \
  --secrets firebase-service-account=/run/secrets/firebase-service-account.json \
  --allow-unauthenticated \
  --concurrency 100 \
  --max-instances 100
```

### 5. Configure Firebase Console

1. Go to Firebase Console > Settings > Authorized domains
2. Add your Cloud Run domain:
   ```
   tribe-tracker-xxxxx.run.app
   ```

### 6. Verify Deployment

```bash
# Check service is running
gcloud run services describe tribe-tracker --region asia-south2

# View logs
gcloud run logs read tribe-tracker --limit=50

# Test endpoint
curl https://tribe-tracker-xxxxx.run.app/health
```

## Environment Variables Reference

| Variable | Description | Example |
|----------|-------------|---------|
| `FIREBASE_API_KEY` | Web API Key | `AIzaSy...` |
| `FIREBASE_AUTH_DOMAIN` | Auth domain | `tribe-tracker.firebaseapp.com` |
| `FIREBASE_PROJECT_ID` | Firebase project ID | `tribe-tracker` |
| `FIREBASE_STORAGE_BUCKET` | Storage bucket | `tribe-tracker.appspot.com` |
| `FIREBASE_MESSAGING_SENDER_ID` | Cloud Messaging ID | `123456789` |
| `FIREBASE_APP_ID` | Firebase app ID | `1:123456789:web:abc...` |
| `FIREBASE_SERVICE_ACCOUNT_PATH` | Path to service account | `/run/secrets/firebase-service-account.json` |

## Troubleshooting

### "Firebase not initialized" in logs

```bash
# Check environment variables
gcloud run services describe tribe-tracker --region asia-south2 | grep FIREBASE

# Check secrets are mounted
# If using secrets, verify the path is correct
```

### Google Sign-In button doesn't appear

```bash
# Check Firebase config is being rendered
curl https://your-service.run.app/ | grep firebaseConfig

# Check authorized domains in Firebase Console
```

### "Connection refused" to database

```bash
# Check Cloud SQL Proxy is running
# Or verify VPC connector is attached to Cloud Run service
gcloud run services describe tribe-tracker --region asia-south2 | grep vpc-connector
```

## Updating After Code Changes

```bash
# 1. Rebuild Docker image
docker build -t gcr.io/YOUR_GCP_PROJECT/tribe-tracker:latest .

# 2. Push to registry
docker push gcr.io/YOUR_GCP_PROJECT/tribe-tracker:latest

# 3. Deploy (Cloud Run auto-detects new image)
gcloud run deploy tribe-tracker \
  --image gcr.io/YOUR_GCP_PROJECT/tribe-tracker:latest \
  --platform managed \
  --region asia-south2 \
  --allow-unauthenticated
```

## Monitoring

### View Logs

```bash
# Real-time logs
gcloud run logs read tribe-tracker --follow

# Last 100 entries
gcloud run logs read tribe-tracker --limit=100

# Filter errors
gcloud run logs read tribe-tracker | grep ERROR
```

### Check Metrics

```bash
# Open Cloud Console
gcloud run describe tribe-tracker --region asia-south2
# Shows: memory, CPU, latency, request count
```

## Rollback

```bash
# List previous deployments
gcloud run revisions list --service tribe-tracker --region asia-south2

# Traffic is automatically shifted to newest revision
# To revert to previous:
gcloud run deploy tribe-tracker \
  --image gcr.io/YOUR_GCP_PROJECT/tribe-tracker:PREVIOUS_DIGEST \
  --region asia-south2
```

## Cost Optimization

```bash
# Reduce memory if not needed
gcloud run deploy tribe-tracker \
  --memory 1Gi \
  --region asia-south2

# Set max instances to limit costs
gcloud run deploy tribe-tracker \
  --max-instances 10 \
  --region asia-south2
```

## Useful Commands

```bash
# Get service URL
gcloud run services describe tribe-tracker --region asia-south2 | grep "URL:"

# Delete deployment
gcloud run services delete tribe-tracker --region asia-south2

# Check authentication
gcloud run services describe tribe-tracker --format='value(spec.template.spec.serviceAccountName)'

# Update single variable
gcloud run services update tribe-tracker --region asia-south2 \
  --update-env-vars FIREBASE_API_KEY=new_value

# View service details
gcloud run services list --region asia-south2
```

## Notes

- Cloud Run is fully managed, no infrastructure setup needed
- Auto-scales to zero when not in use (cost savings)
- Minimum billable duration: 100ms
- Cold start time: ~5-10 seconds for first request
- Subsequent requests: <100ms typically

## Firebase + Cloud Run Best Practices

1. **Use Cloud Secrets for sensitive data** (not env vars)
2. **Enable Cloud Audit Logs** to monitor access
3. **Set up Cloud Monitoring** alerts for errors
4. **Use Cloud CDN** for static files
5. **Enable HTTPS** (automatic on Cloud Run)
6. **Rate limit** if needed: `--concurrency 100`
7. **Monitor costs** with Cloud Billing alerts

---

For more details, see:
- [Cloud Run Documentation](https://cloud.google.com/run/docs)
- [Firebase Setup Guide](./FIREBASE_SETUP.md)
- [Implementation Summary](./FIREBASE_IMPLEMENTATION.md)
