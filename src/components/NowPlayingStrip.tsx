import React from 'react';
import { FeaturedItem } from '../types';
import { Icon } from './Icon';

interface NowPlayingStripProps {
  item: FeaturedItem | null;
  playing: boolean;
  progress: number;
  duration: number;
  accentColor: string;
  isNativeFallback: boolean;
  onTogglePlay: () => void;
  onPrev: () => void;
  onNext: () => void;
  onOpenFullscreen: () => void;
  onDismiss: () => void;
}

function formatTime(sec: number): string {
  if (!Number.isFinite(sec) || sec <= 0) return '0:00';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${s.toString().padStart(2, '0')}`;
}

/**
 * Slim floating Liquid Glass Now Playing strip at the bottom of the launcher.
 * Controls either minimized in-launcher media playback or Fire TV system media keys.
 */
export const NowPlayingStrip: React.FC<NowPlayingStripProps> = ({
  item,
  playing,
  progress,
  duration,
  accentColor,
  isNativeFallback,
  onTogglePlay,
  onPrev,
  onNext,
  onOpenFullscreen,
  onDismiss,
}) => {
  const pct = duration > 0 ? Math.min(100, Math.max(0, (progress / duration) * 100)) : 0;

  return (
    <div
      role="region"
      aria-label="Now Playing controls"
      className="glass-dark animate-panel-in fixed bottom-5 left-1/2 z-30 flex w-[min(560px,calc(100vw-32px))] -translate-x-1/2 items-center gap-3 rounded-full py-2 pl-2.5 pr-3"
    >
      {/* Thumbnail / Icon */}
      <button
        type="button"
        onClick={onOpenFullscreen}
        disabled={!item}
        aria-label={item ? `Open ${item.title} full screen` : 'Now Playing'}
        className="relative flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-white/12 cursor-pointer disabled:cursor-default focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
      >
        {item?.posterUrl ? (
          <img
            src={item.posterUrl}
            alt={item.title}
            className="h-full w-full object-cover"
          />
        ) : (
          <Icon name="music" size={18} />
        )}
      </button>

      {/* Title & Progress */}
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-[13.5px] font-semibold leading-tight">
            {item ? item.title : isNativeFallback ? 'Fire TV Media' : 'Now Playing'}
          </span>
          {item && duration > 0 && (
            <span className="shrink-0 tabular-nums text-[11px] opacity-70">
              {formatTime(progress)} / {formatTime(duration)}
            </span>
          )}
        </div>
        {item ? (
          <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-900/15 dark:bg-white/20">
            <div
              className="h-full rounded-full transition-all duration-200"
              style={{ width: `${pct}%`, backgroundColor: accentColor }}
            />
          </div>
        ) : (
          <div className="mt-0.5 truncate text-[11.5px] opacity-70">
            {isNativeFallback
              ? 'Controls Spotify, StreamFlix & background apps'
              : 'No active media'}
          </div>
        )}
      </div>

      {/* Transport Buttons */}
      <div className="flex shrink-0 items-center gap-1">
        <button
          type="button"
          aria-label="Previous"
          onClick={onPrev}
          className="glass-circle-interactive flex h-9 w-9 items-center justify-center rounded-full transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <Icon name="skip-prev" size={16} />
        </button>

        <button
          type="button"
          aria-label={playing ? 'Pause' : 'Play'}
          onClick={onTogglePlay}
          className="flex h-9 w-9 items-center justify-center rounded-full text-white shadow-md transition-transform hover:scale-105 focus-visible:scale-105 focus:outline-none cursor-pointer"
          style={{ backgroundColor: accentColor }}
        >
          <Icon name={playing ? 'pause' : 'play'} size={15} color="#FFFFFF" />
        </button>

        <button
          type="button"
          aria-label="Next"
          onClick={onNext}
          className="glass-circle-interactive flex h-9 w-9 items-center justify-center rounded-full transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <Icon name="skip-next" size={16} />
        </button>

        <button
          type="button"
          aria-label="Close Now Playing bar"
          onClick={onDismiss}
          className="glass-circle-interactive ml-0.5 flex h-8 w-8 items-center justify-center rounded-full opacity-75 hover:opacity-100 transition-all cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <Icon name="close" size={14} />
        </button>
      </div>
    </div>
  );
};
