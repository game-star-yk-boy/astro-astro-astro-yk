import type { GaugeReading, ResourceId } from '../../../data/chapter5/gauges';
import { settings } from '../../../data/chapter5/settings';

export type CrewResourceLevel = 'untracked' | 'low' | 'half' | 'full';
export type CrewSupportLevel = 'amber' | 'green' | 'red';
export type CrewMood = 'alert' | 'concerned' | 'celebrating' | 'happy' | 'steady' | 'tired';

export type CrewCompanionState = Readonly<{
  airLevel: CrewResourceLevel;
  energyLevel: CrewResourceLevel;
  supportLevel: CrewSupportLevel;
  mood: CrewMood;
  radiationWarning: boolean;
  radiationDose: number | null;
  completed: boolean;
}>;

function resourceLevel(reading: GaugeReading | undefined): CrewResourceLevel {
  if (!reading) return 'untracked';
  const fraction = Math.max(0, Math.min(1, reading.value / reading.capacity));
  if (fraction <= settings.gaugeLowFraction) return 'low';
  if (fraction >= settings.gaugeHighFraction) return 'full';
  return 'half';
}

function supportLevel(readings: Partial<Record<ResourceId, GaugeReading>>): CrewSupportLevel {
  const levels = (['air', 'energy', 'food', 'water'] as const)
    .map(resource => resourceLevel(readings[resource]))
    .filter((level): level is Exclude<CrewResourceLevel, 'untracked'> => level !== 'untracked');
  if (levels.includes('low')) return 'red';
  if (levels.includes('half')) return 'amber';
  return 'green';
}

export function crewCompanionState(
  readings: Partial<Record<ResourceId, GaugeReading>>,
  completed: boolean,
): CrewCompanionState {
  const airLevel = resourceLevel(readings.air);
  const energyLevel = resourceLevel(readings.energy);
  const currentSupportLevel = supportLevel(readings);
  const radiationDose = readings.dose?.value ?? null;
  const radiationWarning = radiationDose !== null && radiationDose > 150;
  const mood: CrewMood = completed
    ? 'celebrating'
    : radiationWarning
      ? 'alert'
      : airLevel === 'low'
        ? 'concerned'
        : energyLevel === 'low'
          ? 'tired'
          : airLevel === 'full' && energyLevel === 'full'
            ? 'happy'
            : 'steady';

  return { airLevel, energyLevel, supportLevel: currentSupportLevel, mood, radiationWarning, radiationDose, completed };
}

export function renderCrewDayStatus(
  dayLabel: string,
  readings: Partial<Record<ResourceId, GaugeReading>>,
  completed: boolean,
): HTMLElement {
  const crew = crewCompanionState(readings, completed);
  const status = document.createElement('section');
  status.className = 'survival-crew-day-status';
  status.dataset.airLevel = crew.airLevel;
  status.dataset.energyLevel = crew.energyLevel;
  status.dataset.supportLevel = crew.supportLevel;
  status.dataset.mood = crew.mood;
  status.dataset.radiationWarning = String(crew.radiationWarning);
  status.dataset.completed = String(crew.completed);
  status.setAttribute('aria-label', 'Crew and day status');

  const details = document.createElement('div');
  details.className = 'survival-crew-status-details';
  const heading = document.createElement('h2');
  heading.textContent = dayLabel;
  const messages = document.createElement('ul');
  messages.className = 'survival-crew-status-list';
  const addMessage = (text: string, kind: string) => {
    const item = document.createElement('li');
    item.dataset.status = kind;
    item.textContent = text;
    messages.append(item);
  };
  addMessage(
    crew.airLevel === 'untracked' ? 'Air is not tracked in this challenge.'
      : crew.airLevel === 'low' ? 'Air is low; the astronaut is breathing carefully.'
        : crew.airLevel === 'half' ? 'Air is halfway; the crew is steady.'
          : 'Air is full; the crew is comfortable.',
    'air',
  );
  addMessage(
    crew.energyLevel === 'untracked' ? 'Energy is not tracked in this challenge.'
      : crew.energyLevel === 'low' ? 'Energy is low; the astronaut looks tired.'
      : crew.energyLevel === 'half' ? 'Energy is halfway; the crew is steady.'
        : 'Energy is full; the crew has plenty to work with.',
    'energy',
  );
  if (crew.radiationWarning) {
    addMessage(`Training radiation alert: ${crew.radiationDose} mSv cumulative. Above 150 mSv is this game's warning threshold, not an instant visible injury.`, 'radiation');
  } else if (crew.radiationDose !== null) {
    addMessage(`Radiation monitor: ${crew.radiationDose} mSv cumulative.`, 'radiation');
  } else {
    addMessage('Radiation is not tracked in this challenge.', 'radiation');
  }
  if (crew.completed) addMessage('Mission complete! The astronaut celebrates the challenge.', 'outcome');
  details.append(heading, messages);

  const astronaut = document.createElement('div');
  astronaut.className = 'survival-astronaut';
  astronaut.dataset.mood = crew.mood;
  astronaut.setAttribute('role', 'img');
  astronaut.setAttribute('aria-label', crew.completed
    ? 'Happy astronaut celebrating with raised hands'
    : crew.airLevel === 'low'
      ? 'Concerned astronaut'
      : crew.energyLevel === 'low'
        ? 'Tired astronaut'
        : 'Astronaut beside mission status');
  const helmet = document.createElement('div');
  helmet.className = 'survival-astronaut-helmet';
  const face = document.createElement('span');
  face.className = 'survival-astronaut-face';
  for (const part of ['eye-left', 'eye-right', 'mouth']) {
    const feature = document.createElement('span');
    feature.className = `survival-astronaut-${part}`;
    face.append(feature);
  }
  helmet.append(face);
  const suit = document.createElement('div');
  suit.className = 'survival-astronaut-suit';
  const armLeft = document.createElement('span');
  armLeft.className = 'survival-astronaut-arm left';
  const armRight = document.createElement('span');
  armRight.className = 'survival-astronaut-arm right';
  const handLeft = document.createElement('span');
  handLeft.className = 'survival-astronaut-hand left';
  const handRight = document.createElement('span');
  handRight.className = 'survival-astronaut-hand right';
  astronaut.append(helmet, armLeft, armRight, handLeft, handRight, suit);

  const row = document.createElement('div');
  row.className = 'survival-crew-day-row';
  row.append(details, astronaut);
  status.append(row);
  return status;
}
