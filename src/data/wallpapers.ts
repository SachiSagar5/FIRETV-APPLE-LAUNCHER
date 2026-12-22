import auroraFjordsImg from '../assets/images/aerial_aurora_fjords_1797922019386.jpg';
import dolomitesDawnImg from '../assets/images/aerial_dolomites_dawn_1797922020610.jpg';
import oceanCoastImg from '../assets/images/aerial_ocean_coast_1797922021106.jpg';
import orbitalEarthImg from '../assets/images/aerial_orbital_earth_1797922022699.jpg';

export interface ScreensaverWallpaper {
  id: string;
  title: string;
  location: string;
  url: string;
}

export const SCREENSAVER_WALLPAPERS: ScreensaverWallpaper[] = [
  {
    id: 'aurora-fjords',
    title: 'Aurora Over the Fjords',
    location: 'Lofoten · Norway · 4K Aerial',
    url: auroraFjordsImg,
  },
  {
    id: 'dolomites-dawn',
    title: 'First Light in the Dolomites',
    location: 'South Tyrol · Italy · 4K Aerial',
    url: dolomitesDawnImg,
  },
  {
    id: 'big-sur-coast',
    title: 'Pacific Coast Golden Hour',
    location: 'Big Sur · California · 4K Aerial',
    url: oceanCoastImg,
  },
  {
    id: 'orbital-earth',
    title: 'Mediterranean at Night',
    location: 'Low Earth Orbit · 4K Space',
    url: orbitalEarthImg,
  },
];
