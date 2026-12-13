import { ChapterScene } from './ChapterScene';
import { chapters } from './catalog';
import { checkpointActiveMission, loadActiveMissionCheckpoint, reportGameSaveError } from '../../gameSave';
import { getPlayerProfile } from '../../playerProfile';
import { equatorBriefing, factText } from '../../data/chapter5/site';
import { chapter5Facts, type Chapter5FactId } from '../../data/chapter5/facts';
import { chapter5Data } from '../../data/chapter5/data-screen';
import { getSource, GROUP_WORDS } from '../../facts/sources';
import { chapter5SourceLinks } from './survival/sourceLinks';
import { stormAlertFactIds } from './survival/challengeFacts';
import { regions, type RegionId } from '../../data/chapter5/regions';
import { initialChapter5State, chooseRegion, type Chapter5State } from '../../rules/chapter5/state';
import { LABEL_WORDS } from '../../facts/types';
import { intoTheDark } from '../../data/chapter5/challenges/into-the-dark';
import { advanceIntoTheDark, isDark, replayToMorning, startIntoTheDark } from '../../rules/chapter5/into-the-dark';
import { renderSidebar } from './survival/sidebar';
import { renderCrewDayStatus } from './survival/crewCompanion';
import type { DecisionLogEntry } from '../../rules/chapter5/log';
import { findTurningPoint } from '../../rules/chapter5/turning-point';
import { stormAlert } from '../../data/chapter5/challenges/storm-alert';
import { stormArchive } from '../../data/chapter5/storms';
import { advanceStormAlert, prediction, startStormAlert, type Cargo, type Sun, type StormAction } from '../../rules/chapter5/storm-alert';
import { settings } from '../../data/chapter5/settings';
import { canYouHearUs, contactDays } from '../../data/chapter5/challenges/can-you-hear-us';
import { advanceContact, contactWarning, startContact, type ContactAction } from '../../rules/chapter5/can-you-hear-us';
import { freshFood } from '../../data/chapter5/challenges/fresh-food';
import { advanceFreshFood, startFreshFood, type FoodAction } from '../../rules/chapter5/fresh-food';
import { iceToAir } from '../../data/chapter5/challenges/ice-to-air';
import { advanceIceToAir, startIceToAir, type IceAction } from '../../rules/chapter5/ice-to-air';
import { trainingOrder, initialTrainingProgress, finishChallenge, nextChallenge, bigConnections, type TrainingEntry, type TrainingChallenge, type TrainingProgress } from '../../rules/chapter5/training';
import { bestTrainingChange, type TrainingAttempt, type TrainingChoice } from '../../rules/chapter5/training-replay';
import { alternatives, bestFactorComparison, replayAttempt, type WhatIfFactor } from '../../rules/chapter5/what-if';
import { isMissionFailure } from '../../rules/chapter5/mission-result';
import { gaugeModel } from '../../rules/chapter5/gauges';
import type { ResourceId } from '../../data/chapter5/gauges';
import './survival/site.css';
import equatorImageUrl from '../../../assets/images/apollo11-moonwalker.jpg?url';
import { regionImages } from './survival/regionImages';
import { SurvivalNavigation } from './survival/navigation';
import { survivalVignettes } from './survival/vignettes';
import { SURVIVAL_LANDING_AUDIO_DURATION_MS, SurvivalSoundEffects, type SurvivalSoundCue } from './survival/sounds';
import { stormArchiveHighlight } from './survival/stormBriefing';
import makeOxygenVideo from '../../../assets/chapters/survival/animations/make-oxygen.mp4?url';
import scienceLabVideo from '../../../assets/chapters/survival/animations/science-lab.mp4?url';
import moonwalkVideo from '../../../assets/chapters/survival/animations/moonwalk-science.mp4?url';
import restVideo from '../../../assets/chapters/survival/animations/rest.mp4?url';
import rockScienceVideo from '../../../assets/chapters/survival/animations/rock-science.mp4?url';
import sendDataVideo from '../../../assets/chapters/survival/animations/send-data.mp4?url';
import makePowerVideo from '../../../assets/chapters/survival/animations/make-power.mp4?url';
import growLampsVideo from '../../../assets/chapters/survival/animations/grow-lamps.mp4?url';
import digIceVideo from '../../../assets/chapters/survival/animations/dig-ice.mp4?url';
import meltSplitIceVideo from '../../../assets/chapters/survival/animations/melt-split-ice.mp4?url';

type SurvivalScreen = 'sites' | 'regions' | 'landing' | 'challenges' | 'storm' | 'challenge' | 'debrief';
type SurvivalCheckpoint = Readonly<{
  version: 1;
  chosenRegion: RegionId | null;
  progress: TrainingProgress;
  replayMode: boolean;
  screen: SurvivalScreen;
  activeChallenge: TrainingChallenge | null;
  activeStage: 'planning' | 'challenge';
  stormSun: Sun;
  stormCargo: Cargo;
  entries: readonly TrainingEntry[];
  attempts: readonly TrainingAttempt[];
  currentAttempt: TrainingAttempt | null;
}>;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isTrainingAttempt(value: unknown): value is TrainingAttempt {
  if (!isRecord(value)
    || !trainingOrder.includes(value.challenge as TrainingChallenge)
    || !regions.some(region => region.id === value.region)
    || !Array.isArray(value.choices)
    || !value.choices.every(choice => isRecord(choice)
      && typeof choice.action === 'string'
      && typeof choice.oxygen === 'number' && Number.isFinite(choice.oxygen))) return false;
  const plan = value.plan;
  if (plan === undefined) return true;
  return isRecord(plan)
    && (plan.sun === 'busy' || plan.sun === 'quiet')
    && (plan.cargo === 'shelter' || plan.cargo === 'science')
    && regions.some(region => region.id === plan.region)
    && typeof plan.seed === 'number' && Number.isInteger(plan.seed);
}

function isSurvivalCheckpoint(value: unknown): value is SurvivalCheckpoint {
  if (!isRecord(value) || value.version !== 1
    || (value.chosenRegion !== null && !regions.some(region => region.id === value.chosenRegion))
    || !isRecord(value.progress)
    || !Array.isArray(value.progress.completed)
    || !value.progress.completed.every((name, index) => name === trainingOrder[index])
    || value.progress.completed.length > trainingOrder.length
    || value.progress.finished !== (value.progress.completed.length === trainingOrder.length)
    || typeof value.replayMode !== 'boolean'
    || !['sites', 'regions', 'landing', 'challenges', 'storm', 'challenge', 'debrief'].includes(value.screen as string)
    || (value.screen === 'landing' && value.chosenRegion === null)
    || (value.activeChallenge !== null && !trainingOrder.includes(value.activeChallenge as TrainingChallenge))
    || (value.activeStage !== 'planning' && value.activeStage !== 'challenge')
    || (value.stormSun !== 'busy' && value.stormSun !== 'quiet')
    || (value.stormCargo !== 'shelter' && value.stormCargo !== 'science')
    || !Array.isArray(value.entries)
    || !value.entries.every(entry => isRecord(entry)
      && trainingOrder.includes(entry.challenge as TrainingChallenge)
      && Number.isInteger(entry.day) && typeof entry.action === 'string'
      && typeof entry.oxygen === 'number' && Number.isFinite(entry.oxygen)
      && typeof entry.energyUsed === 'number' && Number.isFinite(entry.energyUsed)
      && typeof entry.description === 'string' && typeof entry.changes === 'string'
      && typeof entry.science === 'number' && Number.isFinite(entry.science))
    || !Array.isArray(value.attempts)
    || !value.attempts.every(isTrainingAttempt)
    || (value.currentAttempt !== null && !isTrainingAttempt(value.currentAttempt))) return false;
  return true;
}

export class SurvivalScene extends ChapterScene {
  private state: Chapter5State = initialChapter5State();
  constructor() { super(chapters[4]); }

  protected createMission(): void {
    const saved = loadActiveMissionCheckpoint('survival');
    let restored: SurvivalCheckpoint | undefined;
    if (saved !== undefined) {
      if (isSurvivalCheckpoint(saved)) restored = saved;
      else if (isRecord(saved) && Array.isArray(saved.completedChallenges)
        && saved.completedChallenges.every((name, index) => name === trainingOrder[index])
        && saved.completedChallenges.length <= trainingOrder.length) {
        const completed = saved.completedChallenges as TrainingChallenge[];
        restored = {
          version: 1,
          chosenRegion: null,
          progress: { completed, finished: completed.length === trainingOrder.length },
          replayMode: completed.length === trainingOrder.length,
          screen: 'sites',
          activeChallenge: null,
          activeStage: 'planning',
          stormSun: 'busy',
          stormCargo: 'shelter',
          entries: [],
          attempts: [],
          currentAttempt: null,
        };
      } else {
        reportGameSaveError('The saved Survival checkpoint is invalid. Start a new game in this player slot to reset it.');
      }
    }
    this.state = initialChapter5State();
    if (restored?.chosenRegion) this.state = chooseRegion(this.state, restored.chosenRegion);
    this.add.rectangle(512, 320, 1024, 640, 0x081427).setDepth(100);
    const host = document.querySelector<HTMLElement>('#chapter-view');
    if (!host) throw new Error('Missing chapter view');
    const panel = document.createElement('section');
    panel.id = 'survival-site';
    panel.className = 'survival-panel';
    panel.setAttribute('aria-labelledby', 'survival-heading');
    host.append(panel);
    this.events.once('shutdown', () => panel.remove());
    let soundStatus: HTMLElement | null = null;
    const sounds = new SurvivalSoundEffects(message => {
      if (soundStatus) soundStatus.textContent = message;
    });
    this.events.once('shutdown', () => sounds.dispose());
    let landingTimer: Phaser.Time.TimerEvent | null = null;
    const cancelLandingTimer = () => {
      landingTimer?.remove(false);
      landingTimer = null;
    };
    this.events.once('shutdown', cancelLandingTimer);
    const toolbar = host.querySelector<HTMLElement>('.chapter-toolbar');
    const allMissions = toolbar?.querySelector<HTMLButtonElement>('#back-button');
    const backButton = document.createElement('button');
    backButton.id = 'survival-back-button';
    backButton.type = 'button';
    backButton.textContent = '← Back';
    backButton.hidden = true;
    if (toolbar && allMissions) toolbar.insertBefore(backButton, allMissions);
    const navigation = new SurvivalNavigation(() => {
      backButton.hidden = !navigation.canGoBack();
    });
    backButton.addEventListener('click', () => {
      sounds.stop();
      cancelLandingTimer();
      navigation.back();
    });
    this.events.once('shutdown', () => backButton.remove());

    const heading = (title: string) => {
      panel.replaceChildren();
      panel.classList.remove('survival-equator-briefing');
      const titleElement = document.createElement('h1');
      titleElement.id = 'survival-heading';
      titleElement.tabIndex = -1;
      titleElement.textContent = title;
      panel.append(titleElement);
      const soundControl = document.createElement('div');
      soundControl.className = 'survival-sound-control';
      const soundToggle = document.createElement('button');
      soundToggle.type = 'button';
      soundToggle.className = 'survival-sound-toggle';
      const updateSoundToggle = () => {
        soundToggle.textContent = `Sound effects: ${sounds.enabled ? 'On' : 'Off'}`;
        soundToggle.setAttribute('aria-pressed', String(sounds.enabled));
      };
      updateSoundToggle();
      const status = document.createElement('small');
      status.setAttribute('role', 'status');
      status.textContent = sounds.enabled ? 'Sound effects are on.' : 'Sound effects are muted.';
      soundStatus = status;
      soundToggle.addEventListener('click', () => {
        sounds.setEnabled(!sounds.enabled);
        updateSoundToggle();
        status.textContent = sounds.enabled ? 'Sound effects are on.' : 'Sound effects are muted.';
        if (sounds.enabled) sounds.play('choice');
      });
      soundControl.append(soundToggle);
      const soundCredit = document.createElement('small');
      const soundSource = getSource('MEDIA-NASA-SOUNDS');
      if (!soundSource?.url) throw new Error('Missing NASA historical sound attribution.');
      const soundCreditLink = document.createElement('a');
      soundCreditLink.href = soundSource.url;
      soundCreditLink.target = '_blank';
      soundCreditLink.rel = 'noopener noreferrer';
      soundCreditLink.textContent = 'NASA historical recordings';
      soundCredit.append('Audio includes ', soundCreditLink, ' and gentle synthetic effects.');
      soundControl.append(soundCredit, status);
      panel.append(soundControl);
      titleElement.focus();
    };
    const paragraph = (text: string) => {
      const element = document.createElement('p');
      element.textContent = text;
      panel.append(element);
    };
    const missionFailedBanner = (host: HTMLElement = panel) => {
      const title = document.createElement('h2');
      title.className = 'survival-mission-failed';
      title.setAttribute('aria-live', 'polite');
      title.textContent = 'MISSION FAILED';
      host.append(title);
    };
    const playActionAnimations = async (clips: readonly { src: string; label: string }[]) => {
      for (const clip of clips) {
        await new Promise<void>(resolve => {
          const overlay = document.createElement('section');
          overlay.className = 'survival-action-video-overlay';
          overlay.setAttribute('role', 'dialog');
          overlay.setAttribute('aria-modal', 'true');
          overlay.setAttribute('aria-label', clip.label);
          const video = document.createElement('video');
          video.src = clip.src; video.autoplay = true; video.controls = false; video.playsInline = true; video.muted = true;
          video.setAttribute('aria-label', clip.label);
          const skip = document.createElement('button'); skip.type = 'button'; skip.textContent = 'Skip animation';
          let done = false;
          const finish = () => { if (done) return; done = true; video.pause(); video.removeAttribute('src'); overlay.remove(); resolve(); };
          video.addEventListener('ended', finish, { once: true });
          video.addEventListener('error', finish, { once: true });
          skip.addEventListener('click', finish);
          overlay.append(video, skip); panel.append(overlay); skip.focus();
          void video.play().catch(finish);
        });
      }
    };
    const appendSourceLinks = (container: HTMLElement, keys: readonly string[]) => {
      container.append('Sources: ');
      chapter5SourceLinks(keys).forEach((source, index) => {
        if (index) container.append(', ');
        const link = document.createElement('a');
        link.href = source.url;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        link.textContent = source.title;
        container.append(link);
      });
    };
    const button = (title: string, action: () => void, parent: HTMLElement = panel) => {
      const element = document.createElement('button');
      element.type = 'button';
      element.textContent = title;
      element.addEventListener('click', action);
      parent.append(element);
      return element;
    };
    const actionCard = (title: string, changes: readonly string[], action: () => void, parent: HTMLElement = panel, cue: SurvivalSoundCue = 'choice') => {
      const card = document.createElement('section');
      card.className = 'survival-action-card';
      const control = button(title, () => { sounds.play(cue); action(); }, card);
      control.classList.add('survival-action-button');
      for (const change of changes) {
        const delta = document.createElement('span');
        delta.className = `survival-action-delta ${change.startsWith('+') ? 'survival-action-gain' : 'survival-action-cost'}`;
        delta.textContent = change;
        control.append(delta);
      }
      parent.append(card);
      return control;
    };
    const factElement = (id: Chapter5FactId) => {
      const item = document.createElement('div');
      item.className = 'survival-region-fact';
      item.dataset.factId = id;
      const label = document.createElement('strong');
      label.textContent = LABEL_WORDS[chapter5Facts[id].label];
      const text = document.createElement('p');
      text.textContent = factText(id, getPlayerProfile().ageRange);
      const sources = document.createElement('small');
      appendSourceLinks(sources, chapter5Facts[id].sources);
      item.append(label, text, sources);
      return item;
    };
    const challengeAnimation = (challenge: TrainingChallenge) => {
      const sceneDetails = survivalVignettes[challenge];
      const scene = document.createElement('figure');
      scene.className = `survival-challenge-vignette survival-vignette-${sceneDetails.id}`;
      scene.dataset.survivalVignette = sceneDetails.id;
      scene.setAttribute('role', 'img');
      scene.setAttribute('aria-label', `${challenge} animated scene`);
      const object = document.createElement('span');
      object.className = 'survival-vignette-object';
      object.dataset.animation = sceneDetails.animation;
      scene.append(object);
      for (const detail of sceneDetails.details) {
        const element = document.createElement('span');
        element.className = `survival-vignette-${detail}`;
        scene.append(element);
      }
      return scene;
    };
    let progress: TrainingProgress = restored?.progress ?? initialTrainingProgress();
    let entries: TrainingEntry[] = [...(restored?.entries ?? [])];
    let attempts: TrainingAttempt[] = [...(restored?.attempts ?? [])];
    let logStartIndex = 0;
    let replayMode = restored?.replayMode ?? progress.finished;
    let currentAttempt: TrainingAttempt | null = restored?.currentAttempt ?? null;
    let pendingBranch: { attempt: TrainingAttempt; morning: number } | null = null;
    let activeScreen: SurvivalScreen = restored?.screen ?? 'sites';
    let activeChallenge: TrainingChallenge | null = restored?.activeChallenge ?? null;
    let activeStage: 'planning' | 'challenge' = restored?.activeStage ?? 'planning';
    let stormSun: Sun = restored?.stormSun ?? 'busy';
    let stormCargo: Cargo = restored?.stormCargo ?? 'shelter';
    let resumingAttempt = currentAttempt !== null;
    const saveCheckpoint = (): void => {
      const checkpoint: SurvivalCheckpoint = {
        version: 1,
        chosenRegion: this.state.chosenRegion,
        progress,
        replayMode,
        screen: activeScreen,
        activeChallenge,
        activeStage,
        stormSun,
        stormCargo,
        entries,
        attempts,
        currentAttempt,
      };
      checkpointActiveMission('survival', checkpoint);
    };
    this.events.once('shutdown', saveCheckpoint);
    const beginAttempt = (challenge: TrainingChallenge, plan?: Parameters<typeof startStormAlert>[0]) => {
      logStartIndex = entries.length;
      if (pendingBranch && pendingBranch.attempt.challenge === challenge) {
        resumingAttempt = false;
        const { attempt, morning } = pendingBranch;
        const replayed = replayAttempt(attempt, undefined, morning);
        attempts.push(attempt);
        const previous = entries.filter(entry => entry.challenge === challenge).slice(-attempt.choices.length);
        entries.push(...previous.slice(0, morning - 1).map(entry => ({ ...entry, links: (entry.links ?? []).filter(day => day < morning) })));
        currentAttempt = { ...attempt, choices: [...attempt.choices.slice(0, morning - 1)] };
        pendingBranch = null;
        logStartIndex = entries.length;
        saveCheckpoint();
        return replayed.state;
      }
      if (resumingAttempt && currentAttempt?.challenge === challenge) {
        resumingAttempt = false;
        try {
          const replayed = replayAttempt(currentAttempt);
          saveCheckpoint();
          return replayed.state;
        } catch (error) {
          reportGameSaveError(error instanceof Error ? `The saved Survival choices could not be replayed: ${error.message}` : 'The saved Survival choices could not be replayed.');
          currentAttempt = null;
        }
      }
      resumingAttempt = false;
      currentAttempt = { challenge, region: this.state.chosenRegion ?? 'haworth', choices: [], plan };
      saveCheckpoint();
      return null;
    };
    const record = (action: string, oxygen: number, energyUsed: number, description: string, changes: string, science: number, remaining: number, capacity: number) => {
      if (!currentAttempt) return;
      const choice: TrainingChoice = { action, oxygen };
      currentAttempt = { ...currentAttempt, choices: [...currentAttempt.choices, choice] };
      entries.push({ challenge: currentAttempt.challenge, day: currentAttempt.choices.length, action, oxygen, energyUsed, description, changes, science });
      if (remaining <= capacity * settings.gaugeLowFraction) {
        const count = currentAttempt.choices.length;
        const start = entries.length - count;
        const earlier = entries.slice(start, -1);
        const max = Math.max(0, ...earlier.map(entry => entry.energyUsed));
        if (max > 0) entries = entries.map((entry, index) => index >= start && index < entries.length - 1 && entry.energyUsed === max ? { ...entry, links: [...(entry.links ?? []), count] } : entry);
      }
      saveCheckpoint();
    };
    const saveAttempt = () => {
      if (currentAttempt) {
        attempts.push(currentAttempt);
        currentAttempt = null;
      }
      saveCheckpoint();
    };
    const progressStrip = (active: TrainingChallenge) => {
      const nav = document.createElement('nav'); nav.className = 'survival-progress-strip'; nav.setAttribute('aria-label', 'Training progress');
      for (const name of trainingOrder) {
        const item = document.createElement('span'); item.textContent = `${progress.completed.includes(name) ? '●' : '○'} ${name}`;
        if (name === active) item.setAttribute('aria-current', 'step'); nav.append(item);
      }
      panel.append(nav);
    };
    const appendTrainingLog = () => {
      const toggle = document.createElement('button'); toggle.type = 'button'; toggle.className = 'survival-log-button'; toggle.textContent = '💡 Log'; toggle.setAttribute('aria-expanded', 'false');
      const view = document.createElement('section'); view.className = 'survival-log'; view.setAttribute('aria-label', 'Decision log'); view.hidden = true;
      const title = document.createElement('h2'); title.textContent = 'Decision log'; view.append(title);
      const list = document.createElement('ol');
      for (const entry of entries.slice(logStartIndex).reverse()) {
        const line = document.createElement('li');
        const links = (entry.links ?? []).map(day => ` ↳ Day ${day}: low energy`).join('');
        line.textContent = getPlayerProfile().ageRange === '10-12' ? `${entry.challenge} · Day ${entry.day}: ${entry.description} · +${entry.science} science ↳ ${entry.energyUsed} kWh because ${entry.energyUsed ? 'the activity or oxygen production uses energy' : 'this choice uses no extra energy'}. ${entry.changes}${links}` : `Day ${entry.day} 🧪 ${entry.description} ↳ ⚡. Choices can use energy.${links}`;
        list.append(line);
      }
      view.append(list); toggle.addEventListener('click', () => { view.hidden = !view.hidden; toggle.setAttribute('aria-expanded', String(!view.hidden)); });
      panel.append(toggle, view);
    };
    const showDataScreen = () => {
      const data = chapter5Data();
      heading('Where our data comes from');
      paragraph('This game was made by students, not by NASA.');
      const section = (title: string) => { const h = document.createElement('h2'); h.textContent = title; panel.append(h); };
      section('Real numbers');
      for (const fact of data.facts) {
        const item = document.createElement('p');
        item.dataset.factId = fact.id;
        const text = document.createElement('span'); text.textContent = factText(fact.id as Chapter5FactId, getPlayerProfile().ageRange);
        const credit = document.createElement('small'); credit.textContent = ` ${fact.id} - ${fact.credit} - ${LABEL_WORDS[fact.label]}`;
        item.append(text, credit); panel.append(item);
      }
      section('Sources');
      let group = '';
      for (const source of data.sources) {
        if (group !== source.group) { group = source.group; const h = document.createElement('h3'); h.textContent = GROUP_WORDS[source.group]; panel.append(h); }
        const p = document.createElement('p'); p.dataset.sourceKey = source.key;
        if (source.url) { const link = document.createElement('a'); link.href = source.url; link.target = '_blank'; link.rel = 'noopener noreferrer'; link.textContent = source.title; p.append(link); }
        else p.textContent = source.title;
        p.append(` - ${source.organisation}`); panel.append(p);
      }
      section('NASA data');
      paragraph(`Archived, not live: ${data.archive.months.map(month => month.month).join(' and ')}. Downloaded ${data.archive.downloadedAt}. Dates were moved onto mission days.`);
      section('Game numbers');
      for (const setting of data.gameNumbers) {
        const item = document.createElement('p'); item.dataset.setting = setting.name;
        item.textContent = `${setting.name}: ${JSON.stringify(setting.value)} - ${setting.derived ? 'calculated from a sourced fact' : 'made up to make it playable'}`;
        panel.append(item);
      }
    };
    const showFinalDebrief = () => {
      activeScreen = 'debrief';
      saveCheckpoint();
      heading('Training debrief');
      const turning = bestTrainingChange(attempts);
      paragraph(turning ? `★ Your turning point: ${turning.challenge}, day ${turning.day}. You could try ${turning.choice.action}${turning.choice.oxygen ? ` and ${turning.choice.oxygen} kg oxygen` : ''}.` : '★ You did well! No single change improved the recorded training.');
      const connections = bigConnections(entries);
      const older = getPlayerProfile().ageRange === '10-12';
      if (entries.length) {
        paragraph(older
          ? 'What do you think changed each challenge? Choose a challenge to compare one different choice.'
          : 'What changed each challenge? Choose one to see how a different choice could change it.');
        const comparisons = document.createElement('section');
        comparisons.setAttribute('aria-label', 'Mission impact comparison');
        const challengeQuestions: Record<TrainingChallenge, { factor: WhatIfFactor; question: string }> = {
          'Into the dark': { factor: 'energy', question: 'Into the Dark: What if I changed my oxygen or energy choice?' },
          'Storm alert': { factor: 'radiation', question: 'Storm Alert: What if I prepared differently for the storm?' },
          'Can you hear us?': { factor: 'energy', question: 'Can You Hear Us?: What if I saved energy for sending data?' },
          'Fresh food': { factor: 'supplies', question: 'Fresh Food: What if I changed when I used the grow lamps?' },
          'Ice to air': { factor: 'supplies', question: 'Ice to Air: What if I changed how I used ice and energy?' },
        };
        for (const attempt of attempts) {
          const { factor, question } = challengeQuestions[attempt.challenge];
          button(question, () => {
            comparisons.replaceChildren();
            const comparison = bestFactorComparison([attempt], factor);
            if (!comparison) {
              const note = document.createElement('p');
              note.textContent = 'Your recorded choices did not include a different action that improved this resource.';
              comparisons.append(note);
              return;
            }
            const unit = comparison.gauge === 'Energy' ? 'kWh' : comparison.gauge === 'Dose' ? 'mSv' : comparison.gauge === 'Air' ? 'kg' : 'litres';
            const intro = document.createElement('p');
            intro.textContent = `${comparison.attempt.challenge}, Day ${comparison.day}: compare ${comparison.gauge} after the choice you made (${comparison.before} ${unit}) with one different choice.`;
            comparisons.append(intro);
            showWhatIf(comparisons, comparison.attempt, comparison.day, comparison.choice);
          });
        }
        panel.append(comparisons);
      }
      for (const text of older ? connections : connections.slice(0, 1)) paragraph(text);
      button('Where our data comes from', () => navigation.visit(showDataScreen));
      button('Choose a challenge to replay', () => navigation.visit(showChallenges));
      button('Choose another region', () => navigation.visit(showRegions));
    };
    const finishCurrent = () => {
      if (!currentAttempt) return;
      const challenge = currentAttempt.challenge;
      saveAttempt();
      progress = finishChallenge(progress, challenge);
      if (progress.finished) {
        sounds.play('success');
        replayMode = true;
        activeChallenge = null;
        activeScreen = 'debrief';
        saveCheckpoint();
        navigation.replace(showFinalDebrief);
      } else launch(nextChallenge(progress)!, true);
    };
    const showWhatIf = (host: HTMLElement, attempt: TrainingAttempt, day: number, recommended?: TrainingChoice) => {
      const region = document.createElement('section'); region.setAttribute('aria-label', `What if day ${day}`);
      const heading = document.createElement('h3'); heading.textContent = `What if? Day ${day}`; region.append(heading);
      const valid = alternatives(attempt, day).filter(choice => {
        try { replayAttempt(attempt, { day, choice }); return true; } catch { return false; }
      });
      const choices = recommended ? valid.filter(choice => choice.action === recommended.action && choice.oxygen === recommended.oxygen) : valid;
      if (!choices.length) { const note = document.createElement('p'); note.textContent = 'No different available choice can be compared for this day.'; region.append(note); host.append(region); return; }
      const select = document.createElement('select'); select.setAttribute('aria-label', 'Different choice');
      choices.forEach((choice, index) => {
        const option = document.createElement('option'); option.value = String(index);
        option.textContent = `${choice.action}${attempt.challenge === 'Into the dark' || attempt.challenge === 'Storm alert' ? `, ${choice.oxygen} kg oxygen` : ''}`;
        select.append(option);
      });
      if (!recommended) region.append(select);
      else { const p = document.createElement('p'); p.textContent = `Try ${select.options[0].textContent}.`; region.append(p); }
      const compare = document.createElement('button'); compare.type = 'button'; compare.textContent = 'Compare choices';
      const results = document.createElement('div'); results.setAttribute('aria-live', 'polite');
      compare.addEventListener('click', () => {
        const choice = choices[Number(select.value)];
        const original = replayAttempt(attempt);
        const changed = replayAttempt(attempt, { day, choice });
        results.replaceChildren();
        const columns = document.createElement('div'); columns.className = 'survival-what-if-columns';
        for (const [label, replay] of [['What you did', original], [`What if: ${choice.action}${attempt.challenge === 'Into the dark' || attempt.challenge === 'Storm alert' ? `, ${choice.oxygen} kg oxygen` : ''}`, changed]] as const) {
          const column = document.createElement('section'); const title = document.createElement('h4'); title.textContent = label; column.append(title);
          for (const gauge of replay.summary.gauges) {
            const p = document.createElement('p');
            if (getPlayerProfile().ageRange === '10-12') p.textContent = `${gauge.name}: ${gauge.value} ${gauge.unit}`;
            else {
              const ids: Record<string, ResourceId> = { Energy: 'energy', Air: 'air', Dose: 'dose', Food: 'food', Water: 'water', 'Data to send': 'data', 'Ice for next split': 'ice' };
              const capacities: Record<ResourceId, number> = { energy: attempt.challenge === 'Fresh food' ? settings.foodStartingEnergy : attempt.challenge === 'Ice to air' ? settings.iceStartingEnergy : attempt.challenge === 'Can you hear us?' ? settings.contactStartingEnergy : settings.startingEnergy, air: attempt.challenge === 'Ice to air' ? settings.iceStartingAir : settings.startingAir, dose: attempt.challenge === 'Storm alert' ? stormAlert.stormLimit : chapter5Facts['radiation.careerLimit'].value, food: settings.foodStartingSupply + settings.foodDeliveryAmount, water: settings.foodStartingWater, data: settings.scienceGoal, ice: iceToAir.icePerBatch };
              const model = gaugeModel(ids[gauge.name], { value: gauge.value, capacity: capacities[ids[gauge.name]] }, '7-9', settings.crewCount);
              p.textContent = `${model.icon} ${model.title}: ${model.status} `;
              const bar = document.createElement('progress'); bar.max = 1; bar.value = model.fraction; bar.setAttribute('aria-label', model.title); bar.setAttribute('aria-valuetext', model.status); p.append(bar);
            }
            if (attempt.challenge === 'Storm alert' && gauge.name === 'Dose') p.append(' (game estimate)');
            column.append(p);
          }
          const science = document.createElement('p');
          if (getPlayerProfile().ageRange === '10-12') science.textContent = `Science: ${replay.summary.science}`;
          else {
            const goal = attempt.challenge === 'Fresh food' || attempt.challenge === 'Ice to air' ? settings.experimentScience : settings.scienceGoal;
            science.textContent = '📈 Science: '; const bar = document.createElement('progress'); bar.max = goal; bar.value = Math.min(goal, replay.summary.science); bar.setAttribute('aria-label', 'Science goal'); bar.setAttribute('aria-valuetext', replay.summary.science >= goal ? 'Goal reached' : 'Keep exploring'); science.append(bar);
          }
          column.append(science); columns.append(column);
        }
        results.append(columns);
        const context = attempt.challenge === 'Into the dark' ? 'Same light pattern' : attempt.challenge === 'Storm alert' ? 'Same storm schedule' : 'Same starting conditions';
        const fair = document.createElement('p'); fair.textContent = `${context}. Only the Day ${day} choice changed.`; results.append(fair);
        if (changed.fallbackDays.length) { const note = document.createElement('p'); note.textContent = `Rest replaced an unavailable later choice on day${changed.fallbackDays.length > 1 ? 's' : ''} ${changed.fallbackDays.join(', ')}.`; results.append(note); }
        if (changed.usedChoices.length < attempt.choices.length) { const note = document.createElement('p'); note.textContent = 'The replay ended early, so there were no later choices to play.'; results.append(note); }
        const retry = document.createElement('button'); retry.type = 'button'; retry.textContent = `Try it for real from Day ${day}`;
        retry.addEventListener('click', () => { pendingBranch = { attempt, morning: day }; launch(attempt.challenge); }); results.append(retry);
      });
      region.append(compare, results); host.append(region);
    };
    const appendCommonDebrief = () => {
      if (!currentAttempt) return;
      const attempt = currentAttempt;
      const title = document.createElement('h2'); title.textContent = 'Challenge debrief'; panel.append(title);
      const summary = document.createElement('h3'); summary.textContent = 'A choice to try next time'; panel.append(summary);
      const turning = bestTrainingChange([attempt]);
      paragraph(turning ? `★ Day ${turning.day}: try ${turning.choice.action}${turning.choice.oxygen ? ` and ${turning.choice.oxygen} kg oxygen` : ''}.` : '★ You did well! No single change improved this challenge.');
      if (getPlayerProfile().ageRange !== '10-12' && turning) showWhatIf(panel, attempt, turning.day, turning.choice);
      if (getPlayerProfile().ageRange === '10-12') {
        const cards = document.createElement('div'); cards.className = 'survival-day-cards';
        const detail = document.createElement('section'); detail.setAttribute('aria-label', 'Day details');
        const records = entries.filter(entry => entry.challenge === attempt.challenge).slice(-attempt.choices.length);
        for (const [index, entry] of records.entries()) {
          const card = document.createElement('button'); card.type = 'button'; card.textContent = `Day ${entry.day} · ${entry.changes}`;
          card.addEventListener('click', () => {
            detail.replaceChildren();
            for (const [q, a] of [['What did I do?', entry.description], ['What did it cost?', `${entry.energyUsed} kWh for this choice.`], ['What happened later?', records[index + 1] ? `Day ${records[index + 1].day}: ${records[index + 1].changes}` : 'There was no later recorded day in this challenge.'], ['What could I try?', turning?.day === entry.day ? `Try ${turning.choice.action}.` : 'Try another choice and compare the result.']]) {
              const h = document.createElement('h3'); h.textContent = q; const p = document.createElement('p'); p.textContent = a; detail.append(h, p);
            }
            const open = document.createElement('button'); open.type = 'button'; open.textContent = 'What if?';
            open.addEventListener('click', () => { open.remove(); showWhatIf(detail, attempt, entry.day); }); detail.append(open);
          }); cards.append(card);
        }
        panel.append(cards, detail);
      }
      button(replayMode ? 'Finish replay' : 'Next challenge', finishCurrent);
    };
    let chapterLog: readonly DecisionLogEntry[] = [];
    const showIntoTheDark = () => {
      const resumed = beginAttempt('Into the dark');
      let challengeState = resumed ? resumed as ReturnType<typeof startIntoTheDark> : startIntoTheDark();
      const previousLog = chapterLog;
      const render = (showResult = false) => {
        heading(intoTheDark.title);
        panel.append(challengeAnimation('Into the dark'));
        progressStrip('Into the dark');
        const layout = document.createElement('div');
        layout.className = 'survival-challenge-layout';
        const sidebarHost = document.createElement('div');
        const readings = {
          energy: { value: challengeState.energy, capacity: intoTheDark.startingEnergy },
          air: { value: challengeState.air, capacity: intoTheDark.startingAir },
          dose: { value: challengeState.dose, capacity: intoTheDark.doseGaugeCapacity },
        };
        const ended = challengeState.ending !== null;
        const completed = ended && !isMissionFailure(challengeState.ending === 'complete', challengeState.science);
        renderSidebar(sidebarHost, intoTheDark.gauges, readings, challengeState.science, getPlayerProfile().ageRange, intoTheDark.crewCount, completed);
        const content = document.createElement('main');
        content.className = 'survival-challenge-main';
        const addText = (tag: 'p' | 'h2' | 'small', value: string) => {
          const element = document.createElement(tag);
          element.textContent = value;
          content.append(element);
        };
        const statusDay = showResult && challengeState.lastResult
          ? `Day ${challengeState.lastResult.day} of ${intoTheDark.lengthDays}`
          : completed
            ? 'Challenge complete'
            : ended
            ? `Day ${challengeState.lastResult?.day ?? challengeState.day} of ${intoTheDark.lengthDays}`
              : `Day ${challengeState.day} of ${intoTheDark.lengthDays}`;
        content.append(renderCrewDayStatus(statusDay, readings, completed));
        const timeline = document.createElement('ol');
        timeline.className = 'survival-light-timeline';
        timeline.setAttribute('aria-label', 'Example light pattern');
        for (let day = 1; day <= intoTheDark.lengthDays; day++) {
          const item = document.createElement('li');
          item.textContent = `Day ${day}: ${isDark(day) ? 'dark' : 'sunny'}`;
          if (day === challengeState.day) item.setAttribute('aria-current', 'step');
          timeline.append(item);
        }
        content.append(timeline);
        addText('small', 'An example, not a forecast. Every region uses this same training pattern.');
        if (challengeState.lastResult && showResult) {
          const result = challengeState.lastResult;
          addText('h2', `Day ${result.day} results`);
          const list = document.createElement('ul');
          for (const change of result.changes) {
            const item = document.createElement('li');
            item.dataset.gauge = change.gauge;
            item.textContent = change.because;
            list.append(item);
          }
          const science = document.createElement('li');
          science.textContent = result.scienceBecause;
          list.append(science);
          content.append(list);
          if (result.ending) {
            const failed = isMissionFailure(result.ending === 'complete', challengeState.science);
            if (failed) missionFailedBanner(content);
            else sounds.play('success');
            addText('h2', result.ending === 'air'
              ? 'Mission ended early: the crew flew home before the air ran out.'
              : result.ending === 'energy'
                ? 'Mission ended early: the base ran out of energy, and the crew flew home safely.'
                : failed ? 'The crew returned safely, but earned no science points.' : 'Challenge complete!');
            if (result.endingBecause) addText('p', result.endingBecause);
            addText('p', `Science reached: ${challengeState.science} of ${intoTheDark.scienceGoal} points.`);
            addText('h2', 'Challenge debrief');
            const turning = findTurningPoint(challengeState.history);
            if (turning) {
              const changedOxygen = turning.original.oxygenKg !== turning.alternative.oxygenKg;
              const description = changedOxygen
                ? `make ${turning.alternative.oxygenKg} kg of oxygen instead of ${turning.original.oxygenKg} kg`
                : `choose ${intoTheDark.actions.find(action => action.id === turning.alternative.action)?.title} instead of ${intoTheDark.actions.find(action => action.id === turning.original.action)?.title}`;
              addText('p', `★ Your turning point: Day ${turning.day}. Try ${description}. In this replay, the crew ${turning.result.ending === 'complete' ? 'completed the challenge' : `reached the end of day ${turning.result.day - 1}`} with ${turning.result.science} science points.`);
              const tryTurning = document.createElement('button');
              tryTurning.type = 'button';
              tryTurning.textContent = `Try this idea from day ${turning.day}`;
              tryTurning.addEventListener('click', () => { challengeState = replayToMorning(challengeState.history, turning.day); chapterLog = [...previousLog, ...challengeState.log]; if (currentAttempt) { entries = entries.slice(0, entries.length - currentAttempt.choices.length + turning.day - 1); currentAttempt = { ...currentAttempt, choices: currentAttempt.choices.slice(0, turning.day - 1) }; } saveCheckpoint(); render(); });
              content.append(tryTurning);
              if (getPlayerProfile().ageRange !== '10-12' && currentAttempt) showWhatIf(content, currentAttempt, turning.day, { action: turning.alternative.action, oxygen: turning.alternative.oxygenKg });
            } else addText('p', '★ You did well! No single change improved this replay.');
            if (getPlayerProfile().ageRange === '10-12') {
              const cards = document.createElement('div');
              cards.className = 'survival-day-cards';
              const detail = document.createElement('section');
              detail.setAttribute('aria-label', 'Day details');
              for (const entry of challengeState.log) {
                const card = document.createElement('button');
                card.type = 'button';
                card.textContent = `Day ${entry.day} · ${entry.changes.map(change => `${change.gauge}: ${Number((change.after - change.before).toFixed(1))}`).join(' · ')}`;
                card.addEventListener('click', () => {
                  detail.replaceChildren();
                  const answers = [
                    ['What did I do?', `${entry.actionName}; made ${entry.decision.oxygenKg} kg oxygen.`],
                    ['What did it cost?', `${entry.actionEnergy + entry.oxygenEnergy} kWh for your choices.`],
                    ['What happened later?', entry.links.length ? entry.links.map(link => `Energy was low on day ${link.day}.`).join(' ') : 'No later low-energy link was recorded for this day.'],
                    ['What could I try?', turning?.day === entry.day ? `Try ${turning.alternative.oxygenKg} kg oxygen and ${turning.alternative.action}.` : 'Try another oxygen amount or action and compare the result.'],
                  ];
                  for (const [question, answer] of answers) {
                    const title = document.createElement('h3'); title.textContent = question;
                    const text = document.createElement('p'); text.textContent = answer;
                    detail.append(title, text);
                  }
                  if (currentAttempt) {
                    const attempt = currentAttempt;
                    const open = document.createElement('button'); open.type = 'button'; open.textContent = 'What if?';
                    open.addEventListener('click', () => { open.remove(); showWhatIf(detail, attempt, entry.day); }); detail.append(open);
                  }
                });
                cards.append(card);
              }
              content.append(cards, detail);
            }
            if (result.ending !== 'complete') {
              const retry = document.createElement('button');
              retry.type = 'button';
              retry.textContent = `Try again from day ${result.day}`;
              retry.addEventListener('click', () => { challengeState = replayToMorning(challengeState.history, result.day); chapterLog = [...previousLog, ...challengeState.log]; if (currentAttempt) { entries = entries.slice(0, entries.length - currentAttempt.choices.length + result.day - 1); currentAttempt = { ...currentAttempt, choices: currentAttempt.choices.slice(0, result.day - 1) }; } saveCheckpoint(); render(); });
              content.append(retry);
              const onward = document.createElement('button');
              onward.type = 'button';
              onward.textContent = 'Go on to the next challenge anyway';
              onward.addEventListener('click', finishCurrent);
              content.append(onward);
            } else {
              const onward = document.createElement('button');
              onward.type = 'button';
              onward.textContent = replayMode ? 'Finish replay' : 'Next challenge';
              onward.addEventListener('click', replayMode ? () => navigation.replace(showChallenges) : finishCurrent);
              content.append(onward);
            }
          } else {
            const next = document.createElement('button');
            next.type = 'button';
            next.textContent = `Continue to day ${challengeState.day}`;
            next.addEventListener('click', () => render());
            content.append(next);
          }
        } else {
          const day = challengeState.day;
          addText('p', `Today: ${isDark(day) ? 'dark, no solar energy' : 'sunny, solar panels can add energy'}. Tomorrow: ${day === intoTheDark.lengthDays ? 'challenge ends' : isDark(day + 1) ? 'dark' : 'sunny'}.`);
          if (getPlayerProfile().ageRange !== '10-12') {
            const tip = document.createElement('p'); tip.dataset.ageTip = 'true'; tip.textContent = `💡 tip: ${intoTheDark.tips[(day - 1) % intoTheDark.tips.length]}`; content.append(tip);
          }
          const oxygenLabel = document.createElement('label');
          oxygenLabel.textContent = 'Make oxygen today (kg)';
          const oxygen = document.createElement('select');
          oxygen.setAttribute('aria-label', 'Make oxygen today (kg)');
          for (const amount of intoTheDark.oxygenChoices) {
            const option = document.createElement('option');
            option.value = String(amount);
            option.textContent = `${amount} kg — ${amount * chapter5Facts['lifeSupport.oxygenEnergyModel'].value} kWh`;
            oxygen.append(option);
          }
          oxygenLabel.append(oxygen);
          content.append(oxygenLabel);
          addText('p', 'Choose one action:');
          for (const action of intoTheDark.actions) {
            const deltas = [`+${action.science} science`, `−${action.energy} kWh`, '−1.6 kg oxygen'];
            if (action.id === 'moonwalk') deltas.push(`−${settings.moonwalkOxygenCost} kg oxygen`);
            const choice = actionCard(action.title, deltas, () => {
              const before = challengeState;
              challengeState = advanceIntoTheDark(challengeState, { oxygenKg: Number(oxygen.value), action: action.id });
              record(action.id, Number(oxygen.value), action.energy + Number(oxygen.value) * chapter5Facts['lifeSupport.oxygenEnergyModel'].value, `${action.title}, ${oxygen.value} kg oxygen`, `Energy ${before.energy} → ${challengeState.energy} kWh; air ${before.air} → ${challengeState.air} kg.`, action.science, challengeState.energy, settings.startingEnergy);
              chapterLog = [...previousLog, ...challengeState.log];
              const clips = [
                ...(Number(oxygen.value) > 0 ? [{ src: makeOxygenVideo, label: 'Making oxygen' }] : []),
                { src: action.id === 'lab' ? scienceLabVideo : action.id === 'moonwalk' ? moonwalkVideo : action.id === 'rest' ? restVideo : makeOxygenVideo,
                  label: action.id === 'lab' ? 'Science lab' : action.id === 'moonwalk' ? 'Moonwalk collecting rocks' : action.id === 'rest' ? 'Astronauts resting' : 'Making oxygen' },
              ];
              void playActionAnimations(clips).then(() => render(true));
            }, content);
            choice.dataset.action = action.id;
          }
        }
        layout.append(sidebarHost, content);
        panel.append(layout);
        appendTrainingLog();
        const sources = document.createElement('div');
        sources.className = 'survival-challenge-sources';
        sources.append(factElement('lifeSupport.oxygenPerDay'), factElement('lifeSupport.oxygenEnergyModel'), factElement('power.emptyBaseHeating'), factElement('power.darkSpells'));
        sources.append(factElement('radiation.doseQuietSun'));
        panel.append(sources);
      };
      render();
    };
    const showStormPlanning = () => {
      let sun: Sun = pendingBranch?.attempt.plan?.sun ?? currentAttempt?.plan?.sun ?? stormSun;
      let cargo: Cargo = pendingBranch?.attempt.plan?.cargo ?? currentAttempt?.plan?.cargo ?? stormCargo;
      activeScreen = 'storm';
      saveCheckpoint();
      const renderPlanning = () => {
        heading('Plan Storm alert');
        panel.append(challengeAnimation('Storm alert'));
        progressStrip('Storm alert');
        paragraph('A what-if: NASA picks dates for other reasons.');
        const choices = document.createElement('div');
        choices.className = 'survival-planning-options';
        const sunGroup = document.createElement('section');
        sunGroup.className = 'survival-planning-group';
        sunGroup.setAttribute('aria-label', 'Choose the Sun');
        const sunTitle = document.createElement('h2'); sunTitle.textContent = 'Choose the Sun'; sunGroup.append(sunTitle);
        for (const choice of ['busy', 'quiet'] as const) {
          const item = button(choice === 'busy' ? 'Busy Sun' : 'Quiet Sun', () => {
            sounds.play('choice');
            sun = choice;
            stormSun = choice;
            saveCheckpoint();
            renderPlanning();
          }, sunGroup);
          item.setAttribute('aria-pressed', String(sun === choice));
          item.dataset.planChoice = choice;
        }
        const cargoGroup = document.createElement('section');
        cargoGroup.className = 'survival-planning-group';
        cargoGroup.setAttribute('aria-label', 'Choose your cargo');
        const cargoTitle = document.createElement('h2'); cargoTitle.textContent = 'Choose your cargo'; cargoGroup.append(cargoTitle);
        for (const choice of ['shelter', 'science'] as const) {
          const item = button(choice === 'shelter' ? 'Shelter supplies' : 'Extra science kit', () => {
            sounds.play('choice');
            cargo = choice;
            stormCargo = choice;
            saveCheckpoint();
            renderPlanning();
          }, cargoGroup);
          item.setAttribute('aria-pressed', String(cargo === choice));
          item.dataset.planChoice = choice;
        }
        choices.append(sunGroup, cargoGroup);
        panel.append(choices);
        const plan = pendingBranch?.attempt.plan ?? currentAttempt?.plan ?? { sun, cargo, region: this.state.chosenRegion ?? 'haworth', seed: settings.stormChallengeSeed };
        const estimate = prediction(plan);
        paragraph(`Predicted cosmic rays: ${estimate.cosmic} mSv. An unshielded storm could be anywhere from 0 to ${estimate.maxStorm} mSv (game estimate); nobody can predict storms. A moonwalk can add more. Single-storm line: ${estimate.limit} mSv.`);
        const stormSourceNote = document.createElement('p');
        stormSourceNote.append('Storm timing and duration are randomized for training. Storm strengths use real NOAA records; this is not a forecast. ');
        appendSourceLinks(stormSourceNote, stormArchive.sourceKeys);
        panel.append(stormSourceNote);
        const highlight = stormArchiveHighlight(getPlayerProfile().ageRange);
        const archiveCard = document.createElement('section');
        archiveCard.className = 'survival-storm-archive-card';
        archiveCard.setAttribute('aria-label', 'Historical storm archive highlight');
        const pulse = document.createElement('span');
        pulse.className = 'survival-storm-archive-pulse';
        pulse.setAttribute('aria-hidden', 'true');
        const archiveDetails = document.createElement('div');
        const archiveTitle = document.createElement('h2');
        archiveTitle.textContent = 'Storm archive highlight';
        const archiveRecord = document.createElement('p');
        archiveRecord.textContent = `${highlight.date} · ${highlight.level} · ${highlight.peakFlux} peak particle flux`;
        const archiveExplanation = document.createElement('p');
        archiveExplanation.textContent = highlight.explanation;
        archiveDetails.append(archiveTitle, archiveRecord, archiveExplanation);
        archiveCard.append(pulse, archiveDetails);
        panel.append(archiveCard);
        for (const id of stormAlertFactIds(sun)) panel.append(factElement(id));
        if (plan.region === 'mons-mouton') paragraph(getPlayerProfile().ageRange === '10-12' ? 'Mons Mouton has challenging ground, so in this training the walk back adds 20% of the storm dose instead of 10%.' : 'Mons Mouton has rough ground. The longer walk back adds more radiation.');
        const start = button('Start Storm alert', () => {
          const runPlan = pendingBranch?.attempt.plan ?? { ...plan, seed: Math.floor(Math.random() * 0x1_0000_0000) };
          activeScreen = 'challenge';
          activeChallenge = 'Storm alert';
          activeStage = 'challenge';
          stormSun = sun;
          stormCargo = cargo;
          saveCheckpoint();
          const resumed = beginAttempt('Storm alert', runPlan);
          let state = resumed ? resumed as ReturnType<typeof startStormAlert> : startStormAlert(runPlan);
          const renderDay = () => {
            heading('Storm alert');
            panel.append(challengeAnimation('Storm alert'));
            progressStrip('Storm alert'); appendTrainingLog();
            const host = document.createElement('div');
            const readings = {
              energy: { value: state.base.energy, capacity: settings.startingEnergy },
              air: { value: state.base.air, capacity: settings.startingAir },
              dose: { value: state.stormDose, capacity: stormAlert.stormLimit },
            };
            const ended = state.ended;
            const completed = ended && !isMissionFailure(state.ending === 'Challenge complete!', state.science);
            renderSidebar(host, stormAlert.gauges, readings, state.science, getPlayerProfile().ageRange, settings.crewCount, completed);
            const layout = document.createElement('div');
            layout.className = 'survival-challenge-layout';
            const content = document.createElement('main');
            content.className = 'survival-challenge-main';
            layout.append(host, content);
            panel.append(layout);
            const challengeParagraph = (text: string) => {
              const element = document.createElement('p');
              element.textContent = text;
              content.append(element);
            };
            content.append(renderCrewDayStatus(
              ended ? completed ? 'Challenge complete' : `Day ${state.base.day} of ${stormAlert.lengthDays}` : `Day ${state.base.day} of ${stormAlert.lengthDays}`,
              readings,
              completed,
            ));
            challengeParagraph(`Storm gauge: ${state.stormDose} mSv cumulative (game estimate) · Single-storm line: ${stormAlert.stormLimit} mSv · Total this mission: ${state.totalDose} mSv.`);
            if (state.lastMessage) challengeParagraph(state.lastMessage);
            if (state.ended) {
              const failed = isMissionFailure(state.ending === 'Challenge complete!', state.science);
              if (failed) missionFailedBanner();
              else sounds.play('success');
              challengeParagraph(state.ending === 'Challenge complete!' && state.science === 0
                ? 'The crew returned safely, but earned no science points.'
                : state.ending ?? '');
              challengeParagraph(`Debrief: planned cosmic dose ${estimate.cosmic} mSv; simulated dose ${state.totalDose} mSv because daily cosmic rays and estimated storm doses accumulated.${state.unknownDose ? ' Some event doses were unknown, so the total is incomplete.' : ''}`);
              if (state.safetyPraise) challengeParagraph('With the information you had, keeping the crew safe was a smart choice. It cost one day of science.');
              appendCommonDebrief();
              return;
            }
            const day = state.base.day;
            challengeParagraph(`Shelter ${state.built ? 'built' : 'not built'}.`);
            challengeParagraph('Building a shelter stacks water bags around the bunks and costs the day’s science. Taking shelter also costs the day’s science.');
            const warnings = state.alerts.filter(alert => alert.arrivalDay === day);
            const forecastEvents = new Map(state.alerts.filter(alert => alert.warningDay === day).map(alert => [alert.flareId, alert]));
            for (const forecast of forecastEvents.values()) {
              challengeParagraph(`Space weather alert: ${forecast.level ?? 'solar'} storm expected tomorrow.`);
            }
            if (warnings.some(alert => alert.kind === 'storm')) challengeParagraph('A space weather storm is happening today.');
            const oxygenChoiceLabel = document.createElement('label');
            oxygenChoiceLabel.htmlFor = 'storm-oxygen-choice';
            oxygenChoiceLabel.textContent = 'How many kilograms of oxygen should we make today?';
            content.append(oxygenChoiceLabel);
            const select = document.createElement('select');
            select.id = 'storm-oxygen-choice';
            select.setAttribute('aria-label', 'Oxygen to make today (kg)');
            for (const amount of settings.oxygenChoices) {
              const option = document.createElement('option'); option.value = String(amount); option.textContent = `${amount} kg`; select.append(option);
            }
            content.append(select);
            const actions: { id: StormAction; title: string }[] = [
              { id: 'lab', title: 'Lab science' }, { id: 'moonwalk', title: 'Moonwalk for science' }, { id: 'rest', title: 'Rest' },
              ...(!state.built ? [{ id: 'build' as const, title: 'Build the shelter' }] : []),
              ...(warnings.some(alert => alert.kind === 'storm') ? [{ id: 'shelter' as const, title: 'Take shelter' }] : []),
            ];
            for (const action of actions) {
              const changes: Record<StormAction, readonly string[]> = {
                lab: [`+${state.plan.cargo === 'science' ? settings.labScienceGain + settings.extraKitScience : settings.labScienceGain} science`, `−${settings.labScienceCost} kWh`, '−1.6 kg oxygen'],
                moonwalk: [`+${settings.moonwalkScienceGain} science`, `−${settings.moonwalkCost} kWh`, `−${settings.moonwalkOxygenCost} kg oxygen`, '−dose protection'],
                rest: ['−1.6 kg oxygen'],
                build: ['+1 shelter', '−1.6 kg oxygen', '−science opportunity today'],
                shelter: ['+storm protection', '−1.6 kg oxygen', '−science opportunity today'],
              };
              actionCard(action.title, changes[action.id], () => {
                const before = state;
                const oxygen = Number(select.value);
                state = advanceStormAlert(state, oxygen, action.id);
                const expense = action.id === 'lab' ? settings.labScienceCost : action.id === 'moonwalk' ? settings.moonwalkCost : 0;
                record(action.id, oxygen, expense + oxygen * chapter5Facts['lifeSupport.oxygenEnergyModel'].value, action.title, `Energy ${before.base.energy} → ${state.base.energy} kWh; air ${before.base.air} → ${state.base.air} kg.`, state.science - before.science, state.base.energy, settings.startingEnergy);
                const actionVideo = action.id === 'lab' ? scienceLabVideo
                  : action.id === 'moonwalk' ? moonwalkVideo
                    : action.id === 'rest' || action.id === 'shelter' ? restVideo
                      : undefined;
                const clips = [
                  ...(oxygen > 0 ? [{ src: makeOxygenVideo, label: 'Making oxygen' }] : []),
                  ...(actionVideo ? [{ src: actionVideo, label: action.id === 'lab' ? 'Science lab' : action.id === 'moonwalk' ? 'Moonwalk collecting rocks' : 'Astronauts resting' }] : []),
                ];
                void playActionAnimations(clips).then(renderDay);
              }, content);
            }
            for (const id of stormAlertFactIds(state.plan.sun)) content.append(factElement(id));
          };
          renderDay();
        });
        if (pendingBranch || (resumingAttempt && currentAttempt?.challenge === 'Storm alert' && activeStage === 'challenge')) {
          start.click();
          return;
        }
      };
      renderPlanning();
    };
    const showContact = () => {
      const region = pendingBranch?.attempt.region ?? this.state.chosenRegion ?? 'haworth';
      const resumed = beginAttempt('Can you hear us?');
      let state = resumed ? resumed as ReturnType<typeof startContact> : startContact(region, settings.stormChallengeSeed);
      const render = () => {
        heading(canYouHearUs.title);
        panel.append(challengeAnimation('Can you hear us?'));
        progressStrip('Can you hear us?'); appendTrainingLog();
        const sidebar = document.createElement('div');
        const readings = {
          data: { value: state.waiting, capacity: settings.scienceGoal },
          energy: { value: state.energy, capacity: settings.contactStartingEnergy },
          dose: { value: state.dose, capacity: chapter5Facts['radiation.careerLimit'].value },
        };
        const ended = state.ended;
        const completed = ended && !isMissionFailure(state.ending === 'complete', state.sent);
        renderSidebar(sidebar, canYouHearUs.gauges, readings, state.sent, getPlayerProfile().ageRange, settings.crewCount, completed);
        const layout = document.createElement('div');
        layout.className = 'survival-challenge-layout';
        const content = document.createElement('main');
        content.className = 'survival-challenge-main';
        layout.append(sidebar, content);
        panel.append(layout);
        const challengeParagraph = (text: string) => {
          const element = document.createElement('p');
          element.textContent = text;
          content.append(element);
        };
        const inView = contactDays(region).includes(state.day);
        content.append(renderCrewDayStatus(
          ended ? completed ? 'Challenge complete' : `Day ${state.day} of ${canYouHearUs.lengthDays}` : `Day ${state.day} of ${canYouHearUs.lengthDays}: Earth ${inView ? 'in view' : 'blocked'}`,
          readings,
          completed,
        ));
        const timeline = document.createElement('ol');
        timeline.className = 'survival-light-timeline';
        timeline.setAttribute('aria-label', 'Earth contact timeline');
        for (let day = 1; day <= canYouHearUs.lengthDays; day++) {
          const item = document.createElement('li');
          item.textContent = `Day ${day}: ${contactDays(region).includes(day) ? 'Earth in view' : 'blocked'}`;
          timeline.append(item);
        }
        content.append(timeline);
        challengeParagraph('An example, not a forecast.');
        if (region === 'malapart-massif') { challengeParagraph(factText('moonPlaces.malpertEarthView', getPlayerProfile().ageRange)); challengeParagraph('Five of six days is a training rule.'); }
        else if (region === 'nobile-rim-2') { challengeParagraph(factText('moonPlaces.nobileRim2EarthView', getPlayerProfile().ageRange)); challengeParagraph('One study, at one spot.'); }
        else challengeParagraph('An example, not real data for this region.');
        if (state.message) challengeParagraph(state.message);
        if (state.ended) {
          const failed = isMissionFailure(state.ending === 'complete', state.sent);
          if (failed) missionFailedBanner();
          else sounds.play('success');
          challengeParagraph(state.ending === 'complete' && state.sent === 0
            ? 'The crew returned safely, but no science data reached Earth.'
            : state.ending === 'complete' ? 'Challenge complete!' : 'Mission ended early: the crew flew home safely.');
          challengeParagraph(`Data sent to Earth: ${state.sent}. ${state.sent === 0 ? 'Your science stayed on the Moon.' : state.sent >= settings.scienceGoal ? 'Science goal reached!' : 'Some science did not reach Earth.'}`);
          if (state.unknownDose) challengeParagraph('Some particle-event doses were unknown, so the dose total is incomplete.');
          appendCommonDebrief();
          return;
        }
        if (contactWarning(state)) { challengeParagraph('Mission Control: space weather alert.'); challengeParagraph(factText('communication.radioDelay', getPlayerProfile().ageRange)); }
        const actions: { id: ContactAction; label: string; available: boolean }[] = [
          { id: 'lab', label: 'Lab science', available: true },
          { id: 'send', label: 'Send data', available: inView },
          { id: 'rock', label: 'Rock science', available: true },
          { id: 'power', label: 'Make power', available: true },
          { id: 'rest', label: 'Rest', available: true },
        ];
        for (const action of actions) {
          const deltas: Record<ContactAction, readonly string[]> = {
            lab: [`+${settings.contactDataPerLab} data points`, `−${settings.contactLabCost} kWh`],
            send: [`+${state.waiting} data points sent`, `−${settings.sendDataCost} kWh`],
            rock: [`+${settings.rockScienceDataGain} data point`, `+${state.waiting + settings.rockScienceDataGain} data points sent`, `−${settings.rockScienceCost} kWh`],
            power: [`+${settings.makePowerGain} kWh`],
            rest: [],
          };
          const item = actionCard(action.label, deltas[action.id], () => {
            const before = state;
            state = advanceContact(state, action.id);
            const expense = action.id === 'lab'
              ? settings.contactLabCost
              : action.id === 'send'
                ? settings.sendDataCost
                : action.id === 'rock'
                  ? settings.rockScienceCost
                  : 0;
            record(action.id, 0, expense, action.label, `Energy ${before.energy} -> ${state.energy} kWh; data sent ${before.sent} -> ${state.sent}.`, state.sent - before.sent, state.energy, settings.contactStartingEnergy);
            const actionVideo = action.id === 'lab' ? scienceLabVideo
              : action.id === 'send' ? sendDataVideo
                : action.id === 'rock' ? rockScienceVideo
                  : action.id === 'power' ? makePowerVideo
                    : action.id === 'rest' ? restVideo
                      : undefined;
            void playActionAnimations(actionVideo ? [{ src: actionVideo, label: action.label }] : []).then(render);
          }, content, action.id === 'send' || action.id === 'rock' ? 'send' : 'choice');
          item.disabled = !action.available;
        }
        content.append(factElement('communication.poleHillsBlock'), factElement('communication.relaySatellites'), factElement('communication.radioDelay'));
        if (region === 'malapart-massif') content.append(factElement('moonPlaces.malpertEarthView'));
        if (region === 'nobile-rim-2') content.append(factElement('moonPlaces.nobileRim2EarthView'));
      };
      render();
    };
    const showFreshFood = () => {
      const resumed = beginAttempt('Fresh food');
      let state = resumed ? resumed as ReturnType<typeof startFreshFood> : startFreshFood();
      const render = () => {
        heading(freshFood.title);
        panel.append(challengeAnimation('Fresh food'));
        progressStrip('Fresh food'); appendTrainingLog();
        const sidebar = document.createElement('div');
        const readings = {
          food: { value: state.food, capacity: settings.foodStartingSupply + settings.foodDeliveryAmount },
          energy: { value: state.energy, capacity: settings.foodStartingEnergy },
          water: { value: state.water, capacity: settings.foodStartingWater },
        };
        const ended = state.ending !== null;
        const completed = ended && !isMissionFailure(state.ending === 'complete', state.science);
        renderSidebar(sidebar, freshFood.gauges, readings, state.science, getPlayerProfile().ageRange, settings.crewCount, completed);
        const layout = document.createElement('div');
        layout.className = 'survival-challenge-layout';
        const content = document.createElement('main');
        content.className = 'survival-challenge-main';
        layout.append(sidebar, content);
        panel.append(layout);
        const challengeParagraph = (text: string) => {
          const element = document.createElement('p');
          element.textContent = text;
          content.append(element);
        };
        content.append(renderCrewDayStatus(
          ended ? completed ? 'Challenge complete' : `Day ${state.day} of ${freshFood.lengthDays}` : `Day ${state.day} of ${freshFood.lengthDays}`,
          readings,
          completed,
        ));
        if (state.message) challengeParagraph(getPlayerProfile().ageRange === '10-12' ? state.message : 'Your choices changed the food, water and energy supplies. Check the bars.');
        if (state.ending) {
          const failed = isMissionFailure(state.ending === 'complete', state.science);
          if (failed) missionFailedBanner();
          else sounds.play('success');
          challengeParagraph(state.ending === 'complete' && state.science === 0
            ? 'The crew finished the challenge but earned no science points.'
            : state.ending === 'complete' ? 'Challenge complete!' : state.ending === 'food' ? 'Mission ended early: the crew flew home safely before the food ran out.' : `Mission ended early: the crew flew home safely because ${state.ending} ran low.`);
          challengeParagraph(`Debrief: the plants grew ${Number((state.freshGrown * 1000).toFixed(1))} g, while the crew used ${state.crewAte} kg of packed food, because the small plant box produces only a little food for the energy it uses.`);
          if (getPlayerProfile().ageRange === '10-12') content.append(factElement('food.cropAreaFullDiet'));
          appendCommonDebrief();
          return;
        }
        challengeParagraph(`Cargo was expected on day ${settings.foodExpectedDeliveryDay} and will be one day late.`);
        challengeParagraph(`Grow lamps: ${settings.plantArea} m² × ${chapter5Facts['food.plantPower'].value} kW/m² × ${settings.lampHours} hours = ${freshFood.lampEnergy} kWh. The low estimate is ${chapter5Facts['food.gramsPerKwh'].range[0]} g per kWh.`);
        const choices: { id: FoodAction; title: string }[] = [{ id: 'lamps', title: 'Run the grow lamps' }, { id: 'rest', title: 'Rest' }];
        const freshYield = Number((freshFood.lampEnergy * chapter5Facts['food.gramsPerKwh'].range![0]).toFixed(settings.displayDecimals));
        const netPlantWater = Number((freshFood.plantWater * (1 - settings.plantWaterRecovery)).toFixed(settings.displayDecimals));
        for (const choice of choices) {
          const deltas = choice.id === 'lamps'
            ? [`+${freshYield} g fresh food`, `−${Number(freshFood.lampEnergy.toFixed(settings.displayDecimals))} kWh`, `−${netPlantWater} L water`, `+${state.lampDays + 1 >= settings.experimentLampDays ? settings.experimentScience : 0} science`]
            : [`+0 g fresh food`, `−${freshFood.dailyFood} kg packed food`, `−${netPlantWater} L water`];
          actionCard(choice.title, deltas, () => {
            const before = state;
            state = advanceFreshFood(state, choice.id);
            record(choice.id, 0, choice.id === 'lamps' ? freshFood.lampEnergy : 0, choice.title, `Energy ${before.energy} → ${state.energy} kWh; food ${before.food} → ${state.food} kg.`, state.science - before.science, state.energy, settings.foodStartingEnergy);
            const video = choice.id === 'lamps' ? growLampsVideo : restVideo;
            void playActionAnimations([{ src: video, label: choice.id === 'lamps' ? 'Astronaut switches on grow lamps and plants grow' : 'Astronauts resting' }]).then(render);
          }, content);
        }
        content.append(factElement('food.allFoodFromEarth'), factElement('food.veggie'), factElement('food.leaf'), factElement('food.packedFoodPerDay'), factElement('food.plantPower'), factElement('food.gramsPerKwh'), factElement('food.plantWater'));
      };
      render();
    };
    const showIceToAir = () => {
      const region = pendingBranch?.attempt.region ?? this.state.chosenRegion ?? 'haworth';
      const resumed = beginAttempt('Ice to air');
      let state = resumed ? resumed as ReturnType<typeof startIceToAir> : startIceToAir(region, settings.stormChallengeSeed);
      const render = () => {
        heading(iceToAir.title);
        panel.append(challengeAnimation('Ice to air'));
        progressStrip('Ice to air'); appendTrainingLog();
        const timeline = document.createElement('ol');
        timeline.className = 'survival-light-timeline';
        timeline.setAttribute('aria-label', 'Example light pattern');
        for (let day = 1; day <= iceToAir.lengthDays; day++) {
          const item = document.createElement('li'); item.textContent = `Day ${day}: ${isDark(day) ? 'dark' : 'sunny'}`; timeline.append(item);
        }
        const sidebar = document.createElement('div');
        const readings = {
          air: { value: state.air, capacity: settings.iceStartingAir },
          energy: { value: state.energy, capacity: settings.iceStartingEnergy },
          dose: { value: state.dose, capacity: chapter5Facts['radiation.careerLimit'].value },
          ice: { value: state.ice, capacity: iceToAir.icePerBatch },
        };
        const ended = state.ending !== null;
        const completed = ended && !isMissionFailure(state.ending === 'complete', state.science);
        renderSidebar(sidebar, iceToAir.gauges, readings, state.science, getPlayerProfile().ageRange, settings.crewCount, completed);
        const layout = document.createElement('div');
        layout.className = 'survival-challenge-layout';
        const content = document.createElement('main');
        content.className = 'survival-challenge-main';
        layout.append(sidebar, content);
        panel.append(layout);
        const challengeParagraph = (text: string) => {
          const element = document.createElement('p');
          element.textContent = text;
          content.append(element);
        };
        content.append(renderCrewDayStatus(
          ended ? completed ? 'Challenge complete' : `Day ${state.day} of ${iceToAir.lengthDays}` : `Day ${state.day} of ${iceToAir.lengthDays}`,
          readings,
          completed,
        ));
        content.append(timeline);
        challengeParagraph('An example, not a forecast.');
        if (state.message) challengeParagraph(state.message);
        if (state.ending) {
          const failed = isMissionFailure(state.ending === 'complete', state.science);
          if (failed) missionFailedBanner();
          else sounds.play('success');
          challengeParagraph(state.ending === 'complete' && state.science === 0
            ? 'The crew finished the challenge but earned no science points.'
            : state.ending === 'complete' ? 'Challenge complete!' : 'Mission ended early: the crew flew home safely.');
          if (state.unknownDose) challengeParagraph('Some event doses were unknown, so the dose total is incomplete.');
          appendCommonDebrief();
          return;
        }
        challengeParagraph(`Ice: ${state.ice} kg.`);
        if (state.alerts.some(alert => alert.warningDay === state.day || alert.arrivalDay === state.day)) challengeParagraph('Space weather alert: a moonwalk can add radiation dose.');
        if (region === 'haworth') {
          challengeParagraph('One study found Haworth had the most ice-friendly ground; this training rule gives 1.5 times as much ice per dig.');
          content.append(factElement('moonPlaces.iceFriendlyGround'));
        }
        challengeParagraph(`Melt and split: this training model uses ${iceToAir.icePerBatch} kg of ice for a ${settings.oxygenPerSplit} kg oxygen batch. It is a simplified game rule; splitting and melting uses ${iceToAir.energyPerBatch} kWh.`);
        const actions: { id: IceAction; title: string }[] = [
          { id: 'dig', title: 'Dig ice' }, { id: 'split', title: 'Melt and split' },
          { id: 'lab', title: 'Lab science' }, { id: 'rest', title: 'Rest' },
        ];
        const iceChanges: Record<IceAction, readonly string[]> = {
          dig: [`+${Number((settings.icePerDig * (region === 'haworth' ? settings.haworthIceMultiplier : 1)).toFixed(settings.displayDecimals))} kg ice`, `−${settings.moonwalkCost} kWh`, '−1.6 kg oxygen', '−dose protection'],
          split: [`+${settings.oxygenPerSplit} kg oxygen`, `−${iceToAir.icePerBatch} kg ice`, `−${iceToAir.energyPerBatch} kWh`, '−1.6 kg oxygen'],
          lab: [`+${settings.labScienceGain} science`, `−${settings.labScienceCost} kWh`, '−1.6 kg oxygen'],
          rest: ['−1.6 kg oxygen'],
        };
        for (const action of actions) {
          if (action.id === 'split' && state.ice < iceToAir.icePerBatch) continue;
          actionCard(action.title, iceChanges[action.id], () => {
            const before = state;
            state = advanceIceToAir(state, action.id);
            const expense = action.id === 'dig' ? settings.moonwalkCost : action.id === 'split' ? iceToAir.energyPerBatch : action.id === 'lab' ? settings.labScienceCost : 0;
            record(action.id, 0, expense, action.title, `Energy ${before.energy} → ${state.energy} kWh; air ${before.air} → ${state.air} kg.`, state.science - before.science, state.energy, settings.iceStartingEnergy);
            const clip = action.id === 'dig' ? { src: digIceVideo, label: 'Astronaut drills into lunar ground to collect ice' }
              : action.id === 'split' ? { src: meltSplitIceVideo, label: 'Processing ice into water and oxygen' }
                : action.id === 'lab' ? { src: scienceLabVideo, label: 'Science lab' }
                  : action.id === 'rest' ? { src: restVideo, label: 'Astronauts resting' }
                    : undefined;
            void playActionAnimations(clip ? [clip] : []).then(render);
          }, content);
        }
        content.append(factElement('moonPlaces.iceUses'), factElement('lifeSupport.splitWater'), factElement('lifeSupport.oxygenEnergyMinimum'), factElement('lifeSupport.oxygenEnergyModel'));
      };
      render();
    };
    const launch = (name: TrainingChallenge, replace = false, resume = false) => {
      activeChallenge = name;
      if (!resume) {
        sounds.play(name);
        activeScreen = name === 'Storm alert' ? 'storm' : 'challenge';
        activeStage = name === 'Storm alert' ? 'planning' : 'challenge';
      }
      saveCheckpoint();
      if (name === 'Into the dark') navigation.visit(showIntoTheDark, replace);
      else if (name === 'Storm alert') navigation.visit(showStormPlanning, replace);
      else if (name === 'Can you hear us?') navigation.visit(showContact, replace);
      else if (name === 'Fresh food') navigation.visit(showFreshFood, replace);
      else navigation.visit(showIceToAir, replace);
    };
    const showChallenges = () => {
      activeScreen = 'challenges';
      activeChallenge = null;
      saveCheckpoint();
      heading('Choose a training challenge');
      const region = regions.find((entry) => entry.id === this.state.chosenRegion);
      paragraph(`Chosen region: ${region?.name}`);
      paragraph(replayMode ? 'Choose a challenge to replay.' : 'Complete your training in order.');
      const next = nextChallenge(progress);
      for (const name of trainingOrder) {
        if (replayMode || name === next) button(`Begin ${name}`, () => launch(name));
        else paragraph(`${name} · ${progress.completed.includes(name) ? 'Complete' : 'Coming next'}`);
      }

    };
    const showLanding = (regionId: RegionId) => {
      const region = regions.find((entry) => entry.id === regionId);
      if (!region) throw new Error(`Unknown Survival region: ${regionId}`);
      const image = regionImages[regionId];
      activeScreen = 'landing';
      activeChallenge = null;
      saveCheckpoint();
      heading(`Landing at ${region.name}`);
      paragraph(`Your training lander is descending toward ${region.name}.`);
      const scene = document.createElement('figure');
      scene.className = 'survival-landing-scene';
      scene.setAttribute('aria-label', `Illustrated landing at ${region.name}`);
      const terrain = document.createElement('img');
      terrain.src = image.url;
      terrain.alt = image.alt;
      const lander = document.createElement('div');
      lander.className = 'survival-landing-lander';
      lander.setAttribute('role', 'img');
      lander.setAttribute('aria-label', `Illustration of a spacecraft descending toward ${region.name}`);
      for (const part of ['left-leg', 'right-leg', 'body', 'window', 'flame']) {
        const element = document.createElement('span');
        element.className = `survival-lander-${part}`;
        lander.append(element);
      }
      const credit = document.createElement('figcaption');
      credit.append(document.createTextNode(`${image.caption} - `));
      const sourceLink = document.createElement('a');
      sourceLink.href = image.source;
      sourceLink.target = '_blank';
      sourceLink.rel = 'noopener noreferrer';
      sourceLink.textContent = 'NASA/GSFC/Arizona State University';
      credit.append(sourceLink, document.createTextNode('. Spacecraft descent is an illustration.'));
      scene.append(terrain, lander, credit);
      panel.append(scene);
      let landingAudioFinished = false;
      let landingAnimationFinished = false;
      let continueButton: HTMLButtonElement;
      const finishLandingWhenReady = () => {
        if (landingAudioFinished) {
          continueButton.disabled = false;
          continueButton.textContent = 'Skip landing animation';
        }
        if (!landingAudioFinished || !landingAnimationFinished) return;
        navigation.replace(showChallenges);
      };
      continueButton = button('Wait for landing audio', () => {
        if (!landingAudioFinished) return;
        cancelLandingTimer();
        navigation.replace(showChallenges);
      });
      continueButton.disabled = true;
      const landingDuration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 400 : SURVIVAL_LANDING_AUDIO_DURATION_MS;
      landingTimer = this.time.delayedCall(landingDuration, () => {
        landingTimer = null;
        landingAnimationFinished = true;
        finishLandingWhenReady();
      });
      sounds.play('landing', () => {
        landingAudioFinished = true;
        finishLandingWhenReady();
      });
    };
    const showRegions = () => {
      activeScreen = 'regions';
      activeChallenge = null;
      saveCheckpoint();
      heading('Choose a south pole region');
      panel.append(factElement('moonPlaces.nineRegions'));
      paragraph('Check before using: no final landing site has been chosen.');
      const cards = document.createElement('div');
      cards.className = 'survival-region-grid';
      for (const region of regions) {
        const card = document.createElement('article');
        card.className = 'survival-region-card';
        card.setAttribute('aria-label', region.name);
        const name = document.createElement('h2');
        name.textContent = region.name;
        const picture = document.createElement('figure');
        picture.className = `survival-region-picture survival-region-picture-${region.id}`;
        const image = document.createElement('img');
        const regionImage = regionImages[region.id];
        image.src = regionImage.url;
        image.alt = regionImage.alt;
        image.loading = 'lazy';
        const credit = document.createElement('figcaption');
        const sourceLink = document.createElement('a');
        sourceLink.href = regionImage.source;
        sourceLink.target = '_blank';
        sourceLink.rel = 'noopener noreferrer';
        sourceLink.textContent = 'NASA/GSFC/Arizona State University';
        credit.append(document.createTextNode(`${regionImage.caption} - `), sourceLink);
        picture.append(image, credit);
        const summary = document.createElement('p');
        summary.className = 'survival-region-summary';
        summary.textContent = region.summary;
        const detailsButton = document.createElement('button');
        detailsButton.type = 'button';
        detailsButton.className = 'survival-region-details-toggle';
        detailsButton.textContent = 'More details';
        detailsButton.setAttribute('aria-expanded', 'false');
        const details = document.createElement('div');
        details.id = `survival-region-details-${region.id}`;
        details.className = 'survival-region-details';
        details.hidden = true;
        detailsButton.setAttribute('aria-controls', details.id);
        detailsButton.addEventListener('click', () => {
          details.hidden = !details.hidden;
          detailsButton.setAttribute('aria-expanded', String(!details.hidden));
          detailsButton.textContent = details.hidden ? 'More details' : 'Show less';
        });
        card.append(name, picture, summary, detailsButton, details);
        for (const id of region.factIds) details.append(factElement(id));
        if ('note' in region) {
          const note = document.createElement('p');
          note.className = 'survival-region-note';
          note.textContent = region.note;
          details.append(note);
        }
        const effectsTitle = document.createElement('h3');
        effectsTitle.textContent = 'What this changes in your training';
        const effect = document.createElement('p');
        effect.textContent = region.effect.description;
        const assumption = document.createElement('small');
        assumption.textContent = 'Training rule inspired by the facts.';
        details.append(effectsTitle, effect, assumption);
        const select = document.createElement('button');
        select.type = 'button';
        select.textContent = `Choose ${region.name}`;
        select.setAttribute('aria-pressed', String(this.state.chosenRegion === region.id));
        select.addEventListener('click', () => {
          this.state = chooseRegion(this.state, region.id);
          navigation.visit(() => showLanding(region.id));
        });
        card.append(select);
        cards.append(card);
      }
      panel.append(cards);
      const lightNote = document.createElement('small');
      lightNote.className = 'survival-light-note';
      lightNote.textContent = 'Every region uses the same light pattern in this training. NASA has not published sunlight or dark-spell numbers for each region.';
      panel.append(lightNote);
    };
    const showEquator = () => {
      heading('Why look beyond the equator?');
      panel.classList.add('survival-equator-briefing');
      const backdrop = document.createElement('figure');
      backdrop.className = 'survival-equator-backdrop';
      const image = document.createElement('img');
      image.src = equatorImageUrl;
      image.alt = 'Apollo 11 astronaut Buzz Aldrin standing on the Moon near the lunar equator';
      const credit = document.createElement('figcaption');
      credit.textContent = 'Apollo 11 near the Moon\'s equator - NASA / Neil Armstrong - NASA Image Library';
      backdrop.append(image, credit);
      panel.append(backdrop);
      const facts = document.createElement('ul');
      for (const fact of equatorBriefing(getPlayerProfile().ageRange)) {
        const item = document.createElement('li');
        item.dataset.factId = fact.id;
        const text = document.createElement('p');
        text.textContent = fact.text;
        const sources = document.createElement('small');
        sources.textContent = `${fact.label} · `;
        appendSourceLinks(sources, fact.sources);
        item.append(text, sources);
        facts.append(item);
      }
      panel.append(facts);
      paragraph("NASA is looking at the south pole instead. Let's go there!");
    };
    const showSites = (highlightSouthPole = false) => {
      activeScreen = 'sites';
      activeChallenge = null;
      saveCheckpoint();
      heading('Where will you train?');
      paragraph('Choose a place to explore for your Moon base.');
      button('Near the equator', () => navigation.visit(showEquator, false, () => showSites(true)));
      const south = button('Near the south pole', () => navigation.visit(showRegions));
      if (highlightSouthPole) {
        south.dataset.recommended = 'true';
        paragraph('Try the south pole next.');
        south.focus();
      }
    };
    navigation.reset();
    if (!restored) navigation.visit(showSites);
    else if (restored.screen === 'regions') navigation.visit(showRegions);
    else if (restored.screen === 'landing') {
      const region = restored.chosenRegion;
      if (!region) throw new Error('A saved Survival landing is missing its chosen region.');
      navigation.visit(() => showLanding(region));
    }
    else if (restored.screen === 'challenges') navigation.visit(showChallenges);
    else if (restored.screen === 'debrief') navigation.visit(showFinalDebrief);
    else if ((restored.screen === 'challenge' || restored.screen === 'storm') && restored.activeChallenge) {
      launch(restored.activeChallenge, true, true);
    } else navigation.visit(showSites);
  }
}
