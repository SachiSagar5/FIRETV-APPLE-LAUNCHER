import React, { useEffect, useRef, useState } from 'react';
import { FeaturedItem } from '../types';
import { Icon } from './Icon';

interface PlayerOverlayProps {
  item: FeaturedItem;
  volume: number;
  initialTime?: number;
  onMinimize?: (state: { time: number; duration: number; playing: boolean }) => void;
  onClose: () => void;
}

export const PlayerOverlay: React.FC<PlayerOverlayProps> = ({
  item,
  volume,
  initialTime = 0,
  onMinimize,
  onClose,
}) => {
  const videoRef = useRef<HTMLVideoElement>(null);
  const [playing, setPlaying] = useState(true);
  const [muted, setMuted] = useState(false);
  const [error, setError] = useState(false);
  const [loading, setLoading] = useState(Boolean(item.videoUrl));
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [hudVisible, setHudVisible] = useState(true);
  const hideTimer = useRef<number | null>(null);

  const revealHud = () => {
    setHudVisible(true);
    if (hideTimer.current !== null) window.clearTimeout(hideTimer.current);
    hideTimer.current = window.setTimeout(() => setHudVisible(false), 3800);
  };

  useEffect(() => {
    revealHud();
    return () => {
      if (hideTimer.current !== null) window.clearTimeout(hideTimer.current);
    };
  }, []);

  useEffect(() => {
    if (videoRef.current) {
      videoRef.current.volume = Math.max(0, Math.min(1, volume / 100));
    }
  }, [volume]);

  const togglePlay = () => {
    const v = videoRef.current;
    if (!v || error || !item.videoUrl) return;
    if (v.paused) {
      v.play().catch(() => setError(true));
      setPlaying(true);
    } else {
      v.pause();
      setPlaying(false);
    }
    revealHud();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const k = e.key;
      if (k === 'Escape' || k === 'Backspace' || k === 'MediaStop' || k === 'GoBack') {
        e.preventDefault();
        onClose();
      } else if (
        k === ' ' ||
        k === 'Enter' ||
        k === 'MediaPlayPause' ||
        k === 'MediaPlay' ||
        k === 'MediaPause'
      ) {
        e.preventDefault();
        togglePlay();
      } else if (k === 'ArrowLeft' || k === 'MediaRewind') {
        e.preventDefault();
        const v = videoRef.current;
        if (v && Number.isFinite(v.currentTime)) {
          v.currentTime = Math.max(0, v.currentTime - 10);
          setProgress(v.currentTime);
        }
        revealHud();
      } else if (k === 'ArrowRight' || k === 'MediaFastForward') {
        e.preventDefault();
        const v = videoRef.current;
        if (v && Number.isFinite(v.currentTime)) {
          const cap = Number.isFinite(v.duration) && v.duration > 0 ? v.duration : v.currentTime + 10;
          v.currentTime = Math.min(cap, v.currentTime + 10);
          setProgress(v.currentTime);
        }
        revealHud();
      } else if (k === 'AudioVolumeMute') {
        e.preventDefault();
        setMuted((m) => !m);
        revealHud();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  const formatTime = (sec: number) => {
    if (!Number.isFinite(sec) || sec <= 0) return '0:00';
    const m = Math.floor(sec / 60);
    const s = Math.floor(sec % 60);
    return `${m}:${s.toString().padStart(2, '0')}`;
  };

  return (
    <div
      className="fixed inset-0 z-[75] flex items-center justify-center bg-black text-white animate-overlay-in"
      onMouseMove={revealHud}
      onClick={revealHud}
    >
      {item.videoUrl && !error ? (
        <video
          ref={videoRef}
          src={item.videoUrl}
          poster={item.posterUrl}
          autoPlay
          playsInline
          muted={muted}
          onCanPlay={() => setLoading(false)}
          onPlaying={() => {
            setLoading(false);
            setPlaying(true);
          }}
          onPause={() => setPlaying(false)}
          onTimeUpdate={(e) => setProgress(e.currentTarget.currentTime)}
          onLoadedMetadata={(e) => {
            const v = e.currentTarget;
            setDuration(v.duration);
            if (initialTime > 0 && Number.isFinite(v.duration) && initialTime < v.duration - 1) {
              v.currentTime = initialTime;
              setProgress(initialTime);
            }
          }}
          onEnded={onClose}
          onError={() => {
            setLoading(false);
            setError(true);
          }}
          onClick={togglePlay}
          className="h-full w-full object-contain cursor-pointer"
        />
      ) : (
        <div className="relative h-full w-full">
          <img
            src={item.posterUrl}
            alt={item.title}
            className="h-full w-full object-cover opacity-80"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/35 to-black/60" />
          <div className="absolute inset-0 flex flex-col items-center justify-center px-6 text-center">
            <h2 className="font-display text-[34px] font-bold">{item.title}</h2>
            <p className="mt-2 max-w-md text-[14px] text-white/80">
              {item.videoUrl
                ? 'External stream could not load in this browser preview. Showing poster artwork.'
                : 'No video stream is attached to this title.'}
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-6 rounded-full bg-white px-7 py-2.5 text-[14px] font-semibold text-[#111116] cursor-pointer"
            >
              Return to Launcher
            </button>
          </div>
        </div>
      )}

      {/* Top Title Bar */}
      <div
        className={`pointer-events-none absolute inset-x-0 top-0 flex items-center justify-between bg-gradient-to-b from-black/75 to-transparent px-8 pt-6 pb-12 transition-opacity duration-300 ${
          hudVisible ? 'opacity-100' : 'opacity-0'
        }`}
      >
        <div>
          <h2 className="font-display text-[22px] font-bold drop-shadow">{item.title}</h2>
          <p className="text-[13px] text-white/75">{item.subtitle}</p>
        </div>
        <div className="pointer-events-auto flex items-center gap-2">
          {onMinimize && item.videoUrl && !error && (
            <button
              type="button"
              aria-label="Minimize to Now Playing bar"
              onClick={() =>
                onMinimize({
                  time: videoRef.current?.currentTime ?? progress,
                  duration: videoRef.current?.duration ?? duration,
                  playing,
                })
              }
              className="glass-pill glass-pill-interactive flex h-10 items-center gap-1.5 rounded-full px-4 text-[13px] font-medium text-white cursor-pointer"
            >
              <Icon name="music" size={15} />
              <span>Keep Playing</span>
            </button>
          )}
          <button
            type="button"
            aria-label="Close player"
            onClick={onClose}
            className="glass-pill glass-circle-interactive flex h-10 w-10 items-center justify-center rounded-full text-white cursor-pointer"
          >
            <Icon name="close" size={18} />
          </button>
        </div>
      </div>

      {/* Bottom Controls Pill */}
      {item.videoUrl && !error && (
        <div
          className={`absolute inset-x-0 bottom-0 flex flex-col items-center gap-3 bg-gradient-to-t from-black/80 to-transparent px-8 pb-7 pt-14 transition-opacity duration-300 ${
            hudVisible ? 'opacity-100' : 'opacity-0 pointer-events-none'
          }`}
        >
          {duration > 0 && (
            <div className="flex w-full max-w-2xl items-center gap-3 text-[12px] tabular-nums text-white/80">
              <span>{formatTime(progress)}</span>
              <input
                type="range"
                min={0}
                max={duration}
                value={progress}
                onChange={(e) => {
                  const t = Number(e.target.value);
                  setProgress(t);
                  if (videoRef.current) videoRef.current.currentTime = t;
                }}
                className="tv-slider flex-1"
              />
              <span>{formatTime(duration)}</span>
            </div>
          )}

          <div className="glass-dark flex items-center gap-4 rounded-full px-5 py-2.5">
            <button
              type="button"
              onClick={togglePlay}
              aria-label={playing ? 'Pause' : 'Play'}
              className="flex h-8 w-8 items-center justify-center rounded-full bg-white text-[#111116] cursor-pointer"
            >
              <Icon name={playing ? 'pause' : 'play'} size={15} color="#111116" />
            </button>
            <button
              type="button"
              onClick={() => setMuted((m) => !m)}
              aria-label={muted ? 'Unmute' : 'Mute'}
              className="flex h-8 w-8 items-center justify-center rounded-full text-white hover:bg-white/15 cursor-pointer"
            >
              <Icon name={muted ? 'volume-mute' : 'volume'} size={17} />
            </button>
            <span className="text-[12px] text-white/75 whitespace-nowrap">
              {loading
                ? 'Streaming…'
                : playing
                ? 'Space Pause / Play  ·  Esc Return to launcher'
                : 'Paused  ·  Space to play  ·  Esc to return'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
