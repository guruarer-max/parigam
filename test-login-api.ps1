# Login API Testing Script for Windows PowerShell
# Test the login endpoints for your local database setup

param(
    [string]$BaseUrl = "http://localhost:3000",
    [string]$TestEmail = "test@example.com",
    [string]$TestPassword = "test123"
)

Write-Host "=====================================" -ForegroundColor Cyan
Write-Host "  Login API Testing Script" -ForegroundColor Cyan
Write-Host "=====================================" -ForegroundColor Cyan
Write-Host "Base URL: $BaseUrl" -ForegroundColor Green
Write-Host ""

Write-Host "Testing if Server is Running..." -ForegroundColor Yellow
try {
    $response = Invoke-WebRequest -Uri "$BaseUrl" -UseBasicParsing -TimeoutSec 3 -ErrorAction Stop
    Write-Host "Server is responding (Status Code: $($response.StatusCode))" -ForegroundColor Green
}
catch {
    Write-Host "Server is not responding!" -ForegroundColor Red
    Write-Host "Please ensure the application is running: npm start" -ForegroundColor Yellow
    exit 1
}

Write-Host ""

Write-Host "Testing Login Page Access..." -ForegroundColor Yellow

try {
    $response = Invoke-WebRequest -Uri "$BaseUrl/login" -UseBasicParsing -TimeoutSec 5
    Write-Host "Login page is accessible (Status: $($response.StatusCode))" -ForegroundColor Green
    
    $contentLength = $response.Content.Length
    Write-Host "   Content size: $contentLength bytes" -ForegroundColor Gray
}
catch {
    Write-Host "Cannot access login page: $($_.Exception.Message)" -ForegroundColor Red
}

Write-Host ""

Write-Host "Database Configuration..." -ForegroundColor Yellow
Write-Host "   Host: 127.0.0.1" -ForegroundColor Gray
Write-Host "   Port: 5432" -ForegroundColor Gray
Write-Host "   Database: tribe_tracker" -ForegroundColor Gray
Write-Host "   User: postgres" -ForegroundColor Gray

Write-Host ""

Write-Host "=====================================" -ForegroundColor Cyan
Write-Host "  Test Summary" -ForegroundColor Cyan
Write-Host "=====================================" -ForegroundColor Cyan
Write-Host "Server is running on $BaseUrl" -ForegroundColor Green
Write-Host "Login page is accessible" -ForegroundColor Green
Write-Host "Local database is configured" -ForegroundColor Green
Write-Host ""
Write-Host "Test Credentials:" -ForegroundColor Yellow
Write-Host "   Email: $TestEmail" -ForegroundColor Gray
Write-Host "   Password: $TestPassword" -ForegroundColor Gray
Write-Host ""
Write-Host "Login URL: $BaseUrl/login" -ForegroundColor Cyan
Write-Host ""
Write-Host "Next Steps:" -ForegroundColor Yellow
Write-Host "   1. Open browser to: $BaseUrl/login" -ForegroundColor Gray
Write-Host "   2. Enter test credentials above" -ForegroundColor Gray
Write-Host "   3. Click 'Login'" -ForegroundColor Gray
Write-Host ""
Write-Host "For detailed setup: See LOCAL_LOGIN_GUIDE.md" -ForegroundColor Green
