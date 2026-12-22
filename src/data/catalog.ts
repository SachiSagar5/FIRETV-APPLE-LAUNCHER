import { FeaturedItem, TvApp } from '../types';

import bigBuckBunnyImg from '../assets/images/hero_big_buck_bunny_1797915456209.jpg';
import sintelImg from '../assets/images/hero_sintel_1797915455067.jpg';
import tearsOfSteelImg from '../assets/images/hero_tears_of_steel_1797915457313.jpg';
import elephantsDreamImg from '../assets/images/hero_elephants_dream_1797915456599.jpg';
import caminandesImg from '../assets/images/hero_caminandes_1797915456216.jpg';
import spriteFrightImg from '../assets/images/hero_sprite_fright_1797915457313.jpg';

/** Featured Top Shelf catalogue ported from app/src/main/assets/featured.json */
export const FEATURED_ITEMS: FeaturedItem[] = [
  {
    id: 'big-buck-bunny',
    title: 'Big Buck Bunny',
    subtitle: '2008  ·  Animation  ·  Comedy  ·  10 min',
    description:
      'A giant gentle rabbit takes hilarious revenge on three bullying rodents in the forest.',
    posterUrl: bigBuckBunnyImg,
    fallbackPosterUrl: 'https://archive.org/services/img/BigBuckBunny_124',
    videoUrl:
      'https://archive.org/download/BigBuckBunny_124/Content/big_buck_bunny_720p_surround.mp4',
    startSeconds: 110,
  },
  {
    id: 'sintel',
    title: 'Sintel',
    subtitle: '2010  ·  Fantasy  ·  Adventure  ·  15 min',
    description:
      'A young warrior crosses deserts and mountains searching for the baby dragon she once rescued.',
    posterUrl: sintelImg,
    fallbackPosterUrl: 'https://archive.org/download/Sintel/Poster.jpg',
    videoUrl: 'https://archive.org/download/Sintel/sintel-2048-surround.mp4',
    startSeconds: 170,
  },
  {
    id: 'tears-of-steel',
    title: 'Tears of Steel',
    subtitle: '2012  ·  Sci-Fi  ·  Action  ·  12 min',
    description:
      'Forty years after robots attacked Amsterdam, scientists restage the moment that started it all.',
    posterUrl: tearsOfSteelImg,
    fallbackPosterUrl: 'https://archive.org/download/Tears-of-Steel/tos-poster.jpg',
    videoUrl:
      'https://archive.org/download/Tears-of-Steel/tears_of_steel_720p.mp4',
    startSeconds: 230,
  },
  {
    id: 'elephants-dream',
    title: 'Elephants Dream',
    subtitle: '2006  ·  Animation  ·  Surreal  ·  11 min',
    description:
      'Two travellers explore a strange, infinite machine in the first open movie ever made.',
    posterUrl: elephantsDreamImg,
    fallbackPosterUrl: 'https://archive.org/services/img/ElephantsDream',
    videoUrl: 'https://archive.org/download/ElephantsDream/ed_1024.mp4',
    startSeconds: 170,
  },
  {
    id: 'caminandes',
    title: 'Caminandes: Llamigos',
    subtitle: '2016  ·  Animation  ·  Family  ·  3 min',
    description:
      'Koro the llama outsmarts a hungry puma in the snowy Patagonian Andes.',
    posterUrl: caminandesImg,
    fallbackPosterUrl: 'https://archive.org/services/img/CaminandesLlamigos',
    videoUrl:
      'https://archive.org/download/CaminandesLlamigos/Caminandes_%20Llamigos-1080p.mp4',
    startSeconds: 35,
  },
  {
    id: 'sprite-fright',
    title: 'Sprite Fright',
    subtitle: '2021  ·  Horror Comedy  ·  Animation  ·  10 min',
    description:
      'Teenagers camping in a mushroom forest discover the sprites are not as cute as they look.',
    posterUrl: spriteFrightImg,
    fallbackPosterUrl: 'https://archive.org/services/img/sprite-fright',
    videoUrl:
      'https://archive.org/download/sprite-fright/Sprite%20Fright%20-%20Open%20Movie%20by%20Blender%20Studio-804p.mp4',
    startSeconds: 170,
  },
];

/**
 * Sample TV app catalogue representing installed leanback/sideloaded apps
 * (since web browsers cannot query Android PackageManager).
 */
export const DEFAULT_APPS: TvApp[] = [
  {
    id: 'iptv-fire',
    label: 'StreamFlix',
    packageName: 'com.aistudio.streamflix.vxqmrk',
    category: 'Streaming',
    version: '1.1.25',
    colors: ['#071A38', '#1447A0', '#0EA5E9'],
    monogram: 'SF',
    tagline: 'StreamFlix IPTV Player for Fire TV · v1.1.25',
    apkUrl:
      'https://github.com/SachiSagar5/IPTVPLAYER-FIRE/releases/download/v1.1.25/StreamFlix-v1.1.25.apk',
    apkFileName: 'StreamFlix-v1.1.25.apk',
    apkSha256: 'd92fbcc4bb7a1f99909703e5e24554784faef1e3a6fde6a667f9ebfc25256ebd',
    apkSizeBytes: 17003417,
  },
  {
    id: 'files',
    label: 'File Manager',
    packageName: 'com.sachi.files',
    category: 'Utility',
    version: '2.1.0',
    colors: ['#0B244D', '#1954A8', '#3B82F6'],
    monogram: 'FM',
    tagline: 'Browse movies, 4K wallpapers, downloads, and local files.',
  },
  {
    id: 'prime-video',
    label: 'Prime Video',
    packageName: 'com.amazon.avod',
    category: 'Streaming',
    version: '6.24.1',
    colors: ['#061A2E', '#0A2C4A', '#0D3C63'],
    monogram: 'prime',
    tagline: 'Movies, series, and live sports.',
  },
  {
    id: 'netflix',
    label: 'Netflix',
    packageName: 'com.netflix.ninja',
    category: 'Streaming',
    version: '10.4.0',
    colors: ['#0E0E10', '#161619', '#23080A'],
    monogram: 'N',
    tagline: 'Original films, dramas, and documentaries.',
  },
  {
    id: 'youtube',
    label: 'YouTube',
    packageName: 'com.google.android.youtube.tv',
    category: 'Streaming',
    version: '4.41.0',
    colors: ['#B80000', '#E60000', '#FF0000'],
    monogram: 'YT',
    tagline: 'Creator videos, live streams, and music.',
  },
  {
    id: 'disney-plus',
    label: 'Disney+',
    packageName: 'com.disney.disneyplus',
    category: 'Streaming',
    version: '3.9.2',
    colors: ['#041330', '#0A317A', '#1357C4'],
    monogram: 'D+',
    tagline: 'Family classics, animation, and originals.',
  },
  {
    id: 'spotify',
    label: 'Spotify',
    packageName: 'com.spotify.tv.android',
    category: 'Music',
    version: '1.86.4',
    colors: ['#0C4A22', '#158A3E', '#1DB954'],
    monogram: 'SP',
    tagline: 'Albums, playlists, and podcasts on TV.',
  },
  {
    id: 'apple-tv',
    label: 'Cinema+',
    packageName: 'com.sachi.cinema',
    category: 'Streaming',
    version: '2.1.0',
    colors: ['#121216', '#22242B', '#353842'],
    monogram: 'C+',
    tagline: 'Curated cinema and open movie reels.',
  },
  {
    id: 'plex',
    label: 'Plex',
    packageName: 'com.plexapp.android',
    category: 'Streaming',
    version: '10.18.0',
    colors: ['#1A1304', '#7A5400', '#E5A00D'],
    monogram: 'PL',
    tagline: 'Personal media library and free channels.',
  },
  {
    id: 'jellyfin',
    label: 'Jellyfin',
    packageName: 'org.jellyfin.androidtv',
    category: 'Streaming',
    version: '0.17.6',
    colors: ['#140B29', '#5A329E', '#AA5CC3'],
    monogram: 'JF',
    tagline: 'Open-source home media streaming.',
  },
  {
    id: 'twitch',
    label: 'Twitch',
    packageName: 'tv.twitch.android.app',
    category: 'Gaming',
    version: '19.8.1',
    colors: ['#1B0B33', '#5C2AA6', '#9146FF'],
    monogram: 'TW',
    tagline: 'Live gaming broadcasts and esports.',
  },
  {
    id: 'vlc',
    label: 'VLC Player',
    packageName: 'org.videolan.vlc',
    category: 'Utility',
    version: '3.5.4',
    colors: ['#241002', '#A84800', '#FF8800'],
    monogram: 'VL',
    tagline: 'Local video, network streams, and audio.',
  },
  {
    id: 'retroarch',
    label: 'RetroArch',
    packageName: 'com.retroarch',
    category: 'Gaming',
    version: '1.19.1',
    colors: ['#0E1722', '#263C56', '#4E7299'],
    monogram: 'RA',
    tagline: 'Classic console emulator frontend.',
  },
  {
    id: 'kodi',
    label: 'Kodi',
    packageName: 'org.xbmc.kodi',
    category: 'Streaming',
    version: '21.1',
    colors: ['#071E2E', '#0F5C87', '#17B2E7'],
    monogram: 'KD',
    tagline: 'Home theater hub and add-ons.',
  },
  {
    id: 'mubi',
    label: 'MUBI',
    packageName: 'com.mubi',
    category: 'Streaming',
    version: '8.4.2',
    colors: ['#0B0E21', '#1D2973', '#2D44C4'],
    monogram: 'MB',
    tagline: 'Hand-picked international cinema.',
  },
  {
    id: 'soundcloud',
    label: 'SoundCloud',
    packageName: 'com.soundcloud.android',
    category: 'Music',
    version: '2024.11',
    colors: ['#290F03', '#B83900', '#FF5500'],
    monogram: 'SC',
    tagline: 'Independent mixes and rising artists.',
  },
  {
    id: 'silk',
    label: 'Web Browser',
    packageName: 'com.amazon.cloud9',
    category: 'Browser',
    version: '124.2',
    colors: ['#081A24', '#16526E', '#3BA1C5'],
    monogram: 'WB',
    tagline: 'Full-screen browsing for the living room.',
  },
  {
    id: 'nba',
    label: 'CourtSide',
    packageName: 'com.sports.courtside',
    category: 'Sports',
    version: '5.1.0',
    colors: ['#1A120A', '#7A3E12', '#E07A2B'],
    monogram: 'CS',
    tagline: 'Live games, highlights, and standings.',
  },
  {
    id: 'steam-link',
    label: 'Game Link',
    packageName: 'com.valvesoftware.steamlink',
    category: 'Gaming',
    version: '1.3.12',
    colors: ['#0A1424', '#1B385C', '#3973B3'],
    monogram: 'GL',
    tagline: 'Play desktop games over your home network.',
  },
];

export const DEFAULT_DOCK_PACKAGES = [
  'com.aistudio.streamflix.vxqmrk',
  'com.amazon.avod',
  'com.netflix.ninja',
  'com.google.android.youtube.tv',
  'com.sachi.files',
];
