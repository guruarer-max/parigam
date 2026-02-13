# Layout Debug System - Quick Reference

## Overview
The Layout Debug System provides comprehensive tools for debugging and troubleshooting page layouts across the entire application. It can be toggled on/off globally without modifying individual pages.

## Quick Start

### 1. Enable Debug Mode
Open your browser console (F12 or Ctrl+Shift+I) and run:

```javascript
window.enableLayoutDebug()
```

You'll see:
- ✅ Color-coded borders around all major layout elements
- 📊 Floating debug panel showing real-time measurements
- 🟢 Console output with detailed dimensions

### 2. View Layout Information
Get detailed layout measurements in console:

```javascript
window.getLayoutInfo()
```

This logs:
- Viewport dimensions
- Body element dimensions & computed styles
- Main element layout info
- Chat container measurements
- Messages area scroll heights
- Input area positioning

### 3. Disable Debug Mode
Turn off debug visualization:

```javascript
window.disableLayoutDebug()
```

### 4. Toggle Debug On/Off
Quick toggle between enabled/disabled:

```javascript
window.toggleLayoutDebug()
```

## Features

### Color-Coded Borders
Each container has a specific color for quick identification:

| Color | Element | Size | Z-Index |
|-------|---------|------|---------|
| 🔴 Red | `<main>` | Full container | - |
| 🟢 Teal | `.chat-container` | Content wrapper | - |
| 🟡 Yellow | `.chat-header` | Header section | ~50px high |
| 🔵 Light Teal | `.messages` | Messages area | flexible height |
| 🟠 Pink | `.input-area` | Input section | 45px high, z-index: 10 |
| 🟣 Purple | `.message` | Individual messages | - |

### Debug Information Panel
A floating panel appears in the bottom-right corner showing real-time measurements:

```
═══════════════════════
📐 LAYOUT DEBUG PANEL
═══════════════════════
Viewport: 1920x1080
Body: 1152x920
🔴 Main: 1152x920
🟢 Container: 1150x918
🟡 Messages: 1150x873
🟠 Input: 1150x45

Press F12 for console
toggleLayoutDebug() to hide
═══════════════════════
```

### Console Commands Reference

| Command | Purpose |
|---------|---------|
| `window.enableLayoutDebug()` | Turn ON debug borders and panel |
| `window.disableLayoutDebug()` | Turn OFF debug borders and panel |
| `window.toggleLayoutDebug()` | Toggle debug mode |
| `window.getLayoutInfo()` | Log detailed layout measurements |
| `window.highlightElement(selector)` | Highlight specific element (e.g., '.chat-header') |
| `window.clearHighlights()` | Clear all highlights |

### Advanced Debugging

#### Highlight Specific Element
```javascript
// Highlight the messages container
window.highlightElement('.messages')

// Highlight the input area
window.highlightElement('.input-area')

// Highlight the main container
window.highlightElement('main')
```

#### Check Individual Element Dimensions
```javascript
// In console, you can also directly inspect:
document.querySelector('main').offsetWidth     // Get width
document.querySelector('.messages').offsetHeight // Get height
document.querySelector('.input-area').style     // Get all styles
```

#### View Computed Styles
The debug system logs computed CSS styles for major elements:
- `display` (flex, block, etc.)
- `flex-direction` and `flex` values
- `position` and `z-index`
- `margin`, `padding`, `overflow` settings

## How It Works

### Storage & Persistence
Debug state is saved in browser localStorage:
```javascript
localStorage.getItem('layout_debug_enabled')      // true/false
localStorage.getItem('layout_debug_panel_visible') // true/false
```

Debug mode persists across page refreshes, so it stays enabled until explicitly disabled.

### Automatic Resizing
The debug panel automatically updates when:
- Window is resized
- Page content changes
- Layout recalculates (scroll, overflow, etc.)

### Global Stylesheet Integration
The debug system is integrated into `styles.css` and includes:
- CSS classes: `.layout-debug-panel` and element-specific styles
- Debug styling rules that activate with `html.debug-enabled` class
- Color definitions using CSS variables
- Panel styling with fixed positioning

## Implementation Details

### File Structure
```
src/views/
├── styles.css           # CSS debug styles (end of file)
└── js/
    └── layout-debug.js  # JavaScript debug API
```

### How to Include in Pages
The debug script should be included in the footer or before `</body>`:

```html
<script src="/js/layout-debug.js"></script>
```

### CSS Classes Used
- `html.debug-enabled` - Applied to `<html>` when debug is enabled
- `.layout-debug-panel` - Container for the floating debug panel
- `.layout-debug-panel.active` - Shows/hides the panel

## Troubleshooting

### Debug Panel Not Showing
1. Run `window.enableLayoutDebug()` again
2. Check console with F12 - should say "Layout Debug Mode ENABLED"
3. Verify the browser supports CSS custom properties

### Borders Not Visible
1. Some elements might be hidden by modals or overlays
2. Use `window.highlightElement()` to highlight specific areas
3. Check z-index in the debug info output

### Memory Usage
The debug system is lightweight and doesn't significantly impact performance. The information panel updates only when resizing or when calling `getLayoutInfo()`.

## Debug Info Output Example

When you call `window.getLayoutInfo()`, it outputs:

```
═══════════════════════════════════════════════════════════════
LAYOUT DEBUG INFORMATION
═══════════════════════════════════════════════════════════════

▼ Viewport & Body
  Viewport: 1920x1080
  Body Offset: 1152x920
  Body Computed: {width: '1152px', height: '920px', display: 'flex', ...}

▼ Main Element
  Offset: 1152x920
  Computed: {display: 'flex', flex: '1', flexDirection: 'column', ...}

▼ Chat Container
  Offset: 1150x918
  Computed: {display: 'flex', flex: '1', ...}

▼ Messages
  Offset: 1150x873
  Scroll Height: 1200
  Computed: {display: 'flex', flex: '1', overflowY: 'auto', ...}

▼ Input Area
  Offset: 1150x45
  Computed: {display: 'block', position: 'static', zIndex: '10', ...}
═══════════════════════════════════════════════════════════════
```

## Use Cases

### Case 1: Debug Chat Window Height Issues
```javascript
window.enableLayoutDebug()           // See the layout
window.getLayoutInfo()                // Check exact heights
window.highlightElement('.messages')  // See messages area
```

### Case 2: Fix Alignment Issues
```javascript
window.enableLayoutDebug()                    // Visual borders
window.highlightElement('.chat-header')       // Highlight header
window.highlightElement('.input-area')        // Highlight input
// Compare visual spacing and alignment
```

### Case 3: Check Mobile Responsiveness
```javascript
// Resize browser to mobile size
window.toggleLayoutDebug()  // Toggle to see changes
window.getLayoutInfo()      // Check responsive values
```

## Performance Notes

- **No impact when disabled**: Debug code doesn't execute when off
- **Lightweight**: ~15KB JavaScript file, CSS only loads when needed
- **Storage**: Uses only localStorage (< 1KB)
- **Panel**: Fixed position doesn't affect page scrolling

## Production Considerations

✅ **Safe for disabled state**: Debug system has zero impact when off
⚠️ **Pre-check before deploying**: Ensure debug is disabled (`localStorage.layout_debug_enabled = 'false'`)
✅ **Automatic cleanup**: Removing `debug-enabled` class removes all visual effects
⚠️ **Console warnings**: Debug commands logged to console may need to be cleared

## Additional Resources

See related documentation:
- `PAGE_LAYOUT_GUIDE.md` - How to implement global layout on new pages
- `styles.css` - Main stylesheet with layout definitions
- `chat-with.ejs` / `group-chat.ejs` - Example pages using the layout

---

**Last Updated**: Layout Debug System v1.0  
**Tested On**: Chrome, Firefox, Edge  
**Browser Console Support**: All modern browsers (ES6+)
