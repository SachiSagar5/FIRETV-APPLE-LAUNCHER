import React, { useEffect, useRef } from 'react';
import { IconName, LauncherPrefs, Profile, SettingsCategory } from '../types';
import { ACCENTS } from '../data/palettes';
import { getInputPort, TV_INPUT_PORTS } from '../data/inputs';
import {
  isNativeAccessibilityEnabled,
  isNativeFireTv,
  openNativeAccessibilitySettings,
  openNativeSettings,
} from '../utils/firetvBridge';
import { Icon } from './Icon';

interface SettingsScreenProps {
  category: SettingsCategory | null;
  prefs: LauncherPrefs;
  profiles: Profile[];
  hiddenCount: number;
  sleepLabel: string;
  networkStatus: string;
  onSelectCategory: (cat: SettingsCategory | null) => void;
  onUpdatePrefs: (patch: Partial<LauncherPrefs>) => void;
  onSelectInput: (portId: string) => void;
  onSwitchToFireTv: () => void;
  onCycleSleep: () => void;
  onSleepNow: () => void;
  onResetDock: () => void;
  onUnhideAll: () => void;
  onAddProfile: () => void;
  onSwitchProfile: (profile: Profile) => void;
  onEditTmdbKey: () => void;
  onStartScreensaver: () => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

const CATEGORIES: SettingsCategory[] = [
  'Control Center',
  'Appearance',
  'Home Screen',
  'Inputs & Ports',
  'Remote and Devices',
  'Users and Accounts',
  'Picture',
  'Gaming',
  'Sound',
  'Screen Saver',
  'Connection',
  'About',
];

function iconForCategory(cat: SettingsCategory | null): IconName {
  switch (cat) {
    case 'Control Center':
      return 'sliders';
    case 'Appearance':
      return 'palette';
    case 'Home Screen':
      return 'home';
    case 'Inputs & Ports':
      return 'hdmi';
    case 'Remote and Devices':
      return 'remote';
    case 'Users and Accounts':
      return 'user';
    case 'Picture':
      return 'picture';
    case 'Gaming':
      return 'gamepad';
    case 'Sound':
      return 'speaker';
    case 'Screen Saver':
      return 'sparkles';
    case 'Connection':
      return 'wifi';
    case 'About':
      return 'info';
    default:
      return 'gear';
  }
}

function playPauseLabel(action: number): string {
  if (action === 1) return 'Control Center';
  if (action === 2) return 'Search';
  if (action === 3) return 'App Switcher';
  return 'Nothing';
}

const PillRow: React.FC<{
  label: string;
  value?: string;
  icon?: IconName;
  chevron?: boolean;
  active?: boolean;
  destructive?: boolean;
  onClick?: () => void;
}> = ({ label, value, icon, chevron = true, active = false, destructive = false, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className={`glass-pill glass-pill-interactive group flex min-h-[48px] w-full items-center justify-between gap-4 rounded-full px-6 py-2.5 text-left transition-all duration-150 cursor-pointer ${
      active ? 'glass-pill-active' : ''
    } ${destructive ? 'border-[#FF453A]/45' : ''}`}
  >
    <span className="flex min-w-0 items-center gap-3">
      {icon && (
        <Icon
          name={icon}
          size={18}
          className={active ? 'opacity-100' : 'opacity-80 group-hover:opacity-100'}
        />
      )}
      <span className="truncate text-[15px] font-medium leading-snug">{label}</span>
    </span>
    <span className="flex shrink-0 items-center gap-2.5">
      {value && (
        <span className="text-[13px] opacity-75 group-hover:opacity-95 group-focus-visible:opacity-95">
          {value}
        </span>
      )}
      {active && <Icon name="check" size={16} />}
      {!active && chevron && (
        <Icon name="chevron-right" size={16} className="opacity-60 group-hover:opacity-90" />
      )}
    </span>
  </button>
);

const SectionLabel: React.FC<{ text: string }> = ({ text }) => (
  <div className="theme-muted-text px-6 pt-4 pb-1 text-[11px] font-semibold tracking-[0.14em] uppercase">
    {text}
  </div>
);

/**
 * Apple TV-style Settings with full Dark/Light theme, live Accent swatches,
 * TV Input/Port picker (HDMI 1-4, VGA, AV, Component, USB, Live TV, Mirror),
 * Fire TV Home Lock status, and Switch to Fire TV launcher action.
 */
export const SettingsScreen: React.FC<SettingsScreenProps> = ({
  category,
  prefs,
  profiles,
  hiddenCount,
  sleepLabel,
  networkStatus,
  onSelectCategory,
  onUpdatePrefs,
  onSelectInput,
  onSwitchToFireTv,
  onCycleSleep,
  onSleepNow,
  onResetDock,
  onUnhideAll,
  onAddProfile,
  onSwitchProfile,
  onEditTmdbKey,
  onStartScreensaver,
  onNotify,
  onClose,
}) => {
  const listRef = useRef<HTMLDivElement>(null);
  const onOff = (v: boolean) => (v ? 'On' : 'Off');
  const title = category ?? 'Settings';
  const caption = category ?? 'TV Launcher';
  const icon = iconForCategory(category);
  const currentAccent = ACCENTS[prefs.accent % ACCENTS.length];
  const currentInput = getInputPort(prefs.selectedInput);
  const nativeFireTv = isNativeFireTv();
  const a11yEnabled = nativeFireTv ? isNativeAccessibilityEnabled() : false;

  // Auto-focus first pill whenever Settings opens or changes category (remote UX)
  useEffect(() => {
    const id = window.setTimeout(() => {
      const first = listRef.current?.querySelector<HTMLButtonElement>('button');
      first?.focus();
    }, 50);
    return () => window.clearTimeout(id);
  }, [category]);

  const handleListKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key === 'ArrowLeft' && category !== null) {
      e.preventDefault();
      onSelectCategory(null);
      return;
    }
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    const buttons = Array.from(
      listRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []
    );
    if (buttons.length === 0) return;
    const active = document.activeElement as HTMLButtonElement | null;
    const idx = active ? buttons.indexOf(active) : -1;
    e.preventDefault();
    const nextIdx =
      e.key === 'ArrowDown'
        ? (idx + 1) % buttons.length
        : (idx - 1 + buttons.length) % buttons.length;
    buttons[nextIdx]?.focus();
    buttons[nextIdx]?.scrollIntoView({ block: 'nearest', behavior: prefs.animations ? 'smooth' : 'auto' });
  };

  return (
    <div
      role="dialog"
      aria-label="Settings"
      data-remote-scope="true"
      className="settings-surface fixed inset-0 z-50 flex flex-col animate-overlay-in"
    >
      {/* Header */}
      <div className="relative z-10 flex items-center justify-center px-8 pt-6 pb-2">
        <button
          type="button"
          onClick={() => (category ? onSelectCategory(null) : onClose())}
          className="glass-pill glass-pill-interactive absolute left-8 flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-medium cursor-pointer"
        >
          <span>{category ? 'Back' : 'Home'}</span>
        </button>
        <h2 className="font-display text-[26px] font-bold tracking-tight drop-shadow-sm">
          {title}
        </h2>
        <button
          type="button"
          aria-label="Close settings"
          onClick={onClose}
          className="glass-pill glass-circle-interactive absolute right-8 flex h-9 w-9 items-center justify-center rounded-full cursor-pointer"
        >
          <Icon name="close" size={17} />
        </button>
      </div>

      {/* 40 / 60 Split */}
      <div className="relative z-10 flex flex-1 overflow-hidden px-8 md:px-14 pt-6 pb-8 gap-8">
        {/* Left: huge squircle icon + caption */}
        <div className="hidden md:flex w-[38%] flex-col items-center justify-center">
          <div className="settings-icon-badge flex h-48 w-48 items-center justify-center rounded-[36px] transition-all duration-300">
            <Icon name={icon} size={102} color="rgba(255,255,255,0.96)" />
          </div>
          <p className="theme-muted-text mt-5 text-[14px] font-medium">{caption}</p>
          {category === 'Appearance' && (
            <div className="mt-3 flex items-center gap-2 text-[12px] font-medium opacity-80">
              <span
                className="inline-block h-3 w-3 rounded-full ring-2 ring-white/50"
                style={{ backgroundColor: currentAccent.color }}
              />
              <span>
                {prefs.theme === 0 ? 'Dark' : 'Light'} · {currentAccent.name}
              </span>
            </div>
          )}
          {category === 'Inputs & Ports' && (
            <p className="mt-2 text-[12.5px] font-medium opacity-80">
              Active: {currentInput.label}
            </p>
          )}
        </div>

        {/* Right: scrolling pill list */}
        <div
          ref={listRef}
          onKeyDown={handleListKeyDown}
          className="no-scrollbar flex-1 overflow-y-auto px-2 py-2"
        >
          <div className="mx-auto flex max-w-2xl flex-col gap-2.5 pb-10">
            {category === null && (
              <>
                {CATEGORIES.map((cat) => (
                  <PillRow
                    key={cat}
                    label={cat}
                    icon={iconForCategory(cat)}
                    value={
                      cat === 'Appearance'
                        ? `${prefs.theme === 0 ? 'Dark' : 'Light'} · ${currentAccent.name}`
                        : cat === 'Inputs & Ports'
                        ? currentInput.label
                        : undefined
                    }
                    onClick={() => onSelectCategory(cat)}
                  />
                ))}
                <SectionLabel text="System" />
                <PillRow
                  label="Switch to Fire TV"
                  value="Default launcher"
                  icon="exit"
                  chevron
                  onClick={onSwitchToFireTv}
                />
              </>
            )}

            {category === 'Control Center' && (
              <>
                <PillRow
                  label="Play/Pause Button Opens"
                  value={playPauseLabel(prefs.playPauseAction)}
                  onClick={() =>
                    onUpdatePrefs({
                      playPauseAction: ((prefs.playPauseAction + 1) % 4) as 0 | 1 | 2 | 3,
                    })
                  }
                />
                <PillRow
                  label="Menu Button"
                  value="Control Center · double-press: Switcher"
                  chevron={false}
                />
                <PillRow label="Sleep Timer" value={sleepLabel} onClick={onCycleSleep} />
                <PillRow label="Sleep Now" chevron={false} onClick={onSleepNow} />
                <SectionLabel text="Note" />
                <PillRow
                  label="Press C, Space, or Remote Play/Pause to open your chosen action, and Back/Escape to close overlays."
                  chevron={false}
                />
              </>
            )}

            {category === 'Appearance' && (
              <>
                <SectionLabel text="Theme" />
                <div className="grid grid-cols-2 gap-3 px-1">
                  {[
                    { idx: 0 as const, label: 'Dark Theme', icon: 'moon' as const },
                    { idx: 1 as const, label: 'Light Theme', icon: 'sparkles' as const },
                  ].map((t) => {
                    const active = prefs.theme === t.idx;
                    return (
                      <button
                        key={t.label}
                        type="button"
                        onClick={() => {
                          onUpdatePrefs({ theme: t.idx });
                          onNotify(`Switched to ${t.label}`);
                        }}
                        className={`glass-pill glass-pill-interactive flex min-h-[50px] items-center justify-center gap-2.5 rounded-full px-5 py-2.5 text-[14.5px] font-semibold transition-all duration-200 cursor-pointer ${
                          active ? 'glass-pill-active' : ''
                        }`}
                      >
                        <Icon name={t.icon} size={17} />
                        <span>{t.label}</span>
                        {active && <Icon name="check" size={16} />}
                      </button>
                    );
                  })}
                </div>

                <SectionLabel text="Accent Colour" />
                <div className="grid grid-cols-3 sm:grid-cols-6 gap-2.5 px-1">
                  {ACCENTS.map((acc, idx) => {
                    const active = prefs.accent % ACCENTS.length === idx;
                    return (
                      <button
                        key={acc.name}
                        type="button"
                        aria-label={`Accent ${acc.name}`}
                        aria-pressed={active}
                        onClick={() => {
                          onUpdatePrefs({ accent: idx });
                          onNotify(`Accent set to ${acc.name}`);
                        }}
                        className={`glass-pill flex flex-col items-center justify-center gap-1.5 rounded-2xl px-2 py-3 text-[12px] font-semibold transition-all duration-200 hover:scale-[1.06] focus-visible:scale-[1.06] focus:outline-none cursor-pointer ${
                          active ? 'ring-2 ring-white shadow-lg scale-[1.04]' : 'opacity-85 hover:opacity-100'
                        }`}
                        style={
                          active
                            ? {
                                backgroundColor: acc.color,
                                color: '#FFFFFF',
                                borderColor: '#FFFFFF',
                                boxShadow: `0 10px 26px ${acc.color}66`,
                              }
                            : undefined
                        }
                      >
                        <span
                          className="h-6 w-6 rounded-full ring-2 ring-white/60 shadow-sm"
                          style={{ backgroundColor: acc.color }}
                        />
                        <span>{acc.name}</span>
                      </button>
                    );
                  })}
                </div>

                <SectionLabel text="Motion & Sound" />
                <PillRow
                  label="Animations"
                  value={onOff(prefs.animations)}
                  onClick={() => onUpdatePrefs({ animations: !prefs.animations })}
                />
                <PillRow
                  label="Focus Sounds"
                  value={onOff(prefs.focusSounds)}
                  onClick={() => onUpdatePrefs({ focusSounds: !prefs.focusSounds })}
                />
                <SectionLabel text="Top Shelf" />
                <PillRow
                  label="Hero Video"
                  value={onOff(prefs.heroVideo)}
                  onClick={() => onUpdatePrefs({ heroVideo: !prefs.heroVideo })}
                />
                <PillRow
                  label="Hero Sound"
                  value={onOff(prefs.heroSound)}
                  onClick={() => onUpdatePrefs({ heroSound: !prefs.heroSound })}
                />
                <PillRow
                  label="Auto-Advance Featured"
                  value={onOff(prefs.heroAutoAdvance)}
                  onClick={() =>
                    onUpdatePrefs({ heroAutoAdvance: !prefs.heroAutoAdvance })
                  }
                />
                <PillRow
                  label="TMDB API Key (Trending Posters)"
                  value={prefs.tmdbApiKey.trim() ? 'Set' : 'Not set'}
                  onClick={onEditTmdbKey}
                />
              </>
            )}

            {category === 'Home Screen' && (
              <>
                <PillRow
                  label="Apps per Row"
                  value={String(prefs.appsPerRow)}
                  onClick={() =>
                    onUpdatePrefs({
                      appsPerRow: prefs.appsPerRow === 5 ? 6 : prefs.appsPerRow === 6 ? 7 : 5,
                    })
                  }
                />
                <PillRow
                  label="Show App Labels"
                  value={onOff(prefs.showLabels)}
                  onClick={() => onUpdatePrefs({ showLabels: !prefs.showLabels })}
                />
                <PillRow
                  label="Top Shelf Widgets"
                  value={onOff(prefs.showTopShelfWidgets)}
                  onClick={() =>
                    onUpdatePrefs({ showTopShelfWidgets: !prefs.showTopShelfWidgets })
                  }
                />
                <PillRow
                  label="Clock Format"
                  value={prefs.clock24h ? '24-hour' : '12-hour'}
                  onClick={() => onUpdatePrefs({ clock24h: !prefs.clock24h })}
                />
                <PillRow
                  label="Hidden Apps"
                  value={String(hiddenCount)}
                  onClick={() => {
                    if (hiddenCount === 0) onNotify('No hidden apps');
                    else onUnhideAll();
                  }}
                />
                <PillRow label="Reset Dock" chevron={false} onClick={onResetDock} />
                <PillRow
                  label="Return to Launcher on Home"
                  value={onOff(prefs.redirectEnabled)}
                  onClick={() =>
                    onUpdatePrefs({ redirectEnabled: !prefs.redirectEnabled })
                  }
                />
                <PillRow
                  label="Switch to Fire TV"
                  value="Exit to default launcher"
                  icon="exit"
                  onClick={onSwitchToFireTv}
                />
              </>
            )}

            {category === 'Inputs & Ports' && (
              <>
                {(['HDMI', 'Analog & PC', 'Media & Wireless'] as const).map((group) => (
                  <React.Fragment key={group}>
                    <SectionLabel text={group} />
                    {TV_INPUT_PORTS.filter((p) => p.group === group).map((port) => {
                      const active = prefs.selectedInput === port.id;
                      return (
                        <PillRow
                          key={port.id}
                          label={port.label}
                          value={active ? 'Active' : port.description}
                          icon={port.icon}
                          active={active}
                          onClick={() => onSelectInput(port.id)}
                        />
                      );
                    })}
                  </React.Fragment>
                ))}
                <SectionLabel text="Hardware Note" />
                <PillRow
                  label="On Fire TV Edition / Android TVs with built-in HDMI/VGA/AV ports, selecting an input switches directly via TV Input Manager."
                  chevron={false}
                />
              </>
            )}

            {category === 'Remote and Devices' && (
              <>
                <PillRow
                  label="Stay on Launcher (Home Button Lock)"
                  value={prefs.redirectEnabled ? 'On' : 'Off'}
                  active={prefs.redirectEnabled}
                  onClick={() => {
                    const next = !prefs.redirectEnabled;
                    onUpdatePrefs({ redirectEnabled: next });
                    onNotify(
                      next
                        ? 'Remote Home button is locked to TV Launcher'
                        : 'Remote Home button lock turned off'
                    );
                  }}
                />
                <PillRow
                  label="Home Redirect Accessibility Service"
                  value={
                    nativeFireTv
                      ? a11yEnabled
                        ? 'Active'
                        : 'Enable in Settings'
                      : 'Fire TV APK only'
                  }
                  icon="accessibility"
                  onClick={() => {
                    if (nativeFireTv) {
                      openNativeAccessibilitySettings();
                    } else {
                      onNotify('Install the Fire TV APK and enable Accessibility → TV Launcher Home Redirect');
                    }
                  }}
                />
                <PillRow
                  label="Switch to Fire TV"
                  value="Use default Fire TV home"
                  icon="exit"
                  onClick={onSwitchToFireTv}
                />
                <SectionLabel text="Remote Key Mapping" />
                <PillRow
                  label="D-Pad / OK / Enter"
                  value="Navigate & open"
                  chevron={false}
                />
                <PillRow
                  label="Home Press"
                  value="Single: Home · Double: Switcher"
                  chevron={false}
                />
                <PillRow
                  label="Back / Menu / Play-Pause"
                  value="Back · Menu · Control Center"
                  chevron={false}
                />
                <PillRow
                  label="Rewind / Fast Forward / Search"
                  value="Seek/Slide · App Search"
                  chevron={false}
                />
                <PillRow
                  label="Bluetooth Remotes & Devices"
                  onClick={() => {
                    if (!openNativeSettings('bluetooth')) {
                      onNotify('Manage Bluetooth devices in your system settings');
                    }
                  }}
                />
              </>
            )}

            {category === 'Users and Accounts' && (
              <>
                {profiles.map((p) => (
                  <PillRow
                    key={p.id}
                    label={p.name}
                    value={p.id === prefs.activeProfileId ? 'Active' : 'Switch'}
                    active={p.id === prefs.activeProfileId}
                    onClick={() => onSwitchProfile(p)}
                  />
                ))}
                <PillRow label="Add Profile" icon="plus" onClick={onAddProfile} />
                <SectionLabel text="Note" />
                <PillRow
                  label="Each profile keeps its own Dock and hidden apps."
                  chevron={false}
                />
              </>
            )}

            {category === 'Picture' && (
              <>
                <PillRow
                  label="Display Mode"
                  value="16:9 Adaptive"
                  chevron={false}
                />
                <PillRow
                  label="TV Inputs & Ports (HDMI, VGA, AV…)"
                  value={currentInput.label}
                  icon="hdmi"
                  onClick={() => onSelectCategory('Inputs & Ports')}
                />
                <PillRow
                  label="System Display Settings"
                  onClick={() => {
                    if (!openNativeSettings('display')) {
                      onNotify('Picture controls live in your display or TV hardware settings');
                    }
                  }}
                />
              </>
            )}

            {category === 'Gaming' && (
              <>
                <PillRow
                  label="Bluetooth Controllers"
                  onClick={() => {
                    if (!openNativeSettings('bluetooth')) {
                      onNotify('Pair controllers through your device Bluetooth settings');
                    }
                  }}
                />
                <PillRow
                  label="Installed Games & Apps"
                  value="Manage from Home Grid"
                  chevron={false}
                />
              </>
            )}

            {category === 'Sound' && (
              <>
                <PillRow
                  label="Focus Sounds"
                  value={onOff(prefs.focusSounds)}
                  onClick={() => onUpdatePrefs({ focusSounds: !prefs.focusSounds })}
                />
                <PillRow
                  label="Hero Sound"
                  value={onOff(prefs.heroSound)}
                  onClick={() => onUpdatePrefs({ heroSound: !prefs.heroSound })}
                />
                <PillRow
                  label="Media Volume"
                  value={`${prefs.volume}%`}
                  onClick={() =>
                    onUpdatePrefs({ volume: prefs.volume >= 100 ? 0 : Math.min(100, prefs.volume + 25) })
                  }
                />
                <PillRow
                  label="System Sound Settings"
                  onClick={() => {
                    if (!openNativeSettings('sound')) {
                      onNotify('Open your device sound settings to adjust audio output');
                    }
                  }}
                />
              </>
            )}

            {category === 'Screen Saver' && (
              <>
                <PillRow
                  label="Style"
                  value={prefs.screensaverStyle === 0 ? '4K Aerial' : 'Minimal Clock'}
                  onClick={() =>
                    onUpdatePrefs({
                      screensaverStyle: prefs.screensaverStyle === 0 ? 1 : 0,
                    })
                  }
                />
                <PillRow
                  label="Start After Idle"
                  value={
                    prefs.screensaverTimeoutMin === 0
                      ? 'Never'
                      : `${prefs.screensaverTimeoutMin} min`
                  }
                  onClick={() => {
                    const next =
                      prefs.screensaverTimeoutMin === 0
                        ? 2
                        : prefs.screensaverTimeoutMin === 2
                        ? 5
                        : prefs.screensaverTimeoutMin === 5
                        ? 10
                        : prefs.screensaverTimeoutMin === 10
                        ? 15
                        : 0;
                    onUpdatePrefs({ screensaverTimeoutMin: next });
                  }}
                />
                <PillRow
                  label="Start Screen Saver Now"
                  chevron={false}
                  onClick={onStartScreensaver}
                />
              </>
            )}

            {category === 'Connection' && (
              <>
                <PillRow label="Network Status" value={networkStatus} chevron={false} />
                <PillRow
                  label="Wi-Fi Settings"
                  onClick={() => {
                    if (!openNativeSettings('wifi')) {
                      onNotify('Manage Wi-Fi connections in your device settings');
                    }
                  }}
                />
                <PillRow
                  label="Bluetooth"
                  onClick={() => {
                    if (!openNativeSettings('bluetooth')) {
                      onNotify('Manage Bluetooth devices in your device settings');
                    }
                  }}
                />
              </>
            )}

            {category === 'About' && (
              <>
                <PillRow label="TV Launcher" value="Version 2.2 (Fire TV)" chevron={false} />
                <PillRow label="Credit" value="Built by sachisagar" chevron={false} />
                <PillRow
                  label="Featured Content"
                  value="Open movies (CC-BY) + optional TMDB"
                  chevron={false}
                />
                <PillRow label="No ads · No tracking" chevron={false} />
              </>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
