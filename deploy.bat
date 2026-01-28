@echo off
cd /d "d:\Codetest\hello-ts"
echo Deploying to Google Cloud Run...
"C:\Google\Cloud\google-cloud-sdk\bin\gcloud" run deploy parigam-app ^
  --source=. ^
  --platform=managed ^
  --region=asia-south2 ^
  --allow-unauthenticated ^
  --port=3000 ^
  --set-env-vars=DB_HOST=34.131.248.137,DB_PORT=5432,DB_USER=postgres,DB_PASSWORD=password,DB_NAME=tribe_tracker,NODE_ENV=production
echo.
echo Deployment complete!
echo.
echo Getting service URL...
"C:\Google\Cloud\google-cloud-sdk\bin\gcloud" run services describe parigam-app --region=asia-south2 --format="value(status.url)"
pause
