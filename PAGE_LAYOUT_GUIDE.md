# Parigam - Default Page Layout Guide

## Overview
All pages in the Parigam application use a **global default layout** defined in `/src/views/styles.css`. This ensures consistent appearance and behavior across the entire application.

## Page Structure

### Visual Layout (Desktop View)
```
┌─────────────────────────────────────────────────────┐
│  .main-header (Full Width, Fixed Top, 70px)        │
│  - Position: fixed, z-index: 1000                  │
│  - Contains logo, app name, navigation icons       │
├─────────────────────────────────────────────────────┤
│                                                     │
│  body { width: 60% centered }                       │
│  height: calc(100vh - 130px)                        │
│  margin-top: 70px; margin-bottom: 60px;             │
│                                                     │
│  ┌─────────────────────────────────────────┐        │
│  │ .user-header (BLUE - Page Header)      │        │
│  ├─────────────────────────────────────────┤        │
│  │                                         │        │
│  │ <main> (GREEN - Page Content)          │        │
│  │ - Flex: 1 (takes remaining space)      │        │
│  │ - Can contain multiple containers      │        │
│  │                                         │        │
│  └─────────────────────────────────────────┘        │
│                                                     │
├─────────────────────────────────────────────────────┤
│  .main-footer (Full Width, Fixed Bottom, 60px)    │
│  - Position: fixed, z-index: 999                  │
│  - Footer text/navigation                         │
└─────────────────────────────────────────────────────┘
```

### Mobile View (≤ 768px)
- Body width: 100% (auto-switches from 60%)
- Height: Still `calc(100vh - 130px)` to account for header/footer
- All other properties remain the same

## CSS Variables

Available in `/src/views/styles.css`:

```css
--header-height: 70px        /* Fixed header height */
--footer-height: 60px        /* Fixed footer height */
--header-bg: #FF9800         /* Orange background */
--footer-bg: #FF9800         /* Orange background */
```

## Debug Outlines (Layout Visualization)

Each container has a colored dashed border for layout debugging:

- 🔴 **body**: RED outline (5px dashed #FF0000)
- 🟢 **main**: GREEN outline (5px dashed #00FF00)
- 🔵 **.user-header**: BLUE outline (5px dashed #0066FF)
- 🟠 **.tribes-container**: ORANGE outline (5px dashed #FF6600)
- 🟣 **.tribe-item**: PURPLE outline (3px dashed #9900FF)
- 🟡 **.empty-state**: GOLD outline (5px dashed #FFB300)
- 🔷 **.tribe-info**: CYAN outline (3px dashed #00CCFF)

These outlines help visualize the page structure and container boundaries.

---

## Creating a New Page

### ✅ DO
1. **Create HTML structure:**
   ```html
   <!DOCTYPE html>
   <html>
   <head>
     <title>Page Title - Parigam</title>
     <meta name="viewport" content="width=device-width, initial-scale=1.0">
     <link rel="stylesheet" href="/views/styles.css">
     <style>
       /* Page-specific component styles ONLY */
       /* Do NOT add layout/sizing styles here */
     </style>
   </head>
   <body>
     <main>
       <!-- Your page content here -->
     </main>
   </body>
   </html>
   ```

2. **Link the global stylesheet** - Always include:
   ```html
   <link rel="stylesheet" href="/views/styles.css">
   ```

3. **Use semantic HTML:** `<html>`, `<head>`, `<body>`, `<main>`

4. **Optionally add these standard elements:**
   - `.main-header` - Page header (if needed)
   - `.user-header` - User info section (blue container)
   - `main` - Page content area (green container)

### ❌ DON'T

1. **DON'T add inline body styles:**
   ```css
   /* ❌ WRONG - These will conflict */
   body {
     position: absolute;
     top: 70px;
     left: 0;
     right: 0;
     bottom: 60px;
     width: 100%;
     padding-top: 70px;
     padding-bottom: 60px;
   }
   ```

2. **DON'T override these global properties:**
   - `body { width }` - Except in `@media` queries
   - `body { height }` - Global calculation handles this
   - `body { margin }` - Global margins position between header/footer
   - `body { position: absolute/fixed }` - Body is positioned via margins

3. **DON'T set body padding** - Use margins instead (already handled globally)

4. **DON'T set body height to 100vh** - Use `calc()` if adjustment needed

5. **DON'T remove the global stylesheet link** - All styling depends on it

---

## Common Page Layouts

### Example 1: Simple List Page
```html
<body>
  <main>
    <div class="user-header">
      <!-- Page title/info -->
    </div>
    <div class="tribes-container">
      <!-- List items -->
    </div>
  </main>
</body>
```

### Example 2: Dashboard/Content Page
```html
<body>
  <main>
    <div class="user-header">
      <h1>Dashboard</h1>
    </div>
    <div class="container">
      <!-- Cards, sections, etc -->
    </div>
  </main>
</body>
```

### Example 3: Tabbed Interface
```html
<body>
  <main>
    <div class="tabs">
      <!-- Tab buttons -->
    </div>
    <div class="tab-content active">
      <!-- Content -->
    </div>
  </main>
</body>
```

---

## Mobile Responsiveness

The layout automatically adapts for mobile devices (≤ 768px):

```css
@media screen and (max-width: 768px) {
  body {
    width: 100% !important;    /* Full width on mobile */
    /* Height, margins, display properties auto-adjust */
  }
}
```

**For mobile-specific component styles:**
```css
@media (max-width: 768px) {
  .your-component {
    /* Mobile-specific adjustments */
  }
}
```

---

## Troubleshooting

| Issue | Cause | Solution |
|-------|-------|----------|
| Page appears full-width on desktop | Body width override | Remove inline body width styles |
| Page offsets left/right | Position absolute/fixed | Don't use absolute positioning on body |
| Header/footer overlaps content | Missing margin calculations | Global margins handle this - don't override |
| Layout breaks on mobile | Missing media queries | Always test at 768px breakpoint |
| Debug outlines not visible | Global stylesheet not linked | Verify `<link rel="stylesheet" href="/views/styles.css">` |

---

## File Reference

- **Global Stylesheet:** `/src/views/styles.css` (Lines 1-50+: Default layout definitions)
- **Example Pages:**
  - `/src/views/tribes.ejs` - Tribes list (follows default layout)
  - `/src/views/dashboard.ejs` - Dashboard (follows default layout)
  - `/src/views/friends.ejs` - Friends list (follows default layout)

---

## Summary

✅ **The default page layout automatically:**
- Centers content at 60% width on desktop
- Expands to 100% width on mobile
- Positions between fixed header (70px) and footer (60px)
- Provides flex containers for responsive content
- Includes debug outlines for layout visualization

**For new pages: Just link the stylesheet and focus on your page-specific styles!**
