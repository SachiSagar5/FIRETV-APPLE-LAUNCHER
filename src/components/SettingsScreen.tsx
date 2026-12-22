import React from 'react';
import { IconName, LauncherPrefs, Profile, SettingsCategory } from '../types';
import { ACCENTS } from '../data/palettes';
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
  chevron?: boolean;
  onClick?: () => void;
}> = ({ label, value, chevron = true, onClick }) => (
  <button
    type="button"
    onClick={onClick}
    className="glass-pill glass-pill-interactive group flex min-h-[48px] w-full items-center justify-between gap-4 rounded-full px-6 py-2.5 text-left text-white transition-all duration-150 cursor-pointer"
  >
    <span className="text-[15px] font-medium leading-snug">{label}</span>
    <span className="flex shrink-0 items-center gap-2.5">
      {value && (
        <span className="text-[13px] opacity-75 group-hover:opacity-80 group-focus-visible:opacity-80">
          {value}
        </span>
      )}
      {chevron && (
        <Icon name="chevron-right" size={16} className="opacity-60 group-hover:opacity-80" />
      )}
    </span>
  </button>
);

const SectionLabel: React.FC<{ text: string }> = ({ text }) => (
  <div className="px-6 pt-4 pb-1 text-[11px] font-semibold tracking-[0.14em] text-white/55 uppercase">
    {text}
  </div>
);

/**
 * Apple TV-style Settings ported from SettingsActivity.kt:
 * deep blue gradient, large squircle glyph on the left (40%), pill rows on the right (60%).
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
  const onOff = (v: boolean) => (v ? 'On' : 'Off');
  const title = category ?? 'Settings';
  const caption = category ?? 'TV Launcher';
  const icon = iconForCategory(category);

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col text-white animate-overlay-in"
      style={{
        background: 'linear-gradient(135deg, #0B2A5B 0%, #0A4D8C 52%, #06203F 100%)',
      }}
    >
      {/* Header */}
      <div className="relative flex items-center justify-center px-8 pt-6 pb-2">
        <button
          type="button"
          onClick={() => (category ? onSelectCategory(null) : onClose())}
          className="glass-pill glass-pill-interactive absolute left-8 flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-medium text-white cursor-pointer"
        >
          <span>{category ? 'Back' : 'Home'}</span>
        </button>
        <h2 className="font-display text-[26px] font-bold tracking-tight drop-shadow">
          {title}
        </h2>
        <button
          type="button"
          aria-label="Close settings"
          onClick={onClose}
          className="glass-pill glass-circle-interactive absolute right-8 flex h-9 w-9 items-center justify-center rounded-full text-white cursor-pointer"
        >
          <Icon name="close" size={17} />
        </button>
      </div>

      {/* 40 / 60 Split */}
      <div className="flex flex-1 overflow-hidden px-8 md:px-14 pt-6 pb-8 gap-8">
        {/* Left: huge squircle icon + caption */}
        <div className="hidden md:flex w-[38%] flex-col items-center justify-center">
          <div
            className="flex h-48 w-48 items-center justify-center rounded-[36px] shadow-[0_24px_60px_rgba(0,0,0,0.45)]"
            style={{
              background: 'linear-gradient(135deg, #8E8E96 0%, #5A5A62 100%)',
            }}
          >
            <Icon name={icon} size={102} color="rgba(245,247,252,0.95)" />
          </div>
          <p className="mt-5 text-[14px] font-medium text-white/75">{caption}</p>
        </div>

        {/* Right: scrolling pill list */}
        <div className="no-scrollbar flex-1 overflow-y-auto px-2 py-2">
          <div className="mx-auto flex max-w-2xl flex-col gap-2.5 pb-10">
            {category === null &&
              CATEGORIES.map((cat) => (
                <PillRow key={cat} label={cat} onClick={() => onSelectCategory(cat)} />
              ))}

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
                  label="Press C or Space inside the launcher to open Control Center, and Escape to close overlays."
                  chevron={false}
                />
              </>
            )}

            {category === 'Appearance' && (
              <>
                <PillRow
                  label="Theme"
                  value={prefs.theme === 0 ? 'Dark' : 'Light'}
                  onClick={() => onUpdatePrefs({ theme: prefs.theme === 0 ? 1 : 0 })}
                />
                <PillRow
                  label="Accent Colour"
                  value={ACCENTS[prefs.accent % ACCENTS.length].name}
                  onClick={() =>
                    onUpdatePrefs({ accent: (prefs.accent + 1) % ACCENTS.length })
                  }
                />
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
              </>
            )}

            {category === 'Remote and Devices' && (
              <>
                <PillRow
                  label="Stay on Launcher (Home Button Lock)"
                  value={prefs.redirectEnabled ? 'On' : 'Off'}
                  onClick={() => {
                    const next = !prefs.redirectEnabled;
                    onUpdatePrefs({ redirectEnabled: next });
                    onNotify(
                      next
                        ? 'Remote Home & Back now keep you on TV Launcher'
                        : 'Remote Home button lock turned off'
                    );
                  }}
                />
                <PillRow
                  label="Remote Home Press"
                  value="Single: Home · Double: App Switcher"
                  chevron={false}
                />
                <PillRow
                  label="Keyboard Shortcuts"
                  value="Arrows · Home · M menu · / search"
                  chevron={false}
                />
                <PillRow
                  label="Bluetooth Remotes & Devices"
                  onClick={() => onNotify('Manage Bluetooth devices in your system settings')}
                />
                <SectionLabel text="Fire TV Device Note" />
                <PillRow
                  label="In a browser/WebView, Home and Back are trapped to keep you inside TV Launcher. On Fire OS hardware, also enable Accessibility → TV Launcher Home Button."
                  chevron={false}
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
                    onClick={() => onSwitchProfile(p)}
                  />
                ))}
                <PillRow label="Add Profile" onClick={onAddProfile} />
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
                  label="TV Inputs / Sources"
                  onClick={() => onNotify('No HDMI input screen available in browser')}
                />
                <SectionLabel text="Note" />
                <PillRow
                  label="Picture controls live in your display or TV hardware settings."
                  chevron={false}
                />
              </>
            )}

            {category === 'Gaming' && (
              <>
                <PillRow
                  label="Bluetooth Controllers"
                  onClick={() => onNotify('Pair controllers through your device Bluetooth settings')}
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
              </>
            )}

            {category === 'Screen Saver' && (
              <>
                <PillRow
                  label="Style"
                  value={prefs.screensaverStyle === 0 ? 'Aerial Clips' : 'Clock'}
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
                  onClick={() => onNotify('Manage Wi-Fi connections in your device settings')}
                />
                <PillRow
                  label="Bluetooth"
                  onClick={() => onNotify('Manage Bluetooth devices in your device settings')}
                />
              </>
            )}

            {category === 'About' && (
              <>
                <PillRow label="TV Launcher" value="Version 2.1 (Web)" chevron={false} />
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
