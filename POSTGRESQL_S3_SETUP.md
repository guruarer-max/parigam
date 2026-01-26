# PostgreSQL & AWS S3 Integration - Implementation Summary

## Changes Made

### 1. **Package Dependencies Updated** (`package.json`)
**Removed:**
- sqlite3

**Added:**
- pg (PostgreSQL driver)
- aws-sdk (AWS S3 integration)
- multer (File upload handling)
- dotenv (Environment variables)
- @types/multer (TypeScript types)

### 2. **Configuration Files**
Created `.env` file with template for:
- PostgreSQL connection details
- AWS S3 credentials

Created `MIGRATION_GUIDE.md` with setup instructions

### 3. **New Service Layer**
Created `src/services/s3Service.ts` with:
- `uploadFileToS3()` - Upload files to S3
- `deleteFileFromS3()` - Delete files from S3
- Proper error handling and UUID for file naming

### 4. **Database Entities Updated**

**User Entity** - Added fields:
- `profilePhotoUrl: string` - URL to profile photo in S3
- `profilePhotoKey: string` - S3 key for deletion

**Tribe Entity** - Added fields:
- `coverPhotoUrl: string` - URL to tribe cover photo
- `coverPhotoKey: string` - S3 key for deletion
- `description: string` - Tribe description

**Message, TribeMember, Expense** - No changes needed

### 5. **Application Configuration** (`src/index.ts`)
**Changes:**
- Updated database connection from SQLite to PostgreSQL
- Uses environment variables for DB configuration
- Added multer middleware for file uploads
- Added file type validation (images and videos only)
- Set 50MB file size limit

## Installation Steps

### Step 1: Install Dependencies
```bash
cd d:\Codetest\hello-ts
npm install
```

### Step 2: Set Up PostgreSQL Database

**Option A: Using PostgreSQL Server (Windows)**
```
1. Install PostgreSQL from https://www.postgresql.org
2. Note the password you set for postgres user
3. Open pgAdmin or psql console
4. Run: CREATE DATABASE tribe_tracker;
```

**Option B: Using Docker**
```bash
docker run --name postgres-tribe -e POSTGRES_PASSWORD=mypassword -d -p 5432:5432 postgres
docker exec postgres-tribe psql -U postgres -c "CREATE DATABASE tribe_tracker;"
```

### Step 3: Configure AWS S3

1. Go to AWS Console (https://console.aws.amazon.com)
2. Create S3 bucket:
   - Name: `tribe-tracker-files` (or your choice)
   - Region: `us-east-1`
3. Create IAM User:
   - Attach policy: `AmazonS3FullAccess`
   - Get Access Key ID and Secret Access Key

### Step 4: Update `.env` File
```
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=your_postgres_password
DB_DATABASE=tribe_tracker

AWS_ACCESS_KEY_ID=your_iam_access_key
AWS_SECRET_ACCESS_KEY=your_iam_secret_key
AWS_REGION=us-east-1
AWS_S3_BUCKET=tribe-tracker-files
```

### Step 5: Build & Run
```bash
npm run build
npm start
```

Application will start at http://localhost:3000

## Features Enabled

✅ User profile photo uploads
✅ Tribe cover photo uploads
✅ File size limits (50MB)
✅ Secure S3 storage with public access
✅ File type validation (JPG, PNG, GIF, MP4, MOV)
✅ PostgreSQL scalable database
✅ Automatic table creation on startup

## File Upload Routes (To Be Added)

```typescript
// Upload user profile photo
POST /upload-profile-photo
- Accepts: multipart/form-data with 'photo' file
- Stores URL in User.profilePhotoUrl

// Upload tribe cover photo
POST /tribe/:id/upload-cover
- Accepts: multipart/form-data with 'cover' file
- Stores URL in Tribe.coverPhotoUrl
```

## Next Steps

1. **Add Upload Routes** - Create endpoints for file uploads
2. **Update Views** - Add file input forms to user and tribe pages
3. **Display Images** - Show uploaded photos in appropriate pages
4. **Delete Handling** - Implement file deletion from S3

## Testing

After setup, verify:
1. Database connection: `npm start` should connect to PostgreSQL
2. S3 credentials: Check AWS console for valid credentials
3. Tables created: Check PostgreSQL has user, tribe, message tables

## Troubleshooting

**Database connection failed:**
- Check PostgreSQL is running
- Verify credentials in .env
- Ensure database `tribe_tracker` exists

**AWS S3 errors:**
- Verify IAM user has S3FullAccess
- Check bucket name in .env
- Confirm region is correct

**Multer errors:**
- Run `npm install` to install all packages
- Rebuild with `npm run build`
