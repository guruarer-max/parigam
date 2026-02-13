# Layout Debug System - Developer Quick Start Card

## One-Page Reference

### 🚀 Enable Debug Mode (in browser console)
```javascript
window.enableLayoutDebug()
```
Instant visual debugging with color-coded borders on all layout elements.

### 🔍 Get Detailed Measurements  
```javascript
window.getLayoutInfo()
```
Logs viewport, body, main, container, messages, and input dimensions with computed styles.

### 🎯 Highlight Specific Element
```javascript
window.highlightElement('.messages')    // Messages area
window.highlightElement('.input-area')  // Input section
window.highlightElement('main')         // Main container
```

### ❌ Disable Debug Mode
```javascript
window.disableLayoutDebug()
```

### 🔀 Toggle On/Off Quickly
```javascript
window.toggleLayoutDebug()
```

---

## Color Legend

| Color | Element | What to Check |
|-------|---------|---------------|
| 🔴 Red | Main | Overall container size |
| 🟢 Teal | Chat Container | Content area boundaries |
| 🟡 Yellow | Headers | Section sizing (should be ~50px) |
| 🔵 Light Teal | Messages | Scrollable area height (flex: 1) |
| 🟠 Pink | Input Area | Input section height (45px) |
| 🟣 Purple | Messages | Individual message items |

---

## Common Issues & Debug Approach

### ❓ Chat window not full height?
```javascript
window.enableLayoutDebug()      // See the layout
window.highlightElement('main') // Check main container
window.getLayoutInfo()          // Check if main.height = viewport - header - footer
```

### ❓ Input area floating instead of staying in container?
```javascript
window.enableLayoutDebug()           // See borders
window.highlightElement('.input-area') // Check input positioning
window.getLayoutInfo()               // Check position: static vs fixed
```

### ❓ Spacing/alignment issues?
```javascript
window.enableLayoutDebug()                    // Visual check
window.highlightElement('.chat-header')       // Check header
window.highlightElement('.chat-container')    // Check container
// Use browser DevTools (F12) to inspect exact CSS values
```

### ❓ Messages not scrolling properly?
```javascript
window.getLayoutInfo()
// Check if messages.scrollHeight > messages.offsetHeight
// Verify messages.overflowY = 'auto'
```

---

## Debug Panel Info

When debug is enabled, a floating panel appears (bottom-right) showing:
- **Viewport**: Current window size
- **Body**: Container dimensions  
- **Main**: Main flex container
- **Container**: Chat wrapper
- **Messages**: Content area height (visible/total)
- **Input**: Input area height

Panel updates automatically on resize.

---

## Persistence

Debug state is saved in browser localStorage:
- Enable debug → state persists across page refreshes
- Perfect for ongoing debugging sessions
- Clear: `localStorage.setItem('layout_debug_enabled', 'false')`

---

## Console Quick Commands

| Command | Function |
|---------|----------|
| `enableLayoutDebug()` | ✅ Turn ON |
| `disableLayoutDebug()` | ❌ Turn OFF |
| `toggleLayoutDebug()` | 🔀 Toggle |
| `getLayoutInfo()` | 📊 Log measurements |
| `highlightElement('.class')` | 🎯 Highlight element |
| `clearHighlights()` | 🗑️ Clear highlights |

---

## What Gets Logged

```javascript
// When you call getLayoutInfo():

VIEWPORT & BODY
  Viewport: 1920x1080
  Body: 1152x920
  Computed: { width, height, display, margin, ... }

MAIN ELEMENT
  Offset: 1152x920
  Computed: { display: 'flex', flex: '1', flexDirection: 'column' }

CHAT CONTAINER
  Offset: 1150x918
  Computed: { display: 'flex', flex: '1' }

MESSAGES AREA
  Offset: 1150x873
  ScrollHeight: 1200  // Total content including overflow
  Computed: { overflow: 'auto', flex: '1' }

INPUT AREA
  Offset: 1150x45
  Computed: { position: 'static', zIndex: '10' }
```

---

## Expected Layout Structure

```
┌─ VIEWPORT (e.g., 1920x1080)
│
├─ HEADER (70px fixed, orange)
│
├─ BODY (60% centered, flex column)
│   └─ MAIN (flex: 1, flex column)
│       └─ CHAT-CONTAINER (flex: 1, flex column)
│           ├─ CHAT-HEADER (50px fixed)
│           ├─ MESSAGES (flex: 1, overflow-y: auto) ← Scrollable
│           └─ INPUT-AREA (45px fixed, z-index: 10)
│
└─ FOOTER (60px fixed, orange)
```

**Validation**: With debug enabled, you should see colored borders at each level.

---

## Files Modified/Created

- ✅ `src/views/styles.css` - Added CSS debug styles
- ✅ `src/views/js/layout-debug.js` - NEW: JavaScript debug API
- ✅ `src/views/footer.ejs` - Added script include
- ✅ `LAYOUT_DEBUG_GUIDE.md` - Comprehensive user guide
- ✅ `LAYOUT_DEBUG_INTEGRATION.md` - Implementation details

---

## Key Points

✅ **Global Impact**: Enable debug once, affects all pages  
✅ **Zero Performance**: Disabled by default, no impact  
✅ **Persistent**: Saved state survives page refresh  
✅ **Non-Intrusive**: Floating panel doesn't interfere  
✅ **Complete Info**: All major layout elements included  

---

**Last Updated**: Layout Debug System v1.0  
**Status**: ✅ Ready for Use  
**Next Step**: Open browser console (F12) and try `window.enableLayoutDebug()`
