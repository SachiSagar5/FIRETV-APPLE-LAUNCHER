import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  cancelNativeSpeedTest,
  hasNativeSpeedTest,
  SpeedTestEvent,
  startNativeSpeedTest,
  subscribeSpeedTestEvents,
} from '../utils/firetvBridge';
import { runBrowserSpeedTest } from '../utils/speedTest';
import { Icon } from './Icon';

interface SpeedTestOverlayProps {
  accentColor: string;
  networkLabel: string;
  onNotify: (msg: string) => void;
  onClose: () => void;
}

type TestPhase = 'idle' | 'ping' | 'download' | 'done' | 'error';

function streamingVerdict(mbps: number): { label: string; detail: string; color: string } {
  if (mbps >= 25) {
    return {
      label: 'Ready for 4K IPTV',
      detail: 'Fast enough for smooth 4K HDR live channels and VOD.',
      color: '#30D158',
    };
  }
  if (mbps >= 10) {
    return {
      label: 'Ready for 1080p HD',
      detail: 'Good for Full HD streams. 4K channels may occasionally buffer.',
      color: '#0A84FF',
    };
  }
  if (mbps >= 3) {
    return {
      label: 'Ready for 720p SD',
      detail: 'Best suited for standard HD. Move closer to your Wi-Fi router for 4K.',
      color: '#FF9F0A',
    };
  }
  return {
    label: 'Slow connection',
    detail: 'May buffer during live TV playback. Check Wi-Fi signal or router.',
    color: '#FF453A',
  };
}

/** Maps Mbps onto a 0..1 non-linear gauge scale so low and high speeds both read clearly. */
function mbpsToGauge(mbps: number): number {
  if (mbps <= 0) return 0;
  if (mbps <= 10) return (mbps / 10) * 0.28;
  if (mbps <= 50) return 0.28 + ((mbps - 10) / 40) * 0.34;
  if (mbps <= 150) return 0.62 + ((mbps - 50) / 100) * 0.24;
  return Math.min(1, 0.86 + ((mbps - 150) / 350) * 0.14);
}

export const SpeedTestOverlay: React.FC<SpeedTestOverlayProps> = ({
  accentColor,
  networkLabel,
  onNotify,
  onClose,
}) => {
  const nativeMode = hasNativeSpeedTest();
  const [phase, setPhase] = useState<TestPhase>('idle');
  const [mbps, setMbps] = useState(0);
  const [peakMbps, setPeakMbps] = useState(0);
  const [pingMs, setPingMs] = useState<number | null>(null);
  const [jitterMs, setJitterMs] = useState<number | null>(null);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const abortRef = useRef<AbortController | null>(null);
  const primaryBtnRef = useRef<HTMLButtonElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const handleEvent = useCallback(
    (ev: SpeedTestEvent) => {
      switch (ev.type) {
        case 'phase':
          setPhase(ev.phase);
          if (typeof ev.pingMs === 'number' && ev.pingMs >= 0) setPingMs(ev.pingMs);
          if (typeof ev.jitterMs === 'number') setJitterMs(ev.jitterMs);
          break;
        case 'ping':
          setPingMs(ev.pingMs);
          break;
        case 'progress':
          setPhase('download');
          setMbps(ev.mbps);
          setPeakMbps(ev.peakMbps);
          setProgress(ev.progress);
          break;
        case 'done':
          setPhase('done');
          setMbps(ev.downloadMbps);
          setPeakMbps(ev.peakMbps);
          if (ev.pingMs >= 0) setPingMs(ev.pingMs);
          setJitterMs(ev.jitterMs);
          setProgress(100);
          onNotify(`Speed test complete: ${ev.downloadMbps} Mbps`);
          break;
        case 'cancelled':
          setPhase('idle');
          break;
        case 'error':
          setPhase('error');
          setErrorMsg(ev.message);
          break;
      }
    },
    [onNotify]
  );

  useEffect(() => {
    if (!nativeMode) return;
    return subscribeSpeedTestEvents(handleEvent);
  }, [nativeMode, handleEvent]);

  useEffect(() => {
    const id = window.setTimeout(() => {
      primaryBtnRef.current?.focus();
    }, 50);
    return () => {
      window.clearTimeout(id);
      abortRef.current?.abort();
      if (nativeMode) cancelNativeSpeedTest();
    };
  }, [nativeMode]);

  const startTest = () => {
    setErrorMsg('');
    setMbps(0);
    setPeakMbps(0);
    setPingMs(null);
    setJitterMs(null);
    setProgress(0);
    setPhase('ping');

    if (nativeMode) {
      if (!startNativeSpeedTest()) {
        setPhase('error');
        setErrorMsg('Could not start native speed test.');
      }
    } else {
      abortRef.current?.abort();
      const ctrl = new AbortController();
      abortRef.current = ctrl;
      void runBrowserSpeedTest(ctrl.signal, handleEvent);
    }
  };

  const stopTest = () => {
    if (nativeMode) {
      cancelNativeSpeedTest();
    } else {
      abortRef.current?.abort();
    }
    setPhase('idle');
  };

  const running = phase === 'ping' || phase === 'download';
  const gaugeFraction = mbpsToGauge(mbps);
  const verdict = phase === 'done' ? streamingVerdict(mbps) : null;

  // Semi-circle arc math (radius 96, length ≈ 301.6)
  const arcLen = Math.PI * 96;
  const strokeOffset = arcLen * (1 - gaugeFraction);

  const handleKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight' && e.key !== 'ArrowUp' && e.key !== 'ArrowDown') {
      return;
    }
    const items = Array.from(
      containerRef.current?.querySelectorAll<HTMLButtonElement>('button:not(:disabled)') ?? []
    );
    if (items.length === 0) return;
    const idx = items.indexOf(document.activeElement as HTMLButtonElement);
    e.preventDefault();
    const delta = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : -1;
    items[(idx + delta + items.length) % items.length]?.focus();
  };

  return (
    <div
      role="dialog"
      aria-label="Network Speed Test"
      data-remote-scope="true"
      onKeyDown={handleKeyDown}
      className="settings-surface fixed inset-0 z-50 flex flex-col animate-overlay-in"
    >
      {/* Header */}
      <div className="relative z-10 flex items-center justify-center px-8 pt-6 pb-2">
        <button
          type="button"
          onClick={() => {
            if (running) stopTest();
            onClose();
          }}
          className="glass-pill glass-pill-interactive absolute left-8 flex items-center gap-1.5 rounded-full px-4 py-1.5 text-[13px] font-medium cursor-pointer"
        >
          <span>Back</span>
        </button>
        <h2 className="font-display text-[26px] font-bold tracking-tight">
          Network Speed Test
        </h2>
        <button
          type="button"
          aria-label="Close speed test"
          onClick={() => {
            if (running) stopTest();
            onClose();
          }}
          className="glass-pill glass-circle-interactive absolute right-8 flex h-9 w-9 items-center justify-center rounded-full cursor-pointer"
        >
          <Icon name="close" size={17} />
        </button>
      </div>

      {/* Main Content */}
      <div
        ref={containerRef}
        className="relative z-10 mx-auto flex w-full max-w-[760px] flex-1 flex-col items-center justify-center px-6 pb-10"
      >
        {/* Arc Gauge */}
        <div className="glass-dark flex w-full flex-col items-center rounded-[28px] px-8 py-8">
          <p className="text-[12.5px] font-medium opacity-75">{networkLabel}</p>

          <div className="relative mt-4 flex h-[156px] w-[260px] flex-col items-center justify-end">
            <svg viewBox="0 0 240 132" className="absolute inset-0 h-full w-full" aria-hidden="true">
              <path
                d="M 24 116 A 96 96 0 0 1 216 116"
                fill="none"
                stroke="currentColor"
                strokeOpacity={0.14}
                strokeWidth={16}
                strokeLinecap="round"
              />
              <path
                d="M 24 116 A 96 96 0 0 1 216 116"
                fill="none"
                stroke={verdict ? verdict.color : accentColor}
                strokeWidth={16}
                strokeLinecap="round"
                strokeDasharray={arcLen}
                strokeDashoffset={strokeOffset}
                style={{ transition: 'stroke-dashoffset 180ms ease-out, stroke 220ms ease' }}
              />
            </svg>

            <div className="relative z-10 flex flex-col items-center pb-1">
              <span className="font-display tabular-nums text-[46px] font-bold leading-none tracking-tight">
                {phase === 'ping' ? '…' : mbps.toFixed(1)}
              </span>
              <span className="mt-1 text-[13px] font-medium opacity-75">Mbps download</span>
            </div>
          </div>

          <p className="mt-2 min-h-[20px] text-[13px] font-medium opacity-80">
            {phase === 'idle' && 'Measure download speed & ping to check 4K IPTV readiness.'}
            {phase === 'ping' && 'Measuring latency…'}
            {phase === 'download' && `Testing download throughput… ${progress}%`}
            {phase === 'error' && (errorMsg || 'Speed test failed.')}
            {verdict && verdict.detail}
          </p>

          {verdict && (
            <div className="mt-2 text-[15px] font-bold" style={{ color: verdict.color }}>
              {verdict.label}
            </div>
          )}

          {/* Metrics Row */}
          <div className="mt-6 grid w-full grid-cols-3 gap-4 border-t border-slate-900/10 dark:border-white/12 pt-5 text-center">
            <div>
              <div className="text-[12px] font-medium opacity-65">Ping</div>
              <div className="mt-0.5 tabular-nums text-[22px] font-bold">
                {pingMs !== null && pingMs >= 0 ? `${pingMs} ms` : '—'}
              </div>
            </div>
            <div>
              <div className="text-[12px] font-medium opacity-65">Jitter</div>
              <div className="mt-0.5 tabular-nums text-[22px] font-bold">
                {jitterMs !== null ? `${jitterMs} ms` : '—'}
              </div>
            </div>
            <div>
              <div className="text-[12px] font-medium opacity-65">Peak</div>
              <div className="mt-0.5 tabular-nums text-[22px] font-bold">
                {peakMbps > 0 ? `${peakMbps.toFixed(1)}` : '—'}
                {peakMbps > 0 && <span className="ml-1 text-[12px] font-medium opacity-70">Mbps</span>}
              </div>
            </div>
          </div>

          {/* Actions */}
          <div className="mt-7 flex flex-wrap items-center justify-center gap-3">
            <button
              ref={primaryBtnRef}
              type="button"
              onClick={running ? stopTest : startTest}
              className="flex items-center gap-2 rounded-full px-8 py-3 text-[15px] font-semibold text-white shadow-xl transition-transform hover:scale-[1.04] focus-visible:scale-[1.04] focus:outline-none cursor-pointer"
              style={{ backgroundColor: running ? '#FF453A' : accentColor }}
            >
              <Icon name={running ? 'close' : 'speed'} size={18} color="#FFFFFF" />
              <span>
                {running ? 'Stop Test' : phase === 'done' || phase === 'error' ? 'Run Again' : 'Start Speed Test'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => {
                if (running) stopTest();
                onClose();
              }}
              className="glass-pill glass-pill-interactive rounded-full px-6 py-3 text-[14px] font-semibold cursor-pointer"
            >
              Done
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
