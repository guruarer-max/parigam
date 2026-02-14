# Clickable Avatar Feature

## Overview
All avatars throughout the app are now clickable. When clicked, they display a modal popup showing:
- User name
- User email  
- Profile picture (if uploaded)
- User description/bio (if available)
- Appropriate message if no profile picture is uploaded

## Implementation Details

### 1. API Endpoint
**New endpoint:** `/api/user/profile/:userId`

Returns user profile data as JSON:
```json
{
  "id": 1,
  "name": "John Doe",
  "email": "john@example.com",
  "description": "Travel enthusiast",
  "profilePhotoUrl": "/api/profile-photo/1",
  "hasProfilePhoto": true
}
```

### 2. Global Profile Modal
Added to `header.ejs` with:
- **Styling**: Responsive modal with fade-in and slide-up animations
- **Layout**: Avatar (80px), name, email, photo section, and description
- **Functionality**: 
  - Closes on background click
  - Closes on Escape key
  - Close button in top-right corner
  - Shows loading state while fetching user data
  - Displays fallback message for missing profile photos

### 3. JavaScript Functions
**In header.ejs:**

```javascript
// Open profile modal for a user
openProfileModal(userId)

// Close the profile modal
closeProfileModal()
```

### 4. Avatar Elements Updated
Added `data-user-id` attribute to all avatar elements across:

- **chat.ejs** - Friend avatars in chat list
- **trip-details.ejs** - Trip participant avatars
- **tribedetails.ejs** - Tribe member avatars  
- **remove-member.ejs** - Member avatars
- **remove-trip-member.ejs** - Trip participant avatars
- **view-users.ejs** - User list avatars
- **add-member.ejs** - Available users avatars

## User Experience

### How It Works
1. User clicks on any avatar throughout the app
2. A modal popup appears with a smooth animation
3. User profile information loads and displays
4. If profile photo exists, it's displayed prominently
5. If no photo, a message "📷 No profile picture uploaded" is shown
6. User can close the modal by:
   - Clicking the × button
   - Clicking outside the modal
   - Pressing Escape key

### Visual Indicators
- Avatars with `data-user-id` have cursor change to pointer
- Avatars show 80% opacity on hover to indicate interactivity

## Responsive Design
- Desktop: Full-width modal with 400px max-width
- Mobile: 90vw width for better mobile visualization
- Smaller avatar size (60px) on mobile for optimal spacing

## Error Handling
- Displays "User not found" if API returns 404
- Shows "Unable to load profile" if fetch fails
- Provides graceful fallback UI
- Non-existent profile photo handling with SVG placeholder

## Technical Details

### Profile Modal Styling
```css
.profile-modal {
  - Position: fixed overlay
  - Z-index: 10000 (above other content)
  - Dark semi-transparent background
  - Flexbox centered content
}

.profile-modal-content {
  - White background with rounded corners
  - Box shadow for depth
  - Smooth animations
  - Responsive padding and sizing
}
```

### Click Event Delegation
- Uses event delegation in header.ejs
- Listens for clicks on elements with `data-user-id` attribute
- Prevents opening chat when avatar is clicked (via `stopPropagation()`)
- Works for dynamically added elements

## Browser Compatibility
- Modern browsers with CSS Grid/Flexbox support
- Mobile browsers (iOS Safari, Android Chrome)
- Responsive across all device sizes

## Future Enhancements
- View user's friend status
- Add/Remove friend button in modal
- Direct message quick action
- View user's tribes/trips affiliation
- User rating/reviews (if feature added)

## Testing Checklist
- ✅ Click avatars on chat page
- ✅ Click avatars on trip details
- ✅ Click avatars on tribe member list
- ✅ Click avatars on add member page
- ✅ Verify modal displays correct user info
- ✅ Test with users with/without profile photos
- ✅ Test modal close functionality
- ✅ Test responsive design on mobile
- ✅ Verify no console errors
