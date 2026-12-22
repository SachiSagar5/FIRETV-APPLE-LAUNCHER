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
  }
}

export function isNativeFireTv(): boolean {
  try {
    return Boolean(window.FireTVBridge?.isFireTvNative?.());
  } catch {
    return false;
  }
}

export function getNativeInstalledApps(): NativeFireTvApp[] {
  if (!isNativeFireTv()) return [];
  try {
    const raw = window.FireTVBridge?.getInstalledApps();
    if (!raw) return [];
    const parsed = JSON.parse(raw) as NativeFireTvApp[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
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
