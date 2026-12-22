import React, { useRef, useState } from 'react';
import { IconName, TvApp } from '../types';
import { gradientCss } from '../data/palettes';
import { AppArtwork } from './AppArtwork';

interface AppTileProps {
  app?: TvApp;
  special?: {
    label: string;
    icon: IconName;
    colors: [string, string, string];
    count?: number;
  };
  inDock?: boolean;
  showLabels: boolean;
  onFocus?: (label: string, viaKeyboard?: boolean, el?: HTMLButtonElement) => void;
  onClick: () => void;
  onContextMenu?: () => void;
  tileId?: string;
  onKeyDown?: (e: React.KeyboardEvent<HTMLButtonElement>) => void;
  enterDelayMs?: number;
}

export const AppTile: React.FC<AppTileProps> = ({
  app,
  special,
  inDock = false,
  showLabels,
  onFocus,
  onClick,
  onContextMenu,
  tileId,
  onKeyDown,
  enterDelayMs,
}) => {
  const [focused, setFocused] = useState(false);
  const [tilt, setTilt] = useState({ rx: 0, ry: 0, gx: 50, gy: 35 });
  const [sheenKey, setSheenKey] = useState(0);
  const longPressTimer = useRef<number | null>(null);
  const label = app ? app.label : special?.label ?? '';
  const colors: [string, string, string] = app
    ? app.colors
    : special?.colors ?? ['#3A3A42', '#282830', '#1C1C22'];

  const handlePointerDown = () => {
    if (!onContextMenu) return;
    longPressTimer.current = window.setTimeout(() => {
      longPressTimer.current = null;
      onContextMenu();
    }, 520);
  };

  const cancelLongPress = () => {
    if (longPressTimer.current !== null) {
      window.clearTimeout(longPressTimer.current);
      longPressTimer.current = null;
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (!focused) return;
    const rect = e.currentTarget.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return;
    const px = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const py = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    setTilt({
      rx: (0.5 - py) * 10,
      ry: (px - 0.5) * 12,
      gx: px * 100,
      gy: py * 100,
    });
  };

  const resetFocusState = () => {
    setFocused(false);
    setTilt({ rx: 0, ry: 0, gx: 50, gy: 35 });
  };

  const handleMouseEnter = () => {
    setFocused(true);
    setSheenKey((k) => k + 1);
    onFocus?.(label, false);
  };

  const handleFocus = (e: React.FocusEvent<HTMLButtonElement>) => {
    setFocused(true);
    setSheenKey((k) => k + 1);
    const viaKeyboard = e.currentTarget.matches(':focus-visible');
    onFocus?.(label, viaKeyboard, e.currentTarget);
  };

  return (
    <div
      className={`flex w-full flex-col ${focused ? 'relative z-20' : 'relative z-0'} ${
        typeof enterDelayMs === 'number' ? 'animate-apple-card-in' : ''
      }`}
      style={{
        perspective: '900px',
        animationDelay: typeof enterDelayMs === 'number' ? `${enterDelayMs}ms` : undefined,
      }}
    >
      <button
        type="button"
        id={tileId}
        aria-label={label}
        onClick={onClick}
        onContextMenu={(e) => {
          if (onContextMenu) {
            e.preventDefault();
            onContextMenu();
          }
        }}
        onPointerDown={handlePointerDown}
        onPointerUp={cancelLongPress}
        onPointerMove={handlePointerMove}
        onPointerLeave={() => {
          cancelLongPress();
          resetFocusState();
        }}
        onMouseEnter={handleMouseEnter}
        onMouseLeave={resetFocusState}
        onFocus={handleFocus}
        onBlur={resetFocusState}
        onKeyDown={(e) => {
          if ((e.key === 'm' || e.key === 'M' || e.key === 'ContextMenu') && onContextMenu) {
            e.preventDefault();
            onContextMenu();
            return;
          }
          onKeyDown?.(e);
        }}
        className={`group relative block w-full aspect-video scroll-mt-24 scroll-mb-12 rounded-[14px] overflow-hidden p-0 border-0 appearance-none transition-[transform,box-shadow,filter] duration-[320ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform focus:outline-none cursor-pointer ${
          focused
            ? 'shadow-[0_28px_52px_rgba(0,0,0,0.68),0_8px_18px_rgba(0,0,0,0.38)]'
            : 'shadow-[0_10px_24px_rgba(0,0,0,0.38)]'
        }`}
        style={{
          background: gradientCss(colors, 145),
          transform: focused
            ? `translate3d(0, -4px, 0) rotateX(${tilt.rx.toFixed(2)}deg) rotateY(${tilt.ry.toFixed(2)}deg) scale(1.085)`
            : 'translate3d(0, 0, 0) rotateX(0deg) rotateY(0deg) scale(1)',
        }}
      >
        {/* Subtle top-left glass specular sheen matching tvOS parallax surface */}
        <span
          className={`pointer-events-none absolute inset-0 transition-opacity duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            focused ? 'opacity-90' : 'opacity-45'
          }`}
          style={{
            background: focused
              ? `radial-gradient(circle at ${tilt.gx}% ${tilt.gy}%, rgba(255,255,255,0.28) 0%, rgba(255,255,255,0.06) 38%, rgba(0,0,0,0.22) 100%)`
              : 'linear-gradient(155deg, rgba(255,255,255,0.20) 0%, rgba(255,255,255,0.02) 45%, rgba(0,0,0,0.22) 100%)',
          }}
        />

        {/* One-shot diagonal glass sheen sweep when focus lands on card */}
        {focused && (
          <span
            key={sheenKey}
            aria-hidden="true"
            className="animate-sheen-sweep pointer-events-none absolute inset-y-0 -left-1/2 z-15 w-1/2"
            style={{
              background:
                'linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.36) 50%, rgba(255,255,255,0) 100%)',
            }}
          />
        )}

        {/* Subtle inner hairline rim */}
        <span className="pointer-events-none absolute inset-0 rounded-[14px] shadow-[inset_0_1px_0_rgba(255,255,255,0.30)]" />

        {/* Dead-centered artwork wrapper with subtle parallax depth shift on focus */}
        <span
          className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center transition-transform duration-[320ms] ease-[cubic-bezier(0.22,1,0.36,1)] will-change-transform"
          style={{
            transform: focused
              ? `translate3d(${(tilt.ry * 0.45).toFixed(2)}px, ${(-tilt.rx * 0.45).toFixed(2)}px, 0) scale(1.04)`
              : 'translate3d(0, 0, 0) scale(1)',
          }}
        >
          <AppArtwork app={app} special={special} />
        </span>

        {/* Crisp white focus ring matching APL-Launcher */}
        <span
          className={`pointer-events-none absolute inset-0 z-20 rounded-[14px] border-[2.5px] border-white transition-opacity duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
            focused ? 'opacity-100' : 'opacity-0'
          }`}
        />
      </button>

      {/* Focused label beneath grid tiles */}
      {!inDock && (
        <div
          className={`mt-2 h-5 text-center text-[13px] font-medium tracking-[-0.005em] text-white truncate transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] drop-shadow-[0_2px_8px_rgba(0,0,0,0.85)] ${
            focused && showLabels ? 'translate-y-0 opacity-100' : 'translate-y-1 opacity-0'
          }`}
        >
          {label}
        </div>
      )}
    </div>
  );
};
