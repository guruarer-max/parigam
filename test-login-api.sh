#!/bin/bash
# Login API Testing Commands
# These commands can be used to test the login endpoints without a browser

# Variables
BASE_URL="http://localhost:3000"
TEST_EMAIL="test@example.com"
TEST_PASSWORD="test123"

# ============================================
# 1. Test Login with Credentials
# ============================================
echo "🔐 Testing Login with Test Credentials..."
curl -X POST "$BASE_URL/login" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "email=$TEST_EMAIL&password=$TEST_PASSWORD" \
  -L -v

# ============================================
# 2. Test Login with Admin Credentials
# ============================================
echo -e "\n\n🔐 Testing Login with Admin Credentials..."
curl -X POST "$BASE_URL/login" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "email=admin@example.com&password=password" \
  -L -v

# ============================================
# 3. Test Invalid Credentials
# ============================================
echo -e "\n\n❌ Testing Login with Invalid Credentials..."
curl -X POST "$BASE_URL/login" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "email=$TEST_EMAIL&password=wrongpassword" \
  -L -v

# ============================================
# 4. Test Sign Up
# ============================================
echo -e "\n\n📝 Testing Sign Up..."
NEW_USER_EMAIL="newuser_$(date +%s)@example.com"
curl -X POST "$BASE_URL/signup" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "name=Test User&email=$NEW_USER_EMAIL&phoneNumber=%2B14155552671&password=TestPass123&confirmPassword=TestPass123" \
  -L -v

# ============================================
# 5. Test Profile Photo Upload (requires session)
# ============================================
echo -e "\n\n📸 Testing Profile Photo Upload..."
# First create a session cookie
COOKIES=$(mktemp)
curl -X POST "$BASE_URL/login" \
  -H "Content-Type: application/x-www-form-urlencoded" \
  -d "email=$TEST_EMAIL&password=$TEST_PASSWORD" \
  -c "$COOKIES" \
  -L -s > /dev/null

# Then upload photo
echo "Uploading photo with authenticated session..."
curl -X POST "$BASE_URL/api/update-profile" \
  -H "Accept: application/json" \
  -F "name=Updated Name" \
  -F "phoneNumber=+1234567890" \
  -F "profilePhoto=@/path/to/image.jpg" \
  -b "$COOKIES" \
  -L -v

rm "$COOKIES"

# ============================================
# 6. Test Database Connection
# ============================================
echo -e "\n\n🗄️ Testing Database Connection..."
# Check if server is responding
curl -X GET "$BASE_URL/health" -v 2>/dev/null || echo "Health endpoint not available"

echo -e "\n\n✅ Login API tests complete!"
