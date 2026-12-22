import React, { useEffect, useMemo, useRef, useState } from 'react';
import QRCode from 'qrcode';
import { Icon } from './Icon';
import {
  AirDropFile,
  AirDropStatus,
  hasNativeAirDrop,
  openNativeStorageFile,
} from '../utils/firetvBridge';

interface AirDropTransferProgress {
  name: string;
  receivedBytes: number;
  totalBytes: number;
  senderIp: string;
}

interface AirDropOverlayProps {
  status: AirDropStatus;
  progress: AirDropTransferProgress | null;
  onStart: (requirePin: boolean) => void;
  onStop: () => void;
  onTogglePin: (requirePin: boolean) => void;
  onRegeneratePin: () => void;
  onOpenFolder: (path?: string) => void;
  onPreviewDropFiles: (files: AirDropFile[]) => void;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

function formatBytes(bytes: number): string {
  if (!bytes || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  if (bytes < 1024 * 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${(bytes / (1024 * 1024 * 1024)).toFixed(2)} GB`;
}

function formatTime(ts: number): string {
  if (!ts) return '';
  return new Date(ts).toLocaleTimeString(undefined, { hour: 'numeric', minute: '2-digit' });
}

export const AirDropOverlay: React.FC<AirDropOverlayProps> = ({
  status,
  progress,
  onStart,
  onStop,
  onTogglePin,
  onRegeneratePin,
  onOpenFolder,
  onPreviewDropFiles,
  onNotify,
  onClose,
}) => {
  const native = useMemo(() => hasNativeAirDrop(), []);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const primaryBtnRef = useRef<HTMLButtonElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const shareUrl = status.running ? status.url : '';
  const displayUrl = status.running ? status.baseUrl || status.url : '';

  useEffect(() => {
    const id = window.setTimeout(() => {
      primaryBtnRef.current?.focus();
    }, 60);
    return () => window.clearTimeout(id);
  }, []);

  // Auto-generate crisp offline QR code whenever AirDrop URL changes
  useEffect(() => {
    let cancelled = false;
    if (!shareUrl) {
      setQrDataUrl('');
      return;
    }
    QRCode.toDataURL(shareUrl, {
      width: 240,
      margin: 1,
      errorCorrectionLevel: 'M',
      color: { dark: '#0A1220', light: '#FFFFFF' },
    })
      .then((url) => {
        if (!cancelled) setQrDataUrl(url);
      })
      .catch(() => {
        if (!cancelled) setQrDataUrl('');
      });
    return () => {
      cancelled = true;
    };
  }, [shareUrl]);

  const progressPct =
    progress && progress.totalBytes > 0
      ? Math.max(2, Math.min(100, Math.round((progress.receivedBytes / progress.totalBytes) * 100)))
      : 0;

  const handleBrowserFilePick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const list = Array.from(e.target.files ?? []);
    if (list.length === 0) return;
    const mapped: AirDropFile[] = list.map((f) => ({
      name: f.name,
      path: f.name,
      sizeBytes: f.size,
      mime: f.type || 'application/octet-stream',
      receivedAt: Date.now(),
      senderIp: 'This Browser',
    }));
    onPreviewDropFiles(mapped);
    e.target.value = '';
  };

  const handleOpenFile = (file: AirDropFile) => {
    if (native) {
      const ok = openNativeStorageFile(file.path);
      if (!ok) onNotify('No external app available to open this file');
    } else {
      onOpenFolder();
    }
  };

  return (
    <div
      data-remote-scope="true"
      className="settings-surface fixed inset-0 z-50 flex flex-col overflow-hidden animate-overlay-in"
    >
      <input
        ref={fileInputRef}
        type="file"
        multiple
        onChange={handleBrowserFilePick}
        className="hidden"
      />

      {/* Header */}
      <header className="relative z-10 flex items-center justify-between gap-4 border-b border-white/10 px-6 md:px-10 py-5">
        <div className="flex items-center gap-3.5">
          <div className="settings-icon-badge flex h-11 w-11 items-center justify-center rounded-[14px]">
            <Icon name="airdrop" size={24} color="#FFFFFF" />
          </div>
          <div>
            <h1 className="font-display text-[22px] font-bold tracking-tight leading-tight">
              AirDrop
            </h1>
            <p className="theme-muted-text text-[12.5px]">
              {status.running
                ? `Receiving on ${status.deviceName} · ${status.requirePin ? 'PIN Protected' : 'Everyone on Wi-Fi'}`
                : 'Turn on AirDrop to send & receive files over local Wi-Fi'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => onOpenFolder(native ? status.saveDir : undefined)}
            className="glass-pill glass-pill-interactive flex items-center gap-2 rounded-full px-4 py-2 text-[13px] font-medium cursor-pointer whitespace-nowrap"
          >
            <Icon name="folder" size={16} />
            <span>Open Folder</span>
          </button>
          <button
            type="button"
            aria-label="Close AirDrop"
            onClick={onClose}
            className="glass-pill glass-circle-interactive flex h-10 w-10 items-center justify-center rounded-full cursor-pointer"
          >
            <Icon name="close" size={18} />
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="relative z-10 no-scrollbar flex-1 overflow-y-auto px-6 md:px-10 py-7">
        <div className="mx-auto grid max-w-[1160px] grid-cols-1 lg:grid-cols-[1.08fr_0.92fr] gap-6 items-start">
          {/* Left: Radar + QR Pairing Card */}
          <section className="glass-pill rounded-[26px] p-6 md:p-8">
            <div className="flex flex-col sm:flex-row items-center gap-7">
              {/* Radar + QR */}
              <div className="relative flex h-[228px] w-[228px] shrink-0 items-center justify-center">
                {status.running && (
                  <>
                    <span
                      aria-hidden="true"
                      className="animate-airdrop-pulse pointer-events-none absolute inset-0 rounded-full border-2"
                      style={{ borderColor: 'var(--accent)', animationDelay: '0s' }}
                    />
                    <span
                      aria-hidden="true"
                      className="animate-airdrop-pulse pointer-events-none absolute inset-0 rounded-full border-2"
                      style={{ borderColor: 'var(--accent)', animationDelay: '1.1s' }}
                    />
                    <span
                      aria-hidden="true"
                      className="animate-airdrop-pulse pointer-events-none absolute inset-0 rounded-full border-2"
                      style={{ borderColor: 'var(--accent)', animationDelay: '2.2s' }}
                    />
                  </>
                )}

                {status.running && qrDataUrl ? (
                  <div className="relative z-10 overflow-hidden rounded-[20px] bg-white p-2.5 shadow-2xl">
                    <img
                      src={qrDataUrl}
                      alt="Scan to open AirDrop upload page"
                      className="h-[172px] w-[172px] block"
                    />
                  </div>
                ) : (
                  <div
                    className="relative z-10 flex h-[156px] w-[156px] flex-col items-center justify-center rounded-full border border-white/20"
                    style={{
                      background: status.running
                        ? 'radial-gradient(circle, var(--accent-soft) 0%, transparent 72%)'
                        : 'rgba(255,255,255,0.06)',
                    }}
                  >
                    <Icon
                      name="airdrop"
                      size={56}
                      color={status.running ? 'var(--accent)' : 'currentColor'}
                    />
                    <span className="theme-muted-text mt-2 text-[12px] font-medium">
                      {status.running ? 'Waiting…' : 'AirDrop Off'}
                    </span>
                  </div>
                )}
              </div>

              {/* Pairing Details & Controls */}
              <div className="min-w-0 flex-1 text-center sm:text-left">
                <div className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-black/20 px-3 py-1 text-[12px] font-semibold">
                  <span
                    className="h-2 w-2 rounded-full"
                    style={{ backgroundColor: status.running ? '#34D399' : '#94A3B8' }}
                  />
                  <span>
                    {status.running
                      ? native
                        ? 'Ready on Wi-Fi'
                        : 'Preview Mode'
                      : 'Stopped'}
                  </span>
                </div>

                <h2 className="mt-3 font-display text-[22px] font-bold tracking-tight">
                  {status.running ? 'Scan to Send Files' : 'Share Wirelessly'}
                </h2>
                <p className="theme-muted-text mt-1 text-[13.5px] leading-relaxed">
                  {status.running
                    ? 'Point your phone camera at the QR code or open the address below on any device connected to the same Wi-Fi.'
                    : 'Start the receiver to drop photos, videos, APKs, or documents straight into your Fire TV Downloads folder.'}
                </p>

                {status.running && displayUrl && (
                  <div className="mt-4 rounded-[14px] border border-white/15 bg-black/25 px-4 py-2.5 text-left">
                    <div className="theme-muted-text text-[10.5px] font-semibold uppercase tracking-wider">
                      Address
                    </div>
                    <div className="mt-0.5 truncate font-mono text-[15px] font-semibold select-all">
                      {displayUrl}
                    </div>
                    {status.requirePin && status.pin && (
                      <div className="mt-2 flex items-center justify-between border-t border-white/10 pt-2">
                        <div>
                          <span className="theme-muted-text text-[11px] font-medium">Pairing PIN: </span>
                          <span className="font-mono text-[16px] font-bold tracking-[0.22em]">
                            {status.pin}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={onRegeneratePin}
                          className="glass-pill glass-pill-interactive rounded-full px-3 py-1 text-[11px] font-medium cursor-pointer"
                        >
                          New PIN
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <div className="mt-5 flex flex-wrap items-center justify-center sm:justify-start gap-2.5">
                  <button
                    ref={primaryBtnRef}
                    type="button"
                    onClick={() => (status.running ? onStop() : onStart(status.requirePin))}
                    className={`rounded-full px-5 py-2.5 text-[13.5px] font-semibold transition-all duration-150 cursor-pointer whitespace-nowrap ${
                      status.running
                        ? 'bg-red-500/85 text-white hover:bg-red-500'
                        : 'glass-pill-active'
                    }`}
                  >
                    {status.running ? 'Stop AirDrop' : 'Turn On AirDrop'}
                  </button>

                  <button
                    type="button"
                    onClick={() => onTogglePin(!status.requirePin)}
                    className={`glass-pill glass-pill-interactive rounded-full px-4 py-2.5 text-[13px] font-medium cursor-pointer whitespace-nowrap ${
                      status.requirePin ? 'border-white/40' : ''
                    }`}
                  >
                    {status.requirePin ? 'PIN: On' : 'PIN: Off (Everyone)'}
                  </button>

                  {!native && (
                    <button
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="glass-pill glass-pill-interactive rounded-full px-4 py-2.5 text-[13px] font-medium cursor-pointer whitespace-nowrap"
                    >
                      Test Drop
                    </button>
                  )}
                </div>

                {/* Honest iPhone note explaining Camera QR vs Apple's closed AirDrop sheet */}
                <div className="mt-4 rounded-[14px] border border-white/12 bg-black/20 px-4 py-3 text-left text-[12px] leading-relaxed">
                  <div className="font-semibold">Using an iPhone?</div>
                  <p className="theme-muted-text mt-0.5">
                    Apple&apos;s built-in AirDrop menu only shows Apple devices. Open your{' '}
                    <strong>iPhone Camera</strong> and scan the QR code (or type the address in{' '}
                    <strong>Safari</strong>) to send Photos, Videos, or Files directly to your Fire TV.
                  </p>
                </div>
              </div>
            </div>

            {/* Active incoming transfer progress */}
            {progress && (
              <div className="mt-6 rounded-[16px] border border-white/15 bg-black/25 p-4">
                <div className="flex items-center justify-between gap-3 text-[13px]">
                  <span className="truncate font-semibold">
                    Receiving {progress.name}
                    <span className="theme-muted-text font-normal"> · {progress.senderIp}</span>
                  </span>
                  <span className="tabular-nums font-semibold">{progressPct}%</span>
                </div>
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-white/15">
                  <div
                    className="h-full rounded-full transition-all duration-150"
                    style={{ width: `${progressPct}%`, background: 'var(--accent)' }}
                  />
                </div>
                <div className="theme-muted-text mt-1.5 text-[11.5px] tabular-nums">
                  {formatBytes(progress.receivedBytes)} / {formatBytes(progress.totalBytes)}
                </div>
              </div>
            )}

            {/* Save folder summary */}
            <div className="mt-6 flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-4 text-[12px]">
              <span className="theme-muted-text truncate">
                Saving to: <span className="font-mono opacity-90">{status.saveDir}</span>
              </span>
              {!native && (
                <span className="theme-muted-text">
                  Live Wi-Fi server runs inside the Fire TV APK
                </span>
              )}
            </div>
          </section>

          {/* Right: Received Files */}
          <section className="glass-pill rounded-[26px] p-6">
            <div className="flex items-center justify-between gap-3">
              <div>
                <h2 className="font-display text-[18px] font-bold">Received Files</h2>
                <p className="theme-muted-text text-[12px]">
                  {status.files.length} {status.files.length === 1 ? 'item' : 'items'} in AirDrop folder
                </p>
              </div>
              <button
                type="button"
                onClick={() => onOpenFolder(native ? status.saveDir : undefined)}
                className="glass-pill glass-pill-interactive rounded-full px-3.5 py-1.5 text-[12px] font-medium cursor-pointer"
              >
                Manage All
              </button>
            </div>

            {status.files.length === 0 ? (
              <div className="flex h-[240px] flex-col items-center justify-center gap-2.5 text-center">
                <Icon name="download" size={34} />
                <p className="theme-muted-text text-[13.5px] max-w-[260px]">
                  Files sent from your phone or computer will appear here automatically.
                </p>
              </div>
            ) : (
              <div className="no-scrollbar mt-4 flex max-h-[380px] flex-col gap-2 overflow-y-auto pr-0.5">
                {status.files.map((file) => (
                  <div
                    key={`${file.path}-${file.receivedAt}`}
                    className="flex items-center justify-between gap-3 rounded-[14px] border border-white/10 bg-black/20 px-3.5 py-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px]"
                        style={{ backgroundColor: 'var(--accent-soft)' }}
                      >
                        <Icon
                          name={
                            file.mime.startsWith('image/')
                              ? 'picture'
                              : file.mime.startsWith('video/')
                              ? 'play'
                              : file.mime.startsWith('audio/')
                              ? 'audio'
                              : 'download'
                          }
                          size={17}
                        />
                      </span>
                      <div className="min-w-0">
                        <div className="truncate text-[13.5px] font-semibold">{file.name}</div>
                        <div className="theme-muted-text text-[11.5px] tabular-nums">
                          {formatBytes(file.sizeBytes)}
                          {file.receivedAt ? ` · ${formatTime(file.receivedAt)}` : ''}
                          {file.senderIp ? ` · ${file.senderIp}` : ''}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenFile(file)}
                      className="glass-pill glass-pill-interactive shrink-0 rounded-full px-3 py-1.5 text-[12px] font-medium cursor-pointer"
                    >
                      {/\.apk$/i.test(file.name) ? 'Install' : 'Open'}
                    </button>
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      </main>
    </div>
  );
};
