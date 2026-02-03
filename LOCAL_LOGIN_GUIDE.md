# Local Database Login Setup Guide

## Overview

Your Parigam application is now configured to use a local PostgreSQL database for authentication and login. The database connection is automatic when you start the application.

## Database Configuration

### Location
- **Host**: 127.0.0.1 (localhost)
- **Port**: 5432
- **Database**: tribe_tracker
- **User**: postgres
- **Password**: password

### Environment File (.env)
```dotenv
# PostgreSQL Configuration (Local Development)
DB_HOST=127.0.0.1
DB_PORT=5432
DB_USER=postgres
DB_PASSWORD=password
DB_NAME=tribe_tracker
```

## Starting the Application

### Prerequisites
- PostgreSQL must be running on port 5432
- Node.js and npm installed
- Dependencies installed: `npm install`

### Start Command
```bash
npm start
```

The application will:
1. Connect to the local PostgreSQL database
2. Initialize all tables (User, Tribe, Message, etc.)
3. Load Firebase configuration
4. Start the server at http://localhost:3000

### Expected Output
```
Initializing database...
DB_HOST raw value: "127.0.0.1" (type: string, length: 9)
DB_PORT: 5432
DB_USER: postgres
DB_NAME: tribe_tracker
Configuring TCP connection to 127.0.0.1:5432
Attempting database connection (1/15)...
PostgreSQL Database connected successfully
...
Server running on port 3000
```

## Login Options

### Option 1: Test User (Recommended for Testing)

**Credentials:**
- **Email**: `test@example.com`
- **Password**: `test123`

This user is automatically created in the database when you first test login.

### Option 2: Admin User

**Credentials:**
- **Email**: `admin@example.com`
- **Password**: `password`

Default admin account created during database initialization.

### Option 3: Existing Users

The following users exist in the database:
- `prapthiarer@gmail.com`
- `mahindraimperio@gmail.com`
- `thejuarer@gmail.com`
- `sashank@gmail.com`
- `veena@gmail.com`
- And more...

To login with these accounts, you'll need to sign up or contact the account creator for the password.

### Option 4: Create New Account

1. Click **"Sign Up"** on the login page
2. Fill in:
   - Full Name
   - Email
   - Phone Number (optional)
   - Password
   - Confirm Password
3. Click **"Create Account"**
4. Enter the OTP sent to your email (Gmail configuration required)
5. Start using the application

## Email OTP Verification

### For Testing Without Email
If you haven't configured email, you can:

1. **Skip OTP verification** (if app allows)
2. **Use test email credentials** - See EMAIL_OTP_SETUP.md
3. **Test with existing users** - Use admin or test credentials above

### For Production Email Setup
See [EMAIL_OTP_SETUP.md](./EMAIL_OTP_SETUP.md) for configuring Gmail SMTP.

## Login Flow

1. **Visit**: http://localhost:3000
2. **Enter credentials**: Email and password
3. **Submit**: Click "Login"
4. **Redirect**:
   - If no profile photo: Redirects to profile-photo-prompt
   - If has profile photo: Redirects to /menu
5. **Access**:
   - View profile
   - Manage friends
   - Join/create tribes
   - Track locations
   - Chat with friends

## Troubleshooting

### Issue: "Database connection error"
**Solution**: Ensure PostgreSQL is running
```bash
# Check if PostgreSQL is listening on port 5432
netstat -an | findstr "5432"
```

### Issue: "Invalid credentials"
**Cause**: Wrong email or password
**Solution**: 
- Double-check email spelling
- Verify password (case-sensitive)
- Use test@example.com / test123 for testing

### Issue: "User not found"
**Cause**: Account doesn't exist in database
**Solution**: Create a new account via Sign Up

### Issue: "OTP verification failed"
**Cause**: Email not configured or OTP expired
**Solution**: 
- Check EMAIL_OTP_SETUP.md for email configuration
- OTP expires after 10 minutes
- Click "Resend Code"

### Issue: "Firebase authentication error"
**Cause**: Firebase config not loaded
**Solution**: This is optional - use email/password login instead
- Or check FIREBASE_SETUP.md for Firebase configuration

## Database Management

### View Users in Database

Create a simple query script or use PostgreSQL client:

```sql
-- Connect to tribe_tracker database
\c tribe_tracker

-- List all users
SELECT id, name, email, isEmailVerified, createdAt FROM "user" ORDER BY id;

-- Check test user
SELECT * FROM "user" WHERE email = 'test@example.com';
```

### Reset Test User

If you need to reset the test user password:

```sql
UPDATE "user" SET password = 'test123' WHERE email = 'test@example.com';
```

## Security Notes

⚠️ **For Development Only**
- This setup uses a simple password (not hashed)
- Real passwords stored in database
- Don't use in production without proper password hashing

### Production Recommendations
1. Use bcrypt for password hashing
2. Enable SSL for database connections
3. Use strong passwords
4. Implement rate limiting on login
5. Add CAPTCHA for brute force protection
6. Use environment variables for sensitive data

## Firebase Integration (Optional)

If you want to use Google Sign-In:

1. See [FIREBASE_SETUP.md](./FIREBASE_SETUP.md)
2. Firebase and local database can work together
3. Google accounts are auto-created in local database

## Next Steps

After successful login, you can:

1. **Complete profile**: Add profile picture, phone number
2. **Add friends**: Search and send friend requests
3. **Join tribes**: Create or join existing tribes
4. **Track expenses**: Record and split expenses
5. **Chat**: Send messages to friends
6. **Track location**: Share location on tribe maps

## Support

For issues with:
- **Database**: Check PostgreSQL logs
- **Email OTP**: See EMAIL_OTP_SETUP.md
- **Firebase**: See FIREBASE_SETUP.md
- **Deployment**: See CLOUD_RUN_DEPLOYMENT.md

---

**Last Updated**: February 1, 2026
**Status**: ✅ Local database login tested and working
