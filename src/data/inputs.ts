import { IconName } from '../types';

export interface InputPort {
  id: string;
  label: string;
  description: string;
  icon: IconName;
  group: 'HDMI' | 'Analog & PC' | 'Media & Wireless';
}

export const TV_INPUT_PORTS: InputPort[] = [
  {
    id: 'hdmi-1',
    label: 'HDMI 1',
    description: 'Primary set-top box, console, or Fire TV Stick',
    icon: 'hdmi',
    group: 'HDMI',
  },
  {
    id: 'hdmi-2',
    label: 'HDMI 2',
    description: 'Second HDMI device or streaming box',
    icon: 'hdmi',
    group: 'HDMI',
  },
  {
    id: 'hdmi-3',
    label: 'HDMI 3 (eARC / ARC)',
    description: 'Soundbar, AV receiver, or 4K 120Hz device',
    icon: 'hdmi',
    group: 'HDMI',
  },
  {
    id: 'hdmi-4',
    label: 'HDMI 4',
    description: 'Extra HDMI input port',
    icon: 'hdmi',
    group: 'HDMI',
  },
  {
    id: 'vga',
    label: 'VGA / PC',
    description: 'Analog 15-pin D-Sub computer video input',
    icon: 'picture',
    group: 'Analog & PC',
  },
  {
    id: 'av',
    label: 'AV / Composite',
    description: 'RCA Yellow/White/Red video & stereo audio',
    icon: 'tv',
    group: 'Analog & PC',
  },
  {
    id: 'component',
    label: 'Component (YPbPr)',
    description: 'Green/Blue/Red HD analog input',
    icon: 'tv',
    group: 'Analog & PC',
  },
  {
    id: 'usb',
    label: 'USB / Media',
    description: 'Open local files, movies, and 4K wallpapers',
    icon: 'folder',
    group: 'Media & Wireless',
  },
  {
    id: 'live-tv',
    label: 'Live TV / Antenna',
    description: 'Over-the-air tuner or cable coaxial input',
    icon: 'tv',
    group: 'Media & Wireless',
  },
  {
    id: 'mirror',
    label: 'Screen Mirroring',
    description: 'Wireless casting from phone, tablet, or laptop',
    icon: 'mirror',
    group: 'Media & Wireless',
  },
];

export function getInputPort(id: string): InputPort {
  return TV_INPUT_PORTS.find((p) => p.id === id) ?? TV_INPUT_PORTS[0];
}
