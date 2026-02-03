# Profile Picture Consistency Fix

## Problem
Profile pictures were displaying inconsistently - they would work for a period of time and then break (404 errors). This occurred because:

1. **Local Storage Issue**: Profile photos were stored in `./uploads` directory which doesn't persist across container restarts
2. **Cloud Run Limitation**: Ephemeral containers in Cloud Run don't maintain file system state between deployments or restarts
3. **No Fallback**: When files were deleted or lost, there was no alternative way to retrieve the image

## Solution Implemented

### 1. **Database Backup Storage**
Added `profilePhotoBase64` column to User entity to store profile photos as base64 in PostgreSQL:
```typescript
@Column({ type: 'text', nullable: true })
profilePhotoBase64?: string;
```

### 2. **Dual Upload System**
Modified `/api/update-profile` endpoint to:
- Save compressed image to local file system (for local development performance)
- Also store original image as base64 in database (for cloud persistence)

### 3. **Fallback Image Serving**
Added new `/api/profile-photo/:userId` endpoint that:
- Retrieves profile photos from database when file system access fails
- Serves base64-encoded images with proper headers
- Works seamlessly on Cloud Run without persistent storage

### 4. **Client-Side Error Handling**
Enhanced profile.ejs with `handleImageError()` function:
```javascript
function handleImageError(userId) {
  const img = document.getElementById('avatarImg');
  if (img && !img.src.includes('/api/profile-photo/')) {
    // If file system image fails, fallback to database
    img.src = `/api/profile-photo/${userId}`;
  }
}
```

Added `onerror` handler to all profile image tags:
```html
<img src="<%= user.profilePhotoUrl %>" alt="<%= user.name %>" 
     onerror="handleImageError(<%= user.id %>)">
```

### 5. **Updated View Pages**
Added fallback handlers to:
- `profile.ejs` - Full fallback with handleImageError function
- `add-member.ejs` - Inline onerror handler for member list

## Technical Details

### Upload Flow
```
User Uploads Photo
    ↓
compress with sharp (80% quality)
    ↓
    ├→ Save to ./uploads + gzip (local dev performance)
    └→ Store as base64 in database (cloud reliability)
    ↓
Return file URL & store in user.profilePhotoUrl
```

### Display Flow
```
1. Try loading from file system (/uploads/:filename)
   ├→ Success: Display image
   └→ Error: Trigger onerror handler
       ↓
2. Try loading from database (/api/profile-photo/:userId)
   ├→ Success: Display image from database
   └→ Error: Show placeholder avatar
```

## Benefits

✅ **Local Development**: Fast file system access, no database queries
✅ **Cloud Deployment**: Reliable database-backed images survive restarts
✅ **Graceful Degradation**: Falls back to placeholder if both fail
✅ **No Breaking Changes**: Existing code continues to work
✅ **Persistent Storage**: Images always recoverable from database
✅ **Performance**: Multiple retrieval strategies for optimal speed

## Files Modified

1. **src/entities/User.ts**
   - Added `profilePhotoBase64` column

2. **src/services/s3Service.ts**
   - Added `encodeFileToBase64()` function
   - Added `decodeBase64ToFile()` function
   - Improved error handling in `uploadFileToS3()`

3. **src/index.ts**
   - Updated `/api/update-profile` endpoint to store base64
   - Added `/api/profile-photo/:userId` endpoint for database retrieval
   - Enhanced error handling in `/uploads/:filename` endpoint

4. **src/views/profile.ejs**
   - Added `onerror="handleImageError()"` attribute to avatar image
   - Added `handleImageError()` JavaScript function
   - Improved fallback handling

5. **src/views/add-member.ejs**
   - Added inline `onerror` handler with fallback URL

## Testing

### Local Development
```bash
npm start
# Photos saved to both ./uploads and database
# Can browse/edit profile with reliable images
```

### Cloud Run Deployment
```bash
gcloud run deploy parigam-app --source . --region asia-south2 --project fabled-sector-485007-i9 --allow-unauthenticated --quiet
# Photos served from database even if ephemeral storage lost
# Survives container restarts and scale changes
```

## Deployment Status

✅ **Local**: Updated and tested
✅ **Cloud Run**: Revision `parigam-app-00234-szv` deployed with fixes
✅ **Database**: Remote PostgreSQL updated with new column

## Future Improvements

1. **Cloud Storage Integration**: Use Google Cloud Storage for large media files
2. **Image Format Detection**: Detect MIME type instead of assuming JPEG
3. **CDN Caching**: Cache database images with CloudFront/CDN
4. **Cleanup Task**: Periodic cleanup of orphaned base64 data
5. **Compression Options**: Allow users to choose image quality

---

**Last Updated**: February 1, 2026  
**Version**: 1.1 (Profile Photo Consistency Fix)
