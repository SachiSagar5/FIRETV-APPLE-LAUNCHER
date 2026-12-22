import { LauncherPrefs, Profile } from '../types';
import { AVATAR_COLORS } from '../data/palettes';

const PREFS_KEY = 'tv_launcher_prefs_v2';
const PROFILES_KEY = 'tv_launcher_profiles_v2';
const FOLDERS_KEY = 'tv_launcher_folders_v2';
const RECENTS_KEY = 'tv_launcher_recents_v2';
const DOCK_PREFIX = 'tv_launcher_dock_';
const HIDDEN_PREFIX = 'tv_launcher_hidden_';

export const DEFAULT_PREFS: LauncherPrefs = {
  redirectEnabled: true,
  animations: true,
  heroVideo: true,
  heroSound: false,
  heroAutoAdvance: true,
  showTopShelfWidgets: true,
  showLabels: true,
  clock24h: false,
  theme: 0,
  accent: 0,
  appsPerRow: 6,
  focusSounds: true,
  screensaverStyle: 0,
  screensaverTimeoutMin: 2,
  playPauseAction: 1,
  tmdbApiKey: '',
  sleepAtMillis: 0,
  dndEnabled: false,
  volume: 70,
  activeProfileId: 'default',
  selectedInput: 'hdmi-1',
};

export const DEFAULT_PROFILES: Profile[] = [
  { id: 'default', name: 'Sachi', color: AVATAR_COLORS[0] },
];

export function loadPrefs(): LauncherPrefs {
  try {
    const raw = localStorage.getItem(PREFS_KEY);
    if (!raw) return DEFAULT_PREFS;
    const parsed = JSON.parse(raw) as Partial<LauncherPrefs>;
    const migratedKey = 'tv_launcher_ss2min_migrated_v1';
    let screensaverTimeoutMin =
      typeof parsed.screensaverTimeoutMin === 'number'
        ? parsed.screensaverTimeoutMin
        : DEFAULT_PREFS.screensaverTimeoutMin;
    if (!localStorage.getItem(migratedKey)) {
      localStorage.setItem(migratedKey, '1');
      if (screensaverTimeoutMin === 0) {
        screensaverTimeoutMin = 2;
      }
    }
    return {
      ...DEFAULT_PREFS,
      ...parsed,
      screensaverTimeoutMin,
      appsPerRow:
        parsed.appsPerRow === 5 || parsed.appsPerRow === 6 || parsed.appsPerRow === 7
          ? parsed.appsPerRow
          : DEFAULT_PREFS.appsPerRow,
    };
  } catch {
    return DEFAULT_PREFS;
  }
}

export function savePrefs(prefs: LauncherPrefs): void {
  try {
    localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // ignore storage quota errors
  }
}

export function loadProfiles(): Profile[] {
  try {
    const raw = localStorage.getItem(PROFILES_KEY);
    if (!raw) return DEFAULT_PROFILES;
    const parsed = JSON.parse(raw) as Profile[];
    if (!Array.isArray(parsed) || parsed.length === 0) return DEFAULT_PROFILES;
    return parsed.filter((p) => p && p.id && p.name);
  } catch {
    return DEFAULT_PROFILES;
  }
}

export function saveProfiles(profiles: Profile[]): void {
  try {
    localStorage.setItem(PROFILES_KEY, JSON.stringify(profiles));
  } catch {
    // ignore
  }
}

export function loadDockPackages(profileId: string): string[] {
  try {
    const raw = localStorage.getItem(DOCK_PREFIX + profileId);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as string[];
    if (!Array.isArray(parsed)) return [];
    return parsed.map((p) =>
      p === 'com.sachi.iptvplayer' ? 'com.aistudio.streamflix.vxqmrk' : p
    );
  } catch {
    return [];
  }
}

export function saveDockPackages(profileId: string, packages: string[]): void {
  try {
    localStorage.setItem(DOCK_PREFIX + profileId, JSON.stringify([...new Set(packages)]));
  } catch {
    // ignore
  }
}

export function loadHiddenPackages(profileId: string): string[] {
  try {
    const raw = localStorage.getItem(HIDDEN_PREFIX + profileId);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as string[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveHiddenPackages(profileId: string, packages: string[]): void {
  try {
    localStorage.setItem(HIDDEN_PREFIX + profileId, JSON.stringify([...new Set(packages)]));
  } catch {
    // ignore
  }
}

export function loadFolders(): Record<string, string[]> {
  try {
    const raw = localStorage.getItem(FOLDERS_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, string[]>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

export function saveFolders(folders: Record<string, string[]>): void {
  try {
    const cleaned: Record<string, string[]> = {};
    for (const [name, list] of Object.entries(folders)) {
      if (Array.isArray(list) && list.length > 0) cleaned[name] = list;
    }
    localStorage.setItem(FOLDERS_KEY, JSON.stringify(cleaned));
  } catch {
    // ignore
  }
}

export function loadRecents(): string[] {
  try {
    const raw = localStorage.getItem(RECENTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as string[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function saveRecents(recents: string[]): void {
  try {
    localStorage.setItem(RECENTS_KEY, JSON.stringify(recents.slice(0, 18)));
  } catch {
    // ignore
  }
}
