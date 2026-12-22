# TV Launcher for Fire TV — v2.1

An Apple TV-style home screen for Amazon Fire TV (Fire OS 7/8), rebuilt in
the layout language of the APL Launcher reference (full-screen Top Shelf,
Liquid Glass dock, Control Center, pill Settings) — implemented fresh in
native Kotlin for Fire TV. No Apple/APL artwork, logos or code are used;
app tiles show your real installed app icons/banners.

## Screenshot

![TV Launcher home screen — Top Shelf, Liquid Glass dock and app grid](docs/preview.png)

## Demo video

[![Watch the TV Launcher demo video](docs/preview.png)](docs/demo.mp4)

[▶ Watch the demo video (53s, all UI screens)](docs/demo.mp4) — Home Top Shelf
with hero video, Dock and grid, long-press menu, Control Center, Search,
Settings, Profiles, Folders, App Switcher, Sources, Screen Saver and the
full-screen player. Rendered demo of the design, not a recording from a
real Fire TV.

## What's new in v2.1 — UI polish

Fonts, card padding/alignment and icons were audited against the
reference layout and rebuilt on one design system (`Design.kt`) for the
Fire TV 960x540dp canvas: a single type scale (28sp display title,
14sp body, 13sp tile labels, 15sp settings rows), one spacing grid
(20dp screen margin, 40dp content edge, 24dp tile gaps — Dock and grid
columns now line up exactly, tiles exactly 16:9), consistent corner
radii, and a drawn vector-style icon set (search, gear, Wi-Fi, moon,
timer, gamepad, …) replacing emoji/text glyphs, which rendered at
mismatched sizes or as tofu boxes. Long-press menus are now glass
cards in the same style instead of system dialogs.

## Home screen

- **Full-screen Top Shelf**: poster backdrop fills the screen, then a muted
  preview video fades in (bundled open-movie clips, works offline), with
  title + `★ rating · year · genre · duration` metadata bottom-left,
  Play pill and carousel dots. Left/Right on Play switches the featured
  title; OK plays full-screen with sound; Up from the Dock reaches Play
  ("Press ▲ for full screen").
- **Search circle** top-left; **time + profile avatar pill** top-right
  (OK = Control Center, long-press = switch profile).
- **Liquid Glass dock**: wide frosted rounded dock with 6 large tiles —
  5 favourite apps + Settings pinned last. Long-press any app to
  Add/Remove from Dock or move it left/right in the Dock.
- **App grid peeking below the dock**; pressing Down scrolls the dock to
  the top and the grid fills the screen over a blurred backdrop.
  Focused tile scales up with shadow/ring and its name label appears
  below it. Apps per row: 5 / 6 / 7 (Settings → Home Screen).
- **Long-press app menu**: Open, Add/Remove Dock, Move in Dock,
  Add to Folder, Hide App, App Info, Delete App.
- **Folders**: folder tiles in the grid; long-press to delete the folder
  (apps return to the grid).
- **Continue Watching**: shown above the grid when Android TV Watch Next
  data is available on the device; hidden otherwise.
- **Focus sounds**: subtle generated clicks (toggle in Settings).

## Search

Apple TV-style search screen: search field, voice search (when the Fire TV
speech recogniser is available), on-screen letter keyboard for the remote,
live filtering of installed apps, results grid. Open with the search
circle, the remote Search key, or Control Center.

## Control Center

Right-side glass panel (Menu button, Play/Pause button — configurable —
or the time/profile pill): time + profile, **Sleep**, **Wi-Fi status**,
**Do Not Disturb**, **Audio/Bluetooth**, **Sleep Timer** (15/30/60/off,
actually locks the TV), circular shortcuts (controllers, accessibility,
Sources, app switcher), **Volume slider**, **Screen Saver**, **Settings**,
and Search. Back closes it; double-press Menu opens the app switcher.

## Settings

Blue gradient, big gear left, pill rows right (focused = white):
Control Center, Appearance, Home Screen, Remote and Devices,
Users and Accounts, Picture, Gaming, Sound, Screen Saver, Connection,
About. Includes theme/accent, animations, hero video/sound/auto-advance,
apps per row, hidden apps, dock reset, profiles, screensaver style/idle
timeout, optional **TMDB API key** (your own free key → trending
backdrops on the Top Shelf; no key is bundled), and the important
**Switch to Fire TV Launcher** / **Use TV Launcher for Home** controls.

## Profiles, Sources, Screen Saver, App Switcher

- **Profiles**: local name + coloured avatar; each profile keeps its own
  Dock and hidden apps. Switch from the top-right pill (long-press),
  Control Center avatar, or Settings → Users and Accounts.
- **Sources**: opens system input/display screens where they exist.
  Fire TV sticks have no HDMI inputs (they plug into one), so on a stick
  this mainly links to display/Fire TV settings and Amazon Home.
- **Screen Saver**: aerial bundled clips with clock, or clock style;
  start from Control Center/Settings, optional idle timeout, any key
  exits. Also registered as an Android DreamService.
- **App Switcher**: recently launched apps (tracked locally), long-press
  to remove; double-press Menu, or best-effort double-Home detection.

## Home button on Fire TV

Fire OS always opens the Amazon launcher on Home and offers no default-home
choice. TV Launcher uses an accessibility service ("TV Launcher Home
Button") that watches for the Amazon launcher and immediately relaunches
TV Launcher — Amazon's screen may flash briefly. **Switch to Fire TV
Launcher** in Settings (Remote and Devices) turns the redirect off and
opens Amazon Home; **Use TV Launcher for Home** turns it back on.
The service never reads screen content, collects nothing, and the app has
no ads or tracking. It also powers Sleep/sleep-timer screen lock.

## Install / update

1. Enable developer options: Settings → My Fire TV → About → click the
   device name 7 times. Then Developer Options → Install unknown apps →
   allow Downloader (or enable ADB debugging).
2. Install `TV-Launcher-FireTV.apk` via Downloader, or from a computer:
   `adb connect <tv-ip>:5555` then `adb install -r TV-Launcher-FireTV.apk`.
   Installing over an earlier version keeps your settings.
3. Open **TV Launcher** from Your Apps & Channels.
4. Enable the Home button: Menu → Settings → Remote and Devices →
   Home Button Service → turn on **TV Launcher Home Button** in
   Accessibility settings. (Fire OS often disables accessibility services
   after an app update — re-enable it if Home stops redirecting.)
5. Press Home — you should land on TV Launcher.

## What works / what needs what / what's not possible

**Works on Fire OS 7/8 without root:** everything above.
**Needs accessibility service:** Home-button redirect, Sleep, sleep timer.
**Needs internet:** full-film streaming on Play, TMDB trending posters
(your own API key). Hero previews are bundled and work offline.
**Not possible on Fire TV without root:** true default-home replacement
(Amazon flash may occur), debloating/disabling Amazon apps, HDMI source
switching on sticks, in-launcher TV picture controls (brightness etc.
live in Fire TV settings — Control Center slider is Volume), Netflix/
Prime continue-watching history (only system Watch Next data is read),
hold-Home Control Center over other apps (use Menu inside the launcher;
double-Home app switcher is best-effort), Apple TV+/Netflix trailers
(no public API — featured content is open-licensed demo films, or your
own catalogue in `app/src/main/assets/featured.json`).
**Vega OS devices** (e.g. Fire TV Stick 4K Select) cannot sideload
Android apps at all.

## Build from source

Standard Android project (Kotlin, framework Views, no AndroidX):
open in Android Studio or run `./gradlew :app:assembleDebug` with
JDK 17 + Android SDK 34. Package `com.sachi.tvlauncher`,
minSdk 22, targetSdk 34. Debug-signed APK: personal sideloading only.
