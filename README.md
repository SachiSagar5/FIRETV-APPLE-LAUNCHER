# TV Launcher — Apple TV Edition

![TV Launcher Home Screen](docs/screenshot.jpg)

An Apple TV-style home screen launcher for Fire TV rewritten from Android/Kotlin into React, TypeScript, Vite, and Tailwind CSS.

## 4K Aerial Screensaver

![4K Aerial Screensaver](docs/screensaver.jpg)

The built-in screensaver automatically starts after **2 minutes of idle time** (configurable in **Settings → Screen Saver**) and cycles through 4K aerial wallpapers with smooth crossfades, live clock & date, location captions, and Left/Right browsing.

## Features

- **Full-screen Top Shelf**: Directional crossfading cinematic backdrops with Ken Burns motion, title, metadata, description, Play button, morphing carousel pills, and keyboard arrow switching.
- **Liquid Glass Dock**: Frosted dock with 5 customizable app slots (including **File Manager** by default) plus **Settings** pinned last. Right-click, long-press, or press `M` on any tile to pin/unpin, reorder, add to a folder, hide, or inspect app info.
- **Apple tvOS Card Animations & 3D App Switcher**: Spring focus lift with 3D parallax tilt and diagonal glass sheen sweep, staggered Folder/Search card reveals, and a sliding 3D overlapping App Switcher deck (double-press `Home`).
- **Built-in File Manager**: Browse internal storage folders, play bundled open movies straight in the video player, preview 4K wallpapers, import local files, search, sort, switch Grid/List views, create folders, rename, and delete.
- **App Grid & Folders**: 5 / 6 / 7 columns configurable in Settings, scrolling smoothly over a blurred backdrop without unwanted scroll-up jumps on hover.
- **Top Bar & Control Center**: Search circle top-left, tabular clock and profile avatar pill top-right; right-side glass Control Center with Sleep, Network, Do Not Disturb, Audio, Sleep Timer, Sources, App Switcher, Volume, Screen Saver, Settings, and Search.
- **Search**: Live filtering, Web Speech voice search (when supported), and an on-screen A–Z keyboard.
- **Settings**: Blue-gradient tvOS-style layout with all 11 categories, including **Stay on Launcher (Home Button Lock)**, **2-minute idle Screen Saver**, theme/accent customization, and optional TMDB trending backdrops.
- **Local Persistence**: Profiles, Dock order, hidden apps, folders, recent apps, preferences, and custom File Manager folders persist in `localStorage`.

## Keyboard & Remote Shortcuts

- `Arrow Keys`: Move between Top Shelf, Dock, and App Grid
- `Home` (single / double): Return to Top Shelf / open 3D App Switcher
- `M` or right-click / long-press on a tile: Open context menu
- `/`: Open Search
- `C`: Open Control Center
- `Escape` / `Back`: Close the active overlay or step back in Settings

## Development

```bash
npm install
npm run dev
```

Runs on `http://0.0.0.0:3000`. Build for production with `npm run build`.

## Fire TV APK & GitHub Release

This repository now includes a full native Android TV / Fire TV wrapper under **`android-firetv/`** (`HOME` + `LEANBACK_LAUNCHER` intents, `FireTVBridge` for real installed apps & icons, `HomeRedirectService` for physical Fire TV Home-button capture, and `BootReceiver`) plus an automated GitHub Actions workflow at **`.github/workflows/build-firetv-apk.yml`**.

1. Sync this repository to GitHub using the AI Studio GitHub panel.
2. Push to `main` (or push a tag like `v2.2.0`) — GitHub Actions automatically builds `dist/`, bundles it into `android-firetv/`, compiles **`FireTV-Apple-Launcher.apk`**, uploads it as an artifact, and attaches it to a **GitHub Release** on version tags.
3. Sideload `FireTV-Apple-Launcher.apk` onto your Fire TV (via Downloader or `adb install -r FireTV-Apple-Launcher.apk`), then enable **Accessibility → TV Launcher Home Redirect** to lock the physical Home button.
