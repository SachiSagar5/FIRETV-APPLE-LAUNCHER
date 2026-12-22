import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActiveOverlay,
  ContextMenuState,
  FeaturedItem,
  LauncherPrefs,
  Profile,
  SettingsCategory,
  TvApp,
} from './types';
import { DEFAULT_APPS, DEFAULT_DOCK_PACKAGES, FEATURED_ITEMS } from './data/catalog';
import { ACCENTS, AVATAR_COLORS, gradientFor } from './data/palettes';
import {
  loadDockPackages,
  loadFolders,
  loadHiddenPackages,
  loadPrefs,
  loadProfiles,
  loadRecents,
  saveDockPackages,
  saveFolders,
  saveHiddenPackages,
  savePrefs,
  saveProfiles,
  saveRecents,
} from './utils/storage';
import { playFocusSound, playSelectSound } from './utils/sound';
import { fetchTmdbTrending } from './utils/tmdb';
import { getInputPort } from './data/inputs';
import {
  AirDropFile,
  AirDropStatus,
  getNativeAirDropStatus,
  getNativeSystemStats,
  hasNativeAirDrop,
  hasNativeSystemStats,
  isNativeFireTv,
  launchNativeApp,
  NativeSystemStats,
  regenerateNativeAirDropPin,
  sendNativeMediaCommand,
  setNativeAirDropPinRequired,
  setNativeRedirectEnabled,
  startNativeAirDrop,
  stopNativeAirDrop,
  subscribeAirDropEvents,
  subscribeNativeInstalledApps,
  switchNativeTvInput,
  switchToNativeFireTvLauncher,
} from './utils/firetvBridge';
import { TopBar } from './components/TopBar';
import { TopShelfContent } from './components/TopShelf';
import { TopShelfWidgets } from './components/TopShelfWidgets';
import { AppTile } from './components/AppTile';
import { ControlCenter } from './components/ControlCenter';
import { SearchOverlay } from './components/SearchOverlay';
import { SettingsScreen } from './components/SettingsScreen';
import { PlayerOverlay } from './components/PlayerOverlay';
import { ScreensaverOverlay } from './components/ScreensaverOverlay';
import { FileManagerOverlay } from './components/FileManagerOverlay';
import { AirDropOverlay } from './components/AirDropOverlay';
import { OptimizerOverlay } from './components/OptimizerOverlay';
import { SpeedTestOverlay } from './components/SpeedTestOverlay';
import { NowPlayingStrip } from './components/NowPlayingStrip';
import {
  AppInfoModal,
  AppLaunchOverlay,
  ContextMenuModal,
  FolderOverlay,
  InputModal,
  ProfilesOverlay,
  SourcesOverlay,
  SwitcherOverlay,
} from './components/Overlays';

type PromptState =
  | null
  | { kind: 'new-profile' }
  | { kind: 'new-folder'; appPkg: string }
  | { kind: 'tmdb-key' };

function formatClock(date: Date, use24h: boolean): string {
  const h = date.getHours();
  const m = date.getMinutes().toString().padStart(2, '0');
  if (use24h) return `${h.toString().padStart(2, '0')}:${m}`;
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${m} ${period}`;
}

export function App() {
  const [prefs, setPrefs] = useState<LauncherPrefs>(() => loadPrefs());
  const [profiles, setProfiles] = useState<Profile[]>(() => loadProfiles());
  const [folders, setFolders] = useState<Record<string, string[]>>(() => loadFolders());
  const [recents, setRecents] = useState<string[]>(() => loadRecents());
  const [dockPkgs, setDockPkgs] = useState<string[]>(() =>
    loadDockPackages(loadPrefs().activeProfileId)
  );
  const [hiddenPkgs, setHiddenPkgs] = useState<string[]>(() =>
    loadHiddenPackages(loadPrefs().activeProfileId)
  );

  const [featured, setFeatured] = useState<FeaturedItem[]>(FEATURED_ITEMS);
  const [featuredIndex, setFeaturedIndex] = useState(0);
  const [prevFeaturedIndex, setPrevFeaturedIndex] = useState<number | null>(null);
  const [featuredDir, setFeaturedDir] = useState<'next' | 'prev'>('next');
  const [overlay, setOverlay] = useState<ActiveOverlay>(null);
  const [contextMenu, setContextMenu] = useState<ContextMenuState | null>(null);
  const [prompt, setPrompt] = useState<PromptState>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [focusedLabel, setFocusedLabel] = useState<string>('');
  const [clockText, setClockText] = useState(() => formatClock(new Date(), loadPrefs().clock24h));
  const [online, setOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true
  );

  const scrollRef = useRef<HTMLDivElement>(null);
  const scrollBackdropRef = useRef<HTMLDivElement>(null);
  const scrollRafRef = useRef<number | null>(null);
  const dockRef = useRef<HTMLDivElement>(null);
  const lastInteractionRef = useRef<number>(Date.now());
  const lastMenuRef = useRef<number>(0);
  const lastHomeRef = useRef<number>(0);
  const toastTimerRef = useRef<number | null>(null);
  const bgVideoRef = useRef<HTMLVideoElement | null>(null);

  const [catalogApps, setCatalogApps] = useState<TvApp[]>(DEFAULT_APPS);
  const [systemStats, setSystemStats] = useState<NativeSystemStats | null>(() =>
    hasNativeSystemStats() ? getNativeSystemStats() : null
  );
  const [nowPlaying, setNowPlaying] = useState<{
    item: FeaturedItem | null;
    playing: boolean;
    time: number;
    duration: number;
    visible: boolean;
  }>({
    item: null,
    playing: false,
    time: 0,
    duration: 0,
    visible: false,
  });
  const [airDropStatus, setAirDropStatus] = useState<AirDropStatus>(() => ({
    type: 'status',
    running: false,
    ip: '192.168.1.42',
    port: 8787,
    baseUrl: 'http://192.168.1.42:8787',
    url: 'http://192.168.1.42:8787/?pin=4821',
    pin: '4821',
    requirePin: true,
    saveDir: '/storage/emulated/0/Download/AirDrop',
    deviceName: 'Fire TV',
    files: [],
  }));
  const [airDropProgress, setAirDropProgress] = useState<{
    name: string;
    receivedBytes: number;
    totalBytes: number;
    senderIp: string;
  } | null>(null);

  // Load real installed Fire TV apps asynchronously after first paint
  useEffect(() => {
    const builtInIptv = DEFAULT_APPS.find((a) => a.id === 'iptv-fire') ?? DEFAULT_APPS[0];
    const builtInFiles = DEFAULT_APPS.find((a) => a.id === 'files') ?? DEFAULT_APPS[1];
    return subscribeNativeInstalledApps((native) => {
      if (native.length === 0) return;
      const mapped: TvApp[] = native.map((n) => ({
        id: n.packageName,
        label: n.label,
        packageName: n.packageName,
        category: n.category,
        version: n.version,
        colors: gradientFor(n.packageName),
        monogram: n.label.slice(0, 2).toUpperCase(),
        tagline: n.packageName,
        iconDataUrl: n.iconDataUrl,
      }));
      const hasFiles = mapped.some((a) => a.packageName === builtInFiles.packageName);
      const hasIptv = mapped.some(
        (a) =>
          a.packageName === builtInIptv.packageName ||
          /streamflix|iptv/i.test(a.packageName) ||
          /streamflix|iptv/i.test(a.label)
      );
      const extras: TvApp[] = [];
      if (!hasIptv) extras.push(builtInIptv);
      if (!hasFiles) extras.push(builtInFiles);
      setCatalogApps([...extras, ...mapped]);
    });
  }, []);

  const activeProfile = useMemo(
    () => profiles.find((p) => p.id === prefs.activeProfileId) ?? profiles[0],
    [profiles, prefs.activeProfileId]
  );

  const accentColor = ACCENTS[prefs.accent % ACCENTS.length].color;

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    if (toastTimerRef.current !== null) window.clearTimeout(toastTimerRef.current);
    toastTimerRef.current = window.setTimeout(() => setToast(null), 2800);
  }, []);

  // Sync minimized background media volume and play/pause state
  useEffect(() => {
    const v = bgVideoRef.current;
    if (!v) return;
    v.volume = Math.max(0, Math.min(1, prefs.volume / 100));
  }, [prefs.volume, nowPlaying.visible, nowPlaying.item]);

  useEffect(() => {
    const v = bgVideoRef.current;
    if (!v || !nowPlaying.visible || !nowPlaying.item?.videoUrl || overlay?.type === 'player') {
      return;
    }
    if (nowPlaying.playing) {
      v.play().catch(() => {
        setNowPlaying((prev) => ({ ...prev, playing: false }));
      });
    } else {
      v.pause();
    }
  }, [nowPlaying.playing, nowPlaying.visible, nowPlaying.item, overlay?.type]);

  // Periodically refresh real Fire TV RAM / storage / network stats for Top Shelf & Control Center
  useEffect(() => {
    if (!hasNativeSystemStats()) return;
    const poll = () => {
      const next = getNativeSystemStats();
      if (next) setSystemStats(next);
    };
    poll();
    const id = window.setInterval(poll, 30_000);
    return () => window.clearInterval(id);
  }, []);

  // Sync native AirDrop receiver state & listen for incoming files even when overlay is closed
  useEffect(() => {
    if (!hasNativeAirDrop()) return;
    const initial = getNativeAirDropStatus();
    if (initial) setAirDropStatus(initial);
    return subscribeAirDropEvents((ev) => {
      if (ev.type === 'status') {
        setAirDropStatus(ev);
      } else if (ev.type === 'progress') {
        setAirDropProgress({
          name: ev.name,
          receivedBytes: ev.receivedBytes,
          totalBytes: ev.totalBytes,
          senderIp: ev.senderIp,
        });
      } else if (ev.type === 'received') {
        setAirDropProgress(null);
        setAirDropStatus((prev) => ({
          ...prev,
          files: [
            {
              name: ev.name,
              path: ev.path,
              sizeBytes: ev.sizeBytes,
              mime: ev.mime,
              receivedAt: ev.receivedAt,
              senderIp: ev.senderIp,
            },
            ...prev.files.filter((f) => f.path !== ev.path),
          ],
        }));
        showToast(`AirDrop received: ${ev.name}`);
      } else if (ev.type === 'error') {
        setAirDropProgress(null);
        showToast(ev.message);
      }
    });
  }, [showToast]);

  const handleStartAirDrop = useCallback(
    (requirePin: boolean) => {
      if (hasNativeAirDrop()) {
        const next = startNativeAirDrop(requirePin);
        if (next) setAirDropStatus(next);
        if (next?.running) showToast(`AirDrop active at ${next.baseUrl}`);
      } else {
        const pin = String(Math.floor(1000 + Math.random() * 9000));
        const baseUrl = 'http://192.168.1.42:8787';
        setAirDropStatus((prev) => ({
          ...prev,
          running: true,
          pin,
          requirePin,
          baseUrl,
          url: requirePin ? `${baseUrl}/?pin=${pin}` : `${baseUrl}/`,
        }));
        showToast('AirDrop preview started (real Wi-Fi server runs in Fire TV APK)');
      }
    },
    [showToast]
  );

  const handleStopAirDrop = useCallback(() => {
    if (hasNativeAirDrop()) {
      stopNativeAirDrop();
    }
    setAirDropProgress(null);
    setAirDropStatus((prev) => ({ ...prev, running: false }));
    showToast('AirDrop stopped');
  }, [showToast]);

  const handleToggleAirDropPin = useCallback((requirePin: boolean) => {
    if (hasNativeAirDrop()) {
      const next = setNativeAirDropPinRequired(requirePin);
      if (next) setAirDropStatus(next);
    } else {
      setAirDropStatus((prev) => ({
        ...prev,
        requirePin,
        url: requirePin ? `${prev.baseUrl}/?pin=${prev.pin}` : `${prev.baseUrl}/`,
      }));
    }
  }, []);

  const handleRegenerateAirDropPin = useCallback(() => {
    if (hasNativeAirDrop()) {
      const next = regenerateNativeAirDropPin();
      if (next) setAirDropStatus(next);
    } else {
      const pin = String(Math.floor(1000 + Math.random() * 9000));
      setAirDropStatus((prev) => ({
        ...prev,
        pin,
        url: prev.requirePin ? `${prev.baseUrl}/?pin=${pin}` : `${prev.baseUrl}/`,
      }));
    }
  }, []);

  const handlePreviewAirDropFiles = useCallback(
    (files: AirDropFile[]) => {
      setAirDropStatus((prev) => ({ ...prev, files: [...files, ...prev.files].slice(0, 60) }));
      showToast(`AirDrop received ${files.length} ${files.length === 1 ? 'file' : 'files'}`);
    },
    [showToast]
  );

  const updatePrefs = useCallback((patch: Partial<LauncherPrefs>) => {
    setPrefs((prev) => {
      const next = { ...prev, ...patch };
      savePrefs(next);
      return next;
    });
  }, []);

  // Load dock/hidden whenever active profile changes
  useEffect(() => {
    setDockPkgs(loadDockPackages(prefs.activeProfileId));
    setHiddenPkgs(loadHiddenPackages(prefs.activeProfileId));
  }, [prefs.activeProfileId]);

  // Apply theme, accent CSS custom properties & animations classes to <html>
  useEffect(() => {
    const html = document.documentElement;
    if (prefs.theme === 0) {
      html.classList.add('dark');
      html.classList.remove('theme-light');
    } else {
      html.classList.remove('dark');
      html.classList.add('theme-light');
    }
    html.classList.toggle('no-animations', !prefs.animations);

    const hex = accentColor.replace('#', '');
    const r = parseInt(hex.slice(0, 2), 16) || 10;
    const g = parseInt(hex.slice(2, 4), 16) || 132;
    const b = parseInt(hex.slice(4, 6), 16) || 255;
    html.style.setProperty('--accent', accentColor);
    html.style.setProperty('--accent-soft', `rgba(${r}, ${g}, ${b}, 0.24)`);
    html.style.setProperty('--accent-glow', `rgba(${r}, ${g}, ${b}, 0.45)`);
  }, [prefs.theme, prefs.animations, accentColor]);

  // Initial remote focus on first dock tile so Fire TV D-pad works immediately
  useEffect(() => {
    const id = window.setTimeout(() => {
      const active = document.activeElement;
      if (!active || active === document.body) {
        document.getElementById('dock-tile-0')?.focus();
      }
    }, 120);
    return () => window.clearTimeout(id);
  }, []);

  // Keep native Fire TV Accessibility Service preference in sync when running inside APK
  useEffect(() => {
    setNativeRedirectEnabled(prefs.redirectEnabled);
  }, [prefs.redirectEnabled]);

  // Optional TMDB trending fetch if user sets their own key
  useEffect(() => {
    let cancelled = false;
    if (!prefs.tmdbApiKey.trim()) {
      setFeatured(FEATURED_ITEMS);
      return;
    }
    fetchTmdbTrending(prefs.tmdbApiKey).then((items) => {
      if (!cancelled && items.length > 0) {
        setFeatured([...items, ...FEATURED_ITEMS]);
        setFeaturedIndex(0);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [prefs.tmdbApiKey]);

  // Clock + idle screensaver (default 2 min) + sleep timer
  useEffect(() => {
    const markActive = () => {
      lastInteractionRef.current = Date.now();
    };
    const tick = () => {
      setClockText(formatClock(new Date(), prefs.clock24h));
      const now = Date.now();
      if (prefs.sleepAtMillis > 0 && now >= prefs.sleepAtMillis) {
        updatePrefs({ sleepAtMillis: 0 });
        setOverlay({ type: 'sleep' });
      }
      if (
        prefs.screensaverTimeoutMin > 0 &&
        overlay === null &&
        now - lastInteractionRef.current >= prefs.screensaverTimeoutMin * 60_000
      ) {
        lastInteractionRef.current = now;
        setOverlay({ type: 'screensaver' });
      }
    };
    tick();
    const id = window.setInterval(tick, 5_000);
    window.addEventListener('pointerdown', markActive, { passive: true });
    window.addEventListener('wheel', markActive, { passive: true });
    window.addEventListener('touchstart', markActive, { passive: true });
    return () => {
      window.clearInterval(id);
      window.removeEventListener('pointerdown', markActive);
      window.removeEventListener('wheel', markActive);
      window.removeEventListener('touchstart', markActive);
    };
  }, [prefs.clock24h, prefs.screensaverTimeoutMin, prefs.sleepAtMillis, overlay, updatePrefs]);

  // Online/offline status
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  const selectFeaturedIndex = useCallback(
    (idx: number) => {
      const len = featured.length;
      if (len === 0 || idx === featuredIndex) return;
      const forwardDist = (idx - featuredIndex + len) % len;
      const backwardDist = (featuredIndex - idx + len) % len;
      setFeaturedDir(forwardDist <= backwardDist ? 'next' : 'prev');
      setPrevFeaturedIndex(featuredIndex);
      setFeaturedIndex(idx);
    },
    [featured.length, featuredIndex]
  );

  // Auto-advance featured Top Shelf
  useEffect(() => {
    if (!prefs.heroAutoAdvance || overlay !== null || featured.length < 2) return;
    const id = window.setInterval(() => {
      setFeaturedDir('next');
      setFeaturedIndex((i) => {
        setPrevFeaturedIndex(i);
        return (i + 1) % featured.length;
      });
    }, 9000);
    return () => window.clearInterval(id);
  }, [prefs.heroAutoAdvance, overlay, featured.length]);

  const returnToLauncherHome = useCallback(() => {
    setPrompt(null);
    setContextMenu(null);
    setOverlay(null);
    if (scrollRef.current) {
      scrollRef.current.scrollTo({
        top: 0,
        behavior: prefs.animations ? 'smooth' : 'auto',
      });
    }
    window.setTimeout(() => {
      document.getElementById('dock-tile-0')?.focus();
    }, 40);
  }, [prefs.animations]);

  // Keep user on launcher on browser/WebView Back or Home history navigation
  useEffect(() => {
    if (!prefs.redirectEnabled) return;
    try {
      window.history.pushState({ launcherHome: true }, '', window.location.href);
    } catch {
      // ignore restricted history environments
    }

    const onPopState = () => {
      try {
        window.history.pushState({ launcherHome: true }, '', window.location.href);
      } catch {
        // ignore
      }
      if (prompt) {
        setPrompt(null);
      } else if (contextMenu) {
        setContextMenu(null);
      } else if (overlay?.type === 'settings' && overlay.category !== null) {
        setOverlay({ type: 'settings', category: null });
      } else if (overlay) {
        setOverlay(null);
      } else {
        returnToLauncherHome();
      }
    };

    const onFocusOrVisible = () => {
      if (document.visibilityState === 'visible') {
        setClockText(formatClock(new Date(), prefs.clock24h));
        lastInteractionRef.current = Date.now();
      }
    };

    window.addEventListener('popstate', onPopState);
    window.addEventListener('focus', onFocusOrVisible);
    document.addEventListener('visibilitychange', onFocusOrVisible);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('focus', onFocusOrVisible);
      document.removeEventListener('visibilitychange', onFocusOrVisible);
    };
  }, [prefs.redirectEnabled, prefs.clock24h, overlay, contextMenu, prompt, returnToLauncherHome]);

  // Global capture-phase remote / keyboard handler:
  // Traps Remote Home (Home / BrowserHome / GoHome / keyCode 3 / 36) & Back (Escape / Backspace / GoBack / keyCode 4)
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      lastInteractionRef.current = Date.now();
      const target = e.target as HTMLElement | null;
      const inInput =
        target && (target.tagName === 'INPUT' || target.tagName === 'TEXTAREA');

      const key = e.key;
      const code = e.keyCode || e.which;

      const isHomeKey =
        key === 'Home' ||
        key === 'BrowserHome' ||
        key === 'GoHome' ||
        key === 'XF86HomePage' ||
        code === 3 || // Android KEYCODE_HOME
        code === 36; // DOM_VK_HOME

      const isBackKey =
        key === 'Escape' ||
        key === 'GoBack' ||
        key === 'BrowserBack' ||
        key === 'XF86Back' ||
        code === 4 || // Android KEYCODE_BACK
        (!inInput && key === 'Backspace');

      // Always keep remote Home inside the launcher when redirectEnabled is true
      if (isHomeKey && !inInput) {
        if (!prefs.redirectEnabled) return;
        e.preventDefault();
        e.stopPropagation();
        const now = Date.now();
        if (now - lastHomeRef.current < 480) {
          // Double-press Home opens App Switcher
          setPrompt(null);
          setContextMenu(null);
          setOverlay({ type: 'switcher' });
        } else {
          returnToLauncherHome();
        }
        lastHomeRef.current = now;
        return;
      }

      if (isBackKey) {
        e.preventDefault();
        e.stopPropagation();
        if (prompt) {
          setPrompt(null);
          return;
        }
        if (contextMenu) {
          setContextMenu(null);
          return;
        }
        if (overlay?.type === 'settings' && overlay.category !== null) {
          setOverlay({ type: 'settings', category: null });
          return;
        }
        if (overlay) {
          setOverlay(null);
          window.setTimeout(() => {
            document.getElementById('dock-tile-0')?.focus();
          }, 50);
        }
        return;
      }

      // Volume HUD sync (hardware volume still handled natively by Fire TV)
      if (key === 'VolumeUp' || key === 'AudioVolumeUp') {
        updatePrefs({ volume: Math.min(100, prefs.volume + 5) });
        showToast(`Volume ${Math.min(100, prefs.volume + 5)}%`);
        return;
      }
      if (key === 'VolumeDown' || key === 'AudioVolumeDown') {
        updatePrefs({ volume: Math.max(0, prefs.volume - 5) });
        showToast(`Volume ${Math.max(0, prefs.volume - 5)}%`);
        return;
      }
      if (key === 'AudioVolumeMute' && overlay?.type !== 'player') {
        const nextVol = prefs.volume === 0 ? 70 : 0;
        updatePrefs({ volume: nextVol });
        showToast(nextVol === 0 ? 'Muted' : `Volume ${nextVol}%`);
        return;
      }

      if (inInput || overlay?.type === 'player' || overlay?.type === 'screensaver') return;

      // Remote Media Stop closes any overlay back to Home
      if (key === 'MediaStop' && overlay !== null) {
        e.preventDefault();
        returnToLauncherHome();
        return;
      }

      // Remote Search key or "/"
      if ((key === '/' || key === 'Search' || key === 'BrowserSearch') && overlay === null) {
        e.preventDefault();
        setOverlay({ type: 'search' });
        return;
      }

      // Remote Play/Pause honors Settings -> Control Center -> Play/Pause Button Opens
      if (
        (key === 'MediaPlayPause' || key === 'MediaPlay' || key === 'MediaPause' || key === 'c' || key === 'C') &&
        overlay === null
      ) {
        e.preventDefault();
        if (prefs.playPauseAction === 1) setOverlay({ type: 'control' });
        else if (prefs.playPauseAction === 2) setOverlay({ type: 'search' });
        else if (prefs.playPauseAction === 3) setOverlay({ type: 'switcher' });
        return;
      }

      // Rewind / Fast-Forward cycles Top Shelf featured slides on Home
      if (overlay === null && (key === 'MediaRewind' || key === 'MediaFastForward')) {
        e.preventDefault();
        if (featured.length > 1) {
          const delta = key === 'MediaFastForward' ? 1 : -1;
          selectFeaturedIndex((featuredIndex + delta + featured.length) % featured.length);
        }
        return;
      }

      // Page Up / Page Down (Channel Up/Down on TV remotes) scrolls launcher smoothly
      if (overlay === null && (key === 'PageUp' || key === 'PageDown')) {
        e.preventDefault();
        const scroller = scrollRef.current;
        if (scroller) {
          const delta = key === 'PageDown' ? scroller.clientHeight * 0.65 : -scroller.clientHeight * 0.65;
          scroller.scrollBy({ top: delta, behavior: prefs.animations ? 'smooth' : 'auto' });
        }
        return;
      }

      // Menu key (when not on a focused tile with its own context menu)
      if ((key === 'm' || key === 'M' || key === 'ContextMenu') && overlay === null) {
        const onTile = target?.id?.startsWith('dock-tile-') || target?.id?.startsWith('grid-tile-');
        if (!onTile) {
          e.preventDefault();
          const now = Date.now();
          if (now - lastMenuRef.current < 450) {
            setOverlay({ type: 'switcher' });
          } else {
            setOverlay({ type: 'control' });
          }
          lastMenuRef.current = now;
          return;
        }
      }

      // Ensure D-pad arrows always have a valid focused element on Home or inside overlays
      if (
        (key === 'ArrowUp' || key === 'ArrowDown' || key === 'ArrowLeft' || key === 'ArrowRight') &&
        (!target || target === document.body || target === document.documentElement)
      ) {
        e.preventDefault();
        if (overlay !== null || contextMenu !== null) {
          const scope = document.querySelector<HTMLElement>(
            '[role="menu"], [data-remote-scope="true"], [role="dialog"]'
          );
          scope?.querySelector<HTMLElement>('button, input, [tabindex="0"]')?.focus();
        } else {
          document.getElementById('dock-tile-0')?.focus();
        }
      }
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [
    overlay,
    contextMenu,
    prompt,
    prefs.redirectEnabled,
    prefs.playPauseAction,
    prefs.volume,
    prefs.animations,
    featured.length,
    featuredIndex,
    selectFeaturedIndex,
    updatePrefs,
    showToast,
    returnToLauncherHome,
  ]);

  // Visible apps, dock, and grid resolution matching MainActivity.kt
  const visibleApps = useMemo(
    () => catalogApps.filter((a) => !hiddenPkgs.includes(a.packageName)),
    [catalogApps, hiddenPkgs]
  );

  const dockApps = useMemo(() => {
    const byPkg = new Map(visibleApps.map((a) => [a.packageName, a]));
    const source = dockPkgs.length > 0 ? dockPkgs : DEFAULT_DOCK_PACKAGES;
    const pinned = source.map((p) => byPkg.get(p)).filter((a): a is TvApp => Boolean(a));
    const list = [...pinned];
    for (const app of visibleApps) {
      if (list.length >= 5) break;
      if (!list.includes(app)) list.push(app);
    }
    return list.slice(0, 5);
  }, [visibleApps, dockPkgs]);

  const folderEntries = useMemo(() => Object.entries(folders), [folders]);

  const gridApps = useMemo(() => {
    const dockSet = new Set(dockApps.map((a) => a.packageName));
    const folderMembers = new Set(Object.values(folders).flat());
    return visibleApps.filter(
      (a) => !dockSet.has(a.packageName) && !folderMembers.has(a.packageName)
    );
  }, [visibleApps, dockApps, folders]);

  const sleepLabel = useMemo(() => {
    if (prefs.sleepAtMillis <= Date.now()) return 'Off';
    const mins = Math.floor((prefs.sleepAtMillis - Date.now()) / 60_000) + 1;
    return `${mins} min`;
  }, [prefs.sleepAtMillis, clockText]);

  const networkStatus = online ? 'Connected' : 'Offline';

  const optimizerSummary = useMemo(() => {
    if (!systemStats) return 'RAM & cache cleaner';
    const gb = systemStats.storageFreeBytes / (1024 * 1024 * 1024);
    const freeLabel = gb >= 10 ? `${gb.toFixed(0)} GB` : `${gb.toFixed(1)} GB`;
    return `RAM ${systemStats.ramPercent}% · ${freeLabel} free`;
  }, [systemStats]);

  // Actions
  const handleLaunchApp = useCallback(
    (app: TvApp) => {
      playSelectSound(prefs.focusSounds);
      lastInteractionRef.current = Date.now();
      setRecents((prev) => {
        const next = [app.packageName, ...prev.filter((p) => p !== app.packageName)].slice(0, 18);
        saveRecents(next);
        return next;
      });
      if (app.id === 'files') {
        setOverlay({ type: 'file-manager' });
        return;
      }
      if (isNativeFireTv()) {
        if (launchNativeApp(app.packageName)) return;
        if (app.id === 'iptv-fire') {
          const match = catalogApps.find(
            (a) =>
              a.id !== 'iptv-fire' &&
              (/streamflix|iptv/i.test(a.packageName) || /streamflix|iptv/i.test(a.label))
          );
          if (match && launchNativeApp(match.packageName)) return;
        }
      }
      setOverlay({ type: 'app-launch', app });
    },
    [prefs.focusSounds, catalogApps]
  );

  const handleSelectInput = useCallback(
    (portId: string) => {
      const port = getInputPort(portId);
      updatePrefs({ selectedInput: port.id });
      playSelectSound(prefs.focusSounds);
      if (port.id === 'usb') {
        setOverlay({ type: 'file-manager' });
        showToast('Opened USB / Media File Manager');
        return;
      }
      if (isNativeFireTv()) {
        const switched = switchNativeTvInput(port.id, port.label);
        showToast(
          switched
            ? `Switching to ${port.label}`
            : `Selected ${port.label} (no hardware TV input switcher detected)`
        );
      } else {
        showToast(`Active input set to ${port.label}`);
      }
    },
    [prefs.focusSounds, updatePrefs, showToast]
  );

  const handleSwitchToFireTv = useCallback(() => {
    playSelectSound(prefs.focusSounds);
    if (isNativeFireTv()) {
      const ok = switchToNativeFireTvLauncher();
      if (ok) {
        updatePrefs({ redirectEnabled: false });
        showToast('Switching to default Fire TV launcher…');
      } else {
        showToast('Could not locate default Fire TV launcher on this device');
      }
    } else {
      showToast('Switch to Fire TV opens the stock Fire TV launcher inside the APK');
    }
  }, [prefs.focusSounds, updatePrefs, showToast]);

  const cycleSleepTimer = useCallback(() => {
    const remaining = prefs.sleepAtMillis - Date.now();
    const nextMin =
      remaining <= 0 ? 15 : remaining <= 16 * 60_000 ? 30 : remaining <= 31 * 60_000 ? 60 : 0;
    updatePrefs({
      sleepAtMillis: nextMin === 0 ? 0 : Date.now() + nextMin * 60_000,
    });
    showToast(nextMin === 0 ? 'Sleep timer off' : `Sleeping in ${nextMin} minutes`);
  }, [prefs.sleepAtMillis, updatePrefs, showToast]);

  const addToDock = (pkg: string, label: string) => {
    const current = dockApps.map((a) => a.packageName);
    const next = [...current.filter((p) => p !== pkg)];
    if (next.length >= 5) next.shift();
    next.push(pkg);
    setDockPkgs(next);
    saveDockPackages(prefs.activeProfileId, next);
    showToast(`${label} added to Dock`);
  };

  const removeFromDock = (pkg: string) => {
    const next = dockApps.map((a) => a.packageName).filter((p) => p !== pkg);
    setDockPkgs(next);
    saveDockPackages(prefs.activeProfileId, next);
  };

  const moveInDock = (pkg: string, delta: number) => {
    const list = dockApps.map((a) => a.packageName);
    const i = list.indexOf(pkg);
    const j = i + delta;
    if (i < 0 || j < 0 || j >= list.length) return;
    [list[i], list[j]] = [list[j], list[i]];
    setDockPkgs(list);
    saveDockPackages(prefs.activeProfileId, list);
  };

  const folderOf = (pkg: string): string | null => {
    for (const [name, list] of Object.entries(folders)) {
      if (list.includes(pkg)) return name;
    }
    return null;
  };

  const addAppToFolder = (folderName: string, pkg: string) => {
    const next: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(folders)) {
      const filtered = v.filter((p) => p !== pkg);
      if (filtered.length > 0) next[k] = filtered;
    }
    next[folderName] = [...(next[folderName] ?? []), pkg];
    setFolders(next);
    saveFolders(next);
  };

  const removeAppFromFolder = (pkg: string) => {
    const next: Record<string, string[]> = {};
    for (const [k, v] of Object.entries(folders)) {
      const filtered = v.filter((p) => p !== pkg);
      if (filtered.length > 0) next[k] = filtered;
    }
    setFolders(next);
    saveFolders(next);
  };

  const openAppMenu = (app: TvApp, inDock: boolean) => {
    const inFolder = folderOf(app.packageName);
    const items: ContextMenuState['items'] = [
      { label: 'Open', icon: 'play', onSelect: () => handleLaunchApp(app) },
      inDock
        ? { label: 'Remove from Dock', icon: 'close', onSelect: () => removeFromDock(app.packageName) }
        : { label: 'Add to Dock', icon: 'plus', onSelect: () => addToDock(app.packageName, app.label) },
    ];
    if (inDock) {
      items.push(
        { label: 'Move Left in Dock', icon: 'chevron-left', onSelect: () => moveInDock(app.packageName, -1) },
        { label: 'Move Right in Dock', icon: 'chevron-right', onSelect: () => moveInDock(app.packageName, 1) }
      );
    }
    if (inFolder) {
      items.push({
        label: `Remove from Folder (${inFolder})`,
        icon: 'folder',
        onSelect: () => removeAppFromFolder(app.packageName),
      });
    } else {
      items.push({
        label: 'Add to Folder…',
        icon: 'folder',
        onSelect: () => {
          const names = Object.keys(folders);
          setContextMenu({
            title: `Add ${app.label} to folder`,
            items: [
              ...names.map((name) => ({
                label: name,
                icon: 'folder' as const,
                onSelect: () => addAppToFolder(name, app.packageName),
              })),
              {
                label: 'New Folder…',
                icon: 'plus' as const,
                onSelect: () => setPrompt({ kind: 'new-folder', appPkg: app.packageName }),
              },
            ],
          });
        },
      });
    }
    items.push(
      {
        label: 'Hide App',
        icon: 'close',
        onSelect: () => {
          const next = [...new Set([...hiddenPkgs, app.packageName])];
          setHiddenPkgs(next);
          saveHiddenPackages(prefs.activeProfileId, next);
          showToast(`${app.label} hidden. Unhide in Settings → Home Screen.`);
        },
      },
      { label: 'App Info', icon: 'info', onSelect: () => setOverlay({ type: 'app-info', app }) }
    );
    setContextMenu({ title: app.label, items });
  };

  const openFolderMenu = (name: string) => {
    setContextMenu({
      title: name,
      items: [
        { label: 'Open Folder', icon: 'folder', onSelect: () => setOverlay({ type: 'folder', name }) },
        {
          label: 'Delete Folder (apps return to grid)',
          icon: 'warning',
          onSelect: () => {
            const next = { ...folders };
            delete next[name];
            setFolders(next);
            saveFolders(next);
          },
        },
      ],
    });
  };

  const scrollHome = (toTop: boolean) => {
    const scroller = scrollRef.current;
    if (!scroller) return;
    if (toTop) {
      scroller.scrollTo({ top: 0, behavior: prefs.animations ? 'smooth' : 'auto' });
    }
  };

  // Gently scroll a tile into view ONLY when navigating with keyboard/remote and it is clipped
  const ensureTileVisible = (el?: HTMLElement) => {
    const scroller = scrollRef.current;
    if (!scroller || !el) return;
    const sRect = scroller.getBoundingClientRect();
    const eRect = el.getBoundingClientRect();
    const topMargin = 88;
    const bottomMargin = 28;
    if (eRect.top < sRect.top + topMargin || eRect.bottom > sRect.bottom - bottomMargin) {
      el.scrollIntoView({
        behavior: prefs.animations ? 'smooth' : 'auto',
        block: 'nearest',
      });
    }
  };

  const handleScroll = useCallback(() => {
    if (scrollRafRef.current !== null) return;
    scrollRafRef.current = window.requestAnimationFrame(() => {
      scrollRafRef.current = null;
      const scroller = scrollRef.current;
      const dock = dockRef.current;
      const backdrop = scrollBackdropRef.current;
      if (!scroller || !dock || !backdrop || dock.offsetTop <= 0) return;
      const frac = Math.max(0, Math.min(1, scroller.scrollTop / dock.offsetTop));
      backdrop.style.opacity = frac.toFixed(3);
    });
  }, []);

  useEffect(() => {
    return () => {
      if (scrollRafRef.current !== null) window.cancelAnimationFrame(scrollRafRef.current);
    };
  }, []);

  // Unmount previous crossfading hero image once transition settles
  useEffect(() => {
    if (prevFeaturedIndex === null) return;
    const t = window.setTimeout(() => setPrevFeaturedIndex(null), 920);
    return () => window.clearTimeout(t);
  }, [prevFeaturedIndex]);

  const currentFeatured = featured[featuredIndex] ?? featured[0];
  const gridColsClass =
    prefs.appsPerRow === 5
      ? 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-5'
      : prefs.appsPerRow === 7
      ? 'grid-cols-2 sm:grid-cols-3 md:grid-cols-5 lg:grid-cols-7'
      : 'grid-cols-2 sm:grid-cols-3 lg:grid-cols-6';

  const recentApps = useMemo(
    () =>
      recents
        .map((pkg) => catalogApps.find((a) => a.packageName === pkg))
        .filter((a): a is TvApp => Boolean(a)),
    [recents, catalogApps]
  );

  return (
    <div
      className="launcher-root relative h-screen w-screen overflow-hidden"
      onMouseMove={() => {
        lastInteractionRef.current = Date.now();
      }}
    >
      {/* Full-screen directional crossfading Top Shelf Backdrop (only active + previous mounted) */}
      {featured.map((item, i) => {
        const active = i === featuredIndex;
        const isPrev = i === prevFeaturedIndex;
        if (!active && !isPrev) return null;
        const driftSign = featuredDir === 'next' ? 1 : -1;
        return (
          <div
            key={item.id}
            className={`pointer-events-none absolute inset-0 overflow-hidden ${
              active ? 'z-[1]' : 'z-0'
            }`}
            style={{
              opacity: active ? 1 : 0,
              transform: active
                ? 'translate3d(0, 0, 0) scale(1)'
                : `translate3d(${driftSign * 2.8}%, 0, 0) scale(1.045)`,
              transition: prefs.animations
                ? 'opacity 700ms cubic-bezier(0.22, 1, 0.36, 1), transform 820ms cubic-bezier(0.22, 1, 0.36, 1)'
                : 'none',
            }}
          >
            <img
              src={item.posterUrl}
              alt={item.title}
              decoding="async"
              referrerPolicy="no-referrer"
              className={`h-full w-full object-cover ${
                active && prefs.animations ? 'animate-ken-burns' : ''
              }`}
            />
          </div>
        );
      })}

      {/* Measured contrast scrims */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 z-[2] h-44"
        style={{
          background:
            prefs.theme === 0
              ? 'linear-gradient(to bottom, rgba(0,0,0,0.48) 0%, rgba(0,0,0,0) 100%)'
              : 'linear-gradient(to bottom, rgba(240,245,252,0.52) 0%, rgba(240,245,252,0) 100%)',
        }}
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 z-[2] h-[66%]"
        style={{
          background:
            prefs.theme === 0
              ? 'linear-gradient(to top, rgba(5,6,10,0.88) 0%, rgba(5,6,10,0.42) 52%, rgba(5,6,10,0) 100%)'
              : 'linear-gradient(to top, rgba(226,234,246,0.92) 0%, rgba(226,234,246,0.45) 52%, rgba(226,234,246,0) 100%)',
        }}
      />

      {/* Blurred backdrop that fades in as the grid scrolls up (updated via ref + rAF) */}
      <div
        ref={scrollBackdropRef}
        className="pointer-events-none absolute inset-0 z-[3]"
        style={{
          opacity: 0,
          backdropFilter: 'blur(18px) saturate(130%)',
          WebkitBackdropFilter: 'blur(18px) saturate(130%)',
          background:
            prefs.theme === 0 ? 'rgba(8, 10, 18, 0.62)' : 'rgba(238, 244, 252, 0.78)',
        }}
      />

      {/* Top Bar */}
      <TopBar
        clockText={clockText}
        profile={activeProfile}
        accentColor={accentColor}
        airDropRunning={airDropStatus.running}
        onSearch={() => {
          playSelectSound(prefs.focusSounds);
          setOverlay({ type: 'search' });
        }}
        onAirDrop={() => {
          playSelectSound(prefs.focusSounds);
          setOverlay({ type: 'airdrop' });
        }}
        onControlCenter={() => {
          playSelectSound(prefs.focusSounds);
          setOverlay({ type: 'control' });
        }}
        onSwitchProfile={() => setOverlay({ type: 'profiles' })}
      />

      {/* Scrolling Main Home Content — aligned to single APL-Launcher spacing grid */}
      <div
        ref={scrollRef}
        onScroll={handleScroll}
        className="no-scrollbar overscroll-contain relative z-10 h-full w-full overflow-y-auto"
      >
        {/* First-screen hero + Liquid Glass dock, leaving Row 1 peeking cleanly at bottom */}
        <div className="flex min-h-[90vh] flex-col justify-end">
          <TopShelfContent
            items={featured}
            activeIndex={featuredIndex}
            slideDirection={featuredDir}
            accentColor={accentColor}
            animations={prefs.animations}
            onSelectIndex={(idx) => {
              playFocusSound(prefs.focusSounds);
              selectFeaturedIndex(idx);
            }}
            onPlay={() => {
              playSelectSound(prefs.focusSounds);
              if (currentFeatured) setOverlay({ type: 'player', item: currentFeatured });
            }}
            onMoveDown={() => {
              document.getElementById('dock-tile-0')?.focus();
            }}
            rightSlot={
              prefs.showTopShelfWidgets ? (
                <TopShelfWidgets
                  stats={systemStats}
                  networkStatus={networkStatus}
                  airDropStatus={airDropStatus}
                  accentColor={accentColor}
                  onOpenOptimizer={() => {
                    playSelectSound(prefs.focusSounds);
                    setOverlay({ type: 'optimizer' });
                  }}
                  onOpenAirDrop={() => {
                    playSelectSound(prefs.focusSounds);
                    setOverlay({ type: 'airdrop' });
                  }}
                  onOpenFileManager={(path) => {
                    playSelectSound(prefs.focusSounds);
                    setOverlay({ type: 'file-manager', initialPath: path });
                  }}
                  onMoveDown={() => {
                    document.getElementById('dock-tile-0')?.focus();
                  }}
                />
              ) : undefined
            }
          />

          {/* Liquid Glass Dock */}
          <section ref={dockRef} aria-label="Dock" className="launcher-edge-outer pt-1.5">
            <div className="glass-dock launcher-dock-pad rounded-[26px]">
              <div className="launcher-tile-gap grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6">
                {dockApps.map((app, idx) => (
                  <AppTile
                    key={app.id}
                    tileId={`dock-tile-${idx}`}
                    app={app}
                    inDock
                    showLabels={prefs.showLabels}
                    onFocus={(label, viaKeyboard) => {
                      playFocusSound(prefs.focusSounds);
                      setFocusedLabel(label);
                      if (viaKeyboard) scrollHome(true);
                    }}
                    onClick={() => handleLaunchApp(app)}
                    onContextMenu={() => openAppMenu(app, true)}
                    onKeyDown={(e) => {
                      if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        document.getElementById('hero-play-btn')?.focus();
                      } else if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        document.getElementById(`grid-tile-${idx}`)?.focus() ??
                          document.getElementById('grid-tile-0')?.focus();
                      } else if (e.key === 'ArrowLeft' && idx > 0) {
                        e.preventDefault();
                        document.getElementById(`dock-tile-${idx - 1}`)?.focus();
                      } else if (e.key === 'ArrowRight') {
                        e.preventDefault();
                        document.getElementById(`dock-tile-${idx + 1}`)?.focus();
                      }
                    }}
                  />
                ))}

                {/* Settings tile pinned last in Dock */}
                <AppTile
                  tileId={`dock-tile-${dockApps.length}`}
                  special={{
                    label: 'Settings',
                    icon: 'gear',
                    colors: ['#50505A', '#32323A', '#1E1E24'],
                  }}
                  inDock
                  showLabels={prefs.showLabels}
                  onFocus={(label, viaKeyboard) => {
                    playFocusSound(prefs.focusSounds);
                    setFocusedLabel(label);
                    if (viaKeyboard) scrollHome(true);
                  }}
                  onClick={() => {
                    playSelectSound(prefs.focusSounds);
                    setOverlay({ type: 'settings', category: null });
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'ArrowUp') {
                      e.preventDefault();
                      document.getElementById('hero-play-btn')?.focus();
                    } else if (e.key === 'ArrowLeft') {
                      e.preventDefault();
                      document.getElementById(`dock-tile-${dockApps.length - 1}`)?.focus();
                    } else if (e.key === 'ArrowDown') {
                      e.preventDefault();
                      document.getElementById('grid-tile-0')?.focus();
                    }
                  }}
                />
              </div>
            </div>

            {/* Focused dock app label */}
            <div className="mt-2 h-5 text-center text-[13px] font-medium">
              {focusedLabel && prefs.showLabels ? focusedLabel : ''}
            </div>
          </section>
        </div>

        {/* App Grid — shares exact --edge-content and --tile-gap with Dock tiles */}
        <section aria-label="All apps" className="launcher-edge-content pt-1 pb-20">
          {folderEntries.length === 0 && gridApps.length === 0 ? (
            <div className="theme-muted-text py-12 text-center text-[14px]">
              No more apps. Right-click a dock app to manage it, or unhide apps in Settings.
            </div>
          ) : (
            <div className={`launcher-tile-gap grid ${gridColsClass} gap-y-5`}>
              {folderEntries.map(([name, pkgs], idx) => (
                <AppTile
                  key={`folder-${name}`}
                  tileId={`grid-tile-${idx}`}
                  special={{
                    label: name,
                    icon: 'folder',
                    colors: gradientFor(`folder-${name}`),
                    count: pkgs.length,
                  }}
                  showLabels={prefs.showLabels}
                  onFocus={(label, viaKeyboard, el) => {
                    playFocusSound(prefs.focusSounds);
                    setFocusedLabel(label);
                    if (viaKeyboard) ensureTileVisible(el);
                  }}
                  onClick={() => {
                    playSelectSound(prefs.focusSounds);
                    setOverlay({ type: 'folder', name });
                  }}
                  onContextMenu={() => openFolderMenu(name)}
                />
              ))}

              {gridApps.map((app, i) => {
                const idx = folderEntries.length + i;
                return (
                  <AppTile
                    key={app.id}
                    tileId={`grid-tile-${idx}`}
                    app={app}
                    showLabels={prefs.showLabels}
                    onFocus={(label, viaKeyboard, el) => {
                      playFocusSound(prefs.focusSounds);
                      setFocusedLabel(label);
                      if (viaKeyboard) ensureTileVisible(el);
                    }}
                    onClick={() => handleLaunchApp(app)}
                    onContextMenu={() => openAppMenu(app, false)}
                    onKeyDown={(e) => {
                      const cols = prefs.appsPerRow;
                      if (e.key === 'ArrowRight') {
                        e.preventDefault();
                        document.getElementById(`grid-tile-${idx + 1}`)?.focus();
                      } else if (e.key === 'ArrowLeft' && idx > 0) {
                        e.preventDefault();
                        document.getElementById(`grid-tile-${idx - 1}`)?.focus();
                      } else if (e.key === 'ArrowDown') {
                        e.preventDefault();
                        document.getElementById(`grid-tile-${idx + cols}`)?.focus();
                      } else if (e.key === 'ArrowUp') {
                        e.preventDefault();
                        if (idx - cols >= 0) {
                          document.getElementById(`grid-tile-${idx - cols}`)?.focus();
                        } else {
                          const targetCol = Math.min(idx, dockApps.length);
                          document.getElementById(`dock-tile-${targetCol}`)?.focus();
                        }
                      }
                    }}
                  />
                );
              })}
            </div>
          )}
        </section>
      </div>

      {/* Overlays */}
      {overlay?.type === 'control' && (
        <ControlCenter
          clockText={clockText}
          profile={activeProfile}
          prefs={prefs}
          networkStatus={networkStatus}
          sleepLabel={sleepLabel}
          airDropRunning={airDropStatus.running}
          optimizerSummary={optimizerSummary}
          nowPlayingVisible={nowPlaying.visible}
          onClose={() => setOverlay(null)}
          onSleepNow={() => setOverlay({ type: 'sleep' })}
          onToggleDnd={() => {
            updatePrefs({ dndEnabled: !prefs.dndEnabled });
            showToast(prefs.dndEnabled ? 'Do Not Disturb off' : 'Do Not Disturb on');
          }}
          onCycleSleepTimer={cycleSleepTimer}
          onVolumeChange={(val) => updatePrefs({ volume: val })}
          onOpenProfiles={() => setOverlay({ type: 'profiles' })}
          onOpenSources={() => setOverlay({ type: 'sources' })}
          onOpenSwitcher={() => setOverlay({ type: 'switcher' })}
          onOpenScreensaver={() => setOverlay({ type: 'screensaver' })}
          onOpenAirDrop={() => setOverlay({ type: 'airdrop' })}
          onOpenOptimizer={() => setOverlay({ type: 'optimizer' })}
          onOpenSpeedTest={() => setOverlay({ type: 'speed-test' })}
          onToggleNowPlaying={() => {
            setNowPlaying((prev) => {
              if (prev.visible) {
                return { ...prev, visible: false, playing: false };
              }
              const nativeTv = isNativeFireTv();
              return {
                ...prev,
                item: prev.item ?? (nativeTv ? null : (featured[featuredIndex] ?? null)),
                visible: true,
              };
            });
            setOverlay(null);
          }}
          onOpenSettings={() => setOverlay({ type: 'settings', category: null })}
          onOpenSettingsCategory={(category: SettingsCategory) =>
            setOverlay({ type: 'settings', category })
          }
          onOpenSearch={() => setOverlay({ type: 'search' })}
        />
      )}

      {overlay?.type === 'search' && (
        <SearchOverlay
          apps={visibleApps}
          showLabels={prefs.showLabels}
          onClose={() => setOverlay(null)}
          onLaunchApp={handleLaunchApp}
          onNotify={showToast}
        />
      )}

      {overlay?.type === 'settings' && (
        <SettingsScreen
          category={overlay.category}
          prefs={prefs}
          profiles={profiles}
          hiddenCount={hiddenPkgs.length}
          sleepLabel={sleepLabel}
          networkStatus={networkStatus}
          onSelectCategory={(cat) => setOverlay({ type: 'settings', category: cat })}
          onUpdatePrefs={updatePrefs}
          onSelectInput={handleSelectInput}
          onSwitchToFireTv={handleSwitchToFireTv}
          onCycleSleep={cycleSleepTimer}
          onSleepNow={() => setOverlay({ type: 'sleep' })}
          onResetDock={() => {
            setDockPkgs([]);
            saveDockPackages(prefs.activeProfileId, []);
            showToast('Dock reset to default apps');
          }}
          onUnhideAll={() => {
            setHiddenPkgs([]);
            saveHiddenPackages(prefs.activeProfileId, []);
            showToast('All apps unhidden');
          }}
          onAddProfile={() => setPrompt({ kind: 'new-profile' })}
          onSwitchProfile={(p) => {
            updatePrefs({ activeProfileId: p.id });
            showToast(`Welcome, ${p.name}`);
          }}
          onEditTmdbKey={() => setPrompt({ kind: 'tmdb-key' })}
          onStartScreensaver={() => setOverlay({ type: 'screensaver' })}
          onNotify={showToast}
          onClose={() => setOverlay(null)}
        />
      )}

      {overlay?.type === 'profiles' && (
        <ProfilesOverlay
          profiles={profiles}
          activeId={activeProfile.id}
          onSelect={(p) => {
            updatePrefs({ activeProfileId: p.id });
            showToast(`Welcome, ${p.name}`);
            setOverlay(null);
          }}
          onAdd={() => setPrompt({ kind: 'new-profile' })}
          onDelete={(p) => {
            const next = profiles.filter((x) => x.id !== p.id);
            if (next.length === 0) return;
            setProfiles(next);
            saveProfiles(next);
            if (prefs.activeProfileId === p.id) {
              updatePrefs({ activeProfileId: next[0].id });
            }
          }}
          onClose={() => setOverlay(null)}
        />
      )}

      {overlay?.type === 'switcher' && (
        <SwitcherOverlay
          recents={recentApps}
          showLabels={prefs.showLabels}
          onLaunch={handleLaunchApp}
          onRemoveRecent={(pkg) => {
            const next = recents.filter((p) => p !== pkg);
            setRecents(next);
            saveRecents(next);
          }}
          onClearAll={() => {
            setRecents([]);
            saveRecents([]);
          }}
          onClose={() => setOverlay(null)}
        />
      )}

      {overlay?.type === 'sources' && (
        <SourcesOverlay
          selectedInput={prefs.selectedInput}
          onSelectInput={handleSelectInput}
          onOpenAllPorts={() => setOverlay({ type: 'settings', category: 'Inputs & Ports' })}
          onOpenDisplaySettings={() => setOverlay({ type: 'settings', category: 'Picture' })}
          onOpenSettings={() => setOverlay({ type: 'settings', category: null })}
          onClose={() => setOverlay(null)}
        />
      )}

      {overlay?.type === 'folder' && (
        <FolderOverlay
          name={overlay.name}
          apps={(folders[overlay.name] ?? [])
            .map((pkg) => visibleApps.find((a) => a.packageName === pkg))
            .filter((a): a is TvApp => Boolean(a))}
          showLabels={prefs.showLabels}
          onLaunch={handleLaunchApp}
          onRemoveFromFolder={removeAppFromFolder}
          onDeleteFolder={() => {
            const next = { ...folders };
            delete next[overlay.name];
            setFolders(next);
            saveFolders(next);
            setOverlay(null);
          }}
          onClose={() => setOverlay(null)}
        />
      )}

      {overlay?.type === 'app-info' && (
        <AppInfoModal
          app={overlay.app}
          onLaunch={() => handleLaunchApp(overlay.app)}
          onClose={() => setOverlay(null)}
        />
      )}

      {overlay?.type === 'app-launch' && (
        <AppLaunchOverlay
          app={overlay.app}
          onNotify={showToast}
          onClose={() => setOverlay(null)}
        />
      )}

      {overlay?.type === 'file-manager' && (
        <FileManagerOverlay
          initialPath={overlay.initialPath}
          onOpenAirDrop={() => setOverlay({ type: 'airdrop' })}
          onPlayFeatured={(item) => setOverlay({ type: 'player', item })}
          onNotify={showToast}
          onClose={() => setOverlay(null)}
        />
      )}

      {overlay?.type === 'airdrop' && (
        <AirDropOverlay
          status={airDropStatus}
          progress={airDropProgress}
          onStart={handleStartAirDrop}
          onStop={handleStopAirDrop}
          onTogglePin={handleToggleAirDropPin}
          onRegeneratePin={handleRegenerateAirDropPin}
          onOpenFolder={(path) => setOverlay({ type: 'file-manager', initialPath: path })}
          onPreviewDropFiles={handlePreviewAirDropFiles}
          onNotify={showToast}
          onClose={() => setOverlay(null)}
        />
      )}

      {overlay?.type === 'optimizer' && (
        <OptimizerOverlay
          accentColor={accentColor}
          onStatsUpdated={setSystemStats}
          onOpenSpeedTest={() => setOverlay({ type: 'speed-test' })}
          onNotify={showToast}
          onClose={() => setOverlay(null)}
        />
      )}

      {overlay?.type === 'speed-test' && (
        <SpeedTestOverlay
          accentColor={accentColor}
          networkLabel={
            systemStats
              ? `${systemStats.networkType}${systemStats.wifiSignalPercent >= 0 ? ` · Signal ${systemStats.wifiSignalPercent}%` : ''}${systemStats.ipAddress ? ` · ${systemStats.ipAddress}` : ''}`
              : `Network · ${networkStatus}`
          }
          onNotify={showToast}
          onClose={() => setOverlay(null)}
        />
      )}

      {overlay?.type === 'player' && (
        <PlayerOverlay
          item={overlay.item}
          volume={prefs.volume}
          initialTime={
            nowPlaying.item?.id === overlay.item.id ? nowPlaying.time : 0
          }
          onMinimize={({ time, duration, playing }) => {
            setNowPlaying({
              item: overlay.item,
              playing,
              time,
              duration,
              visible: true,
            });
            setOverlay(null);
            showToast(`Playing ${overlay.item.title} in Now Playing bar`);
          }}
          onClose={() => {
            setNowPlaying((prev) =>
              prev.item?.id === overlay.item.id
                ? { ...prev, playing: false }
                : prev
            );
            setOverlay(null);
          }}
        />
      )}

      {/* Hidden background media element for minimized Now Playing playback */}
      {nowPlaying.visible &&
        nowPlaying.item?.videoUrl &&
        overlay?.type !== 'player' && (
          <video
            ref={bgVideoRef}
            key={nowPlaying.item.id}
            src={nowPlaying.item.videoUrl}
            playsInline
            autoPlay={nowPlaying.playing}
            className="hidden"
            onLoadedMetadata={(e) => {
              const v = e.currentTarget;
              v.volume = Math.max(0, Math.min(1, prefs.volume / 100));
              if (nowPlaying.time > 0 && Number.isFinite(v.duration) && nowPlaying.time < v.duration - 1) {
                v.currentTime = nowPlaying.time;
              }
              setNowPlaying((prev) => ({ ...prev, duration: v.duration }));
            }}
            onTimeUpdate={(e) => {
              const t = e.currentTarget.currentTime;
              setNowPlaying((prev) => ({ ...prev, time: t }));
            }}
            onEnded={() => {
              setNowPlaying((prev) => ({ ...prev, playing: false, time: 0 }));
            }}
          />
        )}

      {/* Floating Quick Media Controls / Now Playing Strip */}
      {nowPlaying.visible && overlay === null && (
        <NowPlayingStrip
          item={nowPlaying.item}
          playing={nowPlaying.playing}
          progress={nowPlaying.time}
          duration={nowPlaying.duration}
          accentColor={accentColor}
          isNativeFallback={!nowPlaying.item && isNativeFireTv()}
          onTogglePlay={() => {
            if (nowPlaying.item) {
              setNowPlaying((prev) => ({ ...prev, playing: !prev.playing }));
            } else if (sendNativeMediaCommand('play_pause')) {
              setNowPlaying((prev) => ({ ...prev, playing: !prev.playing }));
            } else {
              const fallback = featured[featuredIndex] ?? null;
              if (fallback) {
                setNowPlaying({ item: fallback, playing: true, time: 0, duration: 0, visible: true });
              }
            }
          }}
          onPrev={() => {
            if (nowPlaying.item) {
              const idx = featured.findIndex((f) => f.id === nowPlaying.item?.id);
              const nextItem = featured[(idx - 1 + featured.length) % featured.length];
              if (nextItem) {
                setNowPlaying({ item: nextItem, playing: true, time: 0, duration: 0, visible: true });
              }
            } else {
              sendNativeMediaCommand('prev');
            }
          }}
          onNext={() => {
            if (nowPlaying.item) {
              const idx = featured.findIndex((f) => f.id === nowPlaying.item?.id);
              const nextItem = featured[(idx + 1) % featured.length];
              if (nextItem) {
                setNowPlaying({ item: nextItem, playing: true, time: 0, duration: 0, visible: true });
              }
            } else {
              sendNativeMediaCommand('next');
            }
          }}
          onOpenFullscreen={() => {
            if (nowPlaying.item) {
              setOverlay({ type: 'player', item: nowPlaying.item });
            }
          }}
          onDismiss={() => {
            setNowPlaying((prev) => ({ ...prev, visible: false, playing: false }));
          }}
        />
      )}

      {overlay?.type === 'screensaver' && (
        <ScreensaverOverlay
          items={featured}
          clockText={clockText}
          styleMode={prefs.screensaverStyle}
          onExit={() => setOverlay(null)}
        />
      )}

      {overlay?.type === 'sleep' && (
        <div
          className="fixed inset-0 z-[95] flex cursor-pointer items-center justify-center bg-black text-white/35 text-[13px]"
          onClick={() => setOverlay(null)}
          onKeyDown={() => setOverlay(null)}
          tabIndex={0}
          role="button"
          aria-label="Wake from sleep"
        >
          Click or press Escape to wake
        </div>
      )}

      {contextMenu && (
        <ContextMenuModal menu={contextMenu} onClose={() => setContextMenu(null)} />
      )}

      {prompt?.kind === 'new-profile' && (
        <InputModal
          title="New Profile"
          placeholder="Profile name"
          confirmLabel="Add"
          onCancel={() => setPrompt(null)}
          onConfirm={(name) => {
            const clean = name.trim() || `Profile ${profiles.length + 1}`;
            const nextProfile: Profile = {
              id: `p${Date.now()}`,
              name: clean,
              color: AVATAR_COLORS[profiles.length % AVATAR_COLORS.length],
            };
            const next = [...profiles, nextProfile];
            setProfiles(next);
            saveProfiles(next);
            setPrompt(null);
            showToast(`Added profile ${clean}`);
          }}
        />
      )}

      {prompt?.kind === 'new-folder' && (
        <InputModal
          title="New Folder"
          placeholder="Folder name"
          confirmLabel="Create"
          onCancel={() => setPrompt(null)}
          onConfirm={(name) => {
            const clean = name.trim() || 'Folder';
            addAppToFolder(clean, prompt.appPkg);
            setPrompt(null);
            showToast(`Created folder ${clean}`);
          }}
        />
      )}

      {prompt?.kind === 'tmdb-key' && (
        <InputModal
          title="TMDB API Key"
          description="Optional. With your own free TMDB key, the Top Shelf shows trending movie and TV backdrops. Leave empty to use the built-in catalogue."
          placeholder="Paste your TMDB API key"
          initialValue={prefs.tmdbApiKey}
          confirmLabel="Save"
          onCancel={() => setPrompt(null)}
          onConfirm={(val) => {
            updatePrefs({ tmdbApiKey: val.trim() });
            setPrompt(null);
            showToast(
              val.trim()
                ? 'TMDB key saved — loading trending posters'
                : 'TMDB key cleared'
            );
          }}
        />
      )}

      {/* Subtle Toast */}
      {toast && (
        <div
          role="status"
          className="glass-pill-menu pointer-events-none fixed bottom-7 left-1/2 z-[100] -translate-x-1/2 rounded-full px-5 py-2.5 text-[13px] font-medium"
        >
          {toast}
        </div>
      )}
    </div>
  );
}

export default App;
