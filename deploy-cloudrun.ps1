param(
    [string]$Project = "fabled-sector-485007-i9",
    [string]$Region = "asia-south2",
    [string]$Service = "parigam-app",
    [string]$ImageName = "parigam-app",
    [hashtable]$EnvVars = @{ DB_HOST = "34.131.248.137"; DB_PORT = "5432"; DB_USER = "postgres"; DB_PASSWORD = "password"; DB_NAME = "tribe_tracker"; NODE_ENV = "production" },
    [switch]$SkipNpmBuild
)

$ErrorActionPreference = "Stop"
Push-Location $PSScriptRoot
try {
    $imageTag = "gcr.io/$Project/$ImageName"
    $envVarString = ($EnvVars.GetEnumerator() | ForEach-Object { "{0}={1}" -f $_.Key, $_.Value }) -join ","

    if (-not $SkipNpmBuild) {
        Write-Host "Running npm build..."
        npm run build
    }

    Write-Host "Submitting image to Cloud Build..."
    gcloud builds submit . --tag $imageTag --project $Project

    Write-Host "Deploying to Cloud Run..."
    gcloud run deploy $Service `
        --image $imageTag `
        --platform managed `
        --region $Region `
        --allow-unauthenticated `
        --set-env-vars $envVarString `
        --project $Project

    Write-Host "Deployment complete."
}
finally {
    Pop-Location
}
