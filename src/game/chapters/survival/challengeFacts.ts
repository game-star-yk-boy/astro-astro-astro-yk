import type { Chapter5FactId } from '../../../data/chapter5/facts';

export function stormAlertFactIds(sun: 'busy' | 'quiet'): readonly Chapter5FactId[] {
  return [
    'radiation.watershield',
    sun === 'busy' ? 'radiation.doseBusySun' : 'radiation.doseQuietSun',
    'radiation.stormLimit',
  ];
}
