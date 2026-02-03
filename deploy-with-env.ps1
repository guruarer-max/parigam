#!/usr/bin/env pwsh
# Deploy with corrected Firebase environment variables

$projectId = "fabled-sector-485007-i9"
$region = "asia-south2"
$serviceName = "parigam-app"

$env_vars = @(
    "FIREBASE_API_KEY=AIzaSyC3nD4B7J6wb7lRfb9Wa-1brT00ARrcKMk"
    "FIREBASE_AUTH_DOMAIN=parigamauth.firebaseapp.com"
    "FIREBASE_PROJECT_ID=parigamauth"
    "FIREBASE_STORAGE_BUCKET=parigamauth.appspot.com"
    "FIREBASE_MESSAGING_SENDER_ID=623806480222"
    "FIREBASE_APP_ID=1:623806480222:web:ae34bc0147a5856ba019cf"
    "DB_HOST=10.0.0.3"
    "DB_PORT=5432"
    "DB_USER=postgres"
    "DB_PASSWORD=TempPassword123!"
    "DB_NAME=tribe_tracker"
    "EMAIL_USER=parigamapp@gmail.com"
    "EMAIL_PASSWORD=uogt sktw hsjp uqnm"
    "SESSION_SECRET=your-secret-key-change-this-in-production"
)

$env_str = $env_vars -join ','

Write-Host "Deploying to Cloud Run with corrected environment variables..."
Write-Host "Environment variables count: $($env_vars.Count)"
Write-Host ""

&gcloud run deploy $serviceName `
  --source . `
  --region $region `
  --project $projectId `
  --allow-unauthenticated `
  --set-env-vars "$env_str" `
  2>&1 | Select-Object -Last 15

Write-Host ""
Write-Host "✅ Deployment completed. Waiting 30 seconds for service to stabilize..."
Start-Sleep -Seconds 30

Write-Host ""
Write-Host "Verifying Firebase configuration..."
&gcloud run services describe $serviceName --region $region --project $projectId --format='yaml' | `
  Select-String "FIREBASE_API_KEY" -Context 0,2
