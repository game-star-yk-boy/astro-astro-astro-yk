import { regionImages } from './survival/regionImages';
import { describe, expect, it } from 'vitest';
import { chapters } from './catalog';
import { chapter5Facts } from '../../data/chapter5/facts';
import { chapter5Data } from '../../data/chapter5/data-screen';
import { sources } from '../../facts/sources';
import { chapter5SourceLinks } from './survival/sourceLinks';
import { stormAlertFactIds } from './survival/challengeFacts';
import { SurvivalNavigation } from './survival/navigation';
import { survivalVignettes } from './survival/vignettes';
import { survivalSoundAssets, survivalToneDurationMs, survivalTonePatterns } from './survival/sounds';
import { stormArchiveHighlight } from './survival/stormBriefing';
import { crewCompanionState } from './survival/crewCompanion';
import { survivalLayoutMode, SURVIVAL_STACKED_LAYOUT_MAX_WIDTH } from './survival/layout';
import { allFacts, lifeSupport, radiation } from '../../facts';
import { food } from '../../facts/food';
import type { Fact } from '../../facts/types';
import { equatorBriefing, factText } from '../../data/chapter5/site';
import { power } from '../../facts/power';
import { regions } from '../../data/chapter5/regions';
import { initialChapter5State, chooseRegion } from '../../rules/chapter5/state';
import { settings, hoursPerDay } from '../../data/chapter5/settings';
import { gaugeModel } from '../../rules/chapter5/gauges';
import type { ResourceId } from '../../data/chapter5/gauges';
import { intoTheDark } from '../../data/chapter5/challenges/into-the-dark';
import { advanceIntoTheDark, isDark, replayToMorning, startIntoTheDark } from '../../rules/chapter5/into-the-dark';
import { linkEnergyProblem } from '../../rules/chapter5/log';
import { findTurningPoint } from '../../rules/chapter5/turning-point';
import { stormArchive, stormArchiveSchema } from '../../data/chapter5/storms';
import { dailyDose, scheduleAlerts, stormImpact } from '../../rules/chapter5/storms';
import { advanceStormAlert, prediction, scheduleStormAlert, startStormAlert, type Plan } from '../../rules/chapter5/storm-alert';
import { contactDays } from '../../data/chapter5/challenges/can-you-hear-us';
import { advanceContact, contactWarning, startContact } from '../../rules/chapter5/can-you-hear-us';
import { freshFood } from '../../data/chapter5/challenges/fresh-food';
import { advanceFreshFood, startFreshFood } from '../../rules/chapter5/fresh-food';
import { iceToAir } from '../../data/chapter5/challenges/ice-to-air';
import { advanceIceToAir, startIceToAir } from '../../rules/chapter5/ice-to-air';
import { trainingOrder, initialTrainingProgress, finishChallenge, nextChallenge, bigConnections } from '../../rules/chapter5/training';
import { bestTrainingChange } from '../../rules/chapter5/training-replay';
import { alternatives, bestFactorComparison, replayAttempt } from '../../rules/chapter5/what-if';
import { isMissionFailure } from '../../rules/chapter5/mission-result';

describe('Mission result', () => {
  it('marks early returns and zero-science completions for the failure sequence', () => {
    expect(isMissionFailure(false, 3)).toBe(true);
    expect(isMissionFailure(true, 0)).toBe(true);
    expect(isMissionFailure(false, 0)).toBe(true);
    expect(isMissionFailure(true, 1)).toBe(false);
  });
});

describe('Fair what-if replay', () => {
  it('restores a serialized Survival checkpoint to the same current-day state', () => {
    const attempt = {
      challenge: 'Into the dark' as const,
      region: 'haworth' as const,
      choices: [{ action: 'lab', oxygen: 2 }],
    };
    const expected = advanceIntoTheDark(startIntoTheDark(), { action: 'lab', oxygenKg: 2 });
    const savedAttempt = JSON.parse(JSON.stringify(attempt));
    const restored = replayAttempt(savedAttempt);

    expect(restored.state).toEqual(expected);
    expect(restored.usedChoices).toEqual(attempt.choices);
  });

  it('finds energy, radiation, and supply comparisons across Survival challenge attempts', () => {
    const energyAttempt = { challenge: 'Into the dark' as const, region: 'haworth' as const, choices: Array.from({ length: 6 }, () => ({ action: 'lab', oxygen: 0 })) };
    const suppliesAttempt = { challenge: 'Into the dark' as const, region: 'haworth' as const, choices: Array.from({ length: 6 }, () => ({ action: 'rest', oxygen: 0 })) };
    const stormAttempt = { challenge: 'Storm alert' as const, region: 'haworth' as const, plan: { sun: 'quiet' as const, cargo: 'shelter' as const, region: 'haworth', seed: 42 }, choices: Array.from({ length: 6 }, () => ({ action: 'rest', oxygen: 0 })) };
    const energy = bestFactorComparison([energyAttempt], 'energy');
    const supplies = bestFactorComparison([suppliesAttempt], 'supplies');
    const radiationChange = bestFactorComparison([stormAttempt], 'radiation');
    expect(energy?.gauge).toBe('Energy');
    expect(supplies?.gauge).toBe('Air');
    expect(radiationChange?.gauge).toBe('Dose');
    expect(radiationChange?.before).not.toBe(radiationChange?.after);
    expect(energy?.attempt.challenge).toBe('Into the dark');
    expect(supplies?.attempt.challenge).toBe('Into the dark');
    expect(radiationChange?.attempt.challenge).toBe('Storm alert');
  });
  it('changes only one choice while retaining the same seed and original history', () => {
    const attempt = { challenge: 'Into the dark' as const, region: 'haworth' as const, choices: [{ action: 'rest', oxygen: 0 }, { action: 'rest', oxygen: 0 }, { action: 'rest', oxygen: 0 }] };
    const original = replayAttempt(attempt);
    const changed = replayAttempt(attempt, { day: 2, choice: { action: 'rest', oxygen: 1 } });
    expect(changed.seed).toBe(original.seed);
    expect(changed.usedChoices[0]).toEqual(original.usedChoices[0]);
    expect(changed.usedChoices[2]).toEqual(original.usedChoices[2]);
    expect(changed.usedChoices[1]).toEqual({ action: 'rest', oxygen: 1 });
    expect(attempt.choices[1].oxygen).toBe(0);
    expect(changed.summary.gauges).toHaveLength(3);
    expect(() => replayAttempt(attempt, { day: 2, choice: { action: 'lab', oxygen: 1 } })).toThrow('exactly one');
  });
  it('uses and reports Rest when a later blocked-day send becomes unavailable', () => {
    const attempt = { challenge: 'Can you hear us?' as const, region: 'nobile-rim-2' as const, choices: [{ action: 'lab', oxygen: 0 }, { action: 'rock', oxygen: 0 }, { action: 'send', oxygen: 0 }] };
    const result = replayAttempt(attempt, { day: 1, choice: { action: 'power', oxygen: 0 } });
    expect(result.fallbackDays).toEqual([3]);
    expect(result.usedChoices[2].action).toBe('rest');
    expect(replayAttempt(attempt, undefined, 3).usedChoices).toEqual(attempt.choices.slice(0, 2));
    expect(alternatives(attempt, 1)).not.toContainEqual(attempt.choices[0]);
  });
  it('reuses the chosen seed and exact space-weather schedule in both runs', () => {
    const attempt = { challenge: 'Storm alert' as const, region: 'haworth' as const, plan: { sun: 'busy' as const, cargo: 'shelter' as const, region: 'haworth', seed: 987 }, choices: [{ action: 'rest', oxygen: 0 }, { action: 'rest', oxygen: 0 }] };
    const original = replayAttempt(attempt);
    const changed = replayAttempt(attempt, { day: 1, choice: { action: 'lab', oxygen: 0 } });
    expect(changed.seed).toBe(987);
    expect((changed.state as ReturnType<typeof startStormAlert>).alerts).toEqual((original.state as ReturnType<typeof startStormAlert>).alerts);
    expect((original.state as ReturnType<typeof startStormAlert>).alerts.length).toBeGreaterThan(0);
  });
});

describe('Training progress', () => {
  it('tracks each challenge in order and finishes after the fifth', () => {
    let progress = initialTrainingProgress();
    for (const name of trainingOrder) { expect(nextChallenge(progress)).toBe(name); progress = finishChallenge(progress, name); }
    expect(progress.finished).toBe(true);
    expect(nextChallenge(progress)).toBeNull();
  });
  it('chooses only connections actually found in the decisions', () => {
    const base = { challenge: 'Ice to air' as const, day: 1, oxygen: 0, energyUsed: 47, description: 'Split', changes: '', science: 0 };
    expect(bigConnections([{ ...base, action: 'split' }])).toEqual(['Energy makes oxygen.']);
    expect(bigConnections([{ ...base, action: 'shelter' }, { ...base, action: 'lab' }])).toEqual(['Science used energy.', 'Sheltering cost a day of science.']);
  });
  it('compares a changed choice through challenge replay', () => {
    const result = bestTrainingChange([{ challenge: 'Into the dark', region: 'haworth', choices: Array.from({ length: 5 }, () => ({ action: 'rest', oxygen: 0 })) }]);
    expect(result?.challenge).toBe('Into the dark');
    expect(result?.day).toBe(1);
    expect(result?.choice.oxygen).toBe(1);
  });
});

describe('Survival challenge visuals', () => {
  it('assigns every challenge its own animated scene without changing challenge order', () => {
    expect(Object.keys(survivalVignettes)).toEqual(trainingOrder);
    expect(new Set(Object.values(survivalVignettes).map(scene => scene.id)).size).toBe(trainingOrder.length);
    expect(new Set(Object.values(survivalVignettes).map(scene => scene.animation)).size).toBe(trainingOrder.length);
    expect(Object.values(survivalVignettes).every(scene => scene.details.length > 0)).toBe(true);
  });
});

describe('Survival crew companion', () => {
  it('maps the lowest life-support gauge to red, amber, or green status', () => {
    const readings = {
      air: { value: 2, capacity: 8 },
      energy: { value: 40, capacity: 200 },
      dose: { value: 150, capacity: 600 },
    };
    expect(crewCompanionState(readings, false)).toMatchObject({
      airLevel: 'low',
      energyLevel: 'low',
      supportLevel: 'red',
      radiationWarning: false,
      mood: 'concerned',
      completed: false,
    });

    const midMission = crewCompanionState({
      air: { value: 6, capacity: 8 },
      energy: { value: 100, capacity: 200 },
      dose: { value: 151, capacity: 600 },
    }, false);
    expect(midMission).toMatchObject({ airLevel: 'full', energyLevel: 'half', supportLevel: 'amber', radiationWarning: true, mood: 'alert' });

    const completed = crewCompanionState({
      air: { value: 8, capacity: 8 },
      energy: { value: 200, capacity: 200 },
      dose: { value: 151, capacity: 600 },
    }, true);
    expect(completed).toMatchObject({ airLevel: 'full', energyLevel: 'full', supportLevel: 'green', radiationWarning: true, mood: 'celebrating' });
  });
});

describe('Survival sound cues', () => {
  it('keeps radio feedback short while retaining the NASA landing recording', () => {
    const availableCues = new Set([...Object.keys(survivalSoundAssets), ...Object.keys(survivalTonePatterns)]);
    for (const challenge of trainingOrder) expect(availableCues.has(challenge)).toBe(true);
    expect(survivalSoundAssets.landing).toContain('eagle-has-landed');
    expect(survivalTonePatterns['Can you hear us?']).toEqual([440, 523.3, 659.3]);
    expect(survivalTonePatterns.send).toEqual([659.3, 523.3, 440]);
    expect(survivalToneDurationMs(survivalTonePatterns['Can you hear us?'])).toBe(400);
    expect(survivalToneDurationMs(survivalTonePatterns.send)).toBe(400);
    expect(Object.values(survivalTonePatterns).flat().every(frequency => frequency > 0)).toBe(true);
  });
});

describe('Ice to air', () => {
  it('digs extra ice at Haworth and converts water to oxygen using energy', () => {
    const normal = advanceIceToAir(startIceToAir('nobile-rim-2', 42, []), 'dig');
    const haworth = advanceIceToAir(startIceToAir('haworth', 42, []), 'dig');
    expect(normal.ice).toBe(6.6);
    expect(haworth.ice).toBe(9.9);
    expect(iceToAir.icePerBatch).toBe(3);
    expect(iceToAir.energyPerBatch).toBe(47);
    const split = advanceIceToAir(normal, 'split');
    expect(split.ice).toBe(3.6);
    expect(split.air).toBe(4.6);
    expect(split.energy).toBe(187);
  });
  it('completes by digging early and splitting on sunny days', () => {
    let state = startIceToAir('nobile-rim-2', 42, []);
    for (const action of ['dig', 'split', 'rest', 'rest', 'split', 'rest'] as const) state = advanceIceToAir(state, action);
    expect(state.ending).toBe('complete');
    expect(state.air).toBe(1.2);
  });
  it('ends safely without digging and refuses a split without ice', () => {
    let state = startIceToAir('haworth', 42, []);
    expect(() => advanceIceToAir(state, 'split')).toThrow('Not enough ice');
    while (!state.ending) state = advanceIceToAir(state, 'rest');
    expect(state.ending).toBe('air');
  });
  it('applies space-weather walk-back risk on a dig', () => {
    const alerts = [{ flareId: 'fixture', warningDay: 1, arrivalDay: 1, kind: 'storm' as const, level: 'S4' as const }];
    expect(advanceIceToAir(startIceToAir('haworth', 42, alerts), 'dig').ending).toBe('space-weather');
  });
});

describe('Fresh food', () => {
  it('calculates food, lamp energy, plant yield and recovered water from facts', () => {
    const state = advanceFreshFood(startFreshFood(), 'lamps');
    expect(freshFood.dailyFood).toBe(3.6);
    expect(freshFood.lampEnergy).toBeCloseTo(15.6);
    expect(state.freshGrown).toBeCloseTo(0.0312);
    expect(state.food).toBeCloseTo(settings.foodStartingSupply - freshFood.dailyFood + state.freshGrown);
    expect(state.energy).toBeCloseTo(206.4);
    expect(state.water).toBeCloseTo(4.8);
  });
  it('delays the cargo and completes the experiment after three lamp days', () => {
    let state = startFreshFood();
    for (let day = 1; day <= 6; day++) {
      state = advanceFreshFood(state, day <= 3 ? 'lamps' : 'rest');
      if (day === 4) expect(state.message).not.toContain('cargo arrived');
      if (day === 5) expect(state.message).toContain('cargo arrived');
    }
    expect(state).toMatchObject({ ending: 'complete', science: 3, lampDays: 3 });
    expect(state.freshGrown).toBeLessThan(state.crewAte);
  });
  it('ends safely when plants cannot cover the crew food use', () => {
    const state = advanceFreshFood({ ...startFreshFood(), food: 0 }, 'lamps');
    expect(state.ending).toBe('food');
    expect(state.freshGrown).toBeLessThan(freshFood.dailyFood);
  });
});

describe('Can you hear us?', () => {
  it('uses the requested example contact counts per region', () => {
    expect(contactDays('malapart-massif')).toHaveLength(5);
    expect(contactDays('nobile-rim-2')).toHaveLength(2);
    expect(contactDays('haworth')).toHaveLength(4);
  });
  it('sends science to Earth and keeps unsent science on the Moon', () => {
    let sent = startContact('haworth', 42, []);
    let unsent = startContact('haworth', 42, []);
    for (let i = 0; i < 5; i++) {
      sent = advanceContact(sent, i % 2 === 0 ? 'lab' : 'power');
      unsent = advanceContact(unsent, i < 2 ? 'lab' : 'power');
    }
    sent = advanceContact(sent, 'send');
    expect(sent.sent).toBeGreaterThanOrEqual(settings.scienceGoal);
    expect(unsent.waiting).toBeGreaterThan(0);
  });
  it('rests by advancing one day without changing queued or sent data', () => {
    const initial = startContact('haworth', 42, []);
    const rested = advanceContact(initial, 'rest');
    expect(rested).toMatchObject({ day: 2, waiting: 0, sent: 0, relay: false });
  });
  it('makes rock science collect and send data immediately even on a blocked day', () => {
    let state = startContact('nobile-rim-2', 42, []);
    state = advanceContact(state, 'lab');
    expect(state.waiting).toBe(2);
    state = advanceContact(state, 'rock');
    expect(state).toMatchObject({ sent: 3, waiting: 0 });
    expect(() => advanceContact(state, 'send')).toThrow('No Earth contact');
  });
  it('delivers warnings only with contact and records an unannounced blocked-day event', () => {
    const alerts = [{ flareId: 'fixture', warningDay: 1, arrivalDay: 1, kind: 'storm' as const, level: 'S2' as const }];
    const blocked = startContact('nobile-rim-2', 42, alerts);
    expect(contactWarning(blocked)).toBe(false);
    expect(advanceContact(blocked, 'power').message).toContain('We could not hear Mission Control today.');
    expect(contactWarning(startContact('haworth', 42, alerts))).toBe(true);
    const extreme = [{ flareId: 'fixture', warningDay: 1, arrivalDay: 1, kind: 'storm' as const, level: 'S4' as const }];
    expect(advanceContact(startContact('haworth', 42, extreme), 'power').ending).toBe('space-weather');
  });
});

describe('Storm alert planning and rules', () => {
  const plan: Plan = { sun: 'quiet', cargo: 'shelter', region: 'haworth', seed: 42 };
  it('randomizes one or two forecasts, uses recorded storm levels, and caps actual storms at two', () => {
    const schedules = Array.from({ length: 500 }, (_, index) => scheduleStormAlert(6, Math.imul(index, 2654435761) >>> 0));
    const forecastEvents = schedules.map(alerts => [...new Map(alerts.map(alert => [alert.flareId, alert])).values()]);
    const twoAlertRate = forecastEvents.filter(events => events.length === 2).length / schedules.length;
    const twoAlertGames = forecastEvents.filter(events => events.length === 2);
    expect(forecastEvents.every(events => events.length === 1 || events.length === 2)).toBe(true);
    expect(twoAlertRate).toBeGreaterThanOrEqual(0.18);
    expect(twoAlertRate).toBeLessThanOrEqual(0.22);
    expect(twoAlertGames.every(events => events.every(event => event.kind === 'storm'))).toBe(true);
    const scheduledHighLevelCounts = schedules.flat().filter(alert => alert.level === 'S4').length;
    const scheduledKnownCounts = schedules.flat().filter(alert => alert.level !== null).length;
    expect(scheduledHighLevelCounts / scheduledKnownCounts).toBeGreaterThan(0.6);
    for (const alerts of schedules) {
      expect(alerts.filter(alert => alert.kind === 'storm').length).toBeGreaterThanOrEqual(1);
      expect(alerts.filter(alert => alert.kind === 'storm').length).toBeLessThanOrEqual(2);
      expect(alerts.every(alert => alert.arrivalDay >= 1 && alert.arrivalDay <= 6)).toBe(true);
      expect(alerts.every(alert => alert.warningDay === alert.arrivalDay - 1)).toBe(true);
      expect(new Set(alerts.map(alert => alert.arrivalDay)).size).toBe(alerts.length);
      expect(alerts.filter(alert => alert.kind === 'false-alarm').length).toBeLessThanOrEqual(1);
      if (alerts.length === 1) expect(alerts[0].kind).toBe('storm');
      for (const forecast of alerts) {
        const archived = stormArchive.historicalSeps.find(event => event.id === forecast.flareId);
        expect(archived).toBeDefined();
        expect(forecast.level).toBe(archived?.level);
        expect(archived?.peakFluxPfu).toBeGreaterThanOrEqual(1000);
      }
    }
    expect(new Set(schedules.map(alerts => alerts.map(alert => alert.arrivalDay).join(','))).size).toBeGreaterThan(10);
    for (let index = 0; index < 100; index++) {
      const short = scheduleStormAlert(4, Math.imul(index, 2654435761) >>> 0);
      expect(short.some(alert => alert.kind === 'storm')).toBe(true);
      expect(short.every(alert => Number.isInteger(alert.arrivalDay) && alert.warningDay === alert.arrivalDay - 1)).toBe(true);
      expect(short.length).toBeGreaterThanOrEqual(1);
      expect(short.length).toBeLessThanOrEqual(2);
    }
  });
  it('calculates dose predictions from the chosen Sun and sets shelter cargo', () => {
    expect(prediction(plan)).toEqual({ cosmic: 5.4, maxStorm: 300, limit: 250 });
    expect(prediction({ ...plan, sun: 'busy' }).cosmic).toBeCloseTo(2.4);
    expect(startStormAlert(plan).built).toBe(true);
    expect(startStormAlert({ ...plan, cargo: 'science' }).built).toBe(false);
  });
  it('finishes a careful quiet mission deterministically', () => {
    const play = () => {
      let state = startStormAlert(plan, []);
      for (let day = 1; day <= 6; day++) state = advanceStormAlert(state, day >= 5 ? 1 : 0, 'rest');
      return state;
    };
    expect(play().ending).toBe('Challenge complete!');
    expect(play()).toEqual(play());
  });
  it('ends safely for a simulated S4 moonwalk without shelter', () => {
    const state = startStormAlert({ ...plan, cargo: 'science' }, [{ flareId: 'fixture', warningDay: 1, arrivalDay: 1, kind: 'storm', level: 'S4' }]);
    const result = advanceStormAlert(state, 0, 'moonwalk');
    expect(result.stormDose).toBe(330);
    expect(result.ending).toBe('Mission ended early, crew safe.');
  });
  it('delivers the forecast S2 storm on its day and records its sheltered dose', () => {
    const alerts = [{ flareId: 'fixture', warningDay: 1, arrivalDay: 2, kind: 'storm' as const, level: 'S2' as const }];
    const dayTwo = advanceStormAlert(startStormAlert(plan, alerts), 0, 'rest');
    expect(dayTwo.stormDose).toBe(0);
    const duringStorm = advanceStormAlert(dayTwo, 0, 'shelter');
    expect(duringStorm.stormDose).toBe(10);
    expect(duringStorm.lastMessage).toContain('S2 storm: 10 mSv');
    expect(duringStorm.lastMessage).toContain('took shelter');
    expect(advanceStormAlert(duringStorm, 0, 'rest').stormDose).toBe(10);
  });
  it('applies the full unshielded S2 hit and keeps storm dose cumulative', () => {
    const alerts = [{ flareId: 'fixture', warningDay: 1, arrivalDay: 2, kind: 'storm' as const, level: 'S2' as const }];
    const exposedPlan = { ...plan, cargo: 'science' as const };
    const dayTwo = advanceStormAlert(startStormAlert(exposedPlan, alerts), 0, 'rest');
    const duringStorm = advanceStormAlert(dayTwo, 0, 'rest');
    expect(duringStorm.stormDose).toBe(20);
    expect(duringStorm.lastMessage).toContain('S2 storm: 20 mSv');
    expect(advanceStormAlert(duringStorm, 0, 'rest').stormDose).toBe(20);
  });
  it('summarizes multiple false alerts once instead of repeating the same message', () => {
    const alerts = [1, 2, 3, 4, 5].map(day => ({ flareId: `false-${day}`, warningDay: 1, arrivalDay: 1, kind: 'false-alarm' as const, level: null }));
    const result = advanceStormAlert(startStormAlert({ ...plan, cargo: 'science' }, alerts), 0, 'build');
    expect(result.lastMessage.match(/false alarms/g)).toHaveLength(1);
    expect(result.lastMessage).toContain('5 forecasts were false alarms');
    expect(result.lastMessage).not.toContain('One forecast was a false alarm');
  });
  it('adds extra science for lab work and protects a built shelter on alert', () => {
    const alert = [{ flareId: 'fixture', warningDay: 1, arrivalDay: 1, kind: 'storm' as const, level: 'S4' as const }];
    expect(advanceStormAlert(startStormAlert(plan, alert), 0, 'shelter').stormDose).toBe(150);
    expect(advanceStormAlert(startStormAlert({ ...plan, cargo: 'science' }), 0, 'lab').science).toBe(2);
  });
  it('finishes the busy challenge when the crew shelters on storm days', () => {
    let state = startStormAlert({ ...plan, sun: 'busy' });
    for (let day = 1; day <= 6; day++) {
      const stormToday = state.alerts.some(alert => alert.arrivalDay === day && alert.kind === 'storm');
      state = advanceStormAlert(state, day >= 5 ? 1 : 0, stormToday ? 'shelter' : 'rest');
    }
    expect(state.ending).toBe('Challenge complete!');
    expect(state.alerts.filter(alert => alert.kind === 'storm')).toHaveLength(1);
  });
  it('uses the longer Mons Mouton walk-back estimate', () => {
    const alerts = [{ flareId: 'fixture', warningDay: 1, arrivalDay: 1, kind: 'storm' as const, level: 'S2' as const }];
    const haworth = advanceStormAlert(startStormAlert(plan, alerts), 0, 'moonwalk');
    const mouton = advanceStormAlert(startStormAlert({ ...plan, region: 'mons-mouton' }, alerts), 0, 'moonwalk');
    expect(mouton.stormDose - haworth.stormDose).toBe(2);
  });
  it('keeps unknown particle doses visible as an incomplete total', () => {
    const alerts = [{ flareId: 'fixture', warningDay: 1, arrivalDay: 1, kind: 'unknown' as const, level: null }];
    const first = advanceStormAlert(startStormAlert(plan, alerts), 0, 'shelter');
    expect(first.unknownDose).toBe(true);
    expect(first.lastMessage).toContain('unknown level');
    expect(advanceStormAlert(first, 0, 'rest').unknownDose).toBe(true);
  });
});

describe('Archived solar events and storm rules', () => {
  it('formats the strongest archived event as flux, not astronaut dose, for both age groups', () => {
    const younger = stormArchiveHighlight('7-9');
    const older = stormArchiveHighlight('10-12');

    expect(younger).toMatchObject({ date: 'March 23, 1991', level: 'S4', peakFlux: '43,500 pfu' });
    expect(younger.explanation).toContain('not an astronaut\'s dose');
    expect(older.explanation).toContain('Peak particle flux');
    expect(older.explanation).toContain('not an astronaut\'s dose');
  });
  it('validates the downloaded archive and preserves unmatched SEP levels', () => {
    expect(stormArchiveSchema.safeParse(stormArchive).success).toBe(true);
    const busy = stormArchive.months.find(month => month.month === '2024-05')!;
    const quiet = stormArchive.months.find(month => month.month === '2019-12')!;
    expect(busy.flares).toHaveLength(181);
    expect(busy.seps).toHaveLength(14);
    expect(busy.seps.filter(sep => sep.level === 'S2')).toHaveLength(2);
    expect(busy.seps.filter(sep => sep.level === 'unknown')).toHaveLength(12);
    expect(quiet.flares).toHaveLength(0);
    expect(quiet.seps).toHaveLength(0);
    expect(stormArchive.historicalSeps).toHaveLength(7);
    expect(stormArchive.historicalSeps.filter(event => event.level === 'S4').map(event => event.peakFluxPfu)).toEqual([42200, 43500, 29500]);
    expect(stormArchive.historicalSeps.every(event => /^https:\/\//.test(event.sourceUrl))).toBe(true);
    expect(stormArchiveSchema.safeParse({ ...stormArchive, months: [{ ...busy, seps: [] }] }).success).toBe(false);
    expect(stormArchiveSchema.safeParse({ ...stormArchive, historicalSeps: [{ ...stormArchive.historicalSeps[0], level: 'S3' }] }).success).toBe(false);
  });
  it('calculates sheltered and exposed doses and the moonwalk return', () => {
    expect(stormImpact('S4', false, false)).toMatchObject({ dose: 300, ended: true });
    expect(stormImpact('S4', true, false)).toMatchObject({ dose: 150, ended: false });
    expect(stormImpact('S4', true, true).dose).toBe(180);
    expect(stormImpact(null, false, false).dose).toBe(0);
    expect(() => stormImpact('unknown', false, false)).toThrow('known level');
    expect(dailyDose('busy')).toBe(0.4);
    expect(dailyDose('quiet')).toBe(0.9);
  });
  it('uses a deterministic seed and retains unknown event classifications', () => {
    const month = stormArchive.months[0];
    const schedule = scheduleAlerts(month, 6, 42);
    expect(schedule).toEqual(scheduleAlerts(month, 6, 42));
    expect(schedule.some(event => event.kind === 'unknown')).toBe(true);
    expect(schedule.some(event => event.kind === 'storm' && event.level === 'S2')).toBe(true);
    expect(schedule.every(event => event.warningDay <= event.arrivalDay && event.arrivalDay - event.warningDay <= 1)).toBe(true);
  });
});

it('finds a single oxygen change that helps a fixed no-oxygen challenge', () => {
  let state = startIntoTheDark();
  while (!state.ending) state = advanceIntoTheDark(state, { oxygenKg: 0, action: 'rest' });
  const turning = findTurningPoint(state.history);
  expect(turning).not.toBeNull();
  expect(turning!.day).toBe(1);
  expect(turning!.alternative).toEqual({ oxygenKg: 1, action: 'rest' });
  expect(turning!.result.air).toBeGreaterThan(0);
});

it('records decisions and links the largest earlier energy costs to a later low-energy day', () => {
  let state = startIntoTheDark();
  state = advanceIntoTheDark(state, { oxygenKg: 2, action: 'lab' });
  state = advanceIntoTheDark(state, { oxygenKg: 0, action: 'rest' });
  state = advanceIntoTheDark(state, { oxygenKg: 0, action: 'lab' });
  expect(state.log[0]).toMatchObject({ day: 1, actionEnergy: 15, oxygenEnergy: 28, decision: { oxygenKg: 2, action: 'lab' } });
  expect(state.log[0].changes).toHaveLength(3);
  const linked = linkEnergyProblem(state.log, 3);
  expect(linked[0].links).toContainEqual({ day: 3, resource: 'energy' });
  expect(linked[1].links).toEqual([]);
  expect(state.log[0].links).toEqual([]);
});

describe('Into the dark challenge', () => {
  it('charges a science moonwalk 10 kWh and an extra 1.5 kg of oxygen', () => {
    const start = startIntoTheDark();
    const rest = advanceIntoTheDark(start, { oxygenKg: 0, action: 'rest' });
    const moonwalk = advanceIntoTheDark(start, { oxygenKg: 0, action: 'moonwalk' });
    expect(rest.energy - moonwalk.energy).toBe(10);
    expect(rest.air - moonwalk.air).toBe(1.5);
    expect(moonwalk.lastResult?.changes[0].because.match(/10 kWh/g)).toHaveLength(1);
    expect(moonwalk.lastResult?.changes[1].because).toContain('moonwalk used 1.5 kg');
    expect(intoTheDark.actions.find(action => action.id === 'moonwalk')?.title).toBe('Moonwalk for science');

    const stormPlan = { sun: 'quiet' as const, cargo: 'science' as const, region: 'haworth', seed: 42 };
    const stormRest = advanceStormAlert(startStormAlert(stormPlan, []), 0, 'rest');
    const stormMoonwalk = advanceStormAlert(startStormAlert(stormPlan, []), 0, 'moonwalk');
    expect(stormRest.base.energy - stormMoonwalk.base.energy).toBe(10);
    expect(stormRest.base.air - stormMoonwalk.base.air).toBe(1.5);
  });

  it('uses a two-day dark example and the catalog quiet-Sun dose estimate', () => {
    expect(intoTheDark.darkDays).toEqual([3, 4]);
    expect(intoTheDark.gauges).toMatchObject({ main: ['energy', 'air'], extra: 'dose', scienceGoal: 5 });
    expect(isDark(3)).toBe(true);
    expect(isDark(4)).toBe(true);
    expect(isDark(2)).toBe(false);
    expect(settings.quietDosePerDay).toBe(0.9);
    expect(settings.quietDosePerDay).toBe(radiation.doseQuietSun.value);
  });

  it('accounts for breathing, oxygen making, solar input, heating, and action cost with reasons', () => {
    const first = advanceIntoTheDark(startIntoTheDark(), { oxygenKg: 1, action: 'lab' });
    expect(first).toMatchObject({ day: 2, energy: 139, air: 7.4, dose: 0.9, science: 1 });
    const [energy, air, dose] = first.lastResult!.changes;
    expect(energy.because).toContain('solar added 50 kWh');
    expect(energy.because).toContain('oxygen making used 14 kWh');
    expect(air.because).toContain('the crew breathed 1.6 kg');
    expect(dose.because).toContain('catalog\'s quiet-Sun estimate');
    expect(first.lastResult!.scienceBecause).toContain('because');
    const second = advanceIntoTheDark(first, { oxygenKg: 0, action: 'rest' });
    const third = advanceIntoTheDark(second, { oxygenKg: 0, action: 'rest' });
    expect(third.energy).toBe(97);
    expect(third.lastResult!.changes[0].because).toContain('dark-day heating used 36 kWh');
    expect(third.lastResult!.scienceBecause).toContain('costs a day of possible science');
  });

  it('completes a careful six-day script and ends a no-oxygen script safely', () => {
    let careful = startIntoTheDark();
    for (const decision of [
      { oxygenKg: 1, action: 'lab' }, { oxygenKg: 0, action: 'rest' },
      { oxygenKg: 0, action: 'rest' }, { oxygenKg: 0, action: 'rest' },
      { oxygenKg: 2, action: 'moonwalk' }, { oxygenKg: 2, action: 'moonwalk' },
    ] as const) careful = advanceIntoTheDark(careful, decision);
    expect(careful).toMatchObject({ day: 7, energy: 1, air: 0.4, science: 5, ending: 'complete' });
    expect(careful.history).toHaveLength(6);

    let lazy = startIntoTheDark();
    while (!lazy.ending) lazy = advanceIntoTheDark(lazy, { oxygenKg: 0, action: 'rest' });
    expect(lazy.ending).toBe('air');
    expect(lazy.lastResult!.day).toBe(5);
    expect(lazy.lastResult!.endingBecause).toContain('because');
  });

  it('rebuilds a retry morning by replaying decisions and rejects invalid choices', () => {
    let state = startIntoTheDark();
    state = advanceIntoTheDark(state, { oxygenKg: 0, action: 'lab' });
    state = advanceIntoTheDark(state, { oxygenKg: 1, action: 'rest' });
    const morning = replayToMorning(state.history, 3);
    expect(morning).toEqual({ ...state, lastResult: null });
    expect(replayToMorning([...state.history, { day: 3, decision: { oxygenKg: 2, action: 'lab' } }], 3)).toEqual(morning);
    expect(() => advanceIntoTheDark(morning, { oxygenKg: 3, action: 'rest' })).toThrow('Invalid oxygen');
  });

  it('ends safely when energy reaches zero and preserves an exact retry morning', () => {
    let state = startIntoTheDark();
    for (let day = 1; day <= 3; day++) state = advanceIntoTheDark(state, { oxygenKg: 2, action: 'lab' });
    expect(state.ending).toBe('energy');
    expect(state.energy).toBe(0);
    expect(state.lastResult!.endingBecause).toContain('because');
    const morning = replayToMorning(state.history, 3);
    expect(morning.day).toBe(3);
    expect(morning.energy).toBe(104);
    expect(morning.ending).toBeNull();
  });
});

describe('Survival chapter reset', () => {
  it('keeps Chapter 5 directly addressable while its gameplay is being rebuilt', () => {
    const survival = chapters.find((chapter) => chapter.id === 'survival');
    expect(survival?.number).toBe(5);
    expect(survival?.title).toBe('Survival');
  });
});

describe('P4 settings and gauge text', () => {
  it('keeps requested energy costs and converts the heating fact from kW to kWh', () => {
    expect(settings).toMatchObject({ baseUsePerDay: 28, solarPerSunnyDay: 50, labScienceCost: 15, contactLabCost: 50, sendDataCost: 15, rockScienceCost: 40, makePowerGain: 30, moonwalkCost: 10, moonwalkOxygenCost: 1.5, startingEnergy: 146 });
    expect(power.emptyBaseHeating.unit).toBe('kW');
    expect(settings.extraHeatingPerDarkDay).toBe(power.emptyBaseHeating.value * hoursPerDay);
    expect(settings.extraHeatingPerDarkDay).toBe(36);
  });

  it.each([
    ['energy', 120, 200, 'Available', '120 kWh'],
    ['air', 8, 10, '5 days left', '8 kg of oxygen'],
    ['dose', 1, 10, 'Low', '1 mSv'],
    ['food', 18, 20, '5 days left', '18 kg'],
    ['water', 25, 30, 'Available', '25 litres'],
    ['data', 3, 10, 'Waiting to send', '3 points'],
    ['ice', 6.6, 3.3, 'Available', '6.6 kg'],
  ] as const)('formats %s for both age modes without changing its bar', (id, value, capacity, youngText, olderAmount) => {
    const young = gaugeModel(id, { value, capacity }, '7-9', 2);
    const older = gaugeModel(id, { value, capacity }, '10-12', 2);
    expect(young.text).toBe(youngText);
    expect(older.text).toBe(`${olderAmount} · ${youngText}`);
    expect(older.fraction).toBe(young.fraction);
  });

  it('calculates supply duration from the crew and facts, and rounds down', () => {
    const air = lifeSupport.oxygenPerDay.value * 3 * 2.56;
    expect(gaugeModel('air', { value: air, capacity: 10 }, '7-9', 3).text).toBe('2.5 days left');
    const packedFood = food.packedFoodPerDay.value * 3 * 2;
    expect(gaugeModel('food', { value: packedFood, capacity: 20 }, null, 3).text).toBe('2 days left');
    expect(gaugeModel('air', { value: 0.01, capacity: 10 }, '7-9', 2).text).toBe('Less than a day left');
  });

  it('clamps bars while preserving an above-capacity amount and rejects invalid inputs', () => {
    expect(gaugeModel('energy', { value: 220, capacity: 200 }, '10-12', 2)).toMatchObject({ fraction: 1, text: '220 kWh · Available' });
    expect(gaugeModel('air', { value: -1, capacity: 10 }, '7-9', 2)).toMatchObject({ fraction: 0, text: '0 days left' });
    expect(gaugeModel('dose', { value: 9, capacity: 10 }, '7-9', 2).text).toBe('High');
    expect(gaugeModel('data', { value: 0, capacity: 10 }, '7-9', 2).text).toBe('Nothing queued');
    expect(gaugeModel('ice', { value: 0, capacity: 3.3 }, '10-12', 2).text).toBe('0 kg · Empty');
    expect(gaugeModel('ice', { value: 3.3, capacity: 3.3 }, '10-12', 2).fraction).toBe(1);
    for (const id of ['air', 'food'] as ResourceId[]) {
      expect(() => gaugeModel(id, { value: 1, capacity: 0 }, '7-9', 2)).toThrow();
      expect(() => gaugeModel(id, { value: NaN, capacity: 10 }, '7-9', 2)).toThrow();
      expect(() => gaugeModel(id, { value: 1, capacity: 10 }, '7-9', 0)).toThrow();
    }
  });
});

describe('Survival equator briefing', () => {
  it('uses a percentage-free sourced Haworth summary for the younger age group', () => {
    expect(factText('moonPlaces.iceFriendlyGround', '7-9')).not.toContain('%');
    expect(factText('moonPlaces.iceFriendlyGround', '7-9')).toContain('One study');
    expect(factText('moonPlaces.iceFriendlyGround', '10-12')).toBe(chapter5Facts['moonPlaces.iceFriendlyGround'].older);
  });
  it.each(['7-9', '10-12'] as const)('uses the three required facts and %s wording', (age) => {
    const briefing = equatorBriefing(age);
    expect(briefing.map((entry) => entry.id)).toEqual([
      'power.equatorNight', 'power.nightCold', 'power.batteriesForNight',
    ]);
    const expectedFacts = [power.equatorNight, power.nightCold, power.batteriesForNight];
    expect(briefing.map((entry) => entry.text)).toEqual(expectedFacts.map((fact) => age === '7-9' ? fact.young : fact.older));
    expect(briefing.map((entry) => entry.sources)).toEqual(expectedFacts.map((fact) => fact.sources));
  });

  it('uses simpler wording before an age has been selected', () => {
    expect(factText('power.equatorNight', null)).toBe(power.equatorNight.young);
  });
});

describe('Chapter 5 fact adapter', () => {
  it('retains the original catalog objects and their attribution for every dependency', () => {
    const catalog: readonly Fact[] = [...allFacts, ...Object.values(food)];
    for (const [id, fact] of Object.entries(chapter5Facts)) {
      expect(fact).toBe(catalog.find((entry) => entry.id === id));
      expect(fact.young.trim()).not.toBe('');
      expect(fact.older.trim()).not.toBe('');
      expect(fact.sources).not.toEqual([]);
      expect(fact.label).toBeTruthy();
    }
  });

  it('keeps oxygen consumption, production energy and minimum ranges distinct', () => {
    expect(chapter5Facts['lifeSupport.oxygenPerDay']).toBe(lifeSupport.oxygenPerDay);
    expect(chapter5Facts['lifeSupport.oxygenPerDay'].unit).toBe('kg per astronaut per day');
    expect(chapter5Facts['lifeSupport.oxygenEnergyModel']).toBe(lifeSupport.oxygenEnergyModel);
    expect(chapter5Facts['lifeSupport.oxygenEnergyModel'].unit).toBe('kWh per kg');
    expect(chapter5Facts['lifeSupport.oxygenEnergyMinimum'].range).toBe(lifeSupport.oxygenEnergyMinimum.range);
    expect(chapter5Facts['lifeSupport.oxygenEnergyMinimum']).not.toHaveProperty('value');
  });

  it('includes direct food imports without inventing missing facts or numeric values', () => {
    expect(chapter5Facts['food.plantPower']).toBe(food.plantPower);
    expect(chapter5Facts['food.plantPower'].unit).toBe('kW per m²');
    expect(chapter5Facts['food.leaf']).not.toHaveProperty('value');
    expect(Object.keys(chapter5Facts)).not.toContain('food.gramsPerWh');
    expect(Object.keys(chapter5Facts)).not.toContain('radiation.radiation.shelter');
    expect(Object.keys(chapter5Facts)).not.toContain('moonPlaces.mapertEarthView');
  });
});

describe('Storm Alert facts', () => {
  it.each(['busy', 'quiet'] as const)('uses three sourced, age-appropriate facts for the %s Sun plan', (sun) => {
    const ids = stormAlertFactIds(sun);
    expect(ids).toHaveLength(3);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain(sun === 'busy' ? 'radiation.doseBusySun' : 'radiation.doseQuietSun');
    for (const id of ids) {
      expect(factText(id, '7-9')).toBe(chapter5Facts[id].young);
      expect(factText(id, '10-12')).toBe(chapter5Facts[id].older);
      expect(chapter5SourceLinks(chapter5Facts[id].sources)).toHaveLength(chapter5Facts[id].sources.length);
    }
  });
});

describe('Survival screen navigation', () => {
  it('uses one-step back history and replaces forward challenge screens', () => {
    const visited: string[] = [];
    let navigation = new SurvivalNavigation(() => {});
    const sites = () => visited.push('sites');
    const regions = () => visited.push('regions');
    const challenges = () => visited.push('challenges');

    navigation.visit(sites);
    expect(navigation.canGoBack()).toBe(false);
    navigation.visit(regions);
    expect(navigation.canGoBack()).toBe(true);
    navigation.visit(challenges);
    expect(navigation.back()).toBe(true);
    expect(visited[visited.length - 1]).toBe('regions');
    expect(navigation.back()).toBe(true);
    expect(visited[visited.length - 1]).toBe('sites');
    expect(navigation.back()).toBe(false);

    navigation = new SurvivalNavigation(() => {});
    const challengeList = () => visited.push('challenges');
    navigation.visit(sites);
    navigation.visit(regions);
    navigation.visit(() => visited.push('landing'));
    navigation.replace(challengeList);
    expect(navigation.back()).toBe(true);
    expect(visited[visited.length - 1]).toBe('regions');
    expect(navigation.back()).toBe(true);
    expect(visited[visited.length - 1]).toBe('sites');
  });
});

describe('Survival responsive challenge layout', () => {
  it('stacks small screens and uses side-by-side from the 701px tablet breakpoint', () => {
    expect(survivalLayoutMode(390)).toBe('stacked');
    expect(survivalLayoutMode(SURVIVAL_STACKED_LAYOUT_MAX_WIDTH)).toBe('stacked');
    expect(survivalLayoutMode(SURVIVAL_STACKED_LAYOUT_MAX_WIDTH + 1)).toBe('side-by-side');
    expect(survivalLayoutMode(1024)).toBe('side-by-side');
    expect(() => survivalLayoutMode(0)).toThrow();
  });
});

describe('South pole regions', () => {
  it('provides a concise summary for every selectable region', () => {
    expect(regions).toHaveLength(4);
    for (const region of regions) {
      expect(region.summary.trim()).not.toBe('');
      expect(region.summary.length).toBeLessThan(120);
    }
  });
  it('references existing source facts for every card and named training effect', () => {
    for (const region of regions) {
      for (const id of [...region.factIds, region.effect.basedOn]) {
        expect(allFacts.some((fact) => fact.id === id)).toBe(true);
        expect(chapter5Facts[id].id).toBe(id);
      }
      expect(region.effect.name).not.toBe('');
      expect(region.effect.rule).toBeTruthy();
    }
  });

  it('stores each region without changing the previous state or applying effects', () => {
    const initial = initialChapter5State();
    for (const region of regions) {
      const selected = chooseRegion(initial, region.id);
      expect(selected).toEqual({ chosenRegion: region.id });
      expect(initial.chosenRegion).toBeNull();
    }
    expect(initialChapter5State().chosenRegion).toBeNull();
  });
});

describe('P16 data and balance', () => {
  it('includes each chapter fact, resolves and ranks its sources, and lists all settings', () => {
    const data = chapter5Data();
    expect(data.facts).toEqual(Object.values(chapter5Facts));
    const expectedKeys = new Set([...data.facts.flatMap(f => [...f.sources]), ...stormArchive.sourceKeys]);
    expect(data.sources.map(source => source.key)).toEqual(sources.filter(source => expectedKeys.has(source.key)).map(source => source.key));
    expect(new Set(data.sources.map(source => source.key)).size).toBe(expectedKeys.size);
    expect(data.facts.some(fact => fact.id === 'radiation.stormLimit')).toBe(true);
    expect(data.gameNumbers.map(item => item.name)).toEqual(Object.keys(settings));
    expect(data.gameNumbers.find(item => item.name === 'extraHeatingPerDarkDay')?.derived).toBe(true);
  });

  it('turns every Survival fact citation into a titled URL link', () => {
    for (const fact of Object.values(chapter5Facts)) {
      const citations = chapter5SourceLinks(fact.sources);
      expect(citations).toHaveLength(fact.sources.length);
      expect(citations.every(source => source.title.trim() && /^https:\/\//.test(source.url))).toBe(true);
    }
  });
  it('compares a careful and lazy plan for food and communications', () => {
    let careful = startFreshFood(), lazy = startFreshFood();
    for (let day = 1; day <= 6; day++) {
      careful = advanceFreshFood(careful, day <= 3 ? 'lamps' : 'rest');
      if (!lazy.ending) lazy = advanceFreshFood(lazy, 'rest');
    }
    expect(careful).toMatchObject({ ending: 'complete', science: 3 });
    expect(lazy.ending).toBe('food');
    let sent = startContact('haworth', settings.stormChallengeSeed, []);
    let unsent = startContact('haworth', settings.stormChallengeSeed, []);
    for (let day = 1; day <= 6; day++) {
      sent = advanceContact(sent, day === 6 ? 'send' : day % 2 === 1 ? 'lab' : 'power');
      unsent = advanceContact(unsent, 'power');
    }
    expect(sent.sent).toBeGreaterThanOrEqual(settings.scienceGoal);
    expect(unsent).toMatchObject({ ending: 'complete', sent: 0 });
  });
  it('ends the lazy space-weather plan safely when no oxygen is made', () => {
    let lazy = startStormAlert({ sun: 'quiet', cargo: 'shelter', region: 'haworth', seed: settings.stormChallengeSeed });
    while (!lazy.ended) lazy = advanceStormAlert(lazy, 0, 'rest');
    expect(lazy.ending).toMatch(/Mission ended early/);
  });
});


describe('south pole region images', () => {
  it('provides a distinct, attributed image for each selectable region', () => {
    const pictures = regions.map(region => regionImages[region.id]);
    expect(new Set(pictures.map(picture => picture.url)).size).toBe(regions.length);
    for (const picture of pictures) {
      expect(picture.alt).toBeTruthy();
      expect(picture.caption).toBeTruthy();
      expect(picture.source).toMatch(/^https:\/\/(data\.)?lroc\.im-ldi\.com\//);
    }
  });
});
