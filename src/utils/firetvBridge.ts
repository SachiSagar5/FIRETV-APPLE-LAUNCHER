export interface NativeFireTvApp {
  label: string;
  packageName: string;
  category: 'Streaming' | 'Music' | 'Sports' | 'Gaming' | 'Browser' | 'Utility';
  version: string;
  iconDataUrl?: string;
}

export interface FireTvBridgeApi {
  isFireTvNative: () => boolean;
  getInstalledApps: () => string; // JSON array of NativeFireTvApp
  requestInstalledAppsAsync?: () => void;
  launchApp: (packageName: string) => boolean;
  openSystemSettings: (section: string) => boolean;
  isAccessibilityEnabled: () => boolean;
  openAccessibilitySettings: () => boolean;
  setRedirectEnabled: (enabled: boolean) => void;
  getDeviceInfo: () => string; // JSON object
}

declare global {
  interface Window {
    FireTVBridge?: FireTvBridgeApi;
    __onFireTvAppsLoaded?: (json: string) => void;
  }
}

export function isNativeFireTv(): boolean {
  try {
    return Boolean(window.FireTVBridge?.isFireTvNative?.());
  } catch {
    return false;
  }
}

function parseAppsJson(raw: string | undefined | null): NativeFireTvApp[] {
  if (!raw) return [];
  try {
    const parsed = JSON.parse(raw) as NativeFireTvApp[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function getNativeInstalledApps(): NativeFireTvApp[] {
  if (!isNativeFireTv()) return [];
  try {
    return parseAppsJson(window.FireTVBridge?.getInstalledApps());
  } catch {
    return [];
  }
}

/**
 * Loads installed Fire TV apps asynchronously off the UI thread so the launcher
 * paints its first frame immediately without blocking on icon decoding.
 * Returns a cleanup function that detaches the callback.
 */
export function subscribeNativeInstalledApps(
  onApps: (apps: NativeFireTvApp[]) => void
): () => void {
  if (!isNativeFireTv()) return () => {};

  const bridge = window.FireTVBridge;
  window.__onFireTvAppsLoaded = (json: string) => {
    const parsed = parseAppsJson(json);
    if (parsed.length > 0) {
      onApps(parsed);
    }
  };

  const timer = window.setTimeout(() => {
    try {
      if (typeof bridge?.requestInstalledAppsAsync === 'function') {
        bridge.requestInstalledAppsAsync();
      } else {
        const syncApps = parseAppsJson(bridge?.getInstalledApps());
        if (syncApps.length > 0) {
          onApps(syncApps);
        }
      }
    } catch {
      // Keep default apps visible if bridge call fails
    }
  }, 60);

  return () => {
    window.clearTimeout(timer);
    if (window.__onFireTvAppsLoaded) {
      delete window.__onFireTvAppsLoaded;
    }
  };
}

export function launchNativeApp(packageName: string): boolean {
  if (!isNativeFireTv()) return false;
  try {
    return Boolean(window.FireTVBridge?.launchApp(packageName));
  } catch {
    return false;
  }
}

export function openNativeSettings(section: string): boolean {
  if (!isNativeFireTv()) return false;
  try {
    return Boolean(window.FireTVBridge?.openSystemSettings(section));
  } catch {
    return false;
  }
}

export function setNativeRedirectEnabled(enabled: boolean): void {
  if (!isNativeFireTv()) return;
  try {
    window.FireTVBridge?.setRedirectEnabled(enabled);
  } catch {
    // ignore
  }
}

export function isNativeAccessibilityEnabled(): boolean {
  if (!isNativeFireTv()) return false;
  try {
    return Boolean(window.FireTVBridge?.isAccessibilityEnabled());
  } catch {
    return false;
  }
}

export function openNativeAccessibilitySettings(): boolean {
  if (!isNativeFireTv()) return false;
  try {
    return Boolean(window.FireTVBridge?.openAccessibilitySettings());
  } catch {
    return false;
  }
}
