import type { RegionId } from '../../../data/chapter5/regions';
import haworth from '../../../../assets/chapters/survival/haworth.jpg?url';
import mouton from '../../../../assets/chapters/survival/mons-mouton.png?url';
import malapert from '../../../../assets/chapters/survival/malapert.png?url';
import nobile from '../../../../assets/chapters/survival/nobile.jpg?url';

export const regionImages: Record<RegionId, { url: string; fileName: string; alt: string; caption: string; source: string }> = {
  'haworth': {
    url: haworth,
    fileName: 'haworth.jpg',
    alt: 'Orbital mosaic of cratered terrain in the Haworth region',
    caption: 'Haworth terrain mosaic',
    source: 'https://data.lroc.im-ldi.com/lroc/view_rdr/NAC_ROI_HAWORTH_LO1',
  },
  'mons-mouton': {
    url: mouton,
    fileName: 'mons-mouton.png',
    alt: 'Oblique orbital view of cratered terrain and the IM-2 landing area on Mons Mouton',
    caption: 'Mons Mouton and IM-2 landing area',
    source: 'https://lroc.im-ldi.com/images/1408',
  },
  'malapart-massif': {
    url: malapert,
    fileName: 'malapert.png',
    alt: 'Oblique orbital view of Malapert Massif and nearby lunar mountains',
    caption: 'Malapert Massif from orbit',
    source: 'https://lroc.im-ldi.com/images/1294',
  },
  'nobile-rim-2': {
    url: nobile,
    fileName: 'nobile.jpg',
    alt: 'Orbital mosaic of craters and shadows in the Nobile Rim 2 region',
    caption: 'Nobile Rim 2 terrain mosaic',
    source: 'https://data.lroc.im-ldi.com/lroc/view_rdr/NAC_ROI_NOBILE02LO1',
  },
};
