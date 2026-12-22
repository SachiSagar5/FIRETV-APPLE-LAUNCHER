export type IconName =
  | 'search'
  | 'gear'
  | 'play'
  | 'pause'
  | 'wifi'
  | 'moon'
  | 'audio'
  | 'timer'
  | 'gamepad'
  | 'accessibility'
  | 'tv'
  | 'hdmi'
  | 'exit'
  | 'switcher'
  | 'sparkles'
  | 'sliders'
  | 'palette'
  | 'home'
  | 'user'
  | 'picture'
  | 'joystick'
  | 'speaker'
  | 'info'
  | 'folder'
  | 'check'
  | 'plus'
  | 'chevron-left'
  | 'chevron-right'
  | 'chevron-up'
  | 'warning'
  | 'mic'
  | 'backspace'
  | 'power'
  | 'volume'
  | 'volume-mute'
  | 'close'
  | 'download'
  | 'mirror'
  | 'remote'
  | 'airdrop'
  | 'clock'
  | 'gauge'
  | 'bolt'
  | 'sun'
  | 'cloud'
  | 'rain'
  | 'snow'
  | 'storm'
  | 'speed'
  | 'skip-prev'
  | 'skip-next'
  | 'music';

export interface TvApp {
  id: string;
  label: string;
  packageName: string;
  category: 'Streaming' | 'Music' | 'Sports' | 'Gaming' | 'Browser' | 'Utility';
  version: string;
  colors: [string, string, string];
  monogram: string;
  tagline: string;
  iconDataUrl?: string;
  apkUrl?: string;
  apkFileName?: string;
  apkSha256?: string;
  apkSizeBytes?: number;
}

export interface FeaturedItem {
  id: string;
  title: string;
  subtitle: string;
  description: string;
  posterUrl: string;
  fallbackPosterUrl?: string;
  videoUrl?: string;
  startSeconds: number;
  isTmdb?: boolean;
}

export interface Profile {
  id: string;
  name: string;
  color: string;
}

export type PlayPauseAction = 0 | 1 | 2 | 3; // 0=Nothing, 1=Control Center, 2=Search, 3=App Switcher

export interface LauncherPrefs {
  redirectEnabled: boolean;
  animations: boolean;
  heroVideo: boolean;
  heroSound: boolean;
  heroAutoAdvance: boolean;
  showTopShelfWidgets: boolean;
  showLabels: boolean;
  clock24h: boolean;
  theme: 0 | 1; // 0=Dark, 1=Light
  accent: number; // index into ACCENTS
  appsPerRow: 5 | 6 | 7;
  focusSounds: boolean;
  screensaverStyle: 0 | 1; // 0=Aerial Clips, 1=Clock
  screensaverTimeoutMin: number; // 0, 2, 5, 10, 15
  playPauseAction: PlayPauseAction;
  tmdbApiKey: string;
  sleepAtMillis: number;
  dndEnabled: boolean;
  volume: number; // 0..100
  activeProfileId: string;
  selectedInput: string; // 'hdmi-1', 'hdmi-2', 'vga', 'av', etc.
}

export type SettingsCategory =
  | 'Control Center'
  | 'Appearance'
  | 'Home Screen'
  | 'Inputs & Ports'
  | 'Remote and Devices'
  | 'Users and Accounts'
  | 'Picture'
  | 'Gaming'
  | 'Sound'
  | 'Screen Saver'
  | 'Connection'
  | 'About';

export type ActiveOverlay =
  | null
  | { type: 'control' }
  | { type: 'search' }
  | { type: 'settings'; category: SettingsCategory | null }
  | { type: 'switcher' }
  | { type: 'sources' }
  | { type: 'profiles' }
  | { type: 'folder'; name: string }
  | { type: 'player'; item: FeaturedItem }
  | { type: 'screensaver' }
  | { type: 'sleep' }
  | { type: 'app-info'; app: TvApp }
  | { type: 'app-launch'; app: TvApp }
  | { type: 'file-manager'; initialPath?: string }
  | { type: 'airdrop' }
  | { type: 'optimizer' }
  | { type: 'speed-test' };

export interface ContextMenuState {
  title: string;
  items: {
    label: string;
    icon?: IconName;
    destructive?: boolean;
    onSelect: () => void;
  }[];
}
