import React from 'react';
import { IconName } from '../types';

interface IconProps {
  name: IconName;
  size?: number;
  className?: string;
  color?: string;
}

/**
 * Refined SF Symbols-inspired vector icon set matching APL-Launcher / tvOS 26.
 * Consistent 24x24 optical grid, balanced filled/stroked silhouettes.
 */
export const Icon: React.FC<IconProps> = ({
  name,
  size = 20,
  className = '',
  color = 'currentColor',
}) => {
  const s = {
    fill: 'none',
    stroke: color,
    strokeWidth: 1.9,
    strokeLinecap: 'round' as const,
    strokeLinejoin: 'round' as const,
  };

  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      className={className}
      aria-hidden="true"
    >
      {name === 'search' && (
        <>
          <circle cx="10.75" cy="10.75" r="6.25" {...s} strokeWidth={2.1} />
          <line x1="15.5" y1="15.5" x2="20" y2="20" {...s} strokeWidth={2.2} />
        </>
      )}

      {name === 'gear' && (
        <path
          fill={color}
          fillRule="evenodd"
          clipRule="evenodd"
          d="M10.42 2.2h3.16l.56 2.38c.58.18 1.13.41 1.64.7l2.14-1.2 2.24 2.24-1.2 2.14c.29.51.52 1.06.7 1.64l2.38.56v3.16l-2.38.56c-.18.58-.41 1.13-.7 1.64l1.2 2.14-2.24 2.24-2.14-1.2c-.51.29-1.06.52-1.64.7l-.56 2.38h-3.16l-.56-2.38a7.4 7.4 0 0 1-1.64-.7l-2.14 1.2-2.24-2.24 1.2-2.14a7.4 7.4 0 0 1-.7-1.64L2 13.58v-3.16l2.38-.56c.18-.58.41-1.13.7-1.64L3.88 6.08l2.24-2.24 2.14 1.2c.51-.29 1.06-.52 1.64-.7L10.42 2.2ZM12 8.2a3.8 3.8 0 1 0 0 7.6 3.8 3.8 0 0 0 0-7.6Z"
        />
      )}

      {name === 'play' && (
        <path
          fill={color}
          d="M7.6 5.3a1.2 1.2 0 0 1 1.82-1.03l10.2 6.7a1.2 1.2 0 0 1 0 2.06l-10.2 6.7A1.2 1.2 0 0 1 7.6 18.7V5.3Z"
        />
      )}

      {name === 'pause' && (
        <>
          <rect x="6.5" y="5" width="4" height="14" rx="1.4" fill={color} />
          <rect x="13.5" y="5" width="4" height="14" rx="1.4" fill={color} />
        </>
      )}

      {name === 'wifi' && (
        <>
          <path d="M2.8 9.2a14 14 0 0 1 18.4 0" {...s} strokeWidth={2} />
          <path d="M6.2 12.8a9 9 0 0 1 11.6 0" {...s} strokeWidth={2} />
          <path d="M9.6 16.2a4 4 0 0 1 4.8 0" {...s} strokeWidth={2} />
          <circle cx="12" cy="19.1" r="1.45" fill={color} />
        </>
      )}

      {name === 'moon' && (
        <path
          fill={color}
          d="M20.3 14.9A8.5 8.5 0 0 1 9.1 3.7a.75.75 0 0 0-.96-.96A9.5 9.5 0 1 0 21.26 15.86a.75.75 0 0 0-.96-.96Z"
        />
      )}

      {name === 'audio' && (
        <>
          <path d="M4.5 13a7.5 7.5 0 0 1 15 0" {...s} strokeWidth={2.1} />
          <rect x="3" y="12.5" width="4.2" height="7" rx="2.1" fill={color} />
          <rect x="16.8" y="12.5" width="4.2" height="7" rx="2.1" fill={color} />
        </>
      )}

      {name === 'timer' && (
        <>
          <circle cx="12" cy="13.2" r="7.4" {...s} strokeWidth={1.9} />
          <path d="M12 9.4v3.8l2.6 1.8" {...s} strokeWidth={2} />
          <line x1="9.2" y1="3" x2="14.8" y2="3" {...s} strokeWidth={2} />
          <line x1="12" y1="3" x2="12" y2="5.8" {...s} strokeWidth={2} />
        </>
      )}

      {name === 'clock' && (
        <>
          <circle cx="12" cy="12" r="8.2" {...s} />
          <path d="M12 7.5V12l3 2" {...s} strokeWidth={2} />
        </>
      )}

      {name === 'gamepad' && (
        <>
          <path
            d="M6.8 7.5h10.4a4.6 4.6 0 0 1 4.5 3.6l.6 3.1a3.2 3.2 0 0 1-5.4 2.9l-2.1-2a1.5 1.5 0 0 0-1-.4h-3.6a1.5 1.5 0 0 0-1 .4l-2.1 2a3.2 3.2 0 0 1-5.4-2.9l.6-3.1a4.6 4.6 0 0 1 4.5-3.6Z"
            {...s}
          />
          <line x1="7.5" y1="10.4" x2="7.5" y2="14" {...s} strokeWidth={1.8} />
          <line x1="5.7" y1="12.2" x2="9.3" y2="12.2" {...s} strokeWidth={1.8} />
          <circle cx="16.2" cy="11.2" r="1" fill={color} />
          <circle cx="18.2" cy="13.2" r="1" fill={color} />
        </>
      )}

      {name === 'accessibility' && (
        <>
          <circle cx="12" cy="4.8" r="1.85" fill={color} />
          <path d="M5.2 8.7c2.3.5 4.6.8 6.8.8s4.5-.3 6.8-.8" {...s} strokeWidth={2} />
          <line x1="12" y1="9.5" x2="12" y2="14.2" {...s} strokeWidth={2.1} />
          <path d="M9 20.2 12 14.2l3 6" {...s} strokeWidth={2} />
        </>
      )}

      {name === 'tv' && (
        <>
          <rect x="2.8" y="4.8" width="18.4" height="12.2" rx="2.6" {...s} />
          <line x1="8.2" y1="20" x2="15.8" y2="20" {...s} strokeWidth={2} />
          <line x1="12" y1="17" x2="12" y2="20" {...s} />
        </>
      )}

      {name === 'switcher' && (
        <>
          <rect x="3" y="6.8" width="12.2" height="10.2" rx="2.4" {...s} />
          <path d="M8.4 4.2h10.2a2.4 2.4 0 0 1 2.4 2.4v7.6" {...s} />
        </>
      )}

      {name === 'sparkles' && (
        <>
          <path
            fill={color}
            d="M11.2 2.8c.2 3.8 1.5 5.1 5.3 5.3-3.8.2-5.1 1.5-5.3 5.3-.2-3.8-1.5-5.1-5.3-5.3 3.8-.2 5.1-1.5 5.3-5.3Z"
            transform="translate(-1 2) scale(1.1)"
          />
          <path
            fill={color}
            d="M18.2 13.5c.1 1.9.7 2.5 2.6 2.6-1.9.1-2.5.7-2.6 2.6-.1-1.9-.7-2.5-2.6-2.6 1.9-.1 2.5-.7 2.6-2.6Z"
          />
        </>
      )}

      {name === 'sliders' && (
        <>
          <line x1="4" y1="7.8" x2="20" y2="7.8" {...s} />
          <circle cx="15.2" cy="7.8" r="2.7" fill={color} />
          <line x1="4" y1="16.2" x2="20" y2="16.2" {...s} />
          <circle cx="8.8" cy="16.2" r="2.7" fill={color} />
        </>
      )}

      {name === 'palette' && (
        <>
          <path
            d="M12 3.2a8.8 8.8 0 1 0 0 17.6c1.5 0 2.4-.9 2.4-2 0-.6-.2-1-.5-1.4-.3-.4-.4-.7-.4-1.2 0-1.1.9-2 2-2h2.2a3.1 3.1 0 0 0 3.1-3.1A8.8 8.8 0 0 0 12 3.2Z"
            {...s}
          />
          <circle cx="8.2" cy="10.2" r="1.25" fill={color} />
          <circle cx="12" cy="7.4" r="1.25" fill={color} />
          <circle cx="15.8" cy="10" r="1.25" fill={color} />
        </>
      )}

      {name === 'home' && (
        <>
          <path d="M3.5 11.2 12 4l8.5 7.2" {...s} strokeWidth={2} />
          <path d="M5.8 9.8V19a1.5 1.5 0 0 0 1.5 1.5h9.4a1.5 1.5 0 0 0 1.5-1.5V9.8" {...s} />
        </>
      )}

      {name === 'user' && (
        <>
          <circle cx="12" cy="8.2" r="3.8" fill={color} />
          <path
            fill={color}
            d="M5 19.8c0-3.3 3.1-5.6 7-5.6s7 2.3 7 5.6a.8.8 0 0 1-.8.8H5.8a.8.8 0 0 1-.8-.8Z"
          />
        </>
      )}

      {name === 'picture' && (
        <>
          <rect x="3.2" y="4.8" width="17.6" height="14.4" rx="2.6" {...s} />
          <circle cx="8.5" cy="9.8" r="1.55" fill={color} />
          <path d="m4.2 17 4.7-4.7a1.2 1.2 0 0 1 1.7 0l2.8 2.8 2.2-2.2a1.2 1.2 0 0 1 1.7 0l2.5 2.5" {...s} />
        </>
      )}

      {name === 'joystick' && (
        <>
          <line x1="12" y1="13" x2="12" y2="6.8" {...s} strokeWidth={2} />
          <circle cx="12" cy="5.2" r="2.5" fill={color} />
          <rect x="5" y="13" width="14" height="6.8" rx="3" {...s} />
        </>
      )}

      {(name === 'speaker' || name === 'volume') && (
        <>
          <path
            fill={color}
            d="M4 9.6h3.4l4.8-4.1a.9.9 0 0 1 1.5.7v11.6a.9.9 0 0 1-1.5.7l-4.8-4.1H4a1 1 0 0 1-1-1v-2.8a1 1 0 0 1 1-1Z"
          />
          <path d="M16.4 9.2a4.3 4.3 0 0 1 0 5.6" {...s} strokeWidth={1.9} />
          <path d="M19 6.7a7.8 7.8 0 0 1 0 10.6" {...s} strokeWidth={1.9} />
        </>
      )}

      {name === 'volume-mute' && (
        <>
          <path
            fill={color}
            d="M4 9.6h3.4l4.8-4.1a.9.9 0 0 1 1.5.7v11.6a.9.9 0 0 1-1.5.7l-4.8-4.1H4a1 1 0 0 1-1-1v-2.8a1 1 0 0 1 1-1Z"
          />
          <line x1="16.5" y1="9.6" x2="21.1" y2="14.4" {...s} strokeWidth={2} />
          <line x1="21.1" y1="9.6" x2="16.5" y2="14.4" {...s} strokeWidth={2} />
        </>
      )}

      {name === 'info' && (
        <>
          <circle cx="12" cy="12" r="8.8" {...s} />
          <line x1="12" y1="11.2" x2="12" y2="16.4" {...s} strokeWidth={2} />
          <circle cx="12" cy="7.8" r="1.25" fill={color} />
        </>
      )}

      {name === 'folder' && (
        <path
          fill={color}
          d="M3 7.6A2.6 2.6 0 0 1 5.6 5h3.9c.7 0 1.4.3 1.9.8l1.2 1.2h5.8A2.6 2.6 0 0 1 21 9.6v7.8a2.6 2.6 0 0 1-2.6 2.6H5.6A2.6 2.6 0 0 1 3 17.4V7.6Z"
          opacity={0.92}
        />
      )}

      {name === 'check' && <polyline points="5,12.5 10,17.5 19,6.5" {...s} strokeWidth={2.2} />}

      {name === 'plus' && (
        <>
          <line x1="12" y1="5" x2="12" y2="19" {...s} strokeWidth={2.2} />
          <line x1="5" y1="12" x2="19" y2="12" {...s} strokeWidth={2.2} />
        </>
      )}

      {name === 'chevron-left' && <polyline points="15,5.5 8.5,12 15,18.5" {...s} strokeWidth={2.2} />}
      {name === 'chevron-right' && <polyline points="9,5.5 15.5,12 9,18.5" {...s} strokeWidth={2.2} />}
      {name === 'chevron-up' && <polyline points="6,14.8 12,8.8 18,14.8" {...s} strokeWidth={2.2} />}

      {name === 'warning' && (
        <>
          <path d="M10.4 4.3a1.85 1.85 0 0 1 3.2 0l7 12.2A1.85 1.85 0 0 1 19 19.3H5a1.85 1.85 0 0 1-1.6-2.8l7-12.2Z" {...s} />
          <line x1="12" y1="9.6" x2="12" y2="13.8" {...s} strokeWidth={2} />
          <circle cx="12" cy="16.5" r="1.15" fill={color} />
        </>
      )}

      {name === 'mic' && (
        <>
          <rect x="9.2" y="3" width="5.6" height="10.8" rx="2.8" fill={color} />
          <path d="M6.2 11.4a5.8 5.8 0 0 0 11.6 0" {...s} strokeWidth={2} />
          <line x1="12" y1="17.2" x2="12" y2="21" {...s} strokeWidth={2} />
          <line x1="9" y1="21" x2="15" y2="21" {...s} strokeWidth={2} />
        </>
      )}

      {name === 'backspace' && (
        <>
          <path d="M9 5.5h10a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H9l-5.5-6.5L9 5.5Z" {...s} />
          <line x1="11.5" y1="9.8" x2="16.2" y2="14.2" {...s} />
          <line x1="16.2" y1="9.8" x2="11.5" y2="14.2" {...s} />
        </>
      )}

      {name === 'power' && (
        <>
          <line x1="12" y1="3.6" x2="12" y2="11" {...s} strokeWidth={2.2} />
          <path d="M16.8 6.4a7 7 0 1 1-9.6 0" {...s} strokeWidth={2.2} />
        </>
      )}

      {name === 'close' && (
        <>
          <line x1="6.5" y1="6.5" x2="17.5" y2="17.5" {...s} strokeWidth={2.1} />
          <line x1="17.5" y1="6.5" x2="6.5" y2="17.5" {...s} strokeWidth={2.1} />
        </>
      )}

      {name === 'download' && (
        <>
          <line x1="12" y1="4" x2="12" y2="14.8" {...s} strokeWidth={2} />
          <polyline points="7,10.2 12,15.2 17,10.2" {...s} strokeWidth={2} />
          <line x1="5" y1="19.5" x2="19" y2="19.5" {...s} strokeWidth={2} />
        </>
      )}

      {name === 'mirror' && (
        <>
          <rect x="3" y="4.8" width="12.5" height="9.4" rx="2.2" {...s} />
          <path d="M8.8 19.2h6.4a5.8 5.8 0 0 0 5.8-5.8V7.2" {...s} />
        </>
      )}

      {name === 'remote' && (
        <>
          <rect x="7.8" y="2.8" width="8.4" height="18.4" rx="4.2" {...s} />
          <circle cx="12" cy="7.6" r="2" {...s} />
          <circle cx="10.2" cy="13.2" r="0.9" fill={color} />
          <circle cx="13.8" cy="13.2" r="0.9" fill={color} />
          <circle cx="10.2" cy="16.4" r="0.9" fill={color} />
          <circle cx="13.8" cy="16.4" r="0.9" fill={color} />
        </>
      )}

      {name === 'hdmi' && (
        <>
          <path d="M3 8.5h18v4.2l-2.8 3.3H5.8L3 12.7V8.5Z" {...s} />
          <line x1="7" y1="11.5" x2="17" y2="11.5" {...s} strokeWidth={1.6} />
          <line x1="8.5" y1="16" x2="8.5" y2="19.5" {...s} strokeWidth={1.8} />
          <line x1="15.5" y1="16" x2="15.5" y2="19.5" {...s} strokeWidth={1.8} />
        </>
      )}

      {name === 'exit' && (
        <>
          <path d="M13 4H6.5A2.5 2.5 0 0 0 4 6.5v11A2.5 2.5 0 0 0 6.5 20H13" {...s} />
          <line x1="10" y1="12" x2="20" y2="12" {...s} strokeWidth={2} />
          <polyline points="16,8 20,12 16,16" {...s} strokeWidth={2} />
        </>
      )}

      {name === 'airdrop' && (
        <>
          <path d="M6.4 17.6a7.9 7.9 0 1 1 11.2 0" {...s} strokeWidth={1.9} />
          <path d="M8.8 15.2a4.5 4.5 0 1 1 6.4 0" {...s} strokeWidth={1.9} />
          <circle cx="12" cy="12" r="1.45" fill={color} />
          <path d="M12 13.5v4.8" {...s} strokeWidth={1.9} />
        </>
      )}

      {name === 'gauge' && (
        <>
          <path d="M4.8 16.5a8.2 8.2 0 1 1 14.4 0" {...s} strokeWidth={2} />
          <line x1="12" y1="13" x2="15.8" y2="8.8" {...s} strokeWidth={2.1} />
          <circle cx="12" cy="13.5" r="1.5" fill={color} />
        </>
      )}

      {name === 'bolt' && (
        <path
          fill={color}
          d="M13.2 2.4 5.6 13.1h5.1l-.9 8.5 7.6-10.7h-5.1l.9-8.5Z"
        />
      )}

      {name === 'sun' && (
        <>
          <circle cx="12" cy="12" r="4.2" fill={color} />
          <line x1="12" y1="2.8" x2="12" y2="5.2" {...s} strokeWidth={1.9} />
          <line x1="12" y1="18.8" x2="12" y2="21.2" {...s} strokeWidth={1.9} />
          <line x1="2.8" y1="12" x2="5.2" y2="12" {...s} strokeWidth={1.9} />
          <line x1="18.8" y1="12" x2="21.2" y2="12" {...s} strokeWidth={1.9} />
          <line x1="5.5" y1="5.5" x2="7.2" y2="7.2" {...s} strokeWidth={1.9} />
          <line x1="16.8" y1="16.8" x2="18.5" y2="18.5" {...s} strokeWidth={1.9} />
          <line x1="18.5" y1="5.5" x2="16.8" y2="7.2" {...s} strokeWidth={1.9} />
          <line x1="7.2" y1="16.8" x2="5.5" y2="18.5" {...s} strokeWidth={1.9} />
        </>
      )}

      {name === 'cloud' && (
        <path
          fill={color}
          d="M7.2 18.2h10.2a4 4 0 0 0 .5-7.97A5.6 5.6 0 0 0 7.1 9.1a4.5 4.5 0 0 0 .1 9.1Z"
        />
      )}

      {name === 'rain' && (
        <>
          <path
            d="M6.8 14.5h10.6a3.4 3.4 0 0 0 .4-6.77A4.9 4.9 0 0 0 8.3 6.8a3.85 3.85 0 0 0-1.5 7.7Z"
            {...s}
          />
          <line x1="8.6" y1="17.2" x2="7.4" y2="20.2" {...s} strokeWidth={1.9} />
          <line x1="12.6" y1="17.2" x2="11.4" y2="20.2" {...s} strokeWidth={1.9} />
          <line x1="16.6" y1="17.2" x2="15.4" y2="20.2" {...s} strokeWidth={1.9} />
        </>
      )}

      {name === 'snow' && (
        <>
          <path
            d="M6.8 14.5h10.6a3.4 3.4 0 0 0 .4-6.77A4.9 4.9 0 0 0 8.3 6.8a3.85 3.85 0 0 0-1.5 7.7Z"
            {...s}
          />
          <circle cx="8.5" cy="18.5" r="1" fill={color} />
          <circle cx="12.2" cy="19.6" r="1" fill={color} />
          <circle cx="15.8" cy="18.2" r="1" fill={color} />
        </>
      )}

      {name === 'storm' && (
        <>
          <path
            d="M6.8 14h10.6a3.4 3.4 0 0 0 .4-6.77A4.9 4.9 0 0 0 8.3 6.3a3.85 3.85 0 0 0-1.5 7.7Z"
            {...s}
          />
          <path fill={color} d="M12.5 14.6 9.6 19h2.6l-.8 3.2 3.3-4.6h-2.5l.3-3Z" />
        </>
      )}

      {name === 'speed' && (
        <>
          <path d="M4.2 17.2a8.8 8.8 0 1 1 15.6 0" {...s} strokeWidth={2} />
          <path d="M12 13.8 16.4 8.6" {...s} strokeWidth={2.2} />
          <circle cx="12" cy="14" r="1.7" fill={color} />
          <line x1="6.4" y1="14" x2="7.8" y2="14" {...s} strokeWidth={1.6} />
          <line x1="12" y1="6.8" x2="12" y2="8.2" {...s} strokeWidth={1.6} />
          <line x1="17.6" y1="14" x2="16.2" y2="14" {...s} strokeWidth={1.6} />
        </>
      )}

      {name === 'skip-prev' && (
        <>
          <rect x="5" y="6" width="2.4" height="12" rx="1" fill={color} />
          <path fill={color} d="M18.4 6.4a1 1 0 0 0-1.5-.85l-8.4 5.6a1 1 0 0 0 0 1.7l8.4 5.6a1 1 0 0 0 1.5-.85V6.4Z" />
        </>
      )}

      {name === 'skip-next' && (
        <>
          <path fill={color} d="M5.6 6.4a1 1 0 0 1 1.5-.85l8.4 5.6a1 1 0 0 1 0 1.7l-8.4 5.6a1 1 0 0 1-1.5-.85V6.4Z" />
          <rect x="16.6" y="6" width="2.4" height="12" rx="1" fill={color} />
        </>
      )}

      {name === 'music' && (
        <>
          <path d="M10 17.5V6.4l9-2v11.1" {...s} strokeWidth={2} />
          <circle cx="7.4" cy="17.5" r="2.6" fill={color} />
          <circle cx="16.4" cy="15.5" r="2.6" fill={color} />
        </>
      )}
    </svg>
  );
};
