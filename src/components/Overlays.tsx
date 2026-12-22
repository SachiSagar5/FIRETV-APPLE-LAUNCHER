import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ContextMenuState, Profile, TvApp } from '../types';
import { Icon } from './Icon';
import { AppTile } from './AppTile';
import { AppArtwork } from './AppArtwork';
import { gradientCss } from '../data/palettes';
import { TV_INPUT_PORTS } from '../data/inputs';
import {
  cancelNativeApkDownload,
  downloadAndInstallNativeApk,
  getNativeApkInstallState,
  hasNativeApkInstaller,
  installDownloadedNativeApk,
  launchNativeApp,
  openNativeUnknownSourcesSettings,
  subscribeApkInstallEvents,
} from '../utils/firetvBridge';

/* ----------------------------------------------------------- Glass Context Menu */
export const ContextMenuModal: React.FC<{
  menu: ContextMenuState;
  onClose: () => void;
}> = ({ menu, onClose }) => {
  const menuRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const id = window.setTimeout(() => {
      menuRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
    }, 40);
    return () => window.clearTimeout(id);
  }, []);
  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center bg-black/55 backdrop-blur-sm animate-overlay-in"
      onClick={onClose}
    >
      <div
        ref={menuRef}
        role="menu"
        data-remote-scope="true"
        aria-label={menu.title}
        className="glass-pill-menu w-[340px] max-w-[90vw] rounded-[18px] p-3"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="truncate px-3.5 pb-2.5 pt-1 font-display text-[17px] font-semibold">
          {menu.title}
        </div>
        <div className="flex flex-col gap-1.5">
          {menu.items.map((item) => (
            <button
              key={item.label}
              type="button"
              role="menuitem"
              onClick={() => {
                onClose();
                item.onSelect();
              }}
              className="glass-pill glass-pill-interactive flex w-full items-center gap-3 rounded-full px-4 py-2.5 text-left text-[14px] font-medium transition-all duration-150 cursor-pointer"
            >
              {item.icon && <Icon name={item.icon} size={18} />}
              <span className="truncate">{item.label}</span>
            </button>
          ))}
        </div>
      </div>
    </div>
  );
};

/* ----------------------------------------------------------- Prompt Modal (replaces AlertDialog) */
export const InputModal: React.FC<{
  title: string;
  description?: string;
  placeholder: string;
  initialValue?: string;
  confirmLabel: string;
  onCancel: () => void;
  onConfirm: (value: string) => void;
}> = ({
  title,
  description,
  placeholder,
  initialValue = '',
  confirmLabel,
  onCancel,
  onConfirm,
}) => {
  const [val, setVal] = useState(initialValue);
  return (
    <div
      className="fixed inset-0 z-[80] flex items-center justify-center bg-black/60 backdrop-blur-sm animate-overlay-in"
      onClick={onCancel}
    >
      <form
        className="glass-pill-menu w-[400px] max-w-[92vw] rounded-[20px] p-6 text-white"
        onClick={(e) => e.stopPropagation()}
        onSubmit={(e) => {
          e.preventDefault();
          onConfirm(val);
        }}
      >
        <h3 className="font-display text-[20px] font-bold">{title}</h3>
        {description && (
          <p className="mt-2 text-[13px] leading-relaxed text-white/75">{description}</p>
        )}
        <input
          autoFocus
          type="text"
          value={val}
          onChange={(e) => setVal(e.target.value)}
          placeholder={placeholder}
          className="mt-4 w-full rounded-[12px] bg-white px-4 py-3 text-[14px] font-medium text-[#111116] placeholder-[#111116]/50 focus:outline-none focus:ring-2 focus:ring-white/80"
        />
        <div className="mt-5 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onCancel}
            className="glass-pill glass-pill-interactive rounded-full px-5 py-2 text-[13px] font-medium text-white transition-all duration-150 cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="submit"
            className="rounded-full bg-white px-5 py-2 text-[13px] font-semibold text-[#111116] transition-transform duration-150 hover:scale-[1.04] cursor-pointer"
          >
            {confirmLabel}
          </button>
        </div>
      </form>
    </div>
  );
};

/* ----------------------------------------------------------- Profiles ("Who's watching?") */
export const ProfilesOverlay: React.FC<{
  profiles: Profile[];
  activeId: string;
  onSelect: (profile: Profile) => void;
  onAdd: () => void;
  onDelete: (profile: Profile) => void;
  onClose: () => void;
}> = ({ profiles, activeId, onSelect, onAdd, onDelete, onClose }) => {
  const scopeRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const id = window.setTimeout(() => {
      scopeRef.current?.querySelector<HTMLButtonElement>('[data-profile-btn="true"]')?.focus();
    }, 50);
    return () => window.clearTimeout(id);
  }, []);
  return (
  <div
    ref={scopeRef}
    role="dialog"
    aria-label="Profiles"
    data-remote-scope="true"
    className="overlay-backdrop fixed inset-0 z-50 flex flex-col items-center justify-center backdrop-blur-2xl px-8 animate-overlay-in"
  >
    <button
      type="button"
      aria-label="Close profiles"
      onClick={onClose}
      className="glass-pill glass-circle-interactive absolute right-8 top-6 flex h-10 w-10 items-center justify-center rounded-full cursor-pointer"
    >
      <Icon name="close" size={18} />
    </button>

    <h2 className="font-display text-[30px] font-bold tracking-tight text-white">
      Who&apos;s watching?
    </h2>

    <div className="mt-10 flex flex-wrap items-start justify-center gap-8">
      {profiles.map((p) => {
        const isActive = p.id === activeId;
        return (
          <div key={p.id} className="group flex flex-col items-center">
            <button
              type="button"
              data-profile-btn="true"
              onClick={() => onSelect(p)}
              onContextMenu={(e) => {
                if (profiles.length > 1) {
                  e.preventDefault();
                  onDelete(p);
                }
              }}
              className={`flex h-24 w-24 items-center justify-center rounded-full font-display text-[34px] font-bold text-white transition-all duration-200 hover:scale-110 focus-visible:scale-110 focus:outline-none cursor-pointer shadow-xl ${
                isActive ? 'ring-[3px] ring-white ring-offset-4 ring-offset-black/70' : ''
              }`}
              style={{ backgroundColor: p.color }}
            >
              {(p.name.trim()[0] || 'P').toUpperCase()}
            </button>
            <span className="mt-3 text-[15px] font-medium">{p.name}</span>
            {profiles.length > 1 && (
              <button
                type="button"
                onClick={() => onDelete(p)}
                className="theme-muted-text mt-1 text-[12px] hover:opacity-100 cursor-pointer"
              >
                Remove
              </button>
            )}
          </div>
        );
      })}

      <div className="flex flex-col items-center">
        <button
          type="button"
          onClick={onAdd}
          aria-label="Add profile"
          className="glass-pill glass-circle-interactive flex h-24 w-24 items-center justify-center rounded-full transition-all duration-200 cursor-pointer"
        >
          <Icon name="plus" size={32} />
        </button>
        <span className="mt-3 text-[15px] font-medium">Add Profile</span>
      </div>
    </div>

    <p className="theme-muted-text mt-10 max-w-md text-center text-[13px]">
      Each profile keeps its own Dock and hidden apps. Right-click a profile or click Remove to delete it.
    </p>
  </div>
  );
};

/* ----------------------------------------------------------- App Switcher (Apple tvOS 3D Card Deck) */
export const SwitcherOverlay: React.FC<{
  recents: TvApp[];
  showLabels: boolean;
  onLaunch: (app: TvApp) => void;
  onRemoveRecent: (pkg: string) => void;
  onClearAll: () => void;
  onClose: () => void;
}> = ({ recents, showLabels, onLaunch, onRemoveRecent, onClearAll, onClose }) => {
  const [activeIndex, setActiveIndex] = useState(0);
  const [dismissingPkg, setDismissingPkg] = useState<string | null>(null);
  const wheelLockRef = useRef(0);

  // Clamp activeIndex if items are removed
  useEffect(() => {
    if (recents.length === 0) return;
    if (activeIndex >= recents.length) {
      setActiveIndex(recents.length - 1);
    }
  }, [recents.length, activeIndex]);

  const step = useCallback(
    (delta: number) => {
      if (recents.length <= 1) return;
      setActiveIndex((prev) => {
        const next = prev + delta;
        if (next < 0) return 0;
        if (next >= recents.length) return recents.length - 1;
        return next;
      });
    },
    [recents.length]
  );

  const dismissCard = useCallback(
    (pkg: string) => {
      if (dismissingPkg) return;
      setDismissingPkg(pkg);
      window.setTimeout(() => {
        setDismissingPkg(null);
        onRemoveRecent(pkg);
      }, 260);
    },
    [dismissingPkg, onRemoveRecent]
  );

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (recents.length === 0) return;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        step(-1);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        step(1);
      } else if (e.key === 'ArrowUp' || e.key === 'Delete') {
        e.preventDefault();
        const current = recents[activeIndex];
        if (current) dismissCard(current.packageName);
      } else if (e.key === 'Enter' || e.key === ' ') {
        const tag = (e.target as HTMLElement | null)?.tagName;
        if (tag === 'BUTTON') return;
        e.preventDefault();
        const current = recents[activeIndex];
        if (current) onLaunch(current);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [recents, activeIndex, step, dismissCard, onLaunch]);

  const handleWheel = (e: React.WheelEvent) => {
    if (recents.length <= 1) return;
    const now = Date.now();
    if (now - wheelLockRef.current < 190) return;
    const primary = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    if (Math.abs(primary) < 18) return;
    wheelLockRef.current = now;
    step(primary > 0 ? 1 : -1);
  };

  const activeApp = recents[activeIndex] ?? recents[0];

  return (
    <div
      className="fixed inset-0 z-50 flex flex-col bg-black/78 backdrop-blur-2xl px-6 md:px-14 pt-8 pb-8 animate-overlay-in overflow-hidden"
      onWheel={handleWheel}
    >
      <div className="flex items-center justify-between">
        <div>
          <h2 className="font-display text-[28px] font-bold tracking-tight text-white">
            App Switcher
          </h2>
          <p className="mt-1 text-[13px] text-white/62">
            Use Left/Right to glide · Up or right-click to dismiss
          </p>
        </div>
        <button
          type="button"
          aria-label="Close app switcher"
          onClick={onClose}
          className="glass-pill glass-circle-interactive flex h-10 w-10 items-center justify-center rounded-full text-white cursor-pointer"
        >
          <Icon name="close" size={18} />
        </button>
      </div>

      {recents.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-5">
          <p className="text-[15px] text-white/65">
            No recent apps yet. Open an app and it will appear here.
          </p>
          <button
            type="button"
            onClick={onClose}
            className="glass-pill glass-pill-interactive rounded-full px-6 py-2.5 text-[14px] font-medium text-white cursor-pointer"
          >
            Close
          </button>
        </div>
      ) : (
        <>
          {/* Apple tvOS 3D horizontal overlapping card deck */}
          <div className="apple-deck-stage relative flex flex-1 items-center justify-center">
            {recents.length > 1 && (
              <>
                <button
                  type="button"
                  aria-label="Previous recent app"
                  disabled={activeIndex === 0}
                  onClick={() => step(-1)}
                  className={`glass-pill glass-circle-interactive absolute left-2 md:left-6 z-30 flex h-11 w-11 items-center justify-center rounded-full text-white transition-opacity duration-200 cursor-pointer ${
                    activeIndex === 0 ? 'opacity-25 pointer-events-none' : 'opacity-90'
                  }`}
                >
                  <Icon name="chevron-left" size={20} />
                </button>
                <button
                  type="button"
                  aria-label="Next recent app"
                  disabled={activeIndex >= recents.length - 1}
                  onClick={() => step(1)}
                  className={`glass-pill glass-circle-interactive absolute right-2 md:right-6 z-30 flex h-11 w-11 items-center justify-center rounded-full text-white transition-opacity duration-200 cursor-pointer ${
                    activeIndex >= recents.length - 1 ? 'opacity-25 pointer-events-none' : 'opacity-90'
                  }`}
                >
                  <Icon name="chevron-right" size={20} />
                </button>
              </>
            )}

            <div className="relative h-[240px] sm:h-[280px] md:h-[310px] w-full max-w-[960px]">
              {recents.map((app, idx) => {
                const offset = idx - activeIndex;
                const absOffset = Math.abs(offset);
                if (absOffset > 3) return null;

                const isActive = offset === 0;
                const isDismissing = dismissingPkg === app.packageName;
                const tx = offset * 62; // percent of card width for smooth Apple deck overlap
                const scale = isActive ? 1.04 : Math.max(0.7, 0.88 - (absOffset - 1) * 0.09);
                const rotateY = offset === 0 ? 0 : Math.max(-22, Math.min(22, -offset * 12));
                const opacity = isActive ? 1 : Math.max(0.28, 0.72 - (absOffset - 1) * 0.22);

                return (
                  <button
                    key={app.id}
                    type="button"
                    aria-label={isActive ? `Open ${app.label}` : `Switch to ${app.label}`}
                    onClick={() => {
                      if (isActive) onLaunch(app);
                      else setActiveIndex(idx);
                    }}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      dismissCard(app.packageName);
                    }}
                    className={`apple-deck-card group absolute left-1/2 top-1/2 aspect-video w-[320px] sm:w-[410px] md:w-[470px] overflow-hidden rounded-[22px] p-0 border-0 appearance-none focus:outline-none cursor-pointer ${
                      isDismissing ? 'animate-card-dismiss' : ''
                    } ${
                      isActive
                        ? 'shadow-[0_40px_90px_rgba(0,0,0,0.72),0_14px_32px_rgba(0,0,0,0.45)]'
                        : 'shadow-[0_22px_50px_rgba(0,0,0,0.52)]'
                    }`}
                    style={{
                      background: gradientCss(app.colors, 145),
                      zIndex: 20 - absOffset,
                      opacity: isDismissing ? undefined : opacity,
                      filter: isActive ? 'none' : 'brightness(0.78)',
                      transform: isDismissing
                        ? undefined
                        : `translate(-50%, -50%) translate3d(${tx}%, 0, ${-absOffset * 90}px) rotateY(${rotateY}deg) scale(${scale})`,
                    }}
                  >
                    {/* Glass specular gradient */}
                    <span
                      className="pointer-events-none absolute inset-0"
                      style={{
                        background:
                          'linear-gradient(155deg, rgba(255,255,255,0.22) 0%, rgba(255,255,255,0.03) 45%, rgba(0,0,0,0.24) 100%)',
                      }}
                    />

                    {/* Subtle rim */}
                    <span className="pointer-events-none absolute inset-0 rounded-[22px] shadow-[inset_0_1px_0_rgba(255,255,255,0.34)]" />

                    {/* Centered app artwork */}
                    <span className="pointer-events-none absolute inset-0 z-10 flex items-center justify-center">
                      <AppArtwork app={app} />
                    </span>

                    {/* Active crisp white border */}
                    <span
                      className={`pointer-events-none absolute inset-0 z-20 rounded-[22px] border-[2.5px] border-white transition-opacity duration-300 ${
                        isActive ? 'opacity-100' : 'opacity-0'
                      }`}
                    />
                  </button>
                );
              })}
            </div>
          </div>

          {/* Active card metadata + bottom controls */}
          <div className="flex flex-col items-center gap-4 pt-2">
            {showLabels && activeApp && (
              <div
                key={activeApp.id}
                className="animate-hero-next text-center"
              >
                <div className="font-display text-[22px] font-bold tracking-tight text-white">
                  {activeApp.label}
                </div>
                <div className="mt-0.5 text-[13px] text-white/62">
                  {activeApp.category} · {activeApp.tagline}
                </div>
              </div>
            )}

            {recents.length > 1 && (
              <div className="flex items-center gap-1.5" role="tablist" aria-label="Recent apps">
                {recents.map((app, i) => (
                  <button
                    key={app.id}
                    type="button"
                    role="tab"
                    aria-selected={i === activeIndex}
                    aria-label={`Select ${app.label}`}
                    onClick={() => setActiveIndex(i)}
                    className={`h-1.5 rounded-full transition-all duration-[400ms] ease-[cubic-bezier(0.22,1,0.36,1)] cursor-pointer ${
                      i === activeIndex ? 'w-7 bg-white' : 'w-1.5 bg-white/35 hover:bg-white/65'
                    }`}
                  />
                ))}
              </div>
            )}

            <div className="flex items-center gap-3 pt-1">
              {activeApp && (
                <button
                  type="button"
                  onClick={() => dismissCard(activeApp.packageName)}
                  className="glass-pill glass-pill-interactive rounded-full px-5 py-2 text-[13px] font-medium text-white cursor-pointer"
                >
                  Dismiss App
                </button>
              )}
              <button
                type="button"
                onClick={onClearAll}
                className="glass-pill glass-pill-interactive rounded-full px-5 py-2 text-[13px] font-medium text-white cursor-pointer"
              >
                Clear Recents
              </button>
            </div>
          </div>
        </>
      )}
    </div>
  );
};

/* ----------------------------------------------------------- Sources / TV Ports */
export const SourcesOverlay: React.FC<{
  selectedInput: string;
  onSelectInput: (portId: string) => void;
  onOpenAllPorts: () => void;
  onOpenDisplaySettings: () => void;
  onOpenSettings: () => void;
  onClose: () => void;
}> = ({
  selectedInput,
  onSelectInput,
  onOpenAllPorts,
  onOpenDisplaySettings,
  onOpenSettings,
  onClose,
}) => {
  const scopeRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const id = window.setTimeout(() => {
      scopeRef.current?.querySelector<HTMLButtonElement>('[data-port-active="true"]')?.focus() ??
        scopeRef.current?.querySelector<HTMLButtonElement>('button')?.focus();
    }, 50);
    return () => window.clearTimeout(id);
  }, []);

  const quickPorts = TV_INPUT_PORTS.filter((p) =>
    ['hdmi-1', 'hdmi-2', 'hdmi-3', 'vga', 'av', 'usb'].includes(p.id)
  );

  return (
    <div
      ref={scopeRef}
      role="dialog"
      aria-label="Sources and Input Ports"
      data-remote-scope="true"
      className="overlay-backdrop fixed inset-0 z-50 flex flex-col items-center justify-center backdrop-blur-2xl px-8 py-8 animate-overlay-in overflow-y-auto"
    >
      <button
        type="button"
        aria-label="Close sources"
        onClick={onClose}
        className="glass-pill glass-circle-interactive absolute right-8 top-6 flex h-10 w-10 items-center justify-center rounded-full cursor-pointer"
      >
        <Icon name="close" size={18} />
      </button>
      <h2 className="font-display text-[30px] font-bold tracking-tight">
        Inputs &amp; Ports
      </h2>
      <p className="theme-muted-text mt-2 max-w-lg text-center text-[14px] leading-relaxed">
        Choose an HDMI, VGA, AV, or USB input. On TVs with built-in ports, selection switches directly via TV Input Manager.
      </p>
      <div className="mt-7 grid w-full max-w-[680px] grid-cols-1 sm:grid-cols-2 gap-3">
        {quickPorts.map((port) => {
          const active = selectedInput === port.id;
          return (
            <button
              key={port.id}
              type="button"
              data-port-active={active ? 'true' : undefined}
              onClick={() => onSelectInput(port.id)}
              className={`glass-pill glass-pill-interactive flex w-full items-center justify-between gap-3 rounded-full px-5 py-3 text-left text-[14px] font-medium transition-all duration-150 cursor-pointer ${
                active ? 'glass-pill-active' : ''
              }`}
            >
              <span className="flex items-center gap-3 min-w-0">
                <Icon name={port.icon} size={19} />
                <span className="truncate">{port.label}</span>
              </span>
              {active && <Icon name="check" size={16} />}
            </button>
          );
        })}
      </div>
      <div className="mt-5 flex flex-wrap justify-center gap-2.5">
        <button
          type="button"
          onClick={onOpenAllPorts}
          className="glass-pill glass-pill-interactive flex items-center gap-2 rounded-full px-5 py-2 text-[13px] font-medium cursor-pointer"
        >
          <Icon name="hdmi" size={16} />
          <span>All Ports in Settings</span>
        </button>
        <button
          type="button"
          onClick={onOpenDisplaySettings}
          className="glass-pill glass-pill-interactive flex items-center gap-2 rounded-full px-5 py-2 text-[13px] font-medium cursor-pointer"
        >
          <Icon name="picture" size={16} />
          <span>Display Settings</span>
        </button>
        <button
          type="button"
          onClick={onOpenSettings}
          className="glass-pill glass-pill-interactive flex items-center gap-2 rounded-full px-5 py-2 text-[13px] font-medium cursor-pointer"
        >
          <Icon name="gear" size={16} />
          <span>Settings</span>
        </button>
      </div>
    </div>
  );
};

/* ----------------------------------------------------------- Folder Overlay */
export const FolderOverlay: React.FC<{
  name: string;
  apps: TvApp[];
  showLabels: boolean;
  onLaunch: (app: TvApp) => void;
  onRemoveFromFolder: (pkg: string) => void;
  onDeleteFolder: () => void;
  onClose: () => void;
}> = ({ name, apps, showLabels, onLaunch, onRemoveFromFolder, onDeleteFolder, onClose }) => (
  <div className="fixed inset-0 z-50 flex flex-col bg-black/75 backdrop-blur-2xl px-8 md:px-14 pt-8 pb-8 animate-overlay-in">
    <div className="flex items-center justify-between">
      <div className="flex items-center gap-3">
        <Icon name="folder" size={26} />
        <h2 className="font-display text-[28px] font-bold tracking-tight text-white">
          {name}
        </h2>
      </div>
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onDeleteFolder}
          className="glass-pill glass-pill-interactive rounded-full px-4 py-2 text-[13px] font-medium text-white cursor-pointer whitespace-nowrap"
        >
          Delete Folder
        </button>
        <button
          type="button"
          aria-label="Close folder"
          onClick={onClose}
          className="glass-pill glass-circle-interactive flex h-10 w-10 items-center justify-center rounded-full text-white cursor-pointer"
        >
          <Icon name="close" size={18} />
        </button>
      </div>
    </div>

    {apps.length === 0 ? (
      <div className="flex flex-1 flex-col items-center justify-center gap-4">
        <p className="text-[15px] text-white/65">This folder is empty.</p>
        <button
          type="button"
          onClick={onClose}
          className="glass-pill glass-pill-interactive rounded-full px-6 py-2.5 text-[14px] font-medium text-white cursor-pointer"
        >
          Close
        </button>
      </div>
    ) : (
      <div className="no-scrollbar mt-7 flex-1 overflow-y-auto px-2 py-2">
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-5 gap-y-5">
          {apps.map((app, idx) => (
            <AppTile
              key={app.id}
              app={app}
              showLabels={showLabels}
              enterDelayMs={Math.min(idx * 35, 280)}
              onClick={() => onLaunch(app)}
              onContextMenu={() => onRemoveFromFolder(app.packageName)}
            />
          ))}
        </div>
        <p className="mt-6 text-center text-[12px] text-white/50">
          Right-click an app to remove it from this folder.
        </p>
      </div>
    )}
  </div>
);

/* ----------------------------------------------------------- App Info Modal */
export const AppInfoModal: React.FC<{
  app: TvApp;
  onLaunch: () => void;
  onClose: () => void;
}> = ({ app, onLaunch, onClose }) => (
  <div
    className="fixed inset-0 z-[70] flex items-center justify-center bg-black/60 backdrop-blur-sm animate-overlay-in"
    onClick={onClose}
  >
    <div
      className="glass-pill-menu w-[420px] max-w-[92vw] overflow-hidden rounded-[22px] text-white"
      onClick={(e) => e.stopPropagation()}
    >
      <div
        className="relative flex h-44 items-center justify-center overflow-hidden p-6"
        style={{ background: gradientCss(app.colors, 138) }}
      >
        <div className="flex h-28 w-56 items-center justify-center">
          <AppArtwork app={app} />
        </div>
      </div>
      <div className="p-6">
        <h3 className="font-display text-[22px] font-bold">{app.label}</h3>
        <p className="mt-1 text-[13px] text-white/70">{app.tagline}</p>
        <div className="mt-4 space-y-2 border-t border-white/15 pt-4 text-[13px]">
          <div className="flex justify-between">
            <span className="text-white/55">Category</span>
            <span className="font-medium">{app.category}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-white/55">Package</span>
            <span className="font-mono text-[12px] text-white/85">{app.packageName}</span>
          </div>
          <div className="flex justify-between">
            <span className="text-white/55">Version</span>
            <span className="tabular-nums font-medium">{app.version}</span>
          </div>
        </div>
        <div className="mt-6 flex justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            className="glass-pill glass-pill-interactive rounded-full px-5 py-2 text-[13px] font-medium text-white cursor-pointer"
          >
            Close
          </button>
          <button
            type="button"
            onClick={onLaunch}
            className="rounded-full bg-white px-5 py-2 text-[13px] font-semibold text-[#111116] transition-transform hover:scale-[1.04] cursor-pointer"
          >
            Open App
          </button>
        </div>
      </div>
    </div>
  </div>
);

/* ----------------------------------------------------------- Full-screen App Launch / In-Launcher APK Installer View */
type ApkPhase =
  | 'idle'
  | 'downloading'
  | 'ready'
  | 'permission'
  | 'installing'
  | 'installed'
  | 'error';

function formatMb(bytes: number): string {
  if (!bytes || bytes <= 0) return '0.0 MB';
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const AppLaunchOverlay: React.FC<{
  app: TvApp;
  onClose: () => void;
  onNotify?: (msg: string) => void;
}> = ({ app, onClose, onNotify }) => {
  const hasApk = Boolean(app.apkUrl && app.apkFileName);
  const nativeInstaller = hasApk && hasNativeApkInstaller();

  const [phase, setPhase] = useState<ApkPhase>('idle');
  const [percent, setPercent] = useState<number>(0);
  const [downloadedBytes, setDownloadedBytes] = useState<number>(0);
  const [totalBytes, setTotalBytes] = useState<number>(app.apkSizeBytes ?? 0);
  const [errorMsg, setErrorMsg] = useState<string>('');
  const autoStartedRef = useRef(false);
  const primaryBtnRef = useRef<HTMLButtonElement>(null);

  const startDownloadAndInstall = useCallback(() => {
    if (!nativeInstaller || !app.apkUrl || !app.apkFileName) return;
    setErrorMsg('');
    setPhase('downloading');
    const started = downloadAndInstallNativeApk(
      app.packageName,
      app.apkUrl,
      app.apkFileName,
      app.apkSha256 ?? ''
    );
    if (!started) {
      setPhase('error');
      setErrorMsg('Could not start in-launcher APK download.');
    }
  }, [nativeInstaller, app.packageName, app.apkUrl, app.apkFileName, app.apkSha256]);

  useEffect(() => {
    if (!nativeInstaller || !app.apkFileName) return;

    const initial = getNativeApkInstallState(
      app.packageName,
      app.apkFileName,
      app.apkSha256 ?? ''
    );
    if (initial?.installed) {
      setPhase('installed');
      if (launchNativeApp(app.packageName)) {
        onClose();
      }
      return;
    }

    if (initial?.downloading) {
      setPhase('downloading');
      setPercent(initial.progressPercent >= 0 ? initial.progressPercent : 0);
    } else if (initial?.downloaded) {
      setDownloadedBytes(initial.sizeBytes);
      setTotalBytes(initial.sizeBytes || (app.apkSizeBytes ?? 0));
      setPercent(100);
      if (!autoStartedRef.current) {
        autoStartedRef.current = true;
        setPhase(initial.canRequestInstalls ? 'installing' : 'permission');
        installDownloadedNativeApk(app.packageName, app.apkFileName);
      } else {
        setPhase('ready');
      }
    } else if (!autoStartedRef.current) {
      autoStartedRef.current = true;
      startDownloadAndInstall();
    }

    return subscribeApkInstallEvents((ev) => {
      if (ev.packageName && ev.packageName !== app.packageName) return;
      switch (ev.type) {
        case 'started':
          setErrorMsg('');
          setPhase('downloading');
          setPercent(0);
          setDownloadedBytes(0);
          break;
        case 'progress':
          setPhase('downloading');
          setDownloadedBytes(ev.downloadedBytes);
          if (ev.totalBytes > 0) setTotalBytes(ev.totalBytes);
          setPercent(ev.percent >= 0 ? ev.percent : 0);
          break;
        case 'downloaded':
          setPercent(100);
          setDownloadedBytes(ev.sizeBytes);
          setTotalBytes(ev.sizeBytes);
          setPhase('ready');
          break;
        case 'permission_needed':
          setPhase('permission');
          break;
        case 'installing':
          setPhase('installing');
          break;
        case 'launched':
          setPhase('installed');
          onClose();
          break;
        case 'cancelled':
          setPhase('idle');
          break;
        case 'resume':
          if (ev.installed) {
            setPhase('installed');
            onNotify?.(`${app.label} installed — launching…`);
            if (launchNativeApp(app.packageName)) {
              onClose();
            }
          } else if (app.apkFileName) {
            const refreshed = getNativeApkInstallState(
              app.packageName,
              app.apkFileName,
              app.apkSha256 ?? ''
            );
            if (refreshed?.downloaded) {
              setPhase(refreshed.canRequestInstalls ? 'ready' : 'permission');
            }
          }
          break;
        case 'error':
          setPhase('error');
          setErrorMsg(ev.message || 'APK download failed.');
          break;
      }
    });
  }, [
    nativeInstaller,
    app.packageName,
    app.apkFileName,
    app.apkSha256,
    app.apkSizeBytes,
    app.label,
    onClose,
    onNotify,
    startDownloadAndInstall,
  ]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      primaryBtnRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(id);
  }, [phase]);

  const statusLine = (() => {
    if (!hasApk) {
      return 'Web preview mode · Press Escape or Return Home to exit';
    }
    if (!nativeInstaller) {
      return `Open on Fire TV to automatically download and run ${app.label} v${app.version} right inside the launcher`;
    }
    switch (phase) {
      case 'downloading':
        return `Downloading ${app.label} v${app.version} (${formatMb(downloadedBytes)} / ${formatMb(totalBytes)})…`;
      case 'ready':
        return `${app.label} v${app.version} downloaded and verified. Ready to install and run.`;
      case 'permission':
        return 'Enable “Install unknown apps” for TV Launcher, then tap Install & Run.';
      case 'installing':
        return `Confirm the Android prompt to finish installing ${app.label}. It will launch automatically when done.`;
      case 'installed':
        return `${app.label} is installed — launching now…`;
      case 'error':
        return errorMsg || `Could not download ${app.label} v${app.version}.`;
      default:
        return `Ready to download and run ${app.label} v${app.version} (${formatMb(totalBytes)}) inside the launcher.`;
    }
  })();

  const handleCancel = () => {
    if (nativeInstaller && phase === 'downloading') {
      cancelNativeApkDownload(app.packageName);
    }
    onClose();
  };

  return (
    <div
      className="fixed inset-0 z-[65] flex flex-col items-center justify-center animate-apple-launch text-white"
      style={{ background: gradientCss(app.colors, 145) }}
      data-remote-scope="true"
    >
      <div className="pointer-events-none absolute inset-0 bg-black/25" />
      <div className="relative z-10 flex flex-col items-center text-center px-6">
        <div className="animate-apple-badge flex h-36 w-64 items-center justify-center rounded-[28px] bg-white/12 p-5 backdrop-blur-md border border-white/25 shadow-2xl">
          <AppArtwork app={app} />
        </div>
        <h2 className="mt-6 font-display text-[36px] font-bold tracking-tight">
          {app.label}
        </h2>
        <p className="mt-2 max-w-md text-[15px] text-white/80">{app.tagline}</p>
        <p className="mt-1.5 max-w-md text-[13px] text-white/70">{statusLine}</p>

        {nativeInstaller && (phase === 'downloading' || phase === 'installing' || phase === 'ready') && (
          <div className="mt-5 w-72">
            <div className="h-2 w-full overflow-hidden rounded-full bg-white/20">
              <div
                className="h-full rounded-full bg-white transition-all duration-150"
                style={{
                  width: `${phase === 'downloading' ? Math.max(4, percent) : 100}%`,
                }}
              />
            </div>
            <div className="mt-1.5 flex items-center justify-between text-[11px] font-medium text-white/70">
              <span>
                {phase === 'downloading'
                  ? 'Downloading APK'
                  : phase === 'installing'
                    ? 'Installing on Fire TV'
                    : 'Verified APK Ready'}
              </span>
              <span>{phase === 'downloading' ? `${percent}%` : '100%'}</span>
            </div>
          </div>
        )}

        <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
          {nativeInstaller && phase === 'installed' && (
            <button
              ref={primaryBtnRef}
              type="button"
              onClick={() => {
                if (launchNativeApp(app.packageName)) onClose();
              }}
              className="rounded-full bg-white px-7 py-2.5 text-[14px] font-semibold text-[#111116] shadow-xl transition-transform hover:scale-[1.05] cursor-pointer"
            >
              Open {app.label}
            </button>
          )}

          {nativeInstaller && phase === 'permission' && (
            <>
              <button
                ref={primaryBtnRef}
                type="button"
                onClick={() => openNativeUnknownSourcesSettings()}
                className="rounded-full bg-white px-7 py-2.5 text-[14px] font-semibold text-[#111116] shadow-xl transition-transform hover:scale-[1.05] cursor-pointer"
              >
                Allow App Installs
              </button>
              <button
                type="button"
                onClick={() => {
                  if (app.apkFileName) {
                    setPhase('installing');
                    installDownloadedNativeApk(app.packageName, app.apkFileName);
                  }
                }}
                className="rounded-full border border-white/35 bg-white/15 px-7 py-2.5 text-[14px] font-semibold text-white shadow-xl transition-transform hover:scale-[1.05] cursor-pointer"
              >
                Install &amp; Run
              </button>
            </>
          )}

          {nativeInstaller && (phase === 'ready' || phase === 'installing') && (
            <button
              ref={primaryBtnRef}
              type="button"
              onClick={() => {
                if (app.apkFileName) {
                  setPhase('installing');
                  installDownloadedNativeApk(app.packageName, app.apkFileName);
                }
              }}
              className="rounded-full bg-white px-7 py-2.5 text-[14px] font-semibold text-[#111116] shadow-xl transition-transform hover:scale-[1.05] cursor-pointer"
            >
              {phase === 'installing' ? 'Open Installer Again' : 'Install & Run'}
            </button>
          )}

          {nativeInstaller && (phase === 'error' || phase === 'idle') && (
            <button
              ref={primaryBtnRef}
              type="button"
              onClick={startDownloadAndInstall}
              className="rounded-full bg-white px-7 py-2.5 text-[14px] font-semibold text-[#111116] shadow-xl transition-transform hover:scale-[1.05] cursor-pointer"
            >
              {phase === 'error' ? 'Retry Download' : `Download & Run v${app.version}`}
            </button>
          )}

          <button
            ref={
              !nativeInstaller || phase === 'downloading'
                ? primaryBtnRef
                : undefined
            }
            type="button"
            onClick={handleCancel}
            className={`rounded-full px-7 py-2.5 text-[14px] font-semibold shadow-xl transition-transform hover:scale-[1.05] cursor-pointer ${
              nativeInstaller && phase !== 'downloading'
                ? 'border border-white/35 bg-white/15 text-white hover:bg-white/25'
                : 'bg-white text-[#111116]'
            }`}
          >
            {nativeInstaller && phase === 'downloading' ? 'Cancel Download' : 'Return Home'}
          </button>
        </div>
      </div>
    </div>
  );
};
