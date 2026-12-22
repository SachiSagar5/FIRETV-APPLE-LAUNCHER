export interface NativeFireTvApp {
  label: string;
  packageName: string;
  category: 'Streaming' | 'Music' | 'Sports' | 'Gaming' | 'Browser' | 'Utility';
  version: string;
  iconDataUrl?: string;
}

export interface NativeTvInput {
  id: string;
  label: string;
  type: number;
}

export interface NativeStorageRoot {
  name: string;
  path: string;
  totalBytes: number;
  freeBytes: number;
  isPrimary: boolean;
}

export interface NativeStorageEntry {
  name: string;
  path: string;
  isDirectory: boolean;
  sizeBytes: number;
  updatedAt: number;
  mime: string;
  childCount: number;
  canWrite: boolean;
}

export interface NativeFsResult {
  ok: boolean;
  path?: string;
  error?: string;
}

export interface NativeDirResult {
  ok: boolean;
  path?: string;
  entries?: NativeStorageEntry[];
  error?: string;
}

export interface NativeTextResult {
  ok: boolean;
  path?: string;
  content?: string;
  error?: string;
}

export interface AirDropFile {
  name: string;
  path: string;
  sizeBytes: number;
  mime: string;
  receivedAt: number;
  senderIp?: string;
}

export interface AirDropStatus {
  type: 'status';
  running: boolean;
  ip: string;
  port: number;
  baseUrl: string;
  url: string;
  pin: string;
  requirePin: boolean;
  saveDir: string;
  deviceName: string;
  files: AirDropFile[];
}

export type AirDropEvent =
  | AirDropStatus
  | { type: 'progress'; name: string; receivedBytes: number; totalBytes: number; senderIp: string }
  | ({ type: 'received' } & AirDropFile)
  | { type: 'error'; message: string };

export interface ApkInstallState {
  installed: boolean;
  downloaded: boolean;
  sizeBytes: number;
  canRequestInstalls: boolean;
  downloading: boolean;
  progressPercent: number;
}

export type ApkInstallEvent =
  | { type: 'started'; packageName: string }
  | {
      type: 'progress';
      packageName: string;
      downloadedBytes: number;
      totalBytes: number;
      percent: number;
    }
  | { type: 'downloaded'; packageName: string; sizeBytes: number }
  | { type: 'installing'; packageName: string }
  | { type: 'launched'; packageName: string }
  | { type: 'permission_needed'; packageName: string }
  | { type: 'cancelled'; packageName: string }
  | { type: 'resume'; packageName: string; installed: boolean }
  | { type: 'error'; packageName: string; message: string };

export interface NativeSystemStats {
  ramTotalBytes: number;
  ramUsedBytes: number;
  ramAvailBytes: number;
  ramPercent: number;
  lowMemory: boolean;
  storageTotalBytes: number;
  storageUsedBytes: number;
  storageFreeBytes: number;
  storagePercent: number;
  cacheBytes: number;
  apkCacheBytes: number;
  networkType: string;
  wifiSignalPercent: number;
  ipAddress: string;
  uptimeMinutes: number;
}

export interface NativeOptimizeResult {
  ok: boolean;
  freedCacheBytes?: number;
  ramBeforeAvailBytes?: number;
  ramAfterAvailBytes?: number;
  ramFreedBytes?: number;
  stats?: NativeSystemStats;
  error?: string;
}

export type SpeedTestEvent =
  | { type: 'phase'; phase: 'ping' | 'download'; pingMs?: number; jitterMs?: number }
  | { type: 'ping'; pingMs: number; minMs: number }
  | { type: 'progress'; mbps: number; peakMbps: number; progress: number; bytes: number }
  | {
      type: 'done';
      downloadMbps: number;
      peakMbps: number;
      pingMs: number;
      jitterMs: number;
      bytes: number;
    }
  | { type: 'cancelled' }
  | { type: 'error'; message: string };

export interface FireTvBridgeApi {
  isFireTvNative: () => boolean;
  getInstalledApps: () => string; // JSON array of NativeFireTvApp
  requestInstalledAppsAsync?: () => void;
  launchApp: (packageName: string) => boolean;
  switchToFireTvLauncher?: () => boolean;
  getTvInputs?: () => string;
  switchTvInput?: (portId: string, label: string) => boolean;
  openSystemSettings: (section: string) => boolean;
  isAccessibilityEnabled: () => boolean;
  openAccessibilitySettings: () => boolean;
  setRedirectEnabled: (enabled: boolean) => void;
  getDeviceInfo: () => string; // JSON object
  // Native TV storage / File Manager
  hasStoragePermission?: () => boolean;
  requestStoragePermission?: () => boolean;
  getStorageRoots?: () => string;
  listStorageDir?: (dirPath: string) => string;
  createStorageFolder?: (parentPath: string, name: string) => string;
  createTextFile?: (parentPath: string, name: string, content: string) => string;
  readTextFile?: (filePath: string) => string;
  writeTextFile?: (filePath: string, content: string) => string;
  renameStorageEntry?: (path: string, newName: string) => string;
  deleteStorageEntry?: (path: string) => string;
  copyOrMoveStorageEntry?: (srcPath: string, destDirPath: string, move: boolean) => string;
  getStoragePreviewUrl?: (filePath: string) => string;
  openStorageFile?: (filePath: string) => boolean;
  // Native Wi-Fi AirDrop
  getAirDropStatus?: () => string;
  startAirDropServer?: (requirePin: boolean) => string;
  stopAirDropServer?: () => boolean;
  setAirDropPinRequired?: (requirePin: boolean) => string;
  regenerateAirDropPin?: () => string;
  // Native in-launcher APK download & install
  isAppInstalled?: (packageName: string) => boolean;
  getApkInstallState?: (packageName: string, apkFileName: string, expectedSha256: string) => string;
  downloadAndInstallApk?: (
    packageName: string,
    url: string,
    apkFileName: string,
    expectedSha256: string
  ) => boolean;
  cancelApkDownload?: (packageName: string) => boolean;
  installDownloadedApk?: (packageName: string, apkFileName: string) => boolean;
  openUnknownSourcesSettings?: () => boolean;
  // Native System Optimizer
  getSystemStats?: () => string;
  optimizeSystem?: (includeDownloadedApks: boolean) => string;
  // Native Network Speed Test & Media Controls
  startSpeedTest?: () => boolean;
  cancelSpeedTest?: () => boolean;
  sendMediaCommand?: (command: 'play_pause' | 'play' | 'pause' | 'next' | 'prev' | 'stop') => boolean;
  openExternalUrl?: (url: string) => boolean;
}

declare global {
  interface Window {
    FireTVBridge?: FireTvBridgeApi;
    __onFireTvAppsLoaded?: (json: string) => void;
    __onFireTvStoragePermissionChanged?: () => void;
    __onFireTvAirDropEvent?: (json: string) => void;
    __onFireTvApkEvent?: (json: string) => void;
    __onFireTvSpeedTestEvent?: (json: string) => void;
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

export function switchToNativeFireTvLauncher(): boolean {
  if (!isNativeFireTv()) return false;
  try {
    return Boolean(window.FireTVBridge?.switchToFireTvLauncher?.());
  } catch {
    return false;
  }
}

export function getNativeTvInputs(): NativeTvInput[] {
  if (!isNativeFireTv()) return [];
  try {
    const raw = window.FireTVBridge?.getTvInputs?.();
    if (!raw) return [];
    const parsed = JSON.parse(raw) as NativeTvInput[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function switchNativeTvInput(portId: string, label: string): boolean {
  if (!isNativeFireTv()) return false;
  try {
    return Boolean(window.FireTVBridge?.switchTvInput?.(portId, label));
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

// ── Native TV File Manager helpers ──

export function hasNativeFileManager(): boolean {
  return isNativeFireTv() && typeof window.FireTVBridge?.listStorageDir === 'function';
}

export function hasNativeStoragePermission(): boolean {
  if (!isNativeFireTv()) return false;
  try {
    return Boolean(window.FireTVBridge?.hasStoragePermission?.());
  } catch {
    return false;
  }
}

export function requestNativeStoragePermission(): boolean {
  if (!isNativeFireTv()) return false;
  try {
    return Boolean(window.FireTVBridge?.requestStoragePermission?.());
  } catch {
    return false;
  }
}

export function subscribeStoragePermissionChange(cb: () => void): () => void {
  if (!isNativeFireTv()) return () => {};
  window.__onFireTvStoragePermissionChanged = cb;
  return () => {
    if (window.__onFireTvStoragePermissionChanged === cb) {
      delete window.__onFireTvStoragePermissionChanged;
    }
  };
}

export function getNativeStorageRoots(): NativeStorageRoot[] {
  if (!hasNativeFileManager()) return [];
  try {
    const raw = window.FireTVBridge?.getStorageRoots?.();
    if (!raw) return [];
    const parsed = JSON.parse(raw) as NativeStorageRoot[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function listNativeStorageDir(dirPath: string): NativeDirResult {
  if (!hasNativeFileManager()) return { ok: false, error: 'Native storage unavailable' };
  try {
    const raw = window.FireTVBridge?.listStorageDir?.(dirPath);
    if (!raw) return { ok: false, error: 'Empty response from storage bridge' };
    return JSON.parse(raw) as NativeDirResult;
  } catch {
    return { ok: false, error: 'Failed to parse directory listing' };
  }
}

export function createNativeStorageFolder(parentPath: string, name: string): NativeFsResult {
  try {
    const raw = window.FireTVBridge?.createStorageFolder?.(parentPath, name);
    return raw ? (JSON.parse(raw) as NativeFsResult) : { ok: false, error: 'Unavailable' };
  } catch {
    return { ok: false, error: 'Failed to create folder' };
  }
}

export function createNativeTextFile(
  parentPath: string,
  name: string,
  content: string
): NativeFsResult {
  try {
    const raw = window.FireTVBridge?.createTextFile?.(parentPath, name, content);
    return raw ? (JSON.parse(raw) as NativeFsResult) : { ok: false, error: 'Unavailable' };
  } catch {
    return { ok: false, error: 'Failed to create file' };
  }
}

export function readNativeTextFile(filePath: string): NativeTextResult {
  try {
    const raw = window.FireTVBridge?.readTextFile?.(filePath);
    return raw ? (JSON.parse(raw) as NativeTextResult) : { ok: false, error: 'Unavailable' };
  } catch {
    return { ok: false, error: 'Failed to read file' };
  }
}

export function writeNativeTextFile(filePath: string, content: string): NativeFsResult {
  try {
    const raw = window.FireTVBridge?.writeTextFile?.(filePath, content);
    return raw ? (JSON.parse(raw) as NativeFsResult) : { ok: false, error: 'Unavailable' };
  } catch {
    return { ok: false, error: 'Failed to save file' };
  }
}

export function renameNativeStorageEntry(path: string, newName: string): NativeFsResult {
  try {
    const raw = window.FireTVBridge?.renameStorageEntry?.(path, newName);
    return raw ? (JSON.parse(raw) as NativeFsResult) : { ok: false, error: 'Unavailable' };
  } catch {
    return { ok: false, error: 'Failed to rename item' };
  }
}

export function deleteNativeStorageEntry(path: string): NativeFsResult {
  try {
    const raw = window.FireTVBridge?.deleteStorageEntry?.(path);
    return raw ? (JSON.parse(raw) as NativeFsResult) : { ok: false, error: 'Unavailable' };
  } catch {
    return { ok: false, error: 'Failed to delete item' };
  }
}

export function copyOrMoveNativeStorageEntry(
  srcPath: string,
  destDirPath: string,
  move: boolean
): NativeFsResult {
  try {
    const raw = window.FireTVBridge?.copyOrMoveStorageEntry?.(srcPath, destDirPath, move);
    return raw ? (JSON.parse(raw) as NativeFsResult) : { ok: false, error: 'Unavailable' };
  } catch {
    return { ok: false, error: move ? 'Failed to move item' : 'Failed to copy item' };
  }
}

export function getNativeStoragePreviewUrl(filePath: string): string {
  try {
    return window.FireTVBridge?.getStoragePreviewUrl?.(filePath) ?? '';
  } catch {
    return '';
  }
}

export function openNativeStorageFile(filePath: string): boolean {
  try {
    return Boolean(window.FireTVBridge?.openStorageFile?.(filePath));
  } catch {
    return false;
  }
}

// ── Native Wi-Fi AirDrop helpers ──

export function hasNativeAirDrop(): boolean {
  return isNativeFireTv() && typeof window.FireTVBridge?.startAirDropServer === 'function';
}

function parseAirDropStatus(raw: string | undefined | null): AirDropStatus | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as AirDropStatus;
    return parsed && typeof parsed.running === 'boolean' ? parsed : null;
  } catch {
    return null;
  }
}

export function getNativeAirDropStatus(): AirDropStatus | null {
  if (!hasNativeAirDrop()) return null;
  try {
    return parseAirDropStatus(window.FireTVBridge?.getAirDropStatus?.());
  } catch {
    return null;
  }
}

export function startNativeAirDrop(requirePin: boolean): AirDropStatus | null {
  if (!hasNativeAirDrop()) return null;
  try {
    return parseAirDropStatus(window.FireTVBridge?.startAirDropServer?.(requirePin));
  } catch {
    return null;
  }
}

export function stopNativeAirDrop(): boolean {
  if (!hasNativeAirDrop()) return false;
  try {
    return Boolean(window.FireTVBridge?.stopAirDropServer?.());
  } catch {
    return false;
  }
}

export function setNativeAirDropPinRequired(requirePin: boolean): AirDropStatus | null {
  if (!hasNativeAirDrop()) return null;
  try {
    return parseAirDropStatus(window.FireTVBridge?.setAirDropPinRequired?.(requirePin));
  } catch {
    return null;
  }
}

export function regenerateNativeAirDropPin(): AirDropStatus | null {
  if (!hasNativeAirDrop()) return null;
  try {
    return parseAirDropStatus(window.FireTVBridge?.regenerateAirDropPin?.());
  } catch {
    return null;
  }
}

export function subscribeAirDropEvents(cb: (event: AirDropEvent) => void): () => void {
  if (!hasNativeAirDrop()) return () => {};
  const handler = (json: string) => {
    try {
      const parsed = JSON.parse(json) as AirDropEvent;
      if (parsed && parsed.type) cb(parsed);
    } catch {
      // ignore malformed event
    }
  };
  window.__onFireTvAirDropEvent = handler;
  return () => {
    if (window.__onFireTvAirDropEvent === handler) {
      delete window.__onFireTvAirDropEvent;
    }
  };
}

export function openNativeUrl(url: string): boolean {
  if (!isNativeFireTv()) return false;
  try {
    return Boolean(window.FireTVBridge?.openExternalUrl?.(url));
  } catch {
    return false;
  }
}

// ── Native in-launcher APK download & install helpers ──

export function hasNativeApkInstaller(): boolean {
  return isNativeFireTv() && typeof window.FireTVBridge?.downloadAndInstallApk === 'function';
}

export function isNativeAppInstalled(packageName: string): boolean {
  if (!isNativeFireTv()) return false;
  try {
    return Boolean(window.FireTVBridge?.isAppInstalled?.(packageName));
  } catch {
    return false;
  }
}

export function getNativeApkInstallState(
  packageName: string,
  apkFileName: string,
  expectedSha256: string
): ApkInstallState | null {
  if (!hasNativeApkInstaller()) return null;
  try {
    const raw = window.FireTVBridge?.getApkInstallState?.(
      packageName,
      apkFileName,
      expectedSha256
    );
    if (!raw) return null;
    return JSON.parse(raw) as ApkInstallState;
  } catch {
    return null;
  }
}

export function downloadAndInstallNativeApk(
  packageName: string,
  url: string,
  apkFileName: string,
  expectedSha256: string
): boolean {
  if (!hasNativeApkInstaller()) return false;
  try {
    return Boolean(
      window.FireTVBridge?.downloadAndInstallApk?.(
        packageName,
        url,
        apkFileName,
        expectedSha256
      )
    );
  } catch {
    return false;
  }
}

export function cancelNativeApkDownload(packageName: string): boolean {
  if (!hasNativeApkInstaller()) return false;
  try {
    return Boolean(window.FireTVBridge?.cancelApkDownload?.(packageName));
  } catch {
    return false;
  }
}

export function installDownloadedNativeApk(
  packageName: string,
  apkFileName: string
): boolean {
  if (!hasNativeApkInstaller()) return false;
  try {
    return Boolean(window.FireTVBridge?.installDownloadedApk?.(packageName, apkFileName));
  } catch {
    return false;
  }
}

export function openNativeUnknownSourcesSettings(): boolean {
  if (!isNativeFireTv()) return false;
  try {
    return Boolean(window.FireTVBridge?.openUnknownSourcesSettings?.());
  } catch {
    return false;
  }
}

export function subscribeApkInstallEvents(
  cb: (event: ApkInstallEvent) => void
): () => void {
  if (!hasNativeApkInstaller()) return () => {};
  const handler = (json: string) => {
    try {
      const parsed = JSON.parse(json) as ApkInstallEvent;
      if (parsed && parsed.type) cb(parsed);
    } catch {
      // ignore malformed event
    }
  };
  window.__onFireTvApkEvent = handler;
  return () => {
    if (window.__onFireTvApkEvent === handler) {
      delete window.__onFireTvApkEvent;
    }
  };
}

// ── Native System Optimizer / RAM & Cache Cleaner helpers ──

export function hasNativeSystemStats(): boolean {
  return isNativeFireTv() && typeof window.FireTVBridge?.getSystemStats === 'function';
}

export function getNativeSystemStats(): NativeSystemStats | null {
  if (!hasNativeSystemStats()) return null;
  try {
    const raw = window.FireTVBridge?.getSystemStats?.();
    if (!raw || raw === '{}') return null;
    const parsed = JSON.parse(raw) as NativeSystemStats;
    return parsed && typeof parsed.ramPercent === 'number' ? parsed : null;
  } catch {
    return null;
  }
}

export function optimizeNativeSystem(
  includeDownloadedApks: boolean
): NativeOptimizeResult | null {
  if (!hasNativeSystemStats()) return null;
  try {
    const raw = window.FireTVBridge?.optimizeSystem?.(includeDownloadedApks);
    if (!raw) return null;
    return JSON.parse(raw) as NativeOptimizeResult;
  } catch {
    return { ok: false, error: 'Failed to optimize system' };
  }
}

// ── Native Network Speed Test & Media Transport helpers ──

export function hasNativeSpeedTest(): boolean {
  return isNativeFireTv() && typeof window.FireTVBridge?.startSpeedTest === 'function';
}

export function startNativeSpeedTest(): boolean {
  if (!hasNativeSpeedTest()) return false;
  try {
    return Boolean(window.FireTVBridge?.startSpeedTest?.());
  } catch {
    return false;
  }
}

export function cancelNativeSpeedTest(): boolean {
  if (!hasNativeSpeedTest()) return false;
  try {
    return Boolean(window.FireTVBridge?.cancelSpeedTest?.());
  } catch {
    return false;
  }
}

export function subscribeSpeedTestEvents(cb: (event: SpeedTestEvent) => void): () => void {
  if (!hasNativeSpeedTest()) return () => {};
  const handler = (json: string) => {
    try {
      const parsed = JSON.parse(json) as SpeedTestEvent;
      if (parsed && parsed.type) cb(parsed);
    } catch {
      // ignore malformed event
    }
  };
  window.__onFireTvSpeedTestEvent = handler;
  return () => {
    if (window.__onFireTvSpeedTestEvent === handler) {
      delete window.__onFireTvSpeedTestEvent;
    }
  };
}

export function sendNativeMediaCommand(
  command: 'play_pause' | 'play' | 'pause' | 'next' | 'prev' | 'stop'
): boolean {
  if (!isNativeFireTv()) return false;
  try {
    return Boolean(window.FireTVBridge?.sendMediaCommand?.(command));
  } catch {
    return false;
  }
}
