import React from 'react';
import { LauncherPrefs, Profile } from '../types';
import { Icon } from './Icon';

interface ControlCenterProps {
  clockText: string;
  profile: Profile;
  prefs: LauncherPrefs;
  networkStatus: string;
  sleepLabel: string;
  onClose: () => void;
  onSleepNow: () => void;
  onToggleDnd: () => void;
  onCycleSleepTimer: () => void;
  onVolumeChange: (val: number) => void;
  onOpenProfiles: () => void;
  onOpenSources: () => void;
  onOpenSwitcher: () => void;
  onOpenScreensaver: () => void;
  onOpenSettings: () => void;
  onOpenSettingsCategory: (category: 'Connection' | 'Gaming' | 'Remote and Devices') => void;
  onOpenSearch: () => void;
}

interface PillProps {
  icon: Parameters<typeof Icon>[0]['name'];
  label: string;
  sub?: string;
  tall?: boolean;
  active?: boolean;
  onClick: () => void;
}

const CcPill: React.FC<PillProps> = ({ icon, label, sub, tall, active, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`glass-pill glass-pill-interactive flex w-full items-center gap-3 rounded-full px-4 text-left transition-all duration-200 cursor-pointer ${
      tall ? 'py-3.5' : 'py-2.5'
    } ${active ? 'bg-white/90 text-[#111116]' : 'text-white'}`}
  >
    <span className="flex h-6 w-6 shrink-0 items-center justify-center">
      <Icon name={icon} size={20} />
    </span>
    <span className="min-w-0 flex-1">
      <span className="block truncate text-[14px] font-medium leading-tight">{label}</span>
      {sub && (
        <span className="block truncate text-[11.5px] opacity-75 leading-tight mt-0.5">{sub}</span>
      )}
    </span>
  </button>
);

export const ControlCenter: React.FC<ControlCenterProps> = ({
  clockText,
  profile,
  prefs,
  networkStatus,
  sleepLabel,
  onClose,
  onSleepNow,
  onToggleDnd,
  onCycleSleepTimer,
  onVolumeChange,
  onOpenProfiles,
  onOpenSources,
  onOpenSwitcher,
  onOpenScreensaver,
  onOpenSettings,
  onOpenSettingsCategory,
  onOpenSearch,
}) => {
  const initial = (profile.name.trim()[0] || 'S').toUpperCase();

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/45 animate-overlay-in"
      onClick={onClose}
    >
      <aside
        role="dialog"
        aria-label="Control Center"
        className="glass-dark no-scrollbar animate-panel-in m-5 flex h-[calc(100vh-40px)] w-[308px] max-w-[90vw] flex-col gap-2.5 overflow-y-auto rounded-[22px] p-5 text-white"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header: Time + Profile Avatar */}
        <div className="mb-1 flex items-center justify-between">
          <span className="font-display tabular-nums text-[24px] font-bold tracking-tight">
            {clockText}
          </span>
          <button
            type="button"
            aria-label={`Switch profile (${profile.name})`}
            onClick={onOpenProfiles}
            className="flex h-10 w-10 items-center justify-center rounded-full text-[15px] font-bold text-white transition-transform duration-200 hover:scale-110 focus-visible:scale-110 focus:outline-none cursor-pointer shadow-md"
            style={{ backgroundColor: profile.color }}
          >
            {initial}
          </button>
        </div>

        <CcPill icon="power" label="Sleep" tall onClick={onSleepNow} />

        <CcPill
          icon="wifi"
          label="Network"
          sub={networkStatus}
          onClick={() => onOpenSettingsCategory('Connection')}
        />
        <CcPill
          icon="moon"
          label="Do Not Disturb"
          sub={prefs.dndEnabled ? 'On' : 'Off'}
          active={prefs.dndEnabled}
          onClick={onToggleDnd}
        />
        <CcPill
          icon="audio"
          label="Audio"
          sub="Bluetooth & Output"
          onClick={() => onOpenSettingsCategory('Remote and Devices')}
        />
        <CcPill
          icon="timer"
          label="Sleep Timer"
          sub={sleepLabel}
          active={sleepLabel !== 'Off'}
          onClick={onCycleSleepTimer}
        />

        {/* 4 Circular Shortcuts matching MainActivity.kt */}
        <div className="my-1.5 flex items-center justify-between px-1">
          {[
            { icon: 'gamepad' as const, label: 'Controllers', action: () => onOpenSettingsCategory('Gaming') },
            { icon: 'accessibility' as const, label: 'Accessibility', action: () => onOpenSettingsCategory('Remote and Devices') },
            { icon: 'tv' as const, label: 'Sources', action: onOpenSources },
            { icon: 'switcher' as const, label: 'App switcher', action: onOpenSwitcher },
          ].map((item) => (
            <button
              key={item.label}
              type="button"
              aria-label={item.label}
              title={item.label}
              onClick={item.action}
              className="glass-pill glass-circle-interactive flex h-13 w-13 items-center justify-center rounded-full text-white transition-all duration-200 cursor-pointer"
            >
              <Icon name={item.icon} size={22} />
            </button>
          ))}
        </div>

        {/* Volume Slider */}
        <div className="mt-1 px-1">
          <div className="mb-2 flex items-center justify-between text-[13px] font-medium text-white/80">
            <span className="flex items-center gap-2">
              <Icon name={prefs.volume === 0 ? 'volume-mute' : 'volume'} size={15} />
              Volume
            </span>
            <span className="tabular-nums text-[12px] text-white/70">{prefs.volume}%</span>
          </div>
          <input
            type="range"
            min={0}
            max={100}
            value={prefs.volume}
            aria-label="Media volume"
            onChange={(e) => onVolumeChange(Number(e.target.value))}
            className="tv-slider"
          />
        </div>

        <div className="mt-2 flex flex-col gap-2.5">
          <CcPill icon="sparkles" label="Screen Saver" sub="Start" onClick={onOpenScreensaver} />
          <CcPill icon="gear" label="Settings" sub="All settings" onClick={onOpenSettings} />
        </div>

        <div className="mt-2 flex justify-center pb-1">
          <button
            type="button"
            aria-label="Search"
            onClick={onOpenSearch}
            className="glass-pill glass-circle-interactive flex h-13 w-13 items-center justify-center rounded-full text-white transition-all duration-200 cursor-pointer"
          >
            <Icon name="search" size={22} />
          </button>
        </div>
      </aside>
    </div>
  );
};
