# TV Launcher — React Edition

An Apple TV-style home screen launcher rewritten from Android/Kotlin into React, TypeScript, Vite, and Tailwind CSS.

## Features Ported

- **Full-screen Top Shelf**: Crossfading cinematic backdrops with Ken Burns motion, title, metadata, description, Play button, carousel dots, and keyboard arrow switching.
- **Liquid Glass Dock**: Frosted dock featuring 5 customizable app slots plus Settings pinned last. Right-click, long-press, or press `M` on any tile to add/remove from Dock, reorder left/right, add to a folder, hide, or inspect app info.
- **App Grid & Folders**: 5 / 6 / 7 columns configurable in Settings, scrolling smoothly over a blurred backdrop with focus scaling, white focus rings, and dynamic labels.
- **Top Bar**: Search circle top-left, tabular clock and profile avatar pill top-right (click for Control Center, right-click to switch profile).
- **Control Center**: Right-side translucent glass panel with Sleep, Network status, Do Not Disturb, Audio, Sleep Timer (15/30/60 min/off), circular shortcuts (Controllers, Accessibility, Sources, App Switcher), Volume slider, Screen Saver, Settings, and Search.
- **Search**: Live filtering, Web Speech voice search (when supported by the browser), and an on-screen A–Z keyboard with Space, Delete, and Clear.
- **Settings**: Blue-gradient tvOS-style layout with all 11 categories (Control Center, Appearance, Home Screen, Remote and Devices, Users and Accounts, Picture, Gaming, Sound, Screen Saver, Connection, About), including optional TMDB trending backdrops via your own API key.
- **Profiles, Folders, App Switcher, Sources, Player, and Screensaver**: Full local persistence via `localStorage` with per-profile Dock and hidden apps, plus a streaming full-screen video player and Aerial/Clock screensaver.

## Keyboard Shortcuts

- `Arrow Keys`: Move between Top Shelf, Dock, and App Grid
- `M` or right-click / long-press on a tile: Open context menu
- `/`: Open Search
- `C`: Open Control Center
- `Escape`: Close the active overlay or return up one level in Settings

## Development

```bash
npm install
npm run dev
```

Runs on `http://0.0.0.0:3000`. Build for production with `npm run build`.

## Web Limitations

- Installed Android apps cannot be queried from a browser, so a curated set of sample TV app tiles is shown.
- Android system features (Home-button accessibility redirect, HDMI input switching, hardware sleep/lock, system Wi-Fi/Bluetooth settings, and Watch Next rows) are represented with browser-safe equivalents or informational notices.
