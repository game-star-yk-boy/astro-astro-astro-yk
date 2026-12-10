import { stormArchive } from '../../../data/chapter5/storms';

export function stormArchiveHighlight(ageRange: '7-9' | '10-12' | null) {
  const event = stormArchive.historicalSeps.reduce((highlight, candidate) =>
    candidate.peakFluxPfu > highlight.peakFluxPfu ? candidate : highlight,
  );
  const date = new Intl.DateTimeFormat('en-US', {
    month: 'long',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(event.start));

  return {
    date,
    level: event.level,
    peakFlux: `${new Intl.NumberFormat('en-US').format(event.peakFluxPfu)} pfu`,
    explanation: ageRange === '10-12'
      ? `NOAA's archive lists this event as ${event.level}. Peak particle flux measures particles arriving, not an astronaut's dose.`
      : `The Sun sent many tiny particles. NOAA rated this event ${event.level}. The pfu number counts particles, not an astronaut's dose.`,
  };
}
