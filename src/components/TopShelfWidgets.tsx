import React, { useCallback, useEffect, useState } from 'react';
import { AirDropFile, AirDropStatus, NativeSystemStats } from '../utils/firetvBridge';
import { fetchLiveWeather, loadCachedWeather, WeatherSnapshot } from '../utils/weather';
import { Icon } from './Icon';

interface TopShelfWidgetsProps {
  stats: NativeSystemStats | null;
  networkStatus: string;
  airDropStatus: Pick<AirDropStatus, 'running' | 'files'>;
  accentColor: string;
  onOpenOptimizer: () => void;
  onOpenAirDrop: () => void;
  onOpenFileManager: (path?: string) => void;
  onMoveDown: () => void;
}

function formatGb(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  const gb = bytes / (1024 * 1024 * 1024);
  return gb >= 10 ? `${gb.toFixed(0)} GB` : `${gb.toFixed(1)} GB`;
}

/**
 * Compact glanceable Liquid Glass widgets anchored cleanly to the right side of the Top Shelf.
 * Uses real live weather (Open-Meteo), real Fire TV RAM/storage/network stats, and AirDrop state.
 */
export const TopShelfWidgets: React.FC<TopShelfWidgetsProps> = ({
  stats,
  networkStatus,
  airDropStatus,
  accentColor,
  onOpenOptimizer,
  onOpenAirDrop,
  onOpenFileManager,
  onMoveDown,
}) => {
  const [weather, setWeather] = useState<WeatherSnapshot | null>(() => loadCachedWeather());
  const [refreshing, setRefreshing] = useState(false);

  const refreshWeather = useCallback(async (force: boolean) => {
    setRefreshing(true);
    try {
      const next = await fetchLiveWeather(force);
      if (next) setWeather(next);
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    refreshWeather(false);
    const id = window.setInterval(() => {
      refreshWeather(false);
    }, 30 * 60_000);
    return () => window.clearInterval(id);
  }, [refreshWeather]);

  const latestAirDropFile: AirDropFile | undefined = airDropStatus.files[0];

  const cardBase =
    'group/widget w-full rounded-[20px] border border-white/22 bg-[rgba(18,22,32,0.52)] px-4 py-3.5 text-left text-white backdrop-blur-md shadow-[0_14px_34px_rgba(0,0,0,0.34)] transition-all duration-200 hover:scale-[1.03] hover:border-white/40 focus-visible:scale-[1.03] focus-visible:border-white focus:outline-none cursor-pointer';

  const handleWidgetKeyDown = (
    e: React.KeyboardEvent<HTMLButtonElement>,
    idx: number,
    total: number
  ) => {
    if (e.key === 'ArrowLeft') {
      e.preventDefault();
      document.getElementById('hero-play-btn')?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (idx > 0) {
        document.getElementById(`shelf-widget-${idx - 1}`)?.focus();
      } else {
        document.getElementById('nav-clock-pill')?.focus();
      }
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (idx < total - 1) {
        document.getElementById(`shelf-widget-${idx + 1}`)?.focus();
      } else {
        onMoveDown();
      }
    }
  };

  const hasAirDropWidget = airDropStatus.running || Boolean(latestAirDropFile);
  const totalWidgets = hasAirDropWidget ? 3 : 2;

  return (
    <aside
      aria-label="Live Top Shelf widgets"
      className="hidden md:flex w-[264px] shrink-0 flex-col gap-2.5"
    >
      {/* 1. Live Weather */}
      <button
        id="shelf-widget-0"
        type="button"
        onClick={() => refreshWeather(true)}
        onKeyDown={(e) => handleWidgetKeyDown(e, 0, totalWidgets)}
        className={cardBase}
        aria-label="Refresh weather widget"
      >
        <div className="flex items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="truncate text-[12px] font-medium text-white/75">
              {weather ? weather.city : 'Local Weather'}
            </div>
            <div className="mt-0.5 flex items-baseline gap-2">
              <span className="font-display tabular-nums text-[28px] font-bold leading-none tracking-tight">
                {weather ? `${weather.tempC}°` : refreshing ? '…' : '—'}
              </span>
              <span className="truncate text-[12.5px] font-medium text-white/85">
                {weather
                  ? weather.condition
                  : networkStatus === 'Offline'
                    ? 'Offline'
                    : 'Tap to load'}
              </span>
            </div>
            {weather && (
              <div className="mt-1 tabular-nums text-[11px] font-medium text-white/65">
                H {weather.highC}° · L {weather.lowC}°
              </div>
            )}
          </div>
          <div
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl bg-white/12 text-white"
            style={weather ? undefined : { opacity: 0.75 }}
          >
            <Icon name={weather?.icon ?? 'cloud'} size={24} />
          </div>
        </div>
      </button>

      {/* 2. System Status & Optimizer Shortcut */}
      <button
        id="shelf-widget-1"
        type="button"
        onClick={onOpenOptimizer}
        onKeyDown={(e) => handleWidgetKeyDown(e, 1, totalWidgets)}
        className={cardBase}
        aria-label="Open System Optimizer"
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-[12px] font-medium text-white/75">
            {stats ? `${stats.networkType}${stats.ipAddress ? ` · ${stats.ipAddress}` : ''}` : `Network · ${networkStatus}`}
          </span>
          <Icon name="gauge" size={16} color="rgba(255,255,255,0.85)" />
        </div>

        <div className="mt-2 flex items-end justify-between gap-3">
          <div>
            <div className="tabular-nums text-[17px] font-bold leading-tight">
              {stats ? `${stats.ramPercent}% RAM` : 'Optimizer'}
            </div>
            <div className="mt-0.5 tabular-nums text-[11.5px] text-white/70">
              {stats
                ? `${formatGb(stats.storageFreeBytes)} free`
                : 'View RAM & cache cleaner'}
            </div>
          </div>
          <span className="text-[11.5px] font-semibold text-white/85 whitespace-nowrap group-hover/widget:underline">
            Optimize
          </span>
        </div>

        {stats && (
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/18">
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${Math.min(100, Math.max(6, stats.ramPercent))}%`,
                backgroundColor: stats.ramPercent >= 85 ? '#FF453A' : accentColor,
              }}
            />
          </div>
        )}
      </button>

      {/* 3. Active AirDrop / Recent Drop Shortcut (only shown when active or received files exist) */}
      {hasAirDropWidget && (
        <button
          id="shelf-widget-2"
          type="button"
          onClick={() =>
            latestAirDropFile ? onOpenFileManager(latestAirDropFile.path.replace(/\/[^/]+$/, '')) : onOpenAirDrop()
          }
          onKeyDown={(e) => handleWidgetKeyDown(e, 2, totalWidgets)}
          className={cardBase}
          aria-label="Open AirDrop or recent received file"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="text-[12px] font-medium text-white/75">
                {airDropStatus.running ? 'AirDrop Receiving' : 'Recent AirDrop'}
              </div>
              <div className="mt-0.5 truncate text-[13.5px] font-semibold text-white">
                {latestAirDropFile ? latestAirDropFile.name : 'Ready to receive from phone'}
              </div>
            </div>
            <div
              className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white"
              style={{ backgroundColor: airDropStatus.running ? accentColor : 'rgba(255,255,255,0.14)' }}
            >
              <Icon name="airdrop" size={18} />
            </div>
          </div>
        </button>
      )}
    </aside>
  );
};
