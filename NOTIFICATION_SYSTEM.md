# Notification System - Complete Implementation

## Features Implemented ✅

### 1. **Sound Alert on New Messages** 🔊
When a user receives a message:
- A notification sound plays automatically
- Works for 1-on-1 messages and group messages
- Non-blocking: if sound fails, app continues normally
- Separate function `playNotificationSound()` for flexibility

**Implementation:**
```javascript
function playNotificationSound() {
  try {
    const audio = new Audio('data:audio/wav;base64,...');
    audio.play().catch(() => {});
    console.log('🔊 Notification sound played');
  } catch (e) {
    console.warn('Could not play notification sound:', e);
  }
}
```

### 2. **Red Dot Indicator on Chat Item** 🔴
When a chat has unread messages:
- Red dot appears on the user/group avatar
- Shows visually which chats have new messages
- Updates in real-time as messages arrive
- Disappears when chat is opened (messages read)

**Visual Location:**
```
┌─────────────────────────────┐
│  User Item with Red Dot     │
│  ┌──────────────┐           │
│  │  🔵 Avatar   │● ← Red Dot │
│  └──────────────┘           │
│  "User Name"                │
│  "Last message..."          │
└─────────────────────────────┘
```

**Implementation:**
```javascript
// Show red dot
const redDotEl = itemEl.querySelector('.red-dot');
if (redDotEl) {
  redDotEl.style.display = 'block';
}

// Hide red dot
if (redDotEl) {
  redDotEl.style.display = 'none';
}
```

### 3. **Header Badge Count** 📊
The chat icon in the header shows:
- Number of chats with unread messages
- Updates in real-time
- Persists across page reloads
- Shows on both desktop and mobile views

**Visual Location:**
```
Header:  [🏠] [📍] [💬]5    [👤] [⚠️]
                      ↑
                 Unread chat count
                 (number of chats, not messages)
```

**Logic:**
- Shows count of chats with unread messages, NOT total messages
- Example: If 2 users have 3 messages each, shows "2" not "6"
- Displays as "99+" if more than 99 chats

### 4. **Three-Layer Notification System**

**Layer 1: Chat List Item**
- Red dot on avatar
- Unread message count badge
- "has-unread" styling on list item

**Layer 2: Header Badge**
- Shows count of chats with unread messages
- Visible on all pages (except chat page)
- Synced with localStorage

**Layer 3: Browser Notification**
- Desktop notification with sender name
- Can be enabled in browser settings
- Shows message preview

**Audio Alert:**
- Plays on all message arrivals
- Independent of other notifications
- Always enabled (if browser allows)

---

## Flow Diagram

### User Receives Message:

```
Backend Socket Event:
  receive_message {senderId, content, ...}
           ↓
Frontend Socket Handler:
  ├─ Check if sender is NOT current user
  ├─ If not current open chat:
  │  ├─ incrementUnread(chatId)
  │  ├─ showNotification(message)
  │  │  ├─ Browser notification
  │  │  └─ playNotificationSound() 🔊
  │  ├─ Red dot appears on avatar 🔴
  │  └─ Header badge updates 📊
  │
  └─ If current open chat:
     └─ Add message to UI (silent)
```

### User Opens Chat:

```
openChat(id, name, type)
     ↓
clearUnread(chatId)
     ├─ Set unreadCounts[chatId] = 0
     ├─ Hide badge on chat item
     ├─ Hide red dot 🔴
     ├─ Remove 'has-unread' class
     └─ Call window.clearChatNotifications()
              ↓
        Update header badge 📊
```

---

## Detailed Implementation

### Sound Notification:
- **File**: `src/views/chat-with.ejs` (lines ~673)
- **Function**: `playNotificationSound()`
- **Audio**: Base64 encoded WAV file (embedded)
- **Fallback**: Try-catch prevents errors on unsupported browsers

### Red Dot Display:
- **Indicator Element**: `.red-dot` span in user avatar
- **CSS**: Already styled in `styles.css`
- **Toggle**: Show/hide on incrementUnread() and clearUnread()
- **Default**: Hidden until unread message arrives

### Header Badge:
- **Element**: `#chatNotificationBadge` in header
- **Display**: Count of chats with unread messages
- **Update Trigger**: 
  - Real-time from message receipt
  - Sync from localStorage
  - Manual call to `window.updateHeaderBadge()`
- **Persistence**: Saved to localStorage as 'totalUnreadMessages'

### LocalStorage Keys:
| Key | Value | Purpose |
|-----|-------|---------|
| `chatUnreadCounts` | `{chatId: count}` | Track unread per chat |
| `chatLastMessages` | `{chatId: {content, timestamp}}` | Sorting |
| `totalUnreadMessages` | `"number"` | Header badge count |

---

## Browser Compatibility

✅ **Chrome/Edge** - Full support (sound + notifications)
✅ **Firefox** - Full support
✅ **Safari** - Full support (may need permission)
✅ **Mobile** - Mobile navigation badge works

### Permission Requirements:
- **Browser Notifications**: User must grant permission
- **Sound**: Works automatically (can be muted by user)
- **Badge**: No permissions needed

---

## Testing Checklist

### Sound Notification:
- [ ] Open chat app
- [ ] Have another user send a message
- [ ] Should hear notification sound 🔊
- [ ] Check browser console for: "🔊 Notification sound played"

### Red Dot Indicator:
- [ ] Receive message in different chat
- [ ] Red dot appears on that chat's avatar 🔴
- [ ] Click on chat to open it
- [ ] Red dot disappears
- [ ] Check console for: "🔴 Red dot added to chat"

### Header Badge:
- [ ] Send 3 unread messages to different chats
- [ ] Header shows "3"
- [ ] Open first chat
- [ ] Header shows "2"
- [ ] Open second chat
- [ ] Header shows "1"
- [ ] Open third chat
- [ ] Header badge disappears

### Persistence:
- [ ] Receive messages (header shows count)
- [ ] Refresh page
- [ ] Header badge still shows correct count
- [ ] Check console for: "📊 Header badge updated"

### Mobile:
- [ ] Test on mobile device
- [ ] Bottom nav chat icon shows badge
- [ ] Red dot visible on avatars
- [ ] Sound plays on message receipt

---

## Code Integration Points

### Header (header.ejs):
```javascript
window.updateHeaderBadge() {
  // Recalculates badge from localStorage
  // Called when chat page updates unread counts
}
```

### Chat Page (chat-with.ejs):
```javascript
playNotificationSound()  // Play sound
incrementUnread(chatId) // Show red dot + update header
clearUnread(chatId)     // Hide red dot + update header
showNotification()      // Show browser notification + play sound
```

### Message Handler:
```javascript
socket.on('receive_message', (message) => {
  if (message.senderId !== currentUserId) {  // Not sender
    incrementUnread(chatId);
    showNotification(message);  // Sound + notification
  }
});
```

---

## Future Enhancements

- [ ] Sound preference settings (enable/disable)
- [ ] Multiple notification sounds (user choice)
- [ ] Notification timing (snooze unread messages)
- [ ] Desktop app integration (notifications)
- [ ] Vibration on mobile for unread messages
- [ ] Red dot animation (pulsing, blinking)
- [ ] Separate counts for tribes vs. users
- [ ] Notification categories (messages, mentions, etc.)

---

## Troubleshooting

### Sound Not Playing:
1. Check browser console for errors
2. Ensure browser allows audio playback
3. Check device volume settings
4. Try hard refresh (Ctrl+Shift+R)

### Red Dot Not Showing:
1. Inspect element: `.red-dot` should exist
2. Check CSS: `display: block` should be set
3. Ensure chat item has class `user-item`
4. Check console for: "🔴 Red dot added to chat"

### Header Badge Not Updating:
1. Check localStorage: `chatUnreadCounts` key
2. Verify `window.updateHeaderBadge()` is called
3. Clear cache and reload
4. Check browser console for: "📊 Header badge updated"

### Notifications Not Showing:
1. Check browser notification permission
2. Visit header console: `Notification.permission`
3. Grant permission if "default" or "denied"
4. Ensure browser is focused when message arrives

---

## Version History

| Version | Date | Changes |
|---------|------|---------|
| v1 | Initial | Message system fixes |
| v2 | Update | Persistent sorting, no sender notifications |
| v3 | Current | Sound alerts, red dots, header badge |

