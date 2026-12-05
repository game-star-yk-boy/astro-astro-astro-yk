import { settings } from '../settings';
import { lifeSupport } from '../../../facts/lifeSupport';

export const iceToAir = {
  title: 'Ice to air', lengthDays: settings.challengeDays,
  gauges: { main: ['air', 'energy'], extra: 'dose', additional: ['ice'], scienceGoal: settings.experimentScience },
  icePerBatch: settings.icePerSplit,
  energyPerBatch: settings.oxygenPerSplit * lifeSupport.oxygenEnergyModel.value + settings.iceMeltCost,
} as const;
