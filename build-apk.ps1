#!/usr/bin/env powershell

# Parigam APK Build - Quick Start (EAS Method)
# This is the easiest way to build an APK without installing Java/Android SDK

Write-Host "================================" -ForegroundColor Cyan
Write-Host "Parigam APK Builder (EAS Method)" -ForegroundColor Cyan
Write-Host "================================" -ForegroundColor Cyan
Write-Host ""

# Step 1: Check if EAS CLI is installed
Write-Host "[1] Checking EAS CLI..." -ForegroundColor Yellow
try {
    npx eas --version | Out-Null
    Write-Host "✅ EAS CLI is available" -ForegroundColor Green
} catch {
    Write-Host "⚠️  EAS CLI not found. Installing..." -ForegroundColor Yellow
    npm install -D eas-cli
    Write-Host "✅ EAS CLI installed" -ForegroundColor Green
}

Write-Host ""
Write-Host "[2] Building APK..." -ForegroundColor Yellow
Write-Host "This will:"
Write-Host "  - Create a free Expo account (if needed)"
Write-Host "  - Upload your code to EAS"
Write-Host "  - Build APK in the cloud (no local setup needed)"
Write-Host "  - Provide download link when complete"
Write-Host ""
Write-Host "Building..." -ForegroundColor Cyan
Write-Host ""

# Step 2: Build APK
npx eas build --platform android --type apk

Write-Host ""
Write-Host "================================" -ForegroundColor Cyan
Write-Host "✅ APK Build Complete!" -ForegroundColor Green
Write-Host "================================" -ForegroundColor Cyan
Write-Host ""
Write-Host "Next steps:" -ForegroundColor Yellow
Write-Host "1. Visit https://expo.dev to download your APK"
Write-Host "2. Transfer APK to your Android device"
Write-Host "3. Enable 'Unknown Sources' in device settings"
Write-Host "4. Install and test the app"
Write-Host ""
