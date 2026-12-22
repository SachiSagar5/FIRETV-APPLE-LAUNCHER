import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FeaturedItem } from '../types';
import { FEATURED_ITEMS } from '../data/catalog';
import { SCREENSAVER_WALLPAPERS } from '../data/wallpapers';
import { Icon } from './Icon';
import {
  NativeStorageEntry,
  NativeStorageRoot,
  copyOrMoveNativeStorageEntry,
  createNativeStorageFolder,
  createNativeTextFile,
  deleteNativeStorageEntry,
  getNativeStoragePreviewUrl,
  getNativeStorageRoots,
  hasNativeFileManager,
  hasNativeStoragePermission,
  listNativeStorageDir,
  openNativeStorageFile,
  readNativeTextFile,
  renameNativeStorageEntry,
  requestNativeStoragePermission,
  subscribeStoragePermissionChange,
  writeNativeTextFile,
} from '../utils/firetvBridge';

type FileKind = 'folder' | 'video' | 'image' | 'audio' | 'text' | 'apk' | 'other';

interface FmEntry {
  id: string;
  name: string;
  parentId: string;
  path?: string;
  kind: FileKind;
  sizeBytes: number;
  updatedAt: number;
  mime?: string;
  childCount?: number;
  textContent?: string;
  mediaUrl?: string;
  featuredItem?: FeaturedItem;
  isSystem?: boolean;
  isLocalUpload?: boolean;
  isNative?: boolean;
}

interface ClipboardItem {
  entry: FmEntry;
  mode: 'copy' | 'move';
}

const FM_STORAGE_KEY = 'tv_launcher_file_manager_v1';
const TEXT_EXT_RE = /\.(txt|md|json|csv|log|srt|xml|ini|cfg|conf|m3u|m3u8|yaml|yml|properties)$/i;

const LAUNCHER_MEDIA_FOLDERS: {
  id: string;
  label: string;
  icon: 'home' | 'tv' | 'download' | 'audio' | 'picture' | 'folder';
}[] = [
  { id: 'root', label: 'Launcher Media', icon: 'home' },
  { id: 'movies', label: 'Movies', icon: 'tv' },
  { id: 'pictures', label: 'Wallpapers (4K)', icon: 'picture' },
  { id: 'downloads', label: 'Downloads', icon: 'download' },
  { id: 'music', label: 'Music', icon: 'audio' },
  { id: 'documents', label: 'Documents', icon: 'folder' },
];

const NATIVE_QUICK_DIRS = ['Download', 'Movies', 'Pictures', 'Music', 'Documents'];

function buildInitialEntries(): FmEntry[] {
  const now = Date.now();
  const baseFolders: FmEntry[] = [
    { id: 'movies', name: 'Movies', parentId: 'root', kind: 'folder', sizeBytes: 0, updatedAt: now - 86_400_000 * 3, isSystem: true },
    { id: 'pictures', name: 'Wallpapers (4K)', parentId: 'root', kind: 'folder', sizeBytes: 0, updatedAt: now - 86_400_000 * 2, isSystem: true },
    { id: 'downloads', name: 'Downloads', parentId: 'root', kind: 'folder', sizeBytes: 0, updatedAt: now - 86_400_000, isSystem: true },
    { id: 'music', name: 'Music', parentId: 'root', kind: 'folder', sizeBytes: 0, updatedAt: now - 86_400_000 * 5, isSystem: true },
    { id: 'documents', name: 'Documents', parentId: 'root', kind: 'folder', sizeBytes: 0, updatedAt: now - 3_600_000 * 4, isSystem: true },
  ];

  const movieEntries: FmEntry[] = FEATURED_ITEMS.map((item, idx) => ({
    id: `sys-movie-${item.id}`,
    name: `${item.title}.mp4`,
    parentId: 'movies',
    kind: 'video',
    sizeBytes: (180 + idx * 46) * 1024 * 1024,
    updatedAt: now - 86_400_000 * (idx + 1),
    mime: 'video/mp4',
    mediaUrl: item.posterUrl,
    featuredItem: item,
    isSystem: true,
  }));

  const wallpaperEntries: FmEntry[] = SCREENSAVER_WALLPAPERS.map((w, idx) => ({
    id: `sys-wp-${w.id}`,
    name: `${w.title}.jpg`,
    parentId: 'pictures',
    kind: 'image',
    sizeBytes: (1.4 + idx * 0.2) * 1024 * 1024,
    updatedAt: now - 3_600_000 * (idx + 2),
    mime: 'image/jpeg',
    mediaUrl: w.url,
    isSystem: true,
  }));

  const docEntries: FmEntry[] = [
    {
      id: 'sys-doc-guide',
      name: 'Launcher Guide.txt',
      parentId: 'documents',
      kind: 'text',
      sizeBytes: 1420,
      updatedAt: now - 3_600_000,
      mime: 'text/plain',
      textContent:
        'TV Launcher File Manager\n\n' +
        '• On Fire TV, switch to Internal Storage or USB to browse and edit real TV files.\n' +
        '• Create folders, create or edit text files, rename, copy, move, or delete items.\n' +
        '• Open Movies or Wallpapers (4K) to play bundled cinema & Aerial wallpapers.\n' +
        '• Tap "Grant Access" if Android prompts for All Files Access permission.',
      isSystem: true,
    },
    {
      id: 'sys-doc-shortcuts',
      name: 'Remote Shortcuts.txt',
      parentId: 'documents',
      kind: 'text',
      sizeBytes: 980,
      updatedAt: now - 7_200_000,
      mime: 'text/plain',
      textContent:
        'Remote & Keyboard Shortcuts\n\n' +
        '• Home — Stay on Launcher Top Shelf\n' +
        '• Double Home — Open 3D App Switcher\n' +
        '• Back / Escape — Close active modal or go back\n' +
        '• Search / — Open Search\n' +
        '• Play/Pause or C — Open Control Center',
      isSystem: true,
    },
  ];

  return [...baseFolders, ...movieEntries, ...wallpaperEntries, ...docEntries];
}

function loadCustomEntries(): FmEntry[] {
  try {
    const raw = localStorage.getItem(FM_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as FmEntry[];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveCustomEntries(entries: FmEntry[]): void {
  try {
    const persistable = entries.filter((e) => !e.isSystem && !e.isLocalUpload && !e.isNative);
    localStorage.setItem(FM_STORAGE_KEY, JSON.stringify(persistable));
  } catch {
    // ignore storage quota errors
  }
}

function detectKindFromNameMime(name: string, mime = '', isDirectory = false): FileKind {
  if (isDirectory) return 'folder';
  if (/\.apk$/i.test(name) || mime === 'application/vnd.android.package-archive') return 'apk';
  if (mime.startsWith('image/') || /\.(jpg|jpeg|png|webp|gif|bmp)$/i.test(name)) return 'image';
  if (mime.startsWith('video/') || /\.(mp4|mkv|mov|avi|webm|m4v)$/i.test(name)) return 'video';
  if (mime.startsWith('audio/') || /\.(mp3|wav|ogg|m4a|flac|aac)$/i.test(name)) return 'audio';
  if (mime.startsWith('text/') || TEXT_EXT_RE.test(name)) return 'text';
  return 'other';
}

function mapNativeEntry(e: NativeStorageEntry, parentPath: string): FmEntry {
  return {
    id: e.path,
    name: e.name,
    parentId: parentPath,
    path: e.path,
    kind: detectKindFromNameMime(e.name, e.mime, e.isDirectory),
    sizeBytes: e.sizeBytes,
    updatedAt: e.updatedAt || Date.now(),
    mime: e.mime,
    childCount: e.childCount,
    isNative: true,
  };
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatShortDate(ts: number): string {
  if (!ts) return '—';
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

interface FileManagerOverlayProps {
  initialPath?: string;
  onOpenAirDrop?: () => void;
  onPlayFeatured: (item: FeaturedItem) => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

export const FileManagerOverlay: React.FC<FileManagerOverlayProps> = ({
  initialPath,
  onOpenAirDrop,
  onPlayFeatured,
  onNotify,
  onClose,
}) => {
  const nativeAvailable = useMemo(() => hasNativeFileManager(), []);
  const [mode, setMode] = useState<'native' | 'virtual'>(nativeAvailable ? 'native' : 'virtual');

  // Native TV storage state
  const [hasPermission, setHasPermission] = useState<boolean>(() =>
    nativeAvailable ? hasNativeStoragePermission() : true
  );
  const [roots, setRoots] = useState<NativeStorageRoot[]>([]);
  const [nativePath, setNativePath] = useState<string>(initialPath || '');
  const [nativeEntries, setNativeEntries] = useState<FmEntry[]>([]);
  const [nativeError, setNativeError] = useState<string | null>(null);

  // Virtual / Launcher Media state
  const [virtualEntries, setVirtualEntries] = useState<FmEntry[]>(() => [
    ...buildInitialEntries(),
    ...loadCustomEntries(),
  ]);
  const [currentFolderId, setCurrentFolderId] = useState<string>('root');

  // Shared UI state
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [sortBy, setSortBy] = useState<'name' | 'size' | 'date'>('name');
  const [clipboard, setClipboard] = useState<ClipboardItem | null>(null);

  // Dialog states
  const [previewEntry, setPreviewEntry] = useState<FmEntry | null>(null);
  const [editorState, setEditorState] = useState<{
    isNew: boolean;
    entry?: FmEntry;
    name: string;
    content: string;
  } | null>(null);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [renameTarget, setRenameTarget] = useState<FmEntry | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const [deleteTarget, setDeleteTarget] = useState<FmEntry | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const blobUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    saveCustomEntries(virtualEntries);
  }, [virtualEntries]);

  useEffect(() => {
    const urls = blobUrlsRef.current;
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const refreshNativeRootsAndDir = useCallback(
    (targetPath?: string) => {
      if (!nativeAvailable) return;
      const perm = hasNativeStoragePermission();
      setHasPermission(perm);
      const nextRoots = getNativeStorageRoots();
      setRoots(nextRoots);
      const resolvedPath = targetPath || nativePath || nextRoots[0]?.path || '';
      if (!resolvedPath) {
        setNativeEntries([]);
        setNativeError(perm ? 'No accessible TV storage found.' : 'Grant storage access to browse TV files.');
        return;
      }
      setNativePath(resolvedPath);
      const res = listNativeStorageDir(resolvedPath);
      if (res.ok && res.entries) {
        setNativeEntries(res.entries.map((e) => mapNativeEntry(e, resolvedPath)));
        setNativeError(null);
      } else {
        setNativeEntries([]);
        setNativeError(res.error || 'Could not read folder.');
      }
    },
    [nativeAvailable, nativePath]
  );

  useEffect(() => {
    if (!nativeAvailable) return;
    refreshNativeRootsAndDir();
    return subscribeStoragePermissionChange(() => {
      refreshNativeRootsAndDir();
    });
  }, [nativeAvailable, refreshNativeRootsAndDir]);

  // Escape / Back closes inner modals first before closing the File Manager
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== 'Escape' && e.key !== 'GoBack' && e.key !== 'BrowserBack') return;
      if (deleteTarget) {
        e.preventDefault();
        e.stopPropagation();
        setDeleteTarget(null);
      } else if (editorState) {
        e.preventDefault();
        e.stopPropagation();
        setEditorState(null);
      } else if (renameTarget) {
        e.preventDefault();
        e.stopPropagation();
        setRenameTarget(null);
      } else if (newFolderOpen) {
        e.preventDefault();
        e.stopPropagation();
        setNewFolderOpen(false);
      } else if (previewEntry) {
        e.preventDefault();
        e.stopPropagation();
        setPreviewEntry(null);
      }
    };
    window.addEventListener('keydown', onKey, { capture: true });
    return () => window.removeEventListener('keydown', onKey, { capture: true });
  }, [deleteTarget, editorState, renameTarget, newFolderOpen, previewEntry]);

  const activeRoot = useMemo(() => {
    if (mode !== 'native') return null;
    return (
      roots.find((r) => nativePath === r.path || nativePath.startsWith(`${r.path}/`)) ||
      roots[0] ||
      null
    );
  }, [mode, roots, nativePath]);

  const nativeBreadcrumbs = useMemo(() => {
    if (!activeRoot || !nativePath) return [];
    const rel = nativePath.startsWith(activeRoot.path)
      ? nativePath.slice(activeRoot.path.length).replace(/^\/+/, '')
      : '';
    const parts = rel ? rel.split('/').filter(Boolean) : [];
    const trail: { id: string; name: string }[] = [{ id: activeRoot.path, name: activeRoot.name }];
    let acc = activeRoot.path;
    for (const part of parts) {
      acc = `${acc}/${part}`;
      trail.push({ id: acc, name: part });
    }
    return trail;
  }, [activeRoot, nativePath]);

  const virtualBreadcrumbs = useMemo(() => {
    const trail: { id: string; name: string }[] = [];
    let cursor: string | null = currentFolderId;
    const guard = new Set<string>();
    while (cursor && cursor !== 'root' && !guard.has(cursor)) {
      guard.add(cursor);
      const node = virtualEntries.find((e) => e.id === cursor);
      if (!node) break;
      trail.unshift({ id: node.id, name: node.name });
      cursor = node.parentId;
    }
    return [{ id: 'root', name: 'Launcher Media' }, ...trail];
  }, [currentFolderId, virtualEntries]);

  const breadcrumbs = mode === 'native' ? nativeBreadcrumbs : virtualBreadcrumbs;
  const currentFolderLabel = breadcrumbs[breadcrumbs.length - 1]?.name || 'Storage';

  const canGoUp =
    mode === 'native'
      ? Boolean(activeRoot && nativePath && nativePath !== activeRoot.path)
      : currentFolderId !== 'root';

  const goUp = () => {
    setQuery('');
    if (mode === 'native') {
      if (nativeBreadcrumbs.length > 1) {
        refreshNativeRootsAndDir(nativeBreadcrumbs[nativeBreadcrumbs.length - 2].id);
      }
    } else if (virtualBreadcrumbs.length > 1) {
      setCurrentFolderId(virtualBreadcrumbs[virtualBreadcrumbs.length - 2].id);
    }
  };

  const visibleEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list =
      mode === 'native'
        ? nativeEntries.filter((e) => (!q ? true : e.name.toLowerCase().includes(q)))
        : virtualEntries.filter((e) =>
            q ? e.name.toLowerCase().includes(q) : e.parentId === currentFolderId
          );

    return [...list].sort((a, b) => {
      if (a.kind === 'folder' && b.kind !== 'folder') return -1;
      if (a.kind !== 'folder' && b.kind === 'folder') return 1;
      if (sortBy === 'size') return b.sizeBytes - a.sizeBytes;
      if (sortBy === 'date') return b.updatedAt - a.updatedAt;
      return a.name.localeCompare(b.name);
    });
  }, [mode, nativeEntries, virtualEntries, currentFolderId, query, sortBy]);

  const countVirtualChildren = (folderId: string) =>
    virtualEntries.filter((e) => e.parentId === folderId).length;

  const totalUsedVirtual = useMemo(
    () => virtualEntries.reduce((sum, e) => sum + (e.kind === 'folder' ? 0 : e.sizeBytes), 0),
    [virtualEntries]
  );

  const storageSummary = useMemo(() => {
    if (mode === 'native' && activeRoot && activeRoot.totalBytes > 0) {
      const used = Math.max(0, activeRoot.totalBytes - activeRoot.freeBytes);
      return {
        label: `${formatBytes(used)} / ${formatBytes(activeRoot.totalBytes)}`,
        sub: `${formatBytes(activeRoot.freeBytes)} free`,
        pct: Math.max(3, Math.min(98, (used / activeRoot.totalBytes) * 100)),
      };
    }
    const cap = 16 * 1024 * 1024 * 1024;
    return {
      label: `${formatBytes(totalUsedVirtual)} / 16 GB`,
      sub: mode === 'native' ? 'TV storage details unavailable' : 'Browser preview storage',
      pct: Math.max(4, Math.min(96, (totalUsedVirtual / cap) * 100)),
    };
  }, [mode, activeRoot, totalUsedVirtual]);

  // ── Actions ──

  const handleRequestPermission = () => {
    const ok = requestNativeStoragePermission();
    onNotify(ok ? 'Enable "All files access" for TV Launcher' : 'Could not open storage permission settings');
  };

  const handleImportFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    files.forEach((file) => {
      const kind = detectKindFromNameMime(file.name, file.type);
      const id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      if (kind === 'text') {
        const reader = new FileReader();
        reader.onload = () => {
          setVirtualEntries((prev) => [
            ...prev,
            {
              id,
              name: file.name,
              parentId: currentFolderId,
              kind,
              sizeBytes: file.size,
              updatedAt: file.lastModified || Date.now(),
              mime: file.type || 'text/plain',
              textContent: typeof reader.result === 'string' ? reader.result : '',
            },
          ]);
        };
        reader.readAsText(file);
      } else {
        const url = URL.createObjectURL(file);
        blobUrlsRef.current.push(url);
        setVirtualEntries((prev) => [
          ...prev,
          {
            id,
            name: file.name,
            parentId: currentFolderId,
            kind,
            sizeBytes: file.size,
            updatedAt: file.lastModified || Date.now(),
            mime: file.type,
            mediaUrl: url,
            isLocalUpload: true,
          },
        ]);
      }
    });
    e.target.value = '';
    onNotify(`Added ${files.length} ${files.length === 1 ? 'file' : 'files'} to ${currentFolderLabel}`);
  };

  const handleCreateFolder = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = newFolderName.trim();
    if (!clean) return;
    if (mode === 'native') {
      const res = createNativeStorageFolder(nativePath, clean);
      if (!res.ok) {
        onNotify(res.error || 'Could not create folder');
        return;
      }
      refreshNativeRootsAndDir(nativePath);
    } else {
      setVirtualEntries((prev) => [
        ...prev,
        {
          id: `fld-${Date.now()}`,
          name: clean,
          parentId: currentFolderId,
          kind: 'folder',
          sizeBytes: 0,
          updatedAt: Date.now(),
        },
      ]);
    }
    setNewFolderName('');
    setNewFolderOpen(false);
    onNotify(`Created folder "${clean}"`);
  };

  const handleSaveEditor = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editorState) return;
    const cleanName = editorState.name.trim();
    if (!cleanName) {
      onNotify('Enter a file name');
      return;
    }

    if (mode === 'native') {
      if (editorState.isNew) {
        const res = createNativeTextFile(nativePath, cleanName, editorState.content);
        if (!res.ok) {
          onNotify(res.error || 'Failed to create file');
          return;
        }
        refreshNativeRootsAndDir(nativePath);
        onNotify(`Created "${cleanName}"`);
      } else if (editorState.entry?.path) {
        const res = writeNativeTextFile(editorState.entry.path, editorState.content);
        if (!res.ok) {
          onNotify(res.error || 'Failed to save file');
          return;
        }
        refreshNativeRootsAndDir(nativePath);
        onNotify(`Saved "${editorState.entry.name}"`);
      }
    } else {
      const bytes = new Blob([editorState.content]).size;
      if (editorState.isNew) {
        setVirtualEntries((prev) => [
          ...prev,
          {
            id: `txt-${Date.now()}`,
            name: cleanName,
            parentId: currentFolderId,
            kind: 'text',
            sizeBytes: bytes,
            updatedAt: Date.now(),
            mime: 'text/plain',
            textContent: editorState.content,
          },
        ]);
        onNotify(`Created "${cleanName}"`);
      } else if (editorState.entry) {
        setVirtualEntries((prev) =>
          prev.map((item) =>
            item.id === editorState.entry!.id
              ? { ...item, name: cleanName, textContent: editorState.content, sizeBytes: bytes, updatedAt: Date.now() }
              : item
          )
        );
        onNotify(`Saved "${cleanName}"`);
      }
    }
    setEditorState(null);
  };

  const handleRenameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget) return;
    const clean = renameValue.trim();
    if (!clean) return;
    if (mode === 'native' && renameTarget.path) {
      const res = renameNativeStorageEntry(renameTarget.path, clean);
      if (!res.ok) {
        onNotify(res.error || 'Rename failed');
        return;
      }
      refreshNativeRootsAndDir(nativePath);
    } else {
      setVirtualEntries((prev) =>
        prev.map((item) => (item.id === renameTarget.id ? { ...item, name: clean, updatedAt: Date.now() } : item))
      );
    }
    onNotify(`Renamed to "${clean}"`);
    setRenameTarget(null);
    setRenameValue('');
  };

  const handleConfirmDelete = () => {
    const entry = deleteTarget;
    if (!entry) return;
    setDeleteTarget(null);
    if (entry.isSystem) {
      onNotify('Built-in launcher items cannot be deleted');
      return;
    }
    if (mode === 'native' && entry.path) {
      const res = deleteNativeStorageEntry(entry.path);
      if (!res.ok) {
        onNotify(res.error || 'Delete failed');
        return;
      }
      if (clipboard?.entry.path === entry.path) setClipboard(null);
      refreshNativeRootsAndDir(nativePath);
    } else {
      const toRemove = new Set<string>([entry.id]);
      if (entry.kind === 'folder') {
        let changed = true;
        while (changed) {
          changed = false;
          for (const item of virtualEntries) {
            if (toRemove.has(item.parentId) && !toRemove.has(item.id)) {
              toRemove.add(item.id);
              changed = true;
            }
          }
        }
      }
      setVirtualEntries((prev) => prev.filter((item) => !toRemove.has(item.id)));
      if (clipboard && toRemove.has(clipboard.entry.id)) setClipboard(null);
    }
    if (previewEntry?.id === entry.id) setPreviewEntry(null);
    onNotify(`Deleted "${entry.name}"`);
  };

  const handlePaste = () => {
    if (!clipboard) return;
    if (mode === 'native' && clipboard.entry.isNative && clipboard.entry.path) {
      const res = copyOrMoveNativeStorageEntry(
        clipboard.entry.path,
        nativePath,
        clipboard.mode === 'move'
      );
      if (!res.ok) {
        onNotify(res.error || 'Paste failed');
        return;
      }
      onNotify(
        `${clipboard.mode === 'move' ? 'Moved' : 'Copied'} "${clipboard.entry.name}" here`
      );
      if (clipboard.mode === 'move') setClipboard(null);
      refreshNativeRootsAndDir(nativePath);
      return;
    }

    if (mode === 'virtual' && !clipboard.entry.isNative) {
      if (clipboard.mode === 'move') {
        if (clipboard.entry.id === currentFolderId) {
          onNotify('Cannot move a folder into itself');
          return;
        }
        setVirtualEntries((prev) =>
          prev.map((item) =>
            item.id === clipboard.entry.id ? { ...item, parentId: currentFolderId, updatedAt: Date.now() } : item
          )
        );
        onNotify(`Moved "${clipboard.entry.name}" here`);
        setClipboard(null);
      } else {
        setVirtualEntries((prev) => [
          ...prev,
          {
            ...clipboard.entry,
            id: `copy-${Date.now()}`,
            name: `${clipboard.entry.name.replace(/(\.[^.]+)?$/, ' copy$1')}`,
            parentId: currentFolderId,
            updatedAt: Date.now(),
            isSystem: false,
          },
        ]);
        onNotify(`Copied "${clipboard.entry.name}" here`);
      }
    }
  };

  const openEntry = (entry: FmEntry) => {
    if (entry.kind === 'folder') {
      setQuery('');
      if (mode === 'native' && entry.path) {
        refreshNativeRootsAndDir(entry.path);
      } else {
        setCurrentFolderId(entry.id);
      }
      return;
    }
    if (entry.featuredItem) {
      onPlayFeatured(entry.featuredItem);
      return;
    }
    if (entry.isNative && entry.path) {
      if (entry.kind === 'text') {
        const res = readNativeTextFile(entry.path);
        if (!res.ok) {
          onNotify(res.error || 'Could not open file');
          return;
        }
        setEditorState({ isNew: false, entry, name: entry.name, content: res.content ?? '' });
        return;
      }
      if (entry.kind === 'apk') {
        const ok = openNativeStorageFile(entry.path);
        if (!ok) onNotify('No installer available for APK');
        return;
      }
      const url = getNativeStoragePreviewUrl(entry.path);
      setPreviewEntry({ ...entry, mediaUrl: url || undefined });
      return;
    }
    if (entry.kind === 'text' && !entry.isSystem) {
      setEditorState({
        isNew: false,
        entry,
        name: entry.name,
        content: entry.textContent ?? '',
      });
      return;
    }
    setPreviewEntry(entry);
  };

  const kindColor = (kind: FileKind): string => {
    switch (kind) {
      case 'folder': return '#3B82F6';
      case 'video': return '#A855F7';
      case 'image': return '#10B981';
      case 'audio': return '#F97316';
      case 'text': return '#EAB308';
      case 'apk': return '#22C55E';
      default: return '#94A3B8';
    }
  };

  const kindIcon = (kind: FileKind) => {
    switch (kind) {
      case 'folder': return 'folder' as const;
      case 'video': return 'play' as const;
      case 'image': return 'picture' as const;
      case 'audio': return 'audio' as const;
      case 'text': return 'info' as const;
      case 'apk': return 'download' as const;
      default: return 'download' as const;
    }
  };

  const primaryRootPath = roots.find((r) => r.isPrimary)?.path || roots[0]?.path || '';

  return (
    <div
      data-remote-scope="true"
      className="settings-surface fixed inset-0 z-50 flex animate-overlay-in"
    >
      {/* Hidden local file picker for browser preview mode */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        onChange={handleImportFiles}
        className="hidden"
      />

      {/* Sidebar */}
      <aside className="relative z-10 hidden md:flex w-[260px] shrink-0 flex-col border-r border-white/10 bg-black/15 px-4 py-6">
        <div className="flex items-center gap-3 px-2">
          <div className="settings-icon-badge flex h-10 w-10 items-center justify-center rounded-[12px]">
            <Icon name="folder" size={20} color="#FFFFFF" />
          </div>
          <div>
            <h2 className="font-display text-[17px] font-bold leading-tight">File Manager</h2>
            <p className="theme-muted-text text-[11px]">
              {mode === 'native' ? 'Fire TV Storage' : 'Launcher Media'}
            </p>
          </div>
        </div>

        <nav className="no-scrollbar mt-6 flex flex-1 flex-col gap-1 overflow-y-auto" aria-label="Storage locations">
          {nativeAvailable && (
            <>
              <div className="theme-muted-text px-3 pb-1 text-[10.5px] font-semibold uppercase tracking-wider">
                TV Storage
              </div>
              {roots.map((root) => {
                const active = mode === 'native' && nativePath === root.path;
                return (
                  <button
                    key={root.path}
                    type="button"
                    onClick={() => {
                      setMode('native');
                      setQuery('');
                      refreshNativeRootsAndDir(root.path);
                    }}
                    className={`flex w-full items-center justify-between rounded-[12px] px-3 py-2.5 text-[13.5px] font-medium transition-all duration-150 cursor-pointer ${
                      active ? 'glass-pill-active shadow-md' : 'glass-pill-interactive opacity-85 hover:opacity-100'
                    }`}
                  >
                    <span className="flex items-center gap-2.5 truncate">
                      <Icon name={root.isPrimary ? 'home' : 'download'} size={16} />
                      <span className="truncate">{root.name}</span>
                    </span>
                  </button>
                );
              })}

              {primaryRootPath &&
                NATIVE_QUICK_DIRS.map((sub) => {
                  const subPath = `${primaryRootPath}/${sub}`;
                  const active = mode === 'native' && nativePath === subPath;
                  const icon =
                    sub === 'Movies'
                      ? 'tv'
                      : sub === 'Pictures'
                      ? 'picture'
                      : sub === 'Download'
                      ? 'download'
                      : sub === 'Music'
                      ? 'audio'
                      : 'folder';
                  return (
                    <button
                      key={subPath}
                      type="button"
                      onClick={() => {
                        setMode('native');
                        setQuery('');
                        refreshNativeRootsAndDir(subPath);
                      }}
                      className={`flex w-full items-center gap-2.5 rounded-[12px] px-3 py-2 text-[13px] font-medium transition-all duration-150 cursor-pointer ${
                        active ? 'glass-pill-active shadow-md' : 'glass-pill-interactive opacity-80 hover:opacity-100'
                      }`}
                    >
                      <Icon name={icon} size={15} />
                      <span className="truncate">{sub}</span>
                    </button>
                  );
                })}

              <div className="theme-muted-text mt-4 px-3 pb-1 text-[10.5px] font-semibold uppercase tracking-wider">
                Built-In
              </div>
            </>
          )}

          {LAUNCHER_MEDIA_FOLDERS.map((loc) => {
            const active = mode === 'virtual' && currentFolderId === loc.id && !query.trim();
            const count = countVirtualChildren(loc.id);
            return (
              <button
                key={loc.id}
                type="button"
                onClick={() => {
                  setMode('virtual');
                  setQuery('');
                  setCurrentFolderId(loc.id);
                }}
                className={`flex w-full items-center justify-between rounded-[12px] px-3 py-2 text-[13px] font-medium transition-all duration-150 cursor-pointer ${
                  active ? 'glass-pill-active shadow-md' : 'glass-pill-interactive opacity-80 hover:opacity-100'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon name={loc.icon} size={16} />
                  <span className="truncate">{loc.label}</span>
                </span>
                <span className="tabular-nums text-[11px] opacity-60">{count}</span>
              </button>
            );
          })}
        </nav>

        {/* Storage summary */}
        <div className="glass-pill mt-4 rounded-[14px] p-3.5">
          <div className="flex items-center justify-between text-[12px]">
            <span className="font-semibold">Storage</span>
            <span className="theme-muted-text tabular-nums">{storageSummary.label}</span>
          </div>
          <div className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-black/25">
            <div
              className="h-full rounded-full transition-all duration-500"
              style={{ width: `${storageSummary.pct}%`, background: 'var(--accent)' }}
            />
          </div>
          <p className="theme-muted-text mt-2 text-[11px]">{storageSummary.sub}</p>
        </div>
      </aside>

      {/* Main Browser Area */}
      <div className="relative z-10 flex min-w-0 flex-1 flex-col">
        {/* Header Toolbar */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-6 md:px-8 py-4">
          <div className="flex items-center gap-3 min-w-0">
            {canGoUp && (
              <button
                type="button"
                aria-label="Go up a folder"
                onClick={goUp}
                className="glass-pill glass-circle-interactive flex h-9 w-9 shrink-0 items-center justify-center rounded-full cursor-pointer"
              >
                <Icon name="chevron-left" size={17} />
              </button>
            )}
            <div className="min-w-0">
              <div className="theme-muted-text flex flex-wrap items-center gap-1 text-[12px]">
                {breadcrumbs.map((crumb, i) => (
                  <React.Fragment key={crumb.id}>
                    {i > 0 && <Icon name="chevron-right" size={12} />}
                    <button
                      type="button"
                      onClick={() => {
                        setQuery('');
                        if (mode === 'native') refreshNativeRootsAndDir(crumb.id);
                        else setCurrentFolderId(crumb.id);
                      }}
                      className={`truncate hover:opacity-100 cursor-pointer ${
                        i === breadcrumbs.length - 1 ? 'font-semibold opacity-100' : 'opacity-75'
                      }`}
                    >
                      {crumb.name}
                    </button>
                  </React.Fragment>
                ))}
              </div>
              <h1 className="mt-0.5 truncate font-display text-[22px] font-bold tracking-tight">
                {query.trim() ? `Search: “${query.trim()}”` : currentFolderLabel}
              </h1>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="glass-pill flex items-center gap-2 rounded-full px-3.5 py-1.5">
              <Icon name="search" size={15} />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter files"
                className="w-24 sm:w-36 bg-transparent text-[13px] placeholder:opacity-50 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => setNewFolderOpen(true)}
              className="glass-pill glass-pill-interactive flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium cursor-pointer whitespace-nowrap"
            >
              <Icon name="plus" size={15} />
              <span>New Folder</span>
            </button>

            {onOpenAirDrop && (
              <button
                type="button"
                onClick={onOpenAirDrop}
                className="glass-pill glass-pill-interactive flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium cursor-pointer whitespace-nowrap"
              >
                <Icon name="airdrop" size={15} />
                <span>AirDrop</span>
              </button>
            )}

            <button
              type="button"
              onClick={() =>
                setEditorState({ isNew: true, name: 'note.txt', content: '' })
              }
              className="glass-pill glass-pill-interactive flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium cursor-pointer whitespace-nowrap"
            >
              <Icon name="info" size={15} />
              <span>New File</span>
            </button>

            {mode === 'native' ? (
              <button
                type="button"
                onClick={() => refreshNativeRootsAndDir(nativePath)}
                className="glass-pill glass-pill-interactive rounded-full px-3 py-1.5 text-[12px] font-medium cursor-pointer whitespace-nowrap"
              >
                Refresh
              </button>
            ) : (
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="glass-pill-active flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-semibold cursor-pointer whitespace-nowrap"
              >
                <Icon name="download" size={15} />
                <span>Import</span>
              </button>
            )}

            <button
              type="button"
              aria-label="Cycle sort order"
              onClick={() =>
                setSortBy((s) => (s === 'name' ? 'date' : s === 'date' ? 'size' : 'name'))
              }
              className="glass-pill glass-pill-interactive rounded-full px-3 py-1.5 text-[12px] font-medium cursor-pointer capitalize whitespace-nowrap"
            >
              Sort: {sortBy}
            </button>

            <button
              type="button"
              aria-label={viewMode === 'grid' ? 'Switch to list view' : 'Switch to grid view'}
              onClick={() => setViewMode((v) => (v === 'grid' ? 'list' : 'grid'))}
              className="glass-pill glass-pill-interactive rounded-full px-3 py-1.5 text-[12px] font-medium cursor-pointer whitespace-nowrap"
            >
              {viewMode === 'grid' ? 'List' : 'Grid'}
            </button>

            <button
              type="button"
              aria-label="Close file manager"
              onClick={onClose}
              className="glass-pill glass-circle-interactive flex h-9 w-9 items-center justify-center rounded-full cursor-pointer"
            >
              <Icon name="close" size={17} />
            </button>
          </div>
        </header>

        {/* Storage permission banner on Fire TV / Android */}
        {mode === 'native' && !hasPermission && (
          <div className="mx-6 md:mx-8 mt-4 flex flex-wrap items-center justify-between gap-3 rounded-[16px] border border-amber-400/40 bg-amber-500/15 px-4 py-3">
            <div className="flex items-center gap-3 min-w-0">
              <Icon name="warning" size={20} color="#FBBF24" />
              <div className="text-[13px]">
                <span className="font-semibold">Storage Access Required:</span>{' '}
                <span className="opacity-85">
                  Allow All Files Access so the File Manager can browse and edit your TV files.
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={handleRequestPermission}
              className="glass-pill-active rounded-full px-4 py-1.5 text-[12.5px] font-semibold cursor-pointer whitespace-nowrap"
            >
              Grant Access
            </button>
          </div>
        )}

        {/* Active Copy / Move clipboard bar */}
        {clipboard && (
          <div className="mx-6 md:mx-8 mt-3 flex flex-wrap items-center justify-between gap-3 rounded-[14px] glass-pill px-4 py-2.5 text-[13px]">
            <span className="truncate">
              {clipboard.mode === 'move' ? 'Ready to move: ' : 'Ready to copy: '}
              <strong>{clipboard.entry.name}</strong>
            </span>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={handlePaste}
                className="glass-pill-active rounded-full px-4 py-1 text-[12px] font-semibold cursor-pointer"
              >
                Paste Here
              </button>
              <button
                type="button"
                onClick={() => setClipboard(null)}
                className="glass-pill glass-pill-interactive rounded-full px-3 py-1 text-[12px] cursor-pointer"
              >
                Cancel
              </button>
            </div>
          </div>
        )}

        {/* Mobile / compact location chips */}
        <div className="no-scrollbar flex md:hidden items-center gap-2 overflow-x-auto border-b border-white/10 px-6 py-2.5">
          {nativeAvailable &&
            roots.map((r) => (
              <button
                key={r.path}
                type="button"
                onClick={() => {
                  setMode('native');
                  setQuery('');
                  refreshNativeRootsAndDir(r.path);
                }}
                className={`rounded-full px-3 py-1 text-[12px] font-medium whitespace-nowrap cursor-pointer ${
                  mode === 'native' && nativePath.startsWith(r.path)
                    ? 'glass-pill-active'
                    : 'glass-pill'
                }`}
              >
                {r.name}
              </button>
            ))}
          {LAUNCHER_MEDIA_FOLDERS.map((loc) => (
            <button
              key={loc.id}
              type="button"
              onClick={() => {
                setMode('virtual');
                setQuery('');
                setCurrentFolderId(loc.id);
              }}
              className={`rounded-full px-3 py-1 text-[12px] font-medium whitespace-nowrap cursor-pointer ${
                mode === 'virtual' && currentFolderId === loc.id && !query.trim()
                  ? 'glass-pill-active'
                  : 'glass-pill'
              }`}
            >
              {loc.label}
            </button>
          ))}
        </div>

        {/* File listing */}
        <div className="no-scrollbar flex-1 overflow-y-auto px-6 md:px-8 py-6">
          {mode === 'native' && nativeError && visibleEntries.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center gap-3 text-center">
              <Icon name="warning" size={36} color="#FBBF24" />
              <p className="text-[15px] opacity-85">{nativeError}</p>
              {!hasPermission && (
                <button
                  type="button"
                  onClick={handleRequestPermission}
                  className="glass-pill-active mt-1 rounded-full px-5 py-2 text-[13px] font-semibold cursor-pointer"
                >
                  Grant Storage Access
                </button>
              )}
            </div>
          ) : visibleEntries.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center gap-3 text-center">
              <Icon name="folder" size={38} />
              <p className="theme-muted-text text-[15px]">
                {query.trim() ? 'No matching files or folders.' : 'This folder is empty.'}
              </p>
              {!query.trim() && (
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setNewFolderOpen(true)}
                    className="glass-pill glass-pill-interactive rounded-full px-4 py-2 text-[13px] font-medium cursor-pointer"
                  >
                    New Folder
                  </button>
                  <button
                    type="button"
                    onClick={() => setEditorState({ isNew: true, name: 'note.txt', content: '' })}
                    className="glass-pill glass-pill-interactive rounded-full px-4 py-2 text-[13px] font-medium cursor-pointer"
                  >
                    New File
                  </button>
                </div>
              )}
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
              {visibleEntries.map((entry, idx) => (
                <div
                  key={entry.id}
                  style={{ animationDelay: `${Math.min(idx * 16, 180)}ms` }}
                  className="glass-pill animate-apple-card-in group relative flex flex-col overflow-hidden rounded-[16px] transition-transform duration-200 hover:-translate-y-0.5"
                >
                  <button
                    type="button"
                    onClick={() => openEntry(entry)}
                    onContextMenu={(e) => {
                      if (!entry.isSystem) {
                        e.preventDefault();
                        setRenameTarget(entry);
                        setRenameValue(entry.name);
                      }
                    }}
                    className="flex flex-1 flex-col text-left cursor-pointer focus:outline-none focus-visible:ring-2 focus-visible:ring-white rounded-[16px]"
                  >
                    <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden bg-black/25">
                      {(entry.kind === 'image' || (entry.kind === 'video' && entry.featuredItem)) && entry.mediaUrl ? (
                        <img
                          src={entry.mediaUrl}
                          alt={entry.name}
                          loading="lazy"
                          decoding="async"
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div
                          className="flex h-14 w-14 items-center justify-center rounded-[16px] shadow-lg"
                          style={{
                            backgroundColor: `${kindColor(entry.kind)}33`,
                            border: `1px solid ${kindColor(entry.kind)}66`,
                          }}
                        >
                          <Icon name={kindIcon(entry.kind)} size={28} color={kindColor(entry.kind)} />
                        </div>
                      )}
                      {entry.kind === 'video' && (
                        <span className="absolute inset-0 flex items-center justify-center bg-black/25">
                          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white/90 text-[#0D1322] shadow-lg">
                            <Icon name="play" size={16} color="#0D1322" />
                          </span>
                        </span>
                      )}
                    </div>
                    <div className="p-3">
                      <div className="truncate text-[13px] font-semibold">{entry.name}</div>
                      <div className="theme-muted-text mt-0.5 flex items-center justify-between text-[11px]">
                        <span>
                          {entry.kind === 'folder'
                            ? `${entry.isNative ? entry.childCount ?? 0 : countVirtualChildren(entry.id)} items`
                            : formatBytes(entry.sizeBytes)}
                        </span>
                        <span className="uppercase">{entry.kind}</span>
                      </div>
                    </div>
                  </button>

                  {!entry.isSystem && (
                    <div className="flex items-center justify-end gap-1 border-t border-white/10 px-2 py-1.5">
                      <button
                        type="button"
                        aria-label={`Copy ${entry.name}`}
                        onClick={() => setClipboard({ entry, mode: 'copy' })}
                        className="rounded-full px-2 py-0.5 text-[10.5px] font-medium opacity-80 hover:opacity-100 hover:bg-white/15 cursor-pointer"
                      >
                        Copy
                      </button>
                      <button
                        type="button"
                        aria-label={`Move ${entry.name}`}
                        onClick={() => setClipboard({ entry, mode: 'move' })}
                        className="rounded-full px-2 py-0.5 text-[10.5px] font-medium opacity-80 hover:opacity-100 hover:bg-white/15 cursor-pointer"
                      >
                        Cut
                      </button>
                      <button
                        type="button"
                        aria-label={`Rename ${entry.name}`}
                        onClick={() => {
                          setRenameTarget(entry);
                          setRenameValue(entry.name);
                        }}
                        className="rounded-full px-2 py-0.5 text-[10.5px] font-medium opacity-80 hover:opacity-100 hover:bg-white/15 cursor-pointer"
                      >
                        Rename
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${entry.name}`}
                        onClick={() => setDeleteTarget(entry)}
                        className="rounded-full px-2 py-0.5 text-[10.5px] font-medium text-red-400 hover:bg-red-500 hover:text-white cursor-pointer"
                      >
                        Del
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="glass-pill overflow-hidden rounded-[16px]">
              <div className="theme-muted-text grid grid-cols-[1fr_92px_118px_210px] gap-3 border-b border-white/10 px-4 py-2.5 text-[11px] font-semibold uppercase tracking-wide">
                <span>Name</span>
                <span>Size</span>
                <span>Modified</span>
                <span className="text-right">Actions</span>
              </div>
              {visibleEntries.map((entry) => (
                <div
                  key={entry.id}
                  onClick={() => openEntry(entry)}
                  className="grid grid-cols-[1fr_92px_118px_210px] items-center gap-3 border-b border-white/10 px-4 py-3 text-[13px] transition-colors hover:bg-white/10 cursor-pointer last:border-b-0"
                >
                  <span className="flex items-center gap-3 truncate">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px]"
                      style={{ backgroundColor: `${kindColor(entry.kind)}2E` }}
                    >
                      <Icon name={kindIcon(entry.kind)} size={16} color={kindColor(entry.kind)} />
                    </span>
                    <span className="truncate font-medium">{entry.name}</span>
                  </span>
                  <span className="theme-muted-text tabular-nums">
                    {entry.kind === 'folder'
                      ? `${entry.isNative ? entry.childCount ?? 0 : countVirtualChildren(entry.id)} items`
                      : formatBytes(entry.sizeBytes)}
                  </span>
                  <span className="theme-muted-text">{formatShortDate(entry.updatedAt)}</span>
                  <span className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                    {!entry.isSystem ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setClipboard({ entry, mode: 'copy' })}
                          className="rounded-full bg-white/10 px-2 py-1 text-[11px] hover:bg-white/25 cursor-pointer"
                        >
                          Copy
                        </button>
                        <button
                          type="button"
                          onClick={() => setClipboard({ entry, mode: 'move' })}
                          className="rounded-full bg-white/10 px-2 py-1 text-[11px] hover:bg-white/25 cursor-pointer"
                        >
                          Cut
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setRenameTarget(entry);
                            setRenameValue(entry.name);
                          }}
                          className="rounded-full bg-white/10 px-2 py-1 text-[11px] hover:bg-white/25 cursor-pointer"
                        >
                          Rename
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(entry)}
                          className="rounded-full bg-red-500/20 px-2 py-1 text-[11px] text-red-300 hover:bg-red-500 hover:text-white cursor-pointer"
                        >
                          Del
                        </button>
                      </>
                    ) : (
                      <span className="theme-muted-text text-[11px]">Open</span>
                    )}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* New Folder Dialog */}
      {newFolderOpen && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={() => setNewFolderOpen(false)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleCreateFolder}
            className="glass-pill-menu w-[380px] max-w-[92vw] rounded-[20px] p-6"
          >
            <h3 className="font-display text-[19px] font-bold">New Folder</h3>
            <input
              autoFocus
              type="text"
              value={newFolderName}
              onChange={(e) => setNewFolderName(e.target.value)}
              placeholder="Folder name"
              className="mt-4 w-full rounded-[12px] bg-white px-4 py-2.5 text-[14px] font-medium text-[#111116] placeholder-[#111116]/45 focus:outline-none"
            />
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setNewFolderOpen(false)}
                className="glass-pill glass-pill-interactive rounded-full px-4 py-2 text-[13px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="glass-pill-active rounded-full px-5 py-2 text-[13px] font-semibold cursor-pointer"
              >
                Create
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Rename Dialog */}
      {renameTarget && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/60 backdrop-blur-sm"
          onClick={() => setRenameTarget(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleRenameSubmit}
            className="glass-pill-menu w-[380px] max-w-[92vw] rounded-[20px] p-6"
          >
            <h3 className="font-display text-[19px] font-bold">Rename</h3>
            <input
              autoFocus
              type="text"
              value={renameValue}
              onChange={(e) => setRenameValue(e.target.value)}
              className="mt-4 w-full rounded-[12px] bg-white px-4 py-2.5 text-[14px] font-medium text-[#111116] focus:outline-none"
            />
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRenameTarget(null)}
                className="glass-pill glass-pill-interactive rounded-full px-4 py-2 text-[13px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="glass-pill-active rounded-full px-5 py-2 text-[13px] font-semibold cursor-pointer"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div
          className="fixed inset-0 z-[80] flex items-center justify-center bg-black/65 backdrop-blur-sm"
          onClick={() => setDeleteTarget(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-pill-menu w-[400px] max-w-[92vw] rounded-[20px] p-6"
          >
            <h3 className="font-display text-[19px] font-bold">Delete “{deleteTarget.name}”?</h3>
            <p className="theme-muted-text mt-2 text-[13.5px]">
              {deleteTarget.kind === 'folder'
                ? 'This folder and all items inside it will be permanently removed.'
                : 'This file will be permanently removed from storage.'}
            </p>
            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                autoFocus
                onClick={() => setDeleteTarget(null)}
                className="glass-pill glass-pill-interactive rounded-full px-4 py-2 text-[13px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleConfirmDelete}
                className="rounded-full bg-red-600 px-5 py-2 text-[13px] font-semibold text-white hover:bg-red-500 cursor-pointer"
              >
                Delete
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Text File Create / Edit Modal */}
      {editorState && (
        <div
          className="fixed inset-0 z-[78] flex items-center justify-center bg-black/70 backdrop-blur-md p-6"
          onClick={() => setEditorState(null)}
        >
          <form
            onClick={(e) => e.stopPropagation()}
            onSubmit={handleSaveEditor}
            className="glass-pill-menu flex max-h-[88vh] w-full max-w-[760px] flex-col rounded-[22px] p-6"
          >
            <div className="flex items-center justify-between gap-3">
              <h3 className="font-display text-[19px] font-bold">
                {editorState.isNew ? 'New Text File' : `Editing ${editorState.entry?.name ?? editorState.name}`}
              </h3>
              <button
                type="button"
                aria-label="Close editor"
                onClick={() => setEditorState(null)}
                className="glass-pill glass-circle-interactive flex h-9 w-9 items-center justify-center rounded-full cursor-pointer"
              >
                <Icon name="close" size={16} />
              </button>
            </div>

            {editorState.isNew && (
              <input
                autoFocus
                type="text"
                value={editorState.name}
                onChange={(e) => setEditorState({ ...editorState, name: e.target.value })}
                placeholder="filename.txt"
                className="mt-4 w-full rounded-[12px] bg-white px-4 py-2 text-[14px] font-medium text-[#111116] focus:outline-none"
              />
            )}

            <textarea
              autoFocus={!editorState.isNew}
              value={editorState.content}
              onChange={(e) => setEditorState({ ...editorState, content: e.target.value })}
              rows={12}
              placeholder="Write file contents…"
              className="mt-4 w-full flex-1 rounded-[14px] border border-white/15 bg-black/40 p-4 font-mono text-[13px] leading-relaxed text-white focus:outline-none focus:ring-2 focus:ring-white/40"
            />

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditorState(null)}
                className="glass-pill glass-pill-interactive rounded-full px-4 py-2 text-[13px] cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="glass-pill-active rounded-full px-5 py-2 text-[13px] font-semibold cursor-pointer"
              >
                Save File
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Media / Info Preview Modal */}
      {previewEntry && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/75 backdrop-blur-md p-6 animate-overlay-in"
          onClick={() => setPreviewEntry(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-pill-menu flex max-h-[88vh] w-full max-w-[860px] flex-col overflow-hidden rounded-[22px]"
          >
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-6 py-4">
              <div className="min-w-0">
                <h3 className="truncate font-display text-[18px] font-bold">{previewEntry.name}</h3>
                <p className="theme-muted-text text-[12px]">
                  {formatBytes(previewEntry.sizeBytes)} · {formatShortDate(previewEntry.updatedAt)}
                </p>
              </div>
              <div className="flex items-center gap-2">
                {previewEntry.isNative && previewEntry.path && (
                  <button
                    type="button"
                    onClick={() => {
                      const ok = openNativeStorageFile(previewEntry.path!);
                      if (!ok) onNotify('No external app found for this file type');
                    }}
                    className="glass-pill-active rounded-full px-4 py-1.5 text-[12.5px] font-semibold cursor-pointer whitespace-nowrap"
                  >
                    Open in App
                  </button>
                )}
                <button
                  type="button"
                  aria-label="Close preview"
                  onClick={() => setPreviewEntry(null)}
                  className="glass-pill glass-circle-interactive flex h-9 w-9 items-center justify-center rounded-full cursor-pointer"
                >
                  <Icon name="close" size={16} />
                </button>
              </div>
            </div>

            <div className="no-scrollbar flex flex-1 items-center justify-center overflow-auto p-6">
              {previewEntry.kind === 'image' && previewEntry.mediaUrl && (
                <img
                  src={previewEntry.mediaUrl}
                  alt={previewEntry.name}
                  className="max-h-[65vh] w-auto rounded-[14px] object-contain shadow-2xl"
                />
              )}
              {previewEntry.kind === 'video' && previewEntry.mediaUrl && (
                <video
                  src={previewEntry.mediaUrl}
                  controls
                  autoPlay
                  className="max-h-[65vh] w-full rounded-[14px] bg-black"
                />
              )}
              {previewEntry.kind === 'audio' && previewEntry.mediaUrl && (
                <div className="flex w-full max-w-md flex-col items-center gap-5 py-8">
                  <div className="flex h-20 w-20 items-center justify-center rounded-full bg-orange-500/20">
                    <Icon name="audio" size={36} color="#F97316" />
                  </div>
                  <audio src={previewEntry.mediaUrl} controls autoPlay className="w-full" />
                </div>
              )}
              {previewEntry.kind === 'text' && (
                <pre className="w-full whitespace-pre-wrap rounded-[14px] border border-white/10 bg-black/35 p-5 font-mono text-[13px] leading-relaxed text-white/90">
                  {previewEntry.textContent || 'Empty file.'}
                </pre>
              )}
              {previewEntry.kind === 'other' && (
                <div className="py-10 text-center text-[14px] opacity-80">
                  <p>Preview isn&apos;t available for this file type ({previewEntry.mime || 'binary'}).</p>
                  {previewEntry.isNative && previewEntry.path && (
                    <button
                      type="button"
                      onClick={() => {
                        const ok = openNativeStorageFile(previewEntry.path!);
                        if (!ok) onNotify('No external app found for this file type');
                      }}
                      className="glass-pill-active mt-4 rounded-full px-5 py-2 text-[13px] font-semibold cursor-pointer"
                    >
                      Open in External App
                    </button>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
