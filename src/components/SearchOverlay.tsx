import React, { useEffect, useMemo, useRef, useState } from 'react';
import { TvApp } from '../types';
import { Icon } from './Icon';
import { AppTile } from './AppTile';

interface SearchOverlayProps {
  apps: TvApp[];
  showLabels: boolean;
  onClose: () => void;
  onLaunchApp: (app: TvApp) => void;
  onNotify: (msg: string) => void;
}

const KEY_ROWS = ['ABCDEFGHIJ', 'KLMNOPQRST', 'UVWXYZ'];

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
  start: () => void;
}

export const SearchOverlay: React.FC<SearchOverlayProps> = ({
  apps,
  showLabels,
  onClose,
  onLaunchApp,
  onNotify,
}) => {
  const [query, setQuery] = useState('');
  const [listening, setListening] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return apps;
    return apps.filter(
      (a) =>
        a.label.toLowerCase().includes(q) ||
        a.category.toLowerCase().includes(q)
    );
  }, [apps, query]);

  const handleVoice = () => {
    const w = window as unknown as {
      SpeechRecognition?: new () => SpeechRecognitionInstance;
      webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
    };
    const Rec = w.SpeechRecognition || w.webkitSpeechRecognition;
    if (!Rec) {
      onNotify("Voice search isn't available in this browser");
      return;
    }
    try {
      const recognition = new Rec();
      recognition.lang = 'en-US';
      recognition.interimResults = false;
      recognition.onresult = (e) => {
        const text = e.results?.[0]?.[0]?.transcript ?? '';
        if (text) setQuery(text);
      };
      recognition.onerror = () => {
        setListening(false);
        onNotify('Could not capture voice input');
      };
      recognition.onend = () => setListening(false);
      setListening(true);
      recognition.start();
    } catch {
      setListening(false);
      onNotify('Voice search could not start');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-black/75 backdrop-blur-2xl px-8 md:px-14 pt-8 pb-8 animate-overlay-in">
      <div className="flex items-center justify-between">
        <h2 className="font-display text-[28px] font-bold tracking-tight text-white">
          Search
        </h2>
        <button
          type="button"
          aria-label="Close search"
          onClick={onClose}
          className="glass-pill glass-circle-interactive flex h-10 w-10 items-center justify-center rounded-full text-white transition-all duration-200 cursor-pointer"
        >
          <Icon name="close" size={18} />
        </button>
      </div>

      {/* Search field + Voice button */}
      <div className="mt-5 flex items-center gap-3.5">
        <div className="glass-pill flex flex-1 items-center gap-3 rounded-[14px] px-5 py-3">
          <Icon name="search" size={19} color="rgba(255,255,255,0.7)" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search apps"
            className="w-full bg-transparent text-[18px] font-medium text-white placeholder-white/45 focus:outline-none"
          />
          {query && (
            <button
              type="button"
              aria-label="Clear search"
              onClick={() => setQuery('')}
              className="text-white/60 hover:text-white cursor-pointer"
            >
              <Icon name="close" size={17} />
            </button>
          )}
        </div>
        <button
          type="button"
          aria-label="Voice search"
          onClick={handleVoice}
          className={`glass-pill glass-circle-interactive flex h-13 w-13 shrink-0 items-center justify-center rounded-full transition-all duration-200 cursor-pointer ${
            listening ? 'bg-white text-[#111116]' : 'text-white'
          }`}
        >
          <Icon name="mic" size={20} />
        </button>
      </div>

      {/* Results grid */}
      <div className="no-scrollbar mt-6 flex-1 overflow-y-auto px-2 py-2">
        {matches.length === 0 ? (
          <div className="flex h-40 items-center justify-center text-[15px] text-white/65">
            No apps match &ldquo;{query.trim()}&rdquo;
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-x-5 gap-y-5">
            {matches.map((app, idx) => (
              <AppTile
                key={app.id}
                app={app}
                showLabels={showLabels}
                enterDelayMs={Math.min(idx * 25, 220)}
                onClick={() => onLaunchApp(app)}
              />
            ))}
          </div>
        )}
      </div>

      {/* On-screen letter keyboard matching MainActivity.openSearch() */}
      <div className="mt-4 flex flex-col items-center gap-2 pt-2">
        {KEY_ROWS.map((row) => (
          <div key={row} className="flex flex-wrap justify-center gap-2">
            {row.split('').map((ch) => (
              <button
                key={ch}
                type="button"
                aria-label={`Letter ${ch}`}
                onClick={() => setQuery((q) => q + ch.toLowerCase())}
                className="glass-pill glass-circle-interactive flex h-10 w-10 items-center justify-center rounded-full text-[15px] font-semibold text-white transition-all duration-150 cursor-pointer"
              >
                {ch}
              </button>
            ))}
          </div>
        ))}
        <div className="mt-1.5 flex items-center gap-3">
          <button
            type="button"
            onClick={() => setQuery((q) => q + ' ')}
            className="glass-pill glass-pill-interactive rounded-full px-6 py-2 text-[13px] font-medium text-white transition-all duration-150 cursor-pointer whitespace-nowrap"
          >
            Space
          </button>
          <button
            type="button"
            onClick={() => setQuery((q) => q.slice(0, -1))}
            className="glass-pill glass-pill-interactive flex items-center gap-2 rounded-full px-5 py-2 text-[13px] font-medium text-white transition-all duration-150 cursor-pointer whitespace-nowrap"
          >
            <Icon name="backspace" size={16} />
            <span>Delete</span>
          </button>
          <button
            type="button"
            onClick={() => setQuery('')}
            className="glass-pill glass-pill-interactive rounded-full px-5 py-2 text-[13px] font-medium text-white transition-all duration-150 cursor-pointer whitespace-nowrap"
          >
            Clear
          </button>
        </div>
      </div>
    </div>
  );
};
