# Message Timestamp Implementation

## Overview
Chat messages now store and display timestamps in 12-hour format according to the user's local timezone.

## Changes Made

### 1. Backend - Message Storage
✅ **Already Implemented in Message Entity** (`src/entities/Message.ts`)
- `@CreateDateColumn()` decorator automatically stores `createdAt` timestamp when message is created
- Timestamps are stored in UTC in the database
- Backend API endpoints already include `createdAt` in message responses

### 2. Backend - Socket Emission
✅ **Already Implemented in Socket Handlers** (`src/index.ts`)
- `send-message` event: Emits message with `createdAt` 
- `send-group-message` event: Emits message with `createdAt`
- `send-trip-message` event: Emits message with `createdAt`

### 3. Frontend - Timestamp Display
✅ **New Implementation in `src/views/chat-with.ejs`**

#### Added: `formatMessageTime()` Function
```javascript
function formatMessageTime(createdAt) {
  // Uses message's actual createdAt timestamp
  // Converts to user's local timezone automatically
  // Formats in 12-hour format (e.g., "02:45 PM")
  // Returns "Just now" for invalid dates
}
```

#### Key Features:
- **Uses Actual Timestamp**: Takes `createdAt` from message object (not current time)
- **User Timezone**: Automatically detects user's local timezone using `Intl.DateTimeFormat()`
- **12-Hour Format**: Displays time as "HH:MM AM/PM" instead of 24-hour format
- **Error Handling**: Gracefully handles invalid or missing timestamps
- **Browser-Native**: Uses JavaScript's native `toLocaleTimeString()` method

#### Updated: `addMessageToUI()` Function
```javascript
function addMessageToUI(message) {
  // Now uses formatMessageTime(message.createdAt)
  // Previously used: new Date().toLocaleTimeString()
  // This ensures each message shows its actual send time
}
```

## Data Flow

### Message Creation Flow:
1. User sends message via chat input
2. Socket event sent to backend
3. Backend saves message with **automatic `createdAt` timestamp**
4. Backend emits `receive_message` event with `createdAt` included
5. Frontend receives message with `createdAt`
6. `addMessageToUI()` calls `formatMessageTime(message.createdAt)`
7. Message displays with **actual send time in 12-hour format**

### Message Loading Flow:
1. User opens a chat
2. Frontend calls API to load messages (`/api/messages/:userId`, `/api/messages/tribe/:tribeId`, etc.)
3. Backend returns messages with `createdAt` field
4. Frontend calls `addMessageToUI()` for each message
5. `formatMessageTime()` converts timestamp to 12-hour format
6. Messages display with **correct timestamp in user's timezone**

## Timezone Support

### How It Works:
- Database stores timestamps in **UTC**
- Browser's JavaScript automatically converts to **user's local timezone**
- No server-side timezone conversion needed
- Works across different timezones seamlessly

### Example:
- Message sent at: 2:45 PM IST (UTC+5:30)
- Database stores: 2024-02-02 09:15:00 UTC
- User in EST (-5:00 UTC): Sees 4:15 AM EST ✓
- User in IST (+5:30 UTC): Sees 2:45 PM IST ✓
- User in PST (-8:00 UTC): Sees 1:15 AM PST ✓

## Format Examples

| Scenario | Display |
|----------|---------|
| Message sent at 2:45 PM | `02:45 PM` |
| Message sent at 9:15 AM | `09:15 AM` |
| Invalid timestamp | `Just now` |
| Future date handling | `Just now` (fallback) |

## Testing

### What to Test:
1. **Send a message** → Verify timestamp shows current time in 12-hour format
2. **Receive a message** → Verify timestamp shows sender's send time
3. **Load chat history** → Verify all message timestamps are correct
4. **Different timezones** → Messages display correctly relative to user's timezone
5. **Tribe/Trip messages** → Group messages show sender name + correct timestamp

### Browser Console:
- No errors related to timestamp formatting
- Pre-existing S3 errors unrelated to messaging

## Files Modified
- `src/views/chat-with.ejs`: Added `formatMessageTime()` and updated `addMessageToUI()`

## Files NOT Changed (Already Working)
- `src/index.ts`: Socket handlers already emit `createdAt`
- `src/entities/Message.ts`: Already has `@CreateDateColumn()`
- Database: Timestamps already being stored correctly

## Backward Compatibility
✅ **Fully Compatible**
- Old messages without `createdAt` are handled gracefully
- Falls back to "Just now" for missing timestamps
- No database migration required
- All existing messages work correctly

## Future Enhancements
- Show date along with time for older messages (e.g., "02:45 PM Jan 15")
- Show relative time for recent messages (e.g., "5 minutes ago")
- Add message edit timestamp
- Display timezone abbreviation (e.g., "02:45 PM EST")
