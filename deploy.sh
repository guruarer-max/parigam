#!/bin/bash
# Cloud Run Deployment Script for Parigam with Firebase

set -e

PROJECT_ID="fabled-sector-485007-i9"  # Your GCP Project ID
REGION="asia-south2"
SERVICE_NAME="tribe-tracker"
IMAGE_NAME="gcr.io/$PROJECT_ID/$SERVICE_NAME:latest"

echo "ðŸš€ Deploying Parigam with Firebase Authentication"
echo "ðŸ“ Project: $PROJECT_ID"
echo "ðŸŒ Region: $REGION"
echo ""

# Step 1: Create Cloud Secret for Firebase Service Account
echo "1ï¸âƒ£  Creating Cloud Secret for Firebase service account..."
if gcloud secrets describe firebase-service-account --project=$PROJECT_ID >/dev/null 2>&1; then
    echo "   âœ… Secret already exists. Updating..."
    gcloud secrets versions add firebase-service-account \
        --data-file=./firebase-service-account.json \
        --project=$PROJECT_ID
else
    echo "   Creating new secret..."
    gcloud secrets create firebase-service-account \
        --data-file=./firebase-service-account.json \
        --replication-policy="automatic" \
        --project=$PROJECT_ID
fi
echo "   âœ… Secret ready"
echo ""

# Step 2: Build Docker Image
echo "2ï¸âƒ£  Building Docker image..."
docker build -t $IMAGE_NAME .
echo "   âœ… Image built"
echo ""

# Step 3: Push to Google Container Registry
echo "3ï¸âƒ£  Pushing image to Google Container Registry..."
docker push $IMAGE_NAME
echo "   âœ… Image pushed"
echo ""

# Step 4: Deploy to Cloud Run
echo "4ï¸âƒ£  Deploying to Cloud Run..."
gcloud run deploy $SERVICE_NAME \
    --image=$IMAGE_NAME \
    --platform=managed \
    --region=$REGION \
    --allow-unauthenticated \
    --memory=2Gi \
    --cpu=2 \
    --timeout=3600 \
    --max-instances=100 \
    --set-env-vars \
        DB_HOST=/cloudsql/parigamtest,\
        DB_PORT=5432,\
        DB_USER=postgres,\
        DB_PASSWORD=password,\
        DB_NAME=tribe_tracker,\
        NODE_ENV=production,\
        EMAIL_USER=parigamapp@gmail.com,\
        EMAIL_PASSWORD="PariGama*1911",\
        EMAIL_FROM="Parigam <noreply@parigam.com>",\
        FIREBASE_API_KEY=AIzaSyC3nD4B7J6wb7lRfb9Wa-1brT00ARrcKMk,\
        FIREBASE_AUTH_DOMAIN=parigamauth.firebaseapp.com,\
        FIREBASE_PROJECT_ID=parigamauth,\
        FIREBASE_STORAGE_BUCKET=parigamauth.firebasestorage.app,\
        FIREBASE_MESSAGING_SENDER_ID=623806480222,\
        FIREBASE_APP_ID=1:623806480222:web:ae34bc0147a5856ba019cf,\
        SESSION_SECRET=tribe-tracker-session-secret-2024,\
        FIREBASE_SERVICE_ACCOUNT_PATH=/run/secrets/firebase-service-account.json \
    --secrets=firebase-service-account=/run/secrets/firebase-service-account.json \
    --project=$PROJECT_ID

echo "   âœ… Deployment complete!"
echo ""

# Step 5: Get service URL
echo "5ï¸âƒ£  Getting service URL..."
SERVICE_URL=$(gcloud run services describe $SERVICE_NAME \
    --region=$REGION \
    --format='value(status.url)' \
    --project=$PROJECT_ID)

echo "   âœ… Service URL: $SERVICE_URL"
echo ""

# Step 6: Add to Firebase Authorized Domains
echo "6ï¸âƒ£  Add this domain to Firebase Console:"
echo "   ðŸ”— Firebase Console > Settings > Authorized Domains"
echo "   ðŸ“ Add: $(echo $SERVICE_URL | sed 's/https:\/\///g')"
echo ""

echo "âœ¨ Deployment successful!"
echo ""
echo "ðŸ“± Test the deployment:"
echo "   Browser: $SERVICE_URL"
echo "   Health: $SERVICE_URL/health"
echo ""

# Check service status
echo "7ï¸âƒ£  Checking service status..."
gcloud run services describe $SERVICE_NAME \
    --region=$REGION \
    --format='table(status.conditions[].message)' \
    --project=$PROJECT_ID

