import React, { useEffect, useState } from 'react';
import { FeaturedItem } from '../types';
import { SCREENSAVER_WALLPAPERS } from '../data/wallpapers';

interface ScreensaverOverlayProps {
  items: FeaturedItem[];
  clockText: string;
  styleMode: 0 | 1; // 0=4K Aerial, 1=Minimal Clock
  onExit: () => void;
}

function formatDate(d: Date): string {
  return d.toLocaleDateString(undefined, {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
  });
}

export const ScreensaverOverlay: React.FC<ScreensaverOverlayProps> = ({
  items,
  clockText,
  styleMode,
  onExit,
}) => {
  const slides = React.useMemo(() => {
    const aerials = SCREENSAVER_WALLPAPERS.map((w) => ({
      id: w.id,
      title: w.title,
      subtitle: w.location,
      url: w.url,
    }));
    const featuredExtras = items.slice(0, 3).map((item) => ({
      id: `feat-${item.id}`,
      title: item.title,
      subtitle: 'Featured Cinema · 4K',
      url: item.posterUrl,
    }));
    return styleMode === 0 ? [...aerials, ...featuredExtras] : aerials;
  }, [items, styleMode]);

  const [idx, setIdx] = useState(0);
  const [prevIdx, setPrevIdx] = useState<number | null>(null);
  const [dateText, setDateText] = useState(() => formatDate(new Date()));

  const stepSlide = (delta: number) => {
    setIdx((i) => {
      setPrevIdx(i);
      return (i + delta + slides.length) % slides.length;
    });
  };

  useEffect(() => {
    if (prevIdx === null) return;
    const t = window.setTimeout(() => setPrevIdx(null), 1500);
    return () => window.clearTimeout(t);
  }, [prevIdx]);

  useEffect(() => {
    const t = window.setInterval(() => {
      setDateText(formatDate(new Date()));
    }, 30_000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    if (slides.length < 2) return;
    const t = window.setInterval(() => {
      stepSlide(1);
    }, 12_000);
    return () => window.clearInterval(t);
  }, [slides.length]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') {
        e.preventDefault();
        e.stopPropagation();
        stepSlide(1);
        return;
      }
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        e.stopPropagation();
        stepSlide(-1);
        return;
      }
      e.preventDefault();
      e.stopPropagation();
      onExit();
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [onExit, slides.length]);

  const current = slides[idx % Math.max(slides.length, 1)];

  return (
    <div
      className="fixed inset-0 z-[90] flex cursor-pointer items-center justify-center overflow-hidden bg-black text-white animate-overlay-in"
      onClick={onExit}
      role="button"
      tabIndex={0}
      aria-label="Exit screen saver"
    >
      {/* Crossfading 4K aerial wallpaper stack (only active + previous mounted) */}
      {slides.map((slide, i) => {
        const active = i === idx;
        const isPrev = i === prevIdx;
        if (!active && !isPrev) return null;
        return (
          <div
            key={slide.id}
            className="pointer-events-none absolute inset-0 overflow-hidden transition-opacity duration-[1300ms] ease-[cubic-bezier(0.22,1,0.36,1)]"
            style={{ opacity: active ? (styleMode === 0 ? 1 : 0.42) : 0 }}
          >
            <img
              src={slide.url}
              alt={slide.title}
              decoding="async"
              className={`h-full w-full object-cover ${
                active && styleMode === 0 ? 'animate-ken-burns' : ''
              }`}
            />
          </div>
        );
      })}

      {/* Soft cinematic edge vignette so clock & caption stay effortless to read */}
      <div
        className="pointer-events-none absolute inset-0"
        style={{
          background:
            'radial-gradient(ellipse at center, rgba(0,0,0,0.12) 0%, rgba(0,0,0,0.44) 100%)',
        }}
      />
      <div
        className="pointer-events-none absolute inset-x-0 bottom-0 h-44"
        style={{
          background: 'linear-gradient(to top, rgba(0,0,0,0.68) 0%, rgba(0,0,0,0) 100%)',
        }}
      />

      {/* Centered floating SF-style clock & date */}
      <div className="relative z-10 flex flex-col items-center text-center px-6">
        <div className="text-[16px] md:text-[18px] font-medium tracking-[0.02em] text-white/85 drop-shadow-[0_2px_12px_rgba(0,0,0,0.7)]">
          {dateText}
        </div>
        <div className="mt-1 font-display tabular-nums text-[72px] md:text-[108px] font-light leading-none tracking-[-0.03em] text-white drop-shadow-[0_8px_36px_rgba(0,0,0,0.72)]">
          {clockText}
        </div>
      </div>

      {/* Apple TV Aerial bottom bar: location metadata left, dots & wake hint right */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 z-10 flex items-end justify-between gap-6 px-8 md:px-14 pb-8">
        {current && (
          <div key={current.id} className="animate-hero-next text-left">
            <div className="font-display text-[17px] md:text-[20px] font-semibold tracking-tight text-white drop-shadow-[0_2px_12px_rgba(0,0,0,0.85)]">
              {current.title}
            </div>
            <div className="mt-0.5 text-[12.5px] font-medium text-white/75 drop-shadow-[0_2px_10px_rgba(0,0,0,0.85)]">
              {current.subtitle}
            </div>
          </div>
        )}

        <div className="pointer-events-auto flex flex-col items-end gap-2.5">
          <div className="flex items-center gap-1.5" role="tablist" aria-label="Screensaver wallpapers">
            {slides.map((s, i) => (
              <button
                key={s.id}
                type="button"
                role="tab"
                aria-selected={i === idx}
                aria-label={`View ${s.title}`}
                onClick={(e) => {
                  e.stopPropagation();
                  setIdx(i);
                }}
                className={`h-1.5 rounded-full transition-all duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                  i === idx ? 'w-6 bg-white' : 'w-1.5 bg-white/40 hover:bg-white/75'
                }`}
              />
            ))}
          </div>
          <div className="text-[11.5px] font-medium text-white/55 drop-shadow-[0_1px_8px_rgba(0,0,0,0.9)]">
            Left/Right to switch · Click or press any key to wake
          </div>
        </div>
      </div>
    </div>
  );
};
