import React from 'react';
import { Profile } from '../types';
import { Icon } from './Icon';

interface TopBarProps {
  clockText: string;
  profile: Profile;
  accentColor: string;
  airDropRunning?: boolean;
  onSearch: () => void;
  onAirDrop: () => void;
  onControlCenter: () => void;
  onSwitchProfile: () => void;
}

/**
 * Top bar aligned to --edge-outer matching APL-Launcher:
 * circular glass Search + AirDrop buttons top-left, tabular clock + profile avatar pill top-right.
 */
export const TopBar: React.FC<TopBarProps> = ({
  clockText,
  profile,
  accentColor,
  airDropRunning = false,
  onSearch,
  onAirDrop,
  onControlCenter,
  onSwitchProfile,
}) => {
  const initial = (profile.name.trim()[0] || 'S').toUpperCase();

  return (
    <header className="launcher-edge-outer pointer-events-none fixed inset-x-0 top-0 z-30 flex items-center justify-between pt-6">
      <div className="pointer-events-auto flex items-center gap-2.5">
        <button
          type="button"
          id="nav-search"
          aria-label="Search apps"
          onClick={onSearch}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') {
              e.preventDefault();
              document.getElementById('nav-airdrop')?.focus();
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              document.getElementById('hero-play-btn')?.focus() ??
                document.getElementById('dock-tile-0')?.focus();
            }
          }}
          className="glass-dark glass-circle-interactive flex h-11 w-11 items-center justify-center rounded-full transition-all duration-200 cursor-pointer shrink-0"
        >
          <Icon name="search" size={19} />
        </button>

        <button
          type="button"
          id="nav-airdrop"
          aria-label={airDropRunning ? 'AirDrop (Receiving)' : 'Open AirDrop'}
          title="AirDrop"
          onClick={onAirDrop}
          onKeyDown={(e) => {
            if (e.key === 'ArrowLeft') {
              e.preventDefault();
              document.getElementById('nav-search')?.focus();
            } else if (e.key === 'ArrowRight') {
              e.preventDefault();
              document.getElementById('nav-clock-pill')?.focus();
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              document.getElementById('hero-play-btn')?.focus() ??
                document.getElementById('dock-tile-0')?.focus();
            }
          }}
          className="relative glass-dark glass-circle-interactive flex h-11 w-11 items-center justify-center rounded-full transition-all duration-200 cursor-pointer shrink-0"
        >
          <Icon name="airdrop" size={19} />
          {airDropRunning && (
            <span
              aria-hidden="true"
              className="absolute right-1.5 top-1.5 h-2.5 w-2.5 rounded-full bg-emerald-400 ring-2 ring-[#05060A]"
            />
          )}
        </button>
      </div>

      <button
        type="button"
        id="nav-clock-pill"
        aria-label={`Profile ${profile.name}. Click for Control Center, right-click to switch profile.`}
        onClick={onControlCenter}
        onContextMenu={(e) => {
          e.preventDefault();
          onSwitchProfile();
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowLeft') {
            e.preventDefault();
            document.getElementById('nav-airdrop')?.focus();
          } else if (e.key === 'ArrowDown') {
            e.preventDefault();
            document.getElementById('hero-play-btn')?.focus() ??
              document.getElementById('dock-tile-0')?.focus();
          } else if (e.key === 'm' || e.key === 'M' || e.key === 'ContextMenu') {
            e.preventDefault();
            onSwitchProfile();
          }
        }}
        className="pointer-events-auto glass-dark flex items-center gap-3 rounded-full py-1.5 pl-4 pr-1.5 transition-all duration-200 hover:scale-[1.05] focus-visible:scale-[1.05] focus:outline-none cursor-pointer shrink-0"
        onMouseEnter={(e) => {
          e.currentTarget.style.backgroundColor = accentColor;
          e.currentTarget.style.color = '#FFFFFF';
          e.currentTarget.style.borderColor = 'rgba(255,255,255,0.48)';
        }}
        onMouseLeave={(e) => {
          e.currentTarget.style.backgroundColor = '';
          e.currentTarget.style.color = '';
          e.currentTarget.style.borderColor = '';
        }}
        onFocus={(e) => {
          e.currentTarget.style.backgroundColor = accentColor;
          e.currentTarget.style.color = '#FFFFFF';
          e.currentTarget.style.borderColor = 'rgba(255,255,255,0.48)';
        }}
        onBlur={(e) => {
          e.currentTarget.style.backgroundColor = '';
          e.currentTarget.style.color = '';
          e.currentTarget.style.borderColor = '';
        }}
      >
        <span className="tabular-nums text-[15px] font-semibold tracking-[-0.01em] whitespace-nowrap">
          {clockText}
        </span>
        <span
          className="flex h-8 w-8 items-center justify-center rounded-full text-[13px] font-bold text-white ring-1 ring-white/25"
          style={{ backgroundColor: profile.color }}
        >
          {initial}
        </span>
      </button>
    </header>
  );
};
