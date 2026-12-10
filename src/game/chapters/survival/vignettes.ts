import type { TrainingChallenge } from '../../../rules/chapter5/training';

export const survivalVignettes = {
  'Into the dark': { id: 'dark', animation: 'survival-moon-drift', details: ['star', 'orbital-glint'] },
  'Storm alert': { id: 'storm', animation: 'survival-sun-pulse', details: ['flare', 'spark'] },
  'Can you hear us?': { id: 'contact', animation: 'survival-radio-bob', details: ['signal', 'signal-wide'] },
  'Fresh food': { id: 'fresh-food', animation: 'survival-pot-bob', details: ['stem', 'leaf-left', 'leaf-right'] },
  'Ice to air': { id: 'ice-to-air', animation: 'survival-ice-shimmer', details: ['bubble-one', 'bubble-two', 'bubble-three'] },
} as const satisfies Record<TrainingChallenge, { id: string; animation: string; details: readonly string[] }>;
