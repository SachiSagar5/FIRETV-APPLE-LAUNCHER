import React, { useEffect, useMemo, useRef, useState } from 'react';
import { FeaturedItem } from '../types';
import { FEATURED_ITEMS } from '../data/catalog';
import { SCREENSAVER_WALLPAPERS } from '../data/wallpapers';
import { Icon } from './Icon';

type FileKind = 'folder' | 'video' | 'image' | 'audio' | 'text' | 'other';

interface FmEntry {
  id: string;
  name: string;
  parentId: string;
  kind: FileKind;
  sizeBytes: number;
  updatedAt: number;
  mime?: string;
  textContent?: string;
  mediaUrl?: string;
  featuredItem?: FeaturedItem;
  isSystem?: boolean;
  isLocalUpload?: boolean;
}

const FM_STORAGE_KEY = 'tv_launcher_file_manager_v1';

const SYSTEM_FOLDERS: { id: string; label: string; icon: 'home' | 'tv' | 'download' | 'audio' | 'picture' | 'folder' }[] = [
  { id: 'root', label: 'Internal Storage', icon: 'home' },
  { id: 'movies', label: 'Movies', icon: 'tv' },
  { id: 'pictures', label: 'Wallpapers (4K)', icon: 'picture' },
  { id: 'downloads', label: 'Downloads', icon: 'download' },
  { id: 'music', label: 'Music', icon: 'audio' },
  { id: 'documents', label: 'Documents', icon: 'folder' },
];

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
    sizeBytes: (8.4 + idx * 1.1) * 1024 * 1024,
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
        '• Browse Movies to launch any featured open movie straight into the full-screen player.\n' +
        '• Open Wallpapers (4K) to preview all bundled Aerial screensaver images.\n' +
        '• Click "Import Files" to add local videos, photos, audio, or text files from your device.\n' +
        '• Right-click any custom file or folder to rename or delete it.',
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
        '• Home — Return to Launcher Top Shelf\n' +
        '• Double Home — Open 3D App Switcher\n' +
        '• Escape / Back — Close active overlay\n' +
        '• / — Open Search\n' +
        '• C — Open Control Center',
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
    const persistable = entries.filter((e) => !e.isSystem && !e.isLocalUpload);
    localStorage.setItem(FM_STORAGE_KEY, JSON.stringify(persistable));
  } catch {
    // ignore storage quota errors
  }
}

function detectKind(file: File): FileKind {
  if (file.type.startsWith('image/')) return 'image';
  if (file.type.startsWith('video/')) return 'video';
  if (file.type.startsWith('audio/')) return 'audio';
  if (file.type.startsWith('text/') || /\.(txt|md|json|csv|log|srt)$/i.test(file.name)) return 'text';
  return 'other';
}

function formatBytes(bytes: number): string {
  if (bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatShortDate(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

interface FileManagerOverlayProps {
  onPlayFeatured: (item: FeaturedItem) => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

export const FileManagerOverlay: React.FC<FileManagerOverlayProps> = ({
  onPlayFeatured,
  onNotify,
  onClose,
}) => {
  const [entries, setEntries] = useState<FmEntry[]>(() => [
    ...buildInitialEntries(),
    ...loadCustomEntries(),
  ]);
  const [currentFolderId, setCurrentFolderId] = useState<string>('root');
  const [query, setQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [sortBy, setSortBy] = useState<'name' | 'size' | 'date'>('name');
  const [previewEntry, setPreviewEntry] = useState<FmEntry | null>(null);
  const [newFolderOpen, setNewFolderOpen] = useState(false);
  const [newFolderName, setNewFolderName] = useState('');
  const [renameTarget, setRenameTarget] = useState<FmEntry | null>(null);
  const [renameValue, setRenameValue] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);
  const blobUrlsRef = useRef<string[]>([]);

  useEffect(() => {
    saveCustomEntries(entries);
  }, [entries]);

  useEffect(() => {
    const urls = blobUrlsRef.current;
    return () => {
      urls.forEach((u) => URL.revokeObjectURL(u));
    };
  }, []);

  const currentFolderLabel = useMemo(() => {
    if (currentFolderId === 'root') return 'Internal Storage';
    return entries.find((e) => e.id === currentFolderId)?.name ?? 'Folder';
  }, [currentFolderId, entries]);

  const breadcrumbs = useMemo(() => {
    const trail: { id: string; name: string }[] = [];
    let cursor: string | null = currentFolderId;
    const guard = new Set<string>();
    while (cursor && cursor !== 'root' && !guard.has(cursor)) {
      guard.add(cursor);
      const node = entries.find((e) => e.id === cursor);
      if (!node) break;
      trail.unshift({ id: node.id, name: node.name });
      cursor = node.parentId;
    }
    return [{ id: 'root', name: 'Internal Storage' }, ...trail];
  }, [currentFolderId, entries]);

  const visibleEntries = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = entries.filter((e) => {
      if (q) return e.name.toLowerCase().includes(q);
      return e.parentId === currentFolderId;
    });
    return [...list].sort((a, b) => {
      if (a.kind === 'folder' && b.kind !== 'folder') return -1;
      if (a.kind !== 'folder' && b.kind === 'folder') return 1;
      if (sortBy === 'size') return b.sizeBytes - a.sizeBytes;
      if (sortBy === 'date') return b.updatedAt - a.updatedAt;
      return a.name.localeCompare(b.name);
    });
  }, [entries, currentFolderId, query, sortBy]);

  const totalUsedBytes = useMemo(
    () => entries.reduce((sum, e) => sum + (e.kind === 'folder' ? 0 : e.sizeBytes), 0),
    [entries]
  );

  const countInFolder = (folderId: string) =>
    entries.filter((e) => e.parentId === folderId).length;

  const handleImportFiles = (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = Array.from(e.target.files ?? []);
    if (files.length === 0) return;
    files.forEach((file) => {
      const kind = detectKind(file);
      const id = `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      if (kind === 'text') {
        const reader = new FileReader();
        reader.onload = () => {
          setEntries((prev) => [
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
        setEntries((prev) => [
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
    setEntries((prev) => [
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
    setNewFolderName('');
    setNewFolderOpen(false);
    onNotify(`Created folder "${clean}"`);
  };

  const handleRenameSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!renameTarget) return;
    const clean = renameValue.trim();
    if (!clean) return;
    setEntries((prev) =>
      prev.map((item) => (item.id === renameTarget.id ? { ...item, name: clean } : item))
    );
    setRenameTarget(null);
    setRenameValue('');
  };

  const handleDelete = (entry: FmEntry) => {
    if (entry.isSystem) {
      onNotify('Built-in launcher items cannot be deleted');
      return;
    }
    const toRemove = new Set<string>([entry.id]);
    if (entry.kind === 'folder') {
      let changed = true;
      while (changed) {
        changed = false;
        for (const item of entries) {
          if (toRemove.has(item.parentId) && !toRemove.has(item.id)) {
            toRemove.add(item.id);
            changed = true;
          }
        }
      }
    }
    setEntries((prev) => prev.filter((item) => !toRemove.has(item.id)));
    if (previewEntry && toRemove.has(previewEntry.id)) setPreviewEntry(null);
    onNotify(`Deleted "${entry.name}"`);
  };

  const openEntry = (entry: FmEntry) => {
    if (entry.kind === 'folder') {
      setQuery('');
      setCurrentFolderId(entry.id);
      return;
    }
    if (entry.featuredItem) {
      onPlayFeatured(entry.featuredItem);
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
      default: return 'download' as const;
    }
  };

  const storageCapBytes = 16 * 1024 * 1024 * 1024;
  const usedPct = Math.max(4, Math.min(96, (totalUsedBytes / storageCapBytes) * 100));

  return (
    <div
      className="fixed inset-0 z-50 flex text-white animate-overlay-in"
      style={{
        background: 'linear-gradient(155deg, #0D1628 0%, #090F1D 52%, #050811 100%)',
      }}
    >
      {/* Hidden local file picker */}
      <input
        ref={fileInputRef}
        type="file"
        multiple
        onChange={handleImportFiles}
        className="hidden"
      />

      {/* Sidebar */}
      <aside className="hidden md:flex w-[250px] shrink-0 flex-col border-r border-white/10 bg-white/[0.03] px-4 py-6">
        <div className="flex items-center gap-3 px-2">
          <div className="flex h-10 w-10 items-center justify-center rounded-[12px] bg-gradient-to-br from-[#3B82F6] to-[#1D4ED8] shadow-lg">
            <Icon name="folder" size={20} color="#FFFFFF" />
          </div>
          <div>
            <h2 className="font-display text-[17px] font-bold leading-tight">File Manager</h2>
            <p className="text-[11px] text-white/50">Fire TV Storage</p>
          </div>
        </div>

        <nav className="mt-7 flex flex-1 flex-col gap-1" aria-label="Storage locations">
          {SYSTEM_FOLDERS.map((loc) => {
            const active = currentFolderId === loc.id && !query.trim();
            const count = countInFolder(loc.id);
            return (
              <button
                key={loc.id}
                type="button"
                onClick={() => {
                  setQuery('');
                  setCurrentFolderId(loc.id);
                }}
                className={`flex w-full items-center justify-between rounded-[12px] px-3 py-2.5 text-[13.5px] font-medium transition-all duration-150 cursor-pointer ${
                  active
                    ? 'bg-white text-[#0D1322] shadow-md'
                    : 'text-white/80 hover:bg-white/10 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon name={loc.icon} size={17} color={active ? '#0D1322' : 'currentColor'} />
                  <span className="truncate">{loc.label}</span>
                </span>
                <span className={`tabular-nums text-[11px] ${active ? 'text-[#0D1322]/60' : 'text-white/40'}`}>
                  {count}
                </span>
              </button>
            );
          })}
        </nav>

        {/* Storage summary */}
        <div className="rounded-[14px] border border-white/10 bg-white/[0.04] p-3.5">
          <div className="flex items-center justify-between text-[12px]">
            <span className="font-medium text-white/85">Storage</span>
            <span className="tabular-nums text-white/55">{formatBytes(totalUsedBytes)} / 16 GB</span>
          </div>
          <div className="mt-2.5 h-1.5 w-full overflow-hidden rounded-full bg-white/12">
            <div
              className="h-full rounded-full bg-gradient-to-r from-[#60A5FA] to-[#3B82F6] transition-all duration-500"
              style={{ width: `${usedPct}%` }}
            />
          </div>
          <p className="mt-2 text-[11px] text-white/45">
            Local imports stay private in your browser session.
          </p>
        </div>
      </aside>

      {/* Main Browser Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        {/* Header Toolbar */}
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-6 md:px-8 py-4">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-1.5 text-[12px] text-white/55">
              {breadcrumbs.map((crumb, i) => (
                <React.Fragment key={crumb.id}>
                  {i > 0 && <Icon name="chevron-right" size={12} color="rgba(255,255,255,0.4)" />}
                  <button
                    type="button"
                    onClick={() => {
                      setQuery('');
                      setCurrentFolderId(crumb.id);
                    }}
                    className={`truncate hover:text-white cursor-pointer ${
                      i === breadcrumbs.length - 1 ? 'font-semibold text-white' : ''
                    }`}
                  >
                    {crumb.name}
                  </button>
                </React.Fragment>
              ))}
            </div>
            <h1 className="mt-0.5 font-display text-[22px] font-bold tracking-tight">
              {query.trim() ? `Search: “${query.trim()}”` : currentFolderLabel}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="glass-pill flex items-center gap-2 rounded-full px-3.5 py-1.5">
              <Icon name="search" size={15} color="rgba(255,255,255,0.65)" />
              <input
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Filter files"
                className="w-28 sm:w-40 bg-transparent text-[13px] text-white placeholder-white/45 focus:outline-none"
              />
            </div>

            <button
              type="button"
              onClick={() => setNewFolderOpen(true)}
              className="glass-pill glass-pill-interactive flex items-center gap-1.5 rounded-full px-3.5 py-1.5 text-[13px] font-medium text-white cursor-pointer whitespace-nowrap"
            >
              <Icon name="plus" size={15} />
              <span>New Folder</span>
            </button>

            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              className="flex items-center gap-1.5 rounded-full bg-white px-3.5 py-1.5 text-[13px] font-semibold text-[#0D1322] transition-transform hover:scale-[1.04] cursor-pointer whitespace-nowrap"
            >
              <Icon name="download" size={15} color="#0D1322" />
              <span>Import Files</span>
            </button>

            <button
              type="button"
              aria-label="Cycle sort order"
              onClick={() =>
                setSortBy((s) => (s === 'name' ? 'date' : s === 'date' ? 'size' : 'name'))
              }
              className="glass-pill glass-pill-interactive rounded-full px-3 py-1.5 text-[12px] font-medium text-white cursor-pointer capitalize whitespace-nowrap"
            >
              Sort: {sortBy}
            </button>

            <button
              type="button"
              aria-label={viewMode === 'grid' ? 'Switch to list view' : 'Switch to grid view'}
              onClick={() => setViewMode((v) => (v === 'grid' ? 'list' : 'grid'))}
              className="glass-pill glass-pill-interactive rounded-full px-3 py-1.5 text-[12px] font-medium text-white cursor-pointer whitespace-nowrap"
            >
              {viewMode === 'grid' ? 'List' : 'Grid'}
            </button>

            <button
              type="button"
              aria-label="Close file manager"
              onClick={onClose}
              className="glass-pill glass-circle-interactive flex h-9 w-9 items-center justify-center rounded-full text-white cursor-pointer"
            >
              <Icon name="close" size={17} />
            </button>
          </div>
        </header>

        {/* Mobile location chips */}
        <div className="no-scrollbar flex md:hidden items-center gap-2 overflow-x-auto border-b border-white/10 px-6 py-2.5">
          {SYSTEM_FOLDERS.map((loc) => (
            <button
              key={loc.id}
              type="button"
              onClick={() => {
                setQuery('');
                setCurrentFolderId(loc.id);
              }}
              className={`rounded-full px-3 py-1 text-[12px] font-medium whitespace-nowrap cursor-pointer ${
                currentFolderId === loc.id && !query.trim()
                  ? 'bg-white text-[#0D1322]'
                  : 'glass-pill text-white/80'
              }`}
            >
              {loc.label}
            </button>
          ))}
        </div>

        {/* File listing */}
        <div className="no-scrollbar flex-1 overflow-y-auto px-6 md:px-8 py-6">
          {visibleEntries.length === 0 ? (
            <div className="flex h-64 flex-col items-center justify-center gap-3 text-center">
              <Icon name="folder" size={38} color="rgba(255,255,255,0.28)" />
              <p className="text-[15px] text-white/65">
                {query.trim() ? 'No matching files or folders.' : 'This folder is empty.'}
              </p>
              {!query.trim() && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  className="glass-pill glass-pill-interactive mt-1 rounded-full px-5 py-2 text-[13px] font-medium text-white cursor-pointer"
                >
                  Import Local Files
                </button>
              )}
            </div>
          ) : viewMode === 'grid' ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4">
              {visibleEntries.map((entry, idx) => (
                <div
                  key={entry.id}
                  style={{ animationDelay: `${Math.min(idx * 22, 220)}ms` }}
                  className="animate-apple-card-in group relative flex flex-col overflow-hidden rounded-[16px] border border-white/10 bg-white/[0.05] transition-all duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5 hover:border-white/30 hover:bg-white/[0.09]"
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
                    className="flex flex-1 flex-col text-left cursor-pointer focus:outline-none"
                  >
                    <div className="relative flex aspect-video w-full items-center justify-center overflow-hidden bg-black/30">
                      {(entry.kind === 'image' || (entry.kind === 'video' && entry.featuredItem)) && entry.mediaUrl ? (
                        <img
                          src={entry.mediaUrl}
                          alt={entry.name}
                          className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                        />
                      ) : (
                        <div
                          className="flex h-14 w-14 items-center justify-center rounded-[16px] shadow-lg"
                          style={{ backgroundColor: `${kindColor(entry.kind)}33`, border: `1px solid ${kindColor(entry.kind)}66` }}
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
                      <div className="truncate text-[13px] font-semibold text-white">{entry.name}</div>
                      <div className="mt-0.5 flex items-center justify-between text-[11px] text-white/50">
                        <span>
                          {entry.kind === 'folder'
                            ? `${countInFolder(entry.id)} items`
                            : formatBytes(entry.sizeBytes)}
                        </span>
                        <span className="capitalize">{entry.kind}</span>
                      </div>
                    </div>
                  </button>

                  {!entry.isSystem && (
                    <div className="absolute right-2 top-2 flex gap-1 opacity-0 transition-opacity duration-150 group-hover:opacity-100">
                      <button
                        type="button"
                        aria-label={`Rename ${entry.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          setRenameTarget(entry);
                          setRenameValue(entry.name);
                        }}
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white hover:bg-white hover:text-[#0D1322] cursor-pointer"
                      >
                        <Icon name="sliders" size={13} />
                      </button>
                      <button
                        type="button"
                        aria-label={`Delete ${entry.name}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          handleDelete(entry);
                        }}
                        className="flex h-7 w-7 items-center justify-center rounded-full bg-black/65 text-white hover:bg-red-500 cursor-pointer"
                      >
                        <Icon name="close" size={13} />
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          ) : (
            <div className="overflow-hidden rounded-[16px] border border-white/10 bg-white/[0.04]">
              <div className="grid grid-cols-[1fr_100px_130px_90px] gap-4 border-b border-white/10 px-4 py-2.5 text-[11.5px] font-semibold uppercase tracking-wide text-white/45">
                <span>Name</span>
                <span>Size</span>
                <span>Modified</span>
                <span className="text-right">Action</span>
              </div>
              {visibleEntries.map((entry) => (
                <div
                  key={entry.id}
                  onClick={() => openEntry(entry)}
                  className="grid grid-cols-[1fr_100px_130px_90px] items-center gap-4 border-b border-white/5 px-4 py-3 text-[13px] transition-colors hover:bg-white/[0.07] cursor-pointer last:border-b-0"
                >
                  <span className="flex items-center gap-3 truncate">
                    <span
                      className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[9px]"
                      style={{ backgroundColor: `${kindColor(entry.kind)}2E` }}
                    >
                      <Icon name={kindIcon(entry.kind)} size={16} color={kindColor(entry.kind)} />
                    </span>
                    <span className="truncate font-medium text-white">{entry.name}</span>
                  </span>
                  <span className="tabular-nums text-white/60">
                    {entry.kind === 'folder' ? `${countInFolder(entry.id)} items` : formatBytes(entry.sizeBytes)}
                  </span>
                  <span className="text-white/50">{formatShortDate(entry.updatedAt)}</span>
                  <span className="flex justify-end gap-1.5" onClick={(e) => e.stopPropagation()}>
                    {!entry.isSystem ? (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setRenameTarget(entry);
                            setRenameValue(entry.name);
                          }}
                          className="rounded-full bg-white/10 px-2.5 py-1 text-[11px] hover:bg-white hover:text-[#0D1322] cursor-pointer"
                        >
                          Edit
                        </button>
                        <button
                          type="button"
                          onClick={() => handleDelete(entry)}
                          className="rounded-full bg-red-500/20 px-2.5 py-1 text-[11px] text-red-200 hover:bg-red-500 hover:text-white cursor-pointer"
                        >
                          Del
                        </button>
                      </>
                    ) : (
                      <span className="text-[11px] text-white/35">Open</span>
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
                className="rounded-full bg-white px-5 py-2 text-[13px] font-semibold text-[#111116] cursor-pointer"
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
                className="rounded-full bg-white px-5 py-2 text-[13px] font-semibold text-[#111116] cursor-pointer"
              >
                Save
              </button>
            </div>
          </form>
        </div>
      )}

      {/* File Preview Modal */}
      {previewEntry && (
        <div
          className="fixed inset-0 z-[75] flex items-center justify-center bg-black/78 backdrop-blur-xl p-6 animate-overlay-in"
          onClick={() => setPreviewEntry(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="glass-pill-menu flex max-h-[88vh] w-full max-w-[860px] flex-col overflow-hidden rounded-[22px]"
          >
            <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
              <div className="min-w-0">
                <h3 className="truncate font-display text-[18px] font-bold">{previewEntry.name}</h3>
                <p className="text-[12px] text-white/55">
                  {formatBytes(previewEntry.sizeBytes)} · {formatShortDate(previewEntry.updatedAt)}
                </p>
              </div>
              <button
                type="button"
                aria-label="Close preview"
                onClick={() => setPreviewEntry(null)}
                className="glass-pill glass-circle-interactive flex h-9 w-9 items-center justify-center rounded-full cursor-pointer"
              >
                <Icon name="close" size={16} />
              </button>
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
                <pre className="w-full whitespace-pre-wrap rounded-[14px] border border-white/10 bg-black/35 p-5 font-mono text-[13px] leading-relaxed text-white/88">
                  {previewEntry.textContent || 'Empty file.'}
                </pre>
              )}
              {previewEntry.kind === 'other' && (
                <div className="py-10 text-center text-[14px] text-white/70">
                  Preview isn&apos;t available for this file type ({previewEntry.mime || 'binary'}).
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
