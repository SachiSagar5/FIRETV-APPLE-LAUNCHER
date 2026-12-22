import React from 'react';
import { IconName, TvApp } from '../types';
import { Icon } from './Icon';

interface AppArtworkProps {
  app?: TvApp;
  special?: {
    label: string;
    icon: IconName;
    count?: number;
  };
}

/**
 * High-impact, dead-centered 16:9 app icons modeled after APL-Launcher's
 * Simple Icons / Dashboard Icons catalog. Every SVG scales proportionally
 * inside the card's absolute inset-0 flex container so alignment is exact.
 */
export const AppArtwork: React.FC<AppArtworkProps> = ({ app, special }) => {
  if (special) {
    if (special.icon === 'gear') {
      return (
        <svg viewBox="0 0 24 24" className="block h-[60%] w-auto max-w-[68%] drop-shadow-[0_4px_12px_rgba(0,0,0,0.45)]" aria-hidden="true">
          <defs>
            <linearGradient id="settings-gear-grad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stopColor="#F5F7FC" />
              <stop offset="100%" stopColor="#B8C0CC" />
            </linearGradient>
          </defs>
          <path
            fill="url(#settings-gear-grad)"
            fillRule="evenodd"
            clipRule="evenodd"
            d="M10.42 2.2h3.16l.56 2.38c.58.18 1.13.41 1.64.7l2.14-1.2 2.24 2.24-1.2 2.14c.29.51.52 1.06.7 1.64l2.38.56v3.16l-2.38.56c-.18.58-.41 1.13-.7 1.64l1.2 2.14-2.24 2.24-2.14-1.2c-.51.29-1.06.52-1.64.7l-.56 2.38h-3.16l-.56-2.38a7.4 7.4 0 0 1-1.64-.7l-2.14 1.2-2.24-2.24 1.2-2.14a7.4 7.4 0 0 1-.7-1.64L2 13.58v-3.16l2.38-.56c.18-.58.41-1.13.7-1.64L3.88 6.08l2.24-2.24 2.14 1.2c.51-.29 1.06-.52 1.64-.7L10.42 2.2ZM12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6Z"
          />
        </svg>
      );
    }

    return (
      <span className="flex h-full w-full flex-col items-center justify-center">
        <Icon name={special.icon} size={46} color="#FFFFFF" className="block h-[48%] w-auto" />
        {typeof special.count === 'number' && special.count > 0 && (
          <span className="mt-1 text-[11px] font-medium leading-none text-white/85">
            {special.count} {special.count === 1 ? 'app' : 'apps'}
          </span>
        )}
      </span>
    );
  }

  if (!app) return null;

  if (app.iconDataUrl) {
    return (
      <img
        src={app.iconDataUrl}
        alt={app.label}
        className="block h-full w-full object-cover"
      />
    );
  }

  switch (app.id) {
    case 'prime-video':
      return (
        <svg viewBox="0 0 260 96" className="block h-[62%] w-auto max-w-[82%] drop-shadow-[0_3px_10px_rgba(0,0,0,0.35)]" aria-hidden="true">
          <text
            x="130"
            y="49"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="40"
            fontWeight="700"
            fontFamily="var(--font-display)"
            letterSpacing="-1.4"
          >
            prime video
          </text>
          <path
            d="M66 64c35 22 94 22 128-2"
            fill="none"
            stroke="#00A8E1"
            strokeWidth="6.5"
            strokeLinecap="round"
          />
          <path
            d="M181 58l15 2-4.5 14"
            fill="none"
            stroke="#00A8E1"
            strokeWidth="6"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </svg>
      );

    case 'netflix':
      /* Official Netflix N ribbon geometry (Simple Icons faithful) */
      return (
        <svg viewBox="0 0 24 24" className="block h-[58%] w-auto max-w-[58%] drop-shadow-[0_4px_14px_rgba(0,0,0,0.5)]" aria-hidden="true">
          <path
            fill="#B1060F"
            d="M5.398 0v.006c3.028 8.556 5.37 15.175 8.348 23.596 2.344.058 4.85.398 4.854.398-2.8-7.924-5.923-16.747-8.487-24zm8.489 0v9.63L18.6 22.951c-.043-7.86-.004-15.913.002-22.95zM5.398 1.05V24c1.873-.225 2.81-.312 4.715-.398v-9.22z"
          />
          <path
            fill="#E50914"
            d="M5.398 0h4.715l8.487 24c-1.872-.16-3.11-.318-4.854-.398z"
          />
        </svg>
      );

    case 'youtube':
      /* Official YouTube play emblem (Simple Icons faithful) */
      return (
        <svg viewBox="0 0 24 24" className="block h-[56%] w-auto max-w-[72%] drop-shadow-[0_4px_12px_rgba(0,0,0,0.35)]" aria-hidden="true">
          <path
            fill="#FFFFFF"
            d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814Z"
          />
          <polygon points="9.75,15.02 15.5,12 9.75,8.98" fill="#FF0000" />
        </svg>
      );

    case 'disney-plus':
      return (
        <svg viewBox="0 0 220 100" className="block h-[66%] w-auto max-w-[80%] drop-shadow-[0_3px_10px_rgba(0,0,0,0.4)]" aria-hidden="true">
          <defs>
            <linearGradient id="disney-arc" x1="0" y1="0" x2="1" y2="0">
              <stop offset="0%" stopColor="rgba(120,210,255,0.2)" />
              <stop offset="65%" stopColor="#8EE1FF" />
              <stop offset="100%" stopColor="#FFFFFF" />
            </linearGradient>
          </defs>
          <path
            d="M32 44C62 10 138 8 172 40"
            fill="none"
            stroke="url(#disney-arc)"
            strokeWidth="4.2"
            strokeLinecap="round"
          />
          <text
            x="96"
            y="76"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="44"
            fontWeight="700"
            fontFamily="var(--font-display)"
            letterSpacing="-1.2"
          >
            Disney
          </text>
          <path d="M172 46v22M161 57h22" stroke="#FFFFFF" strokeWidth="6" strokeLinecap="round" />
        </svg>
      );

    case 'spotify':
      /* Official Spotify emblem (Simple Icons faithful) */
      return (
        <svg viewBox="0 0 24 24" className="block h-[58%] w-auto max-w-[60%] drop-shadow-[0_4px_12px_rgba(0,0,0,0.35)]" aria-hidden="true">
          <path
            fill="#FFFFFF"
            d="M12 0C5.4 0 0 5.4 0 12s5.4 12 12 12 12-5.4 12-12S18.66 0 12 0zm5.521 17.34c-.24.359-.66.48-1.021.24-2.82-1.74-6.36-2.101-10.561-1.141-.418.122-.779-.179-.899-.539-.12-.421.18-.78.54-.9 4.56-1.021 8.52-.6 11.64 1.32.42.18.479.659.301 1.02zm1.44-3.3c-.301.42-.841.6-1.262.3-3.239-1.98-8.159-2.58-11.939-1.38-.479.12-1.02-.12-1.14-.6-.12-.48.12-1.021.6-1.141C9.6 9.9 15 10.561 18.72 12.84c.361.181.54.78.241 1.2zm.12-3.36C15.24 8.4 8.82 8.16 5.16 9.301c-.6.179-1.2-.181-1.38-.721-.18-.601.18-1.2.72-1.381 4.26-1.26 11.28-1.02 15.721 1.621.539.3.719 1.02.419 1.56-.299.421-1.02.599-1.559.3z"
          />
        </svg>
      );

    case 'apple-tv':
      return (
        <svg viewBox="0 0 180 72" className="block h-[56%] w-auto max-w-[76%] drop-shadow-[0_3px_10px_rgba(0,0,0,0.4)]" aria-hidden="true">
          <rect x="14" y="16" width="46" height="34" rx="7" fill="none" stroke="#FFFFFF" strokeWidth="4.2" />
          <line x1="25" y1="58" x2="49" y2="58" stroke="#FFFFFF" strokeWidth="4.2" strokeLinecap="round" />
          <text
            x="118"
            y="47"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="36"
            fontWeight="700"
            fontFamily="var(--font-display)"
            letterSpacing="-1"
          >
            tv+
          </text>
        </svg>
      );

    case 'plex':
      /* Official Plex mark (Simple Icons faithful) */
      return (
        <svg viewBox="0 0 176 64" className="block h-[56%] w-auto max-w-[76%] drop-shadow-[0_3px_10px_rgba(0,0,0,0.4)]" aria-hidden="true">
          <text
            x="66"
            y="46"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="44"
            fontWeight="700"
            fontFamily="var(--font-display)"
            letterSpacing="-1.4"
          >
            plex
          </text>
          <polygon points="122,12 138,12 154,32 138,52 122,52 138,32" fill="#EBAF00" />
        </svg>
      );

    case 'jellyfin':
      /* Official Jellyfin emblem (Simple Icons faithful) */
      return (
        <svg viewBox="0 0 24 24" className="block h-[58%] w-auto max-w-[60%] drop-shadow-[0_4px_12px_rgba(0,0,0,0.4)]" aria-hidden="true">
          <path
            fill="#FFFFFF"
            d="M12 .002C8.826.002-1.398 18.537.16 21.666c1.56 3.129 22.14 3.094 23.682 0C25.384 18.573 15.177 0 12 0zm7.76 18.949c-1.008 2.028-14.493 2.05-15.514 0C3.224 16.9 9.92 4.755 12.003 4.755c2.081 0 8.77 12.166 7.759 14.196zM12 9.198c-1.054 0-4.446 6.15-3.93 7.189.518 1.04 7.348 1.027 7.86 0 .511-1.027-2.874-7.19-3.93-7.19z"
          />
        </svg>
      );

    case 'twitch':
      /* Official Twitch glitch mark (Simple Icons faithful) */
      return (
        <svg viewBox="0 0 24 24" className="block h-[56%] w-auto max-w-[60%] drop-shadow-[0_4px_12px_rgba(0,0,0,0.4)]" aria-hidden="true">
          <path
            fill="#FFFFFF"
            d="M11.571 4.714h1.715v5.143H11.57zm4.715 0H18v5.143h-1.714zM6 0L1.714 4.286v15.428h5.143V24l4.286-4.286h3.428L22.286 12V0zm14.571 11.143l-3.428 3.428h-3.429l-3 3v-3H6.857V1.714h13.714Z"
          />
        </svg>
      );

    case 'vlc':
      /* Official VLC traffic cone silhouette */
      return (
        <svg viewBox="0 0 24 24" className="block h-[60%] w-auto max-w-[60%] drop-shadow-[0_4px_12px_rgba(0,0,0,0.4)]" aria-hidden="true">
          <path fill="#FFFFFF" d="M12 1.8c-.7 0-1.35.42-1.56 1.08L6.1 16.5H4.2a1.1 1.1 0 0 0-1.06.82L2.1 21.1a.9.9 0 0 0 .87 1.15h18.06a.9.9 0 0 0 .87-1.15l-1.04-3.78a1.1 1.1 0 0 0-1.06-.82h-1.9L13.56 2.88A1.63 1.63 0 0 0 12 1.8Z" />
          <path fill="#FF8800" d="M9.6 7.4h4.8l.95 3H8.65l.95-3Zm-1.95 6h8.7l.98 3.1H6.67l.98-3.1Z" />
        </svg>
      );

    case 'retroarch':
      return (
        <svg viewBox="0 0 24 24" className="block h-[56%] w-auto max-w-[70%] drop-shadow-[0_4px_12px_rgba(0,0,0,0.4)]" aria-hidden="true">
          <path
            fill="#FFFFFF"
            d="M6.8 6.5h10.4l1.2 3.2h2.2l1.4 5h-3.1l-.9-2.2H6l-.9 2.2H2l1.4-5h2.2l1.2-3.2Zm1.9 3.6v2.1h1.9v-2.1H8.7Zm4.7 0v2.1h1.9v-2.1h-1.9ZM6.4 15.8l-1.8 2.4h2.8l1.6-2.4H6.4Zm8.6 0 1.6 2.4h2.8l-1.8-2.4H15Z"
          />
        </svg>
      );

    case 'kodi':
      /* Official Kodi diamond mark (Simple Icons faithful) */
      return (
        <svg viewBox="0 0 24 24" className="block h-[58%] w-auto max-w-[60%] drop-shadow-[0_4px_12px_rgba(0,0,0,0.4)]" aria-hidden="true">
          <path
            fill="#FFFFFF"
            d="M11.988 0a1.55 1.55 0 0 0-1.08.46L6.42 4.948v7.63l7.97-7.97-1.33-1.33a1.55 1.55 0 0 0-1.07-.46zM3.67 7.698L.45 10.917a1.53 1.53 0 0 0 0 2.164l3.22 3.22zM16.22 7.7L9.36 14.56l4.46 4.46 2.4-2.4-4.46-4.46 4.46-4.46zm2.93 1.48l-3.04 3.04 3.04 3.04 4.4-4.4c.6-.6.6-1.56 0-2.16zM6.42 15.46v3.6l4.49 4.48c.6.6 1.57.6 2.17 0l2.14-2.14-4.46-4.46z"
          />
        </svg>
      );

    case 'mubi':
      return (
        <svg viewBox="0 0 184 64" className="block h-[52%] w-auto max-w-[78%] drop-shadow-[0_3px_10px_rgba(0,0,0,0.4)]" aria-hidden="true">
          <circle cx="20" cy="20" r="6" fill="#FFFFFF" />
          <circle cx="38" cy="20" r="6" fill="#FFFFFF" />
          <circle cx="56" cy="20" r="6" fill="#FFFFFF" />
          <circle cx="20" cy="38" r="6" fill="#FFFFFF" />
          <circle cx="38" cy="38" r="6" fill="#FFFFFF" />
          <circle cx="56" cy="38" r="6" fill="#FFFFFF" />
          <text
            x="124"
            y="43"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="36"
            fontWeight="800"
            fontFamily="var(--font-display)"
            letterSpacing="1.5"
          >
            MUBI
          </text>
        </svg>
      );

    case 'soundcloud':
      /* Official SoundCloud cloud + bars mark */
      return (
        <svg viewBox="0 0 24 24" className="block h-[58%] w-auto max-w-[72%] drop-shadow-[0_4px_12px_rgba(0,0,0,0.35)]" aria-hidden="true">
          <path
            fill="#FFFFFF"
            d="M11.6 18.2h9.2a3.2 3.2 0 0 0 .4-6.37 4.7 4.7 0 0 0-9.12-1.45v7.82ZM9.4 10.6v7.6h1.2v-7.6H9.4Zm-2.3 1.2v6.4h1.2v-6.4H7.1Zm-2.3 1.1v5.3H6v-5.3H4.8Zm-2.3 1.4v3.9h1.2v-3.9H2.5Z"
          />
        </svg>
      );

    case 'silk':
      return (
        <svg viewBox="0 0 24 24" className="block h-[58%] w-auto max-w-[60%] drop-shadow-[0_4px_12px_rgba(0,0,0,0.35)]" aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="none" stroke="#FFFFFF" strokeWidth="1.9" />
          <ellipse cx="12" cy="12" rx="4.2" ry="9" fill="none" stroke="#FFFFFF" strokeWidth="1.6" />
          <line x1="3.4" y1="9" x2="20.6" y2="9" stroke="#FFFFFF" strokeWidth="1.5" />
          <line x1="3.4" y1="15" x2="20.6" y2="15" stroke="#FFFFFF" strokeWidth="1.5" />
        </svg>
      );

    case 'nba':
      return (
        <svg viewBox="0 0 24 24" className="block h-[58%] w-auto max-w-[60%] drop-shadow-[0_4px_12px_rgba(0,0,0,0.35)]" aria-hidden="true">
          <circle cx="12" cy="12" r="9" fill="none" stroke="#FFFFFF" strokeWidth="1.9" />
          <line x1="3" y1="12" x2="21" y2="12" stroke="#FFFFFF" strokeWidth="1.6" />
          <line x1="12" y1="3" x2="12" y2="21" stroke="#FFFFFF" strokeWidth="1.6" />
          <path d="M6.2 5.4c3 3.4 3 9.8 0 13.2M17.8 5.4c-3 3.4-3 9.8 0 13.2" fill="none" stroke="#FFFFFF" strokeWidth="1.5" />
        </svg>
      );

    case 'steam-link':
      return (
        <svg viewBox="0 0 24 24" className="block h-[58%] w-auto max-w-[60%] drop-shadow-[0_4px_12px_rgba(0,0,0,0.35)]" aria-hidden="true">
          <path
            fill="#FFFFFF"
            d="M11.979 0C5.678 0 .511 4.86.022 11.037l6.432 2.658c.545-.371 1.203-.59 1.912-.59.063 0 .125.004.188.006l2.861-4.142V8.91c0-2.495 2.028-4.524 4.524-4.524 2.494 0 4.524 2.031 4.524 4.527s-2.03 4.525-4.524 4.525h-.105l-4.076 2.911c0 .052.004.105.004.159 0 1.875-1.515 3.396-3.39 3.396-1.635 0-3.016-1.173-3.331-2.727L.436 15.27C1.862 20.307 6.486 24 11.979 24c6.627 0 11.999-5.373 11.999-12S18.605 0 11.979 0z"
          />
        </svg>
      );

    case 'iptv-fire':
      return (
        <svg viewBox="0 0 210 86" className="block h-[60%] w-auto max-w-[84%] drop-shadow-[0_4px_12px_rgba(0,0,0,0.4)]" aria-hidden="true">
          <rect x="10" y="16" width="50" height="38" rx="9" fill="none" stroke="#FFFFFF" strokeWidth="4.2" />
          <polygon points="30,26 45,35 30,44" fill="#38BDF8" />
          <line x1="23" y1="64" x2="47" y2="64" stroke="#FFFFFF" strokeWidth="4.2" strokeLinecap="round" />
          <text
            x="136"
            y="45"
            textAnchor="middle"
            fill="#FFFFFF"
            fontSize="28"
            fontWeight="800"
            fontFamily="var(--font-display)"
            letterSpacing="-0.8"
          >
            StreamFlix
          </text>
          <text
            x="136"
            y="64"
            textAnchor="middle"
            fill="#7DD3FC"
            fontSize="12"
            fontWeight="700"
            fontFamily="var(--font-display)"
            letterSpacing="2.4"
          >
            IPTV PLAYER
          </text>
        </svg>
      );

    case 'files':
      return (
        <svg viewBox="0 0 24 24" className="block h-[58%] w-auto max-w-[60%] drop-shadow-[0_4px_12px_rgba(0,0,0,0.35)]" aria-hidden="true">
          <path
            fill="#FFFFFF"
            d="M3 7.6A2.6 2.6 0 0 1 5.6 5h3.9c.7 0 1.4.3 1.9.8l1.2 1.2h5.8A2.6 2.6 0 0 1 21 9.6v7.8a2.6 2.6 0 0 1-2.6 2.6H5.6A2.6 2.6 0 0 1 3 17.4V7.6Z"
          />
        </svg>
      );

    default:
      return (
        <span className="text-center font-display text-[22px] font-bold leading-tight tracking-tight text-white">
          {app.label}
        </span>
      );
  }
};
