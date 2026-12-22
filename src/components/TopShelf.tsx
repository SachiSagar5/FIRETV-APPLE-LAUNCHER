import React from 'react';
import { FeaturedItem } from '../types';
import { Icon } from './Icon';

interface TopShelfProps {
  items: FeaturedItem[];
  activeIndex: number;
  slideDirection: 'next' | 'prev';
  accentColor: string;
  animations: boolean;
  onSelectIndex: (index: number) => void;
  onPlay: () => void;
  onMoveDown: () => void;
  rightSlot?: React.ReactNode;
}

/**
 * Full-screen Top Shelf metadata block aligned pixel-for-pixel with dock/grid content edge.
 */
export const TopShelfContent: React.FC<TopShelfProps> = ({
  items,
  activeIndex,
  slideDirection,
  accentColor,
  animations,
  onSelectIndex,
  onPlay,
  onMoveDown,
  rightSlot,
}) => {
  const item = items[activeIndex];
  const [playFocused, setPlayFocused] = React.useState(false);

  if (!item) return null;

  const animClass = animations
    ? slideDirection === 'prev'
      ? 'animate-hero-prev'
      : 'animate-hero-next'
    : '';

  return (
    <div className="launcher-edge-content group/shelf relative mt-auto pt-24 pb-4">
      <div className="flex items-end justify-between gap-8">
      <div className="max-w-2xl min-w-0">
        <div key={item.id} className={animClass}>
          <h1 className="font-display text-[36px] md:text-[54px] font-bold leading-[1.04] tracking-[-0.028em] text-white drop-shadow-[0_4px_22px_rgba(0,0,0,0.7)] [text-wrap:balance]">
            {item.title}
          </h1>
          <p className="mt-2.5 text-[14px] md:text-[15px] font-medium text-white/90 drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)]">
            {item.subtitle}
          </p>
          <p className="mt-1.5 max-w-xl text-[13.5px] md:text-[14.5px] leading-relaxed text-white/75 line-clamp-2 drop-shadow-[0_2px_10px_rgba(0,0,0,0.75)]">
            {item.description}
          </p>
        </div>

        <div className="mt-5 flex items-center gap-4">
          <button
            type="button"
            id="hero-play-btn"
            aria-label={`Play ${item.title} full screen`}
            onClick={onPlay}
            onMouseEnter={() => setPlayFocused(true)}
            onMouseLeave={() => setPlayFocused(false)}
            onFocus={() => setPlayFocused(true)}
            onBlur={() => setPlayFocused(false)}
            onKeyDown={(e) => {
              if (e.key === 'ArrowLeft') {
                e.preventDefault();
                onSelectIndex((activeIndex - 1 + items.length) % items.length);
              } else if (e.key === 'ArrowRight') {
                e.preventDefault();
                const firstWidget = document.getElementById('shelf-widget-0');
                if (rightSlot && firstWidget && firstWidget.offsetParent !== null) {
                  firstWidget.focus();
                } else {
                  onSelectIndex((activeIndex + 1) % items.length);
                }
              } else if (e.key === 'ArrowDown') {
                e.preventDefault();
                onMoveDown();
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                document.getElementById('nav-search')?.focus();
              }
            }}
            className="flex items-center gap-2.5 rounded-full px-7 py-2.5 text-[14.5px] font-semibold transition-all duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] focus:outline-none cursor-pointer shadow-[0_12px_30px_rgba(0,0,0,0.4)] whitespace-nowrap shrink-0"
            style={{
              backgroundColor: playFocused ? accentColor : '#FFFFFF',
              color: playFocused ? '#FFFFFF' : '#111116',
              transform: playFocused ? 'scale(1.06)' : 'scale(1)',
            }}
          >
            <Icon name="play" size={16} color={playFocused ? '#FFFFFF' : '#111116'} />
            <span>Play</span>
          </button>

          {items.length > 1 && (
            <div className="flex items-center gap-2.5">
              <div className="flex items-center gap-1.5" role="tablist" aria-label="Featured titles">
                {items.map((f, i) => {
                  const active = i === activeIndex;
                  return (
                    <button
                      key={f.id}
                      type="button"
                      role="tab"
                      aria-selected={active}
                      aria-label={`Show ${f.title}`}
                      onClick={() => onSelectIndex(i)}
                      style={active ? { backgroundColor: accentColor } : undefined}
                      className={`h-1.5 rounded-full transition-all duration-[420ms] ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                        active ? 'w-7 shadow-[0_0_12px_var(--accent-glow)]' : 'w-1.5 bg-white/38 hover:bg-white/75'
                      }`}
                    />
                  );
                })}
              </div>

              <div className="ml-1 flex items-center gap-1.5 opacity-60 transition-opacity duration-200 group-hover/shelf:opacity-100">
                <button
                  type="button"
                  aria-label="Previous featured title"
                  onClick={() => onSelectIndex((activeIndex - 1 + items.length) % items.length)}
                  className="glass-pill glass-circle-interactive flex h-7 w-7 items-center justify-center rounded-full text-white transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer"
                >
                  <Icon name="chevron-left" size={14} />
                </button>
                <button
                  type="button"
                  aria-label="Next featured title"
                  onClick={() => onSelectIndex((activeIndex + 1) % items.length)}
                  className="glass-pill glass-circle-interactive flex h-7 w-7 items-center justify-center rounded-full text-white transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer"
                >
                  <Icon name="chevron-right" size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
      {rightSlot}
      </div>

      {/* Centred hint right above the Liquid Glass dock */}
      <div className="mt-5 flex items-center justify-center gap-1.5 text-[12px] font-medium text-white/70 drop-shadow-[0_2px_6px_rgba(0,0,0,0.8)]">
        <Icon name="chevron-up" size={14} />
        <span>Press Up for full screen</span>
      </div>
    </div>
  );
};
