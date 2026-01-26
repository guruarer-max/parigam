# PostgreSQL & AWS S3 Migration Guide

## Setup Instructions

### 1. Install Dependencies
```bash
npm install
```

### 2. PostgreSQL Setup

**On Windows (using PostgreSQL installer):**
1. Download PostgreSQL from https://www.postgresql.org/download/windows/
2. Run the installer and note your password
3. During installation, remember the port (default: 5432)
4. Create a new database:
   ```sql
   CREATE DATABASE tribe_tracker;
   ```

**Using Docker (alternative):**
```bash
docker run --name postgres-tribe -e POSTGRES_PASSWORD=password -d -p 5432:5432 postgres
```

### 3. AWS S3 Setup

1. Go to [AWS Console](https://console.aws.amazon.com)
2. Create an S3 bucket (e.g., `tribe-tracker-files`)
3. Create IAM user with S3 full access
4. Get Access Key ID and Secret Access Key

### 4. Environment Variables

Create a `.env` file in the root directory:
```
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=your_password
DB_DATABASE=tribe_tracker

AWS_ACCESS_KEY_ID=your_access_key
AWS_SECRET_ACCESS_KEY=your_secret_key
AWS_REGION=us-east-1
AWS_S3_BUCKET=your_bucket_name
```

### 5. Build & Run

```bash
npm run build
npm start
```

The application will automatically create tables in PostgreSQL.

## File Upload Features Added

- User profile photo upload
- Tribe cover photo upload
- Support for JPG, PNG, GIF images and MP4, MOV videos
- File size limit: 50MB
- All files stored securely in AWS S3

## Database Migration from SQLite

The old SQLite database is no longer used. All data will be in PostgreSQL.

If you need to migrate old data:
1. Export data from SQLite
2. Transform to PostgreSQL format
3. Import to PostgreSQL

The new schema includes:
- `User.profilePhotoUrl` - URL to profile photo in S3
- `User.profilePhotoKey` - S3 key for file deletion
- `Tribe.coverPhotoUrl` - URL to tribe cover photo in S3
- `Tribe.coverPhotoKey` - S3 key for file deletion
- `Tribe.description` - New field for tribe description
