import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  getNativeSystemStats,
  hasNativeSystemStats,
  NativeSystemStats,
  optimizeNativeSystem,
} from '../utils/firetvBridge';
import { Icon } from './Icon';

interface OptimizerOverlayProps {
  accentColor: string;
  onStatsUpdated: (stats: NativeSystemStats) => void;
  onOpenSpeedTest?: () => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '0 MB';
  const gb = bytes / (1024 * 1024 * 1024);
  if (gb >= 1) return `${gb.toFixed(1)} GB`;
  const mb = bytes / (1024 * 1024);
  if (mb >= 1) return `${mb.toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function formatUptime(minutes: number): string {
  if (!minutes || minutes <= 0) return 'Just started';
  const days = Math.floor(minutes / (60 * 24));
  const hours = Math.floor((minutes % (60 * 24)) / 60);
  const mins = minutes % 60;
  if (days > 0) return `${days}d ${hours}h`;
  if (hours > 0) return `${hours}h ${mins}m`;
  return `${mins} min`;
}

function getPreviewStats(): NativeSystemStats {
  const ramTotal = 2 * 1024 * 1024 * 1024;
  const ramUsed = Math.round(ramTotal * 0.56);
  const storageTotal = 8 * 1024 * 1024 * 1024;
  const storageFree = Math.round(storageTotal * 0.42);
  return {
    ramTotalBytes: ramTotal,
    ramUsedBytes: ramUsed,
    ramAvailBytes: ramTotal - ramUsed,
    ramPercent: 56,
    lowMemory: false,
    storageTotalBytes: storageTotal,
    storageUsedBytes: storageTotal - storageFree,
    storageFreeBytes: storageFree,
    storagePercent: 58,
    cacheBytes: 18.4 * 1024 * 1024,
    apkCacheBytes: 16.2 * 1024 * 1024,
    networkType: navigator.onLine ? 'Wi-Fi' : 'Offline',
    wifiSignalPercent: navigator.onLine ? 84 : -1,
    ipAddress: navigator.onLine ? 'Preview Mode' : '',
    uptimeMinutes: 145,
  };
}

export const OptimizerOverlay: React.FC<OptimizerOverlayProps> = ({
  accentColor,
  onStatsUpdated,
  onOpenSpeedTest,
  onNotify,
  onClose,
}) => {
  const nativeMode = hasNativeSystemStats();
  const [stats, setStats] = useState<NativeSystemStats>(() =>
    nativeMode ? (getNativeSystemStats() ?? getPreviewStats()) : getPreviewStats()
  );
  const [includeApks, setIncludeApks] = useState(false);
  const [optimizing, setOptimizing] = useState(false);
  const [lastResult, setLastResult] = useState<string | null>(null);
  const primaryBtnRef = useRef<HTMLButtonElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const refreshStats = useCallback(() => {
    if (nativeMode) {
      const next = getNativeSystemStats();
      if (next) {
        setStats(next);
        onStatsUpdated(next);
      }
    } else {
      setStats((prev) => ({
        ...prev,
        networkType: navigator.onLine ? 'Wi-Fi' : 'Offline',
      }));
    }
  }, [nativeMode, onStatsUpdated]);

  useEffect(() => {
    refreshStats();
    const id = window.setTimeout(() => {
      primaryBtnRef.current?.focus();
    }, 50);
    return () => window.clearTimeout(id);
  }, [refreshStats]);

  const handleOptimize = () => {
    if (optimizing) return;
    setOptimizing(true);
    setLastResult(null);

    if (nativeMode) {
      window.setTimeout(() => {
        const res = optimizeNativeSystem(includeApks);
        setOptimizing(false);
        if (res?.ok && res.stats) {
          setStats(res.stats);
          onStatsUpdated(res.stats);
          const cacheMsg =
            (res.freedCacheBytes ?? 0) > 0
              ? `Cleared ${formatBytes(res.freedCacheBytes ?? 0)} cache`
              : 'Cache already clean';
          const ramMsg =
            (res.ramFreedBytes ?? 0) > 1024 * 1024
              ? ` · ${formatBytes(res.ramFreedBytes ?? 0)} RAM freed`
              : '';
          const summary = `${cacheMsg}${ramMsg}`;
          setLastResult(summary);
          onNotify(summary);
        } else {
          const err = res?.error || 'Could not optimize system';
          setLastResult(err);
          onNotify(err);
        }
      }, 120);
    } else {
      window.setTimeout(() => {
        const freedCache = stats.cacheBytes + (includeApks ? stats.apkCacheBytes : 0);
        const ramFreed = Math.round(stats.ramTotalBytes * 0.1);
        const nextUsed = Math.max(Math.round(stats.ramTotalBytes * 0.32), stats.ramUsedBytes - ramFreed);
        const nextPct = Math.round((nextUsed * 100) / stats.ramTotalBytes);
        const next: NativeSystemStats = {
          ...stats,
          ramUsedBytes: nextUsed,
          ramAvailBytes: stats.ramTotalBytes - nextUsed,
          ramPercent: nextPct,
          cacheBytes: 0,
          apkCacheBytes: includeApks ? 0 : stats.apkCacheBytes,
        };
        setStats(next);
        onStatsUpdated(next);
        const summary = `Preview: cleared ${formatBytes(freedCache)} cache · ${formatBytes(ramFreed)} RAM freed`;
        setLastResult(summary);
        setOptimizing(false);
        onNotify(summary);
      }, 420);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp' && e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') {
      return;
    }
    const items = Array.from(
      containerRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []
    );
    if (items.length === 0) return;
    const idx = items.indexOf(document.activeElement as HTMLButtonElement);
    e.preventDefault();
    const delta = e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1;
    items[(idx + delta + items.length) % items.length]?.focus();
  };

  const ramBarColor = stats.ramPercent >= 85 ? '#FF453A' : stats.ramPercent >= 68 ? '#FF9F0A' : accentColor;
  const storageBarColor = stats.storagePercent >= 88 ? '#FF453A' : accentColor;

  return (
    <div
      role="dialog"
      aria-label="System Optimizer"
      data-remote-scope="true"
      onKeyDown={handleKeyDown}
      className="settings-surface fixed inset-0 z-50 flex flex-col animate-overlay-in"
    >
      {/* Header */}
      <div className="relative z-10 flex items-center justify-center px-8 pt-6 pb-3">
        <button
          type="button"
          onClick={onClose}
          className="glass-pill glass-pill-interactive absolute left-8 flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-medium cursor-pointer"
        >
          <span>Back</span>
        </button>
        <h2 className="font-display text-[26px] font-bold tracking-tight">
          System Optimizer
        </h2>
        <button
          type="button"
          aria-label="Close System Optimizer"
          onClick={onClose}
          className="glass-pill glass-circle-interactive absolute right-8 flex h-9 w-9 items-center justify-center rounded-full cursor-pointer"
        >
          <Icon name="close" size={17} />
        </button>
      </div>

      {/* Main Content */}
      <div
        ref={containerRef}
        className="relative z-10 mx-auto flex w-full max-w-[920px] flex-1 flex-col justify-center overflow-y-auto px-6 pb-10 pt-4 md:px-10"
      >
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {/* RAM Card */}
          <div className="glass-dark rounded-[22px] p-5">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium opacity-75">Memory (RAM)</span>
              <span className="tabular-nums text-[12px] font-medium opacity-70">
                {stats.lowMemory ? 'Low memory' : `${formatBytes(stats.ramAvailBytes)} available`}
              </span>
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="font-display tabular-nums text-[36px] font-bold leading-none">
                {stats.ramPercent}%
              </span>
              <span className="tabular-nums text-[13px] opacity-75">
                {formatBytes(stats.ramUsedBytes)} / {formatBytes(stats.ramTotalBytes)}
              </span>
            </div>
            <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-900/12 dark:bg-white/15">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.min(100, Math.max(4, stats.ramPercent))}%`,
                  backgroundColor: ramBarColor,
                }}
              />
            </div>
          </div>

          {/* Storage Card */}
          <div className="glass-dark rounded-[22px] p-5">
            <div className="flex items-center justify-between">
              <span className="text-[13px] font-medium opacity-75">Internal Storage</span>
              <span className="tabular-nums text-[12px] font-medium opacity-70">
                {formatBytes(stats.storageFreeBytes)} free
              </span>
            </div>
            <div className="mt-2 flex items-baseline justify-between">
              <span className="font-display tabular-nums text-[36px] font-bold leading-none">
                {stats.storagePercent}%
              </span>
              <span className="tabular-nums text-[13px] opacity-75">
                {formatBytes(stats.storageUsedBytes)} / {formatBytes(stats.storageTotalBytes)}
              </span>
            </div>
            <div className="mt-4 h-2.5 w-full overflow-hidden rounded-full bg-slate-900/12 dark:bg-white/15">
              <div
                className="h-full rounded-full transition-all duration-300"
                style={{
                  width: `${Math.min(100, Math.max(4, stats.storagePercent))}%`,
                  backgroundColor: storageBarColor,
                }}
              />
            </div>
          </div>
        </div>

        {/* Cache & Network Details */}
        <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="glass-dark rounded-[20px] p-4">
            <div className="text-[12px] font-medium opacity-70">Launcher &amp; Web Cache</div>
            <div className="mt-1 tabular-nums text-[22px] font-bold">
              {formatBytes(stats.cacheBytes)}
            </div>
            <div className="mt-0.5 text-[11.5px] opacity-65">Safe to clear anytime</div>
          </div>

          <div className="glass-dark rounded-[20px] p-4">
            <div className="text-[12px] font-medium opacity-70">Network &amp; Signal</div>
            <div className="mt-1 text-[22px] font-bold">
              {stats.networkType}
              {stats.wifiSignalPercent >= 0 ? ` · ${stats.wifiSignalPercent}%` : ''}
            </div>
            <div className="mt-0.5 truncate text-[11.5px] opacity-65">
              {stats.ipAddress || 'Not connected'}
            </div>
          </div>

          <div className="glass-dark rounded-[20px] p-4">
            <div className="text-[12px] font-medium opacity-70">Device Uptime</div>
            <div className="mt-1 tabular-nums text-[22px] font-bold">
              {formatUptime(stats.uptimeMinutes)}
            </div>
            <div className="mt-0.5 text-[11.5px] opacity-65">
              {nativeMode ? 'Live Fire TV stats' : 'Preview stats (real data on Fire TV)'}
            </div>
          </div>
        </div>

        {/* Optional Cached APK Toggle */}
        <button
          type="button"
          onClick={() => setIncludeApks((v) => !v)}
          className="glass-pill glass-pill-interactive mt-4 flex w-full items-center justify-between rounded-full px-5 py-3 text-left transition-all cursor-pointer"
        >
          <span className="text-[14px] font-medium">
            Also remove cached APK installers ({formatBytes(stats.apkCacheBytes)})
          </span>
          <span className="text-[13px] font-semibold opacity-85">
            {includeApks ? 'On' : 'Off'}
          </span>
        </button>

        {/* Actions */}
        <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
          <button
            ref={primaryBtnRef}
            type="button"
            disabled={optimizing}
            onClick={handleOptimize}
            className="flex items-center gap-2 rounded-full px-8 py-3 text-[15px] font-semibold text-white shadow-xl transition-transform hover:scale-[1.04] focus-visible:scale-[1.04] focus:outline-none disabled:opacity-60 cursor-pointer"
            style={{ backgroundColor: accentColor }}
          >
            <Icon name="bolt" size={18} color="#FFFFFF" />
            <span>{optimizing ? 'Optimizing…' : 'Optimize & Clean Cache'}</span>
          </button>

          {onOpenSpeedTest && (
            <button
              type="button"
              onClick={onOpenSpeedTest}
              className="glass-pill glass-pill-interactive flex items-center gap-2 rounded-full px-6 py-3 text-[14px] font-semibold cursor-pointer"
            >
              <Icon name="speed" size={16} />
              <span>Speed Test</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => {
              refreshStats();
              onNotify('Refreshed device stats');
            }}
            className="glass-pill glass-pill-interactive rounded-full px-6 py-3 text-[14px] font-semibold cursor-pointer"
          >
            Refresh
          </button>
        </div>

        {lastResult && (
          <p className="mt-4 text-center text-[13.5px] font-medium opacity-85">
            {lastResult}
          </p>
        )}
      </div>
    </div>
  );
};
