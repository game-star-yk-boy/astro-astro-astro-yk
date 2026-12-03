import { settings } from '../../data/chapter5/settings';
import { stormAlert } from '../../data/chapter5/challenges/storm-alert';
import { stormArchive } from '../../data/chapter5/storms';
import { advanceIntoTheDark, startIntoTheDark, type ActionId, type DarkState } from './into-the-dark';
import { dailyDose, stormImpact, type ScheduledAlert, type StormLevel } from './storms';

export type Sun = 'busy' | 'quiet';
export type Cargo = 'shelter' | 'science';
export type StormAction = ActionId | 'build' | 'shelter';
export type Plan = Readonly<{ sun: Sun; cargo: Cargo; region: string; seed: number }>;
export type StormState = Readonly<{ plan: Plan; base: DarkState; alerts: readonly ScheduledAlert[]; built: boolean; totalDose: number; stormDose: number; science: number; ended: boolean; ending: string | null; lastMessage: string; safetyPraise: boolean; unknownDose: boolean }>;

/** Select by measured peak flux so stronger NOAA events are more likely than weaker ones. */
function chooseHighExposureStorm(excludedId: string | undefined, next: (max: number) => number) {
  const events = stormArchive.historicalSeps.filter(event => event.id !== excludedId);
  const totalWeight = events.reduce((sum, event) => sum + event.peakFluxPfu, 0);
  let pick = next(totalWeight);
  for (const event of events) {
    pick -= event.peakFluxPfu;
    if (pick < 0) return { id: event.id, level: event.level as StormLevel };
  }
  throw new Error('No high-exposure NOAA storms are available for the forecast');
}

/** Schedule guaranteed, one-day storms from real NOAA SEP events for Storm Alert only. */
export function scheduleStormAlert(days: number, seed: number): ScheduledAlert[] {
  if (!Number.isInteger(days) || days < 4 || !Number.isInteger(seed)) throw new Error('Invalid Storm Alert schedule inputs');
  let state = seed >>> 0;
  const next = (max: number) => {
    state = (Math.imul(state, 1664525) + 1013904223) >>> 0;
    return Math.floor(state / 0x1_0000_0000 * max);
  };
  const hasSecondAlert = next(5) === 0;
  const primaryStorm = chooseHighExposureStorm(undefined, next);
  const primaryDay = 1 + next(days);
  const alerts: ScheduledAlert[] = [{
    flareId: primaryStorm.id,
    warningDay: primaryDay - 1,
    arrivalDay: primaryDay,
    kind: 'storm',
    level: primaryStorm.level,
  }];

  if (hasSecondAlert) {
    const otherStorm = chooseHighExposureStorm(primaryStorm.id, next);
    const possibleDays = Array.from({ length: days - 1 }, (_, index) => index + 2).filter(day => day !== primaryDay);
    const arrivalDay = possibleDays[next(possibleDays.length)];
    alerts.push({
      flareId: otherStorm.id,
      warningDay: arrivalDay - 1,
      arrivalDay,
      kind: 'storm',
      level: otherStorm.level,
    });
  }

  return alerts.sort((a, b) => a.arrivalDay - b.arrivalDay || a.flareId.localeCompare(b.flareId));
}

export function prediction(plan: Plan) {
  return { cosmic: Number((dailyDose(plan.sun) * stormAlert.lengthDays).toFixed(settings.displayDecimals)), maxStorm: Math.max(...Object.values(settings.stormDose)), limit: stormAlert.stormLimit };
}
export function startStormAlert(plan: Plan, overrideAlerts?: readonly ScheduledAlert[]): StormState {
  const alerts = overrideAlerts ?? scheduleStormAlert(stormAlert.lengthDays, plan.seed);
  return { plan, base: startIntoTheDark(), alerts, built: plan.cargo === 'shelter', totalDose: 0, stormDose: 0, science: 0, ended: false, ending: null, lastMessage: '', safetyPraise: false, unknownDose: false };
}
export function advanceStormAlert(state: StormState, oxygenKg: number, action: StormAction): StormState {
  if (state.ended) throw new Error('Challenge already ended');
  const day = state.base.day;
  const incoming = state.alerts.filter(alert => alert.arrivalDay === day);
  const warned = state.alerts.some(alert => alert.warningDay === day || alert.arrivalDay === day);
  if (action === 'shelter' && !warned) throw new Error('No alert today');
  if (action === 'build' && state.built) throw new Error('Shelter already built');
  const baseAction: ActionId = action === 'build' || action === 'shelter' ? 'rest' : action;
  const base = advanceIntoTheDark(state.base, { oxygenKg, action: baseAction });
  const built = state.built || action === 'build';
  const onMoonwalk = action === 'moonwalk';
  let dose = 0;
  let tooHigh = false;
  let unknown = false;
  let smallOrFalse = false;
  const outcomes: string[] = [];
  let falseAlarms = 0;
  let unknownEvents = 0;
  for (const alert of incoming) {
    if (alert.kind === 'unknown') { unknown = true; unknownEvents++; continue; }
    if (alert.kind === 'false-alarm') { smallOrFalse = true; falseAlarms++; continue; }
    const level = alert.level as StormLevel;
    const impact = stormImpact(level, built && (action === 'shelter' || onMoonwalk), onMoonwalk);
    const addedWalk = onMoonwalk && state.plan.region === 'mons-mouton' ? settings.stormDose[level] * (settings.moutonWalkBackDoseFraction - settings.walkBackDoseFraction) : 0;
    const eventDose = impact.dose + addedWalk;
    outcomes.push(`${level} storm: ${eventDose} mSv (game estimate).`);
    dose += eventDose;
    tooHigh ||= eventDose > stormAlert.stormLimit;
    if (settings.stormDose[level] <= settings.stormDose.S1) smallOrFalse = true;
  }
  if (falseAlarms === 1) outcomes.push('One forecast was a false alarm; no storm followed.');
  else if (falseAlarms > 1) outcomes.push(`${falseAlarms} forecasts were false alarms; no storms followed.`);
  if (unknownEvents === 1) outcomes.push('One linked particle event had an unknown level.');
  else if (unknownEvents > 1) outcomes.push(`${unknownEvents} linked particle events had unknown levels.`);
  const cosmic = dailyDose(state.plan.sun);
  const totalDose = Number((state.totalDose + cosmic + dose).toFixed(settings.displayDecimals));
  const stormDose = Number((state.stormDose + dose).toFixed(settings.displayDecimals));
  const science = state.science + (base.science - state.base.science) + (action === 'lab' && state.plan.cargo === 'science' ? settings.extraKitScience : 0);
  const ending = tooHigh ? 'Mission ended early, crew safe.' : base.ending === 'air' ? 'Mission ended early: the crew flew home before the air ran out.' : base.ending === 'energy' ? 'Mission ended early: the base ran out of energy, and the crew flew home safely.' : base.ending === 'complete' ? 'Challenge complete!' : null;
  return { ...state, base, built, science, totalDose, stormDose, ended: ending !== null, ending, unknownDose: state.unknownDose || unknown, safetyPraise: state.safetyPraise || (action === 'shelter' && smallOrFalse), lastMessage: `Day ${day}: ${outcomes.join(' ')} Dose increased ${cosmic} mSv because of the daily cosmic-ray estimate${dose ? ` and ${dose} mSv from space weather (game estimate)` : ''}.${unknown ? ' Unknown event doses are not included.' : ''}${action === 'build' ? ' The crew stacked water bags around the bunks to build the shelter.' : ''}${action === 'shelter' ? ' The crew took shelter instead of doing science.' : ''}` };
}
