# Local Database & File Upload Setup Guide

## Quick Start

This application now uses **PostgreSQL** for the database and **local file storage** for photo/video uploads. No AWS or cloud services needed.

## Setup Instructions

### 1. Install Dependencies
```bash
npm install
```

### 2. PostgreSQL Setup

**Option A: PostgreSQL Server (Windows)**
```
1. Download from: https://www.postgresql.org/download/windows/
2. Install and remember the postgres password
3. Create database:
   psql -U postgres
   CREATE DATABASE tribe_tracker;
```

**Option B: Docker (Easiest)**
```bash
docker run --name postgres-tribe -e POSTGRES_PASSWORD=password -d -p 5432:5432 postgres:latest
docker exec postgres-tribe psql -U postgres -c "CREATE DATABASE tribe_tracker;"
```

### 3. Configure `.env` File

Edit `.env` in project root:
```
DB_HOST=localhost
DB_PORT=5432
DB_USERNAME=postgres
DB_PASSWORD=your_postgres_password
DB_DATABASE=tribe_tracker

UPLOAD_DIR=./uploads
```

### 4. Build & Run

```bash
npm run build
npm start
```

Application will start at **http://localhost:3000**

## Features

✅ User profile photo uploads
✅ Tribe cover photo uploads
✅ Local file storage in `/uploads` directory
✅ File size limit: 50MB
✅ Supports: JPG, PNG, GIF, MP4, MOV videos
✅ Automatic table creation in PostgreSQL
✅ No cloud service costs

## File Upload Routes (To Be Added)

```typescript
POST /upload-profile-photo
POST /tribe/:id/upload-cover
```

## Troubleshooting

**Connection refused error:**
- Check PostgreSQL is running
- Verify credentials in .env

**Module not found errors:**
- Run `npm install` again
- Delete node_modules and package-lock.json, then reinstall

**Port 5432 already in use:**
- Change `DB_PORT` in .env to a different port
- Update PostgreSQL connection to use that port

## Database Tables

Tables created automatically:
- `user` - User accounts with photo URLs
- `tribe` - Tribes with cover photos
- `tribe_member` - Tribe membership
- `message` - Chat messages
- `expense` - Expense tracking

## File Structure

```
uploads/
├── [uuid]-filename.jpg
├── [uuid]-filename.mp4
└── ...
```

Files are stored with UUID prefix to avoid naming conflicts.
