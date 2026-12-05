import StartGame from './game/main';
import { chapters, type ChapterInfo } from './game/chapters/catalog';
import { missionDirectory } from './missionDirectory';
import { setPlayerProfile, type AgeRange } from './playerProfile';
import { SplashGate } from './splashGate';
import { mountDataSourcesScreen } from './dataSources/DataSourcesScreen';
import {
  clearGameSaveData,
  emptyGameSaveSlots,
  getActiveSaveSlotId,
  loadGameSaveSlots,
  saveGameSaveSlots,
  setActiveSaveSlot,
  startNewGame,
  updateLastChapter,
  updatePlayerDetails,
  type SaveSlotId,
} from './gameSave';

function chapterButton(chapter: ChapterInfo, accessibleName: string, open: (chapter: ChapterInfo) => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.className = 'chapter-card';
  button.type = 'button';
  button.disabled = true;
  button.dataset.chapter = chapter.id;
  button.setAttribute('aria-label', accessibleName);
  button.innerHTML = '<span class="chapter-stage"></span><strong></strong><span class="chapter-summary"></span><span class="chapter-focus"></span><span class="chapter-arrow" aria-hidden="true">↗</span>';
  button.querySelector('.chapter-stage')!.textContent = chapter.stage;
  button.querySelector('strong')!.textContent = chapter.title;
  button.querySelector('.chapter-summary')!.textContent = chapter.summary;
  button.querySelector('.chapter-focus')!.textContent = chapter.focus.join(' · ');
  button.addEventListener('click', () => open(chapter));
  return button;
}

function boot(): void {
  const root = document.querySelector<HTMLElement>('#app');
  if (!root) throw new Error('Missing app element');
  const app = root;
  app.dataset.screen = 'splash';
  app.innerHTML = `
    <div id="game-container" aria-hidden="true"></div>
    <div class="shell">
      <header class="topbar"><span class="brand-mark" aria-hidden="true">✦</span><span class="brand">JUNIOR ASTRONAUT<br><strong>MISSION TRAINER</strong></span><span class="topbar-label">MOON BASE PROGRAM / 2026</span></header>
      <p id="save-notice" class="save-notice" role="alert" hidden></p>
      <main id="splash-screen" class="onboarding-screen"><h1 class="visually-hidden">Junior Astronaut Mission Trainer</h1><button id="splash-skip" class="splash-skip" type="button">Skip</button></main>
      <main id="player-screen" class="onboarding-screen" hidden aria-labelledby="player-title"><section class="onboarding-card"><h1 id="player-title">Choose a player</h1><p>Each player has a separate name and saved game.</p><div id="save-slots" class="save-slots"></div><p id="slot-error" class="save-error" role="alert" hidden></p><button id="clear-saves-button" type="button" hidden>Clear unreadable saved games</button></section></main>
      <main id="player-form-screen" class="onboarding-screen" hidden><form id="player-form" class="onboarding-card"><h1 id="player-form-title">Start a new game</h1><p id="player-form-description"></p><label for="player-name">Player name</label><input id="player-name" name="playerName" type="text" maxlength="40" autocomplete="nickname" required><fieldset><legend>How old are you?</legend><label><input type="radio" name="ageRange" value="7-9" required> 7 to 9 years old</label><label><input type="radio" name="ageRange" value="10-12"> 10 to 12 years old</label></fieldset><p id="player-form-error" class="save-error" role="alert" hidden></p><button id="player-form-submit" type="submit">Start new game</button><button id="player-form-cancel" class="secondary-button" type="button">Back to players</button></form></main>
      <main id="home" hidden>
        <section class="missions" id="missions" aria-labelledby="missions-title"><div class="section-heading"><div><p class="eyebrow">BUILD A HOME ON THE MOON</p><h1 id="missions-title">Pick your next mission</h1><p id="active-player-label"></p></div><div><p>Start anywhere. Every mission is open.</p><button id="switch-player-button" type="button">Switch player</button></div></div><div class="chapter-grid" id="chapter-grid"></div><button id="data-sources-button" class="data-sources-button" type="button">Where our data comes from <span aria-hidden="true">→</span></button></section>
      </main>
      <main id="mission-info" hidden aria-labelledby="info-title"></main>
      <main id="data-sources-view" hidden aria-label="Where our data comes from"></main>
      <main id="chapter-view" hidden><div class="chapter-toolbar"><button id="back-button" type="button">← All missions</button><span id="chapter-label"></span></div></main>
    </div>`;

  const splashScreen = app.querySelector<HTMLElement>('#splash-screen')!;
  const playerScreen = app.querySelector<HTMLElement>('#player-screen')!;
  const playerFormScreen = app.querySelector<HTMLElement>('#player-form-screen')!;
  const home = app.querySelector<HTMLElement>('#home')!;
  const infoView = app.querySelector<HTMLElement>('#mission-info')!;
  const dataSourcesView = app.querySelector<HTMLElement>('#data-sources-view')!;
  const chapterView = app.querySelector<HTMLElement>('#chapter-view')!;
  const chapterLabel = app.querySelector<HTMLElement>('#chapter-label')!;
  const grid = app.querySelector<HTMLElement>('#chapter-grid')!;
  const slotList = app.querySelector<HTMLElement>('#save-slots')!;
  const slotError = app.querySelector<HTMLElement>('#slot-error')!;
  const saveNotice = app.querySelector<HTMLElement>('#save-notice')!;
  const formError = app.querySelector<HTMLElement>('#player-form-error')!;
  const playerNameInput = app.querySelector<HTMLInputElement>('#player-name')!;
  const ageInputs = Array.from(app.querySelectorAll<HTMLInputElement>('input[name="ageRange"]'));
  const formTitle = app.querySelector<HTMLElement>('#player-form-title')!;
  const formDescription = app.querySelector<HTMLElement>('#player-form-description')!;
  const formSubmit = app.querySelector<HTMLButtonElement>('#player-form-submit')!;
  const activePlayerLabel = app.querySelector<HTMLElement>('#active-player-label')!;
  let saveSlots = emptyGameSaveSlots();
  let pendingSlot: SaveSlotId | null = null;
  let formMode: 'new' | 'profile' = 'new';
  let ready = false;
  let splashDone = false;
  const splashGate = new SplashGate(() => showPlayerSlots(true));
  window.addEventListener('game-save-error', (event) => {
    const message = (event as CustomEvent<string>).detail;
    saveNotice.textContent = message;
    saveNotice.hidden = false;
  });
  const game = StartGame('game-container', () => {
    app.dataset.splashReady = 'true';
    splashGate.ready();
  });

  function startMenuAfterSplash(): void {
    if (!ready || !splashDone) return;
    game.scene.stop('splash');
    game.scene.start('menu');
  }

  function showPlayerSlots(fromSplash = false): void {
    if (fromSplash) {
      if (splashDone) return;
      splashDone = true;
      splashScreen.hidden = true;
    }
    home.hidden = true;
    playerFormScreen.hidden = true;
    playerScreen.hidden = false;
    app.dataset.screen = 'players';
    renderPlayerSlots();
    if (fromSplash) startMenuAfterSplash();
  }
  app.querySelector<HTMLButtonElement>('#splash-skip')!.addEventListener('click', () => splashGate.skip());

  function showSaveError(message: string): void {
    slotError.textContent = message;
    slotError.hidden = false;
    saveNotice.textContent = message;
    saveNotice.hidden = false;
  }

  function showHome(playerName: string): void {
    playerScreen.hidden = true;
    playerFormScreen.hidden = true;
    home.hidden = false;
    activePlayerLabel.textContent = `Playing as ${playerName}`;
    app.dataset.screen = 'home';
    renderDirectory();
  }

  function showPlayerForm(slotId: SaveSlotId, mode: 'new' | 'profile'): void {
    pendingSlot = slotId;
    formMode = mode;
    formError.hidden = true;
    playerScreen.hidden = true;
    playerFormScreen.hidden = false;
    const player = saveSlots.slots[slotId];
    formTitle.textContent = mode === 'new' ? 'Start a new game' : 'Finish player setup';
    formDescription.textContent = mode === 'new'
      ? 'Enter a player name and choose an age range for mission explanations.'
      : 'Choose an age range to continue the saved Survival progress.';
    formSubmit.textContent = mode === 'new' ? 'Start new game' : 'Continue saved game';
    playerNameInput.value = mode === 'profile' ? player?.playerName ?? '' : '';
    ageInputs.forEach((input) => { input.checked = mode === 'profile' && player?.ageRange === input.value; });
    app.dataset.screen = 'player-setup';
    playerNameInput.focus();
  }

  function renderPlayerSlots(): void {
    slotError.hidden = true;
    try {
      saveSlots = loadGameSaveSlots();
    } catch (error) {
      slotError.textContent = error instanceof Error ? error.message : 'Saved games could not be loaded.';
      slotError.hidden = false;
      app.querySelector<HTMLButtonElement>('#clear-saves-button')!.hidden = false;
      slotList.replaceChildren();
      return;
    }
    app.querySelector<HTMLButtonElement>('#clear-saves-button')!.hidden = true;
    slotList.replaceChildren(...(['player-1', 'player-2'] as const).map((slotId, index) => {
      const player = saveSlots.slots[slotId];
      const card = document.createElement('section');
      card.className = 'save-slot';
      card.setAttribute('aria-label', `Player ${index + 1} save slot`);
      const title = document.createElement('h2');
      title.textContent = player ? player.playerName : `Player ${index + 1}`;
      const status = document.createElement('p');
      status.textContent = player
        ? player.lastChapterId ? `Saved mission: ${chapters.find((chapter) => chapter.id === player.lastChapterId)?.title ?? player.lastChapterId}` : 'Game ready to start'
        : 'No saved game yet';
      const actions = document.createElement('div');
      actions.className = 'save-slot-actions';
      const resume = document.createElement('button');
      resume.type = 'button';
      resume.textContent = 'Resume';
      resume.disabled = !player;
      resume.addEventListener('click', () => openPlayerSlot(slotId));
      const start = document.createElement('button');
      start.type = 'button';
      start.textContent = player ? 'Start new game' : 'Create player';
      start.addEventListener('click', () => {
        if (player && !window.confirm(`Start a new game for ${player.playerName}? This clears only this player's saved progress.`)) return;
        showPlayerForm(slotId, 'new');
      });
      actions.append(resume, start);
      card.append(title, status, actions);
      return card;
    }));
    playerScreen.hidden = false;
    app.dataset.screen = 'players';
  }

  function openPlayerSlot(slotId: SaveSlotId): void {
    const player = saveSlots.slots[slotId];
    if (!player) return;
    setActiveSaveSlot(slotId);
    if (player.ageRange === null) {
      showPlayerForm(slotId, 'profile');
      playerNameInput.value = player.playerName;
      return;
    }
    setPlayerProfile(player.playerName, player.ageRange);
    if (player.lastChapterId) {
      const chapter = chapters.find((entry) => entry.id === player.lastChapterId);
      if (!chapter) {
        showSaveError('The saved mission is no longer available.');
        return;
      }
      open(chapter);
      return;
    }
    showHome(player.playerName);
  }

  app.querySelector<HTMLFormElement>('#player-form')!.addEventListener('submit', (event) => {
    event.preventDefault();
    if (!pendingSlot) return;
    const formData = new FormData(event.currentTarget as HTMLFormElement);
    const ageRange = formData.get('ageRange');
    const playerName = String(formData.get('playerName') ?? '').trim();
    if (ageRange !== '7-9' && ageRange !== '10-12') return;
    try {
      const current = loadGameSaveSlots();
      const updated = formMode === 'new'
        ? startNewGame(current, pendingSlot, playerName, ageRange as AgeRange)
        : updatePlayerDetails(current, pendingSlot, playerName, ageRange as AgeRange);
      saveGameSaveSlots(updated);
      saveSlots = updated;
      setActiveSaveSlot(pendingSlot);
      setPlayerProfile(playerName, ageRange as AgeRange);
      const slotId = pendingSlot;
      pendingSlot = null;
      if (formMode === 'profile') openPlayerSlot(slotId);
      else showHome(playerName);
    } catch (error) {
      formError.textContent = error instanceof Error ? error.message : 'The player could not be saved.';
      formError.hidden = false;
    }
  });
  app.querySelector<HTMLButtonElement>('#player-form-cancel')!.addEventListener('click', () => showPlayerSlots());
  app.querySelector<HTMLButtonElement>('#clear-saves-button')!.addEventListener('click', () => {
    if (!window.confirm('Delete unreadable saved games from this browser?')) return;
    try {
      clearGameSaveData();
      saveSlots = emptyGameSaveSlots();
      setActiveSaveSlot(null);
      renderPlayerSlots();
    } catch (error) {
      showSaveError(error instanceof Error ? error.message : 'Saved games could not be removed.');
    }
  });
  app.querySelector<HTMLButtonElement>('#switch-player-button')!.addEventListener('click', () => {
    setActiveSaveSlot(null);
    showPlayerSlots();
  });

  function renderDirectory(): void {
    grid.replaceChildren(...missionDirectory(chapters).map((entry) => {
      const button = chapterButton(entry.chapter, entry.accessibleName, showInfo);
      button.disabled = !ready;
      return button;
    }));
  }

  function leaveCurrentScene(): void {
    const current = app.dataset.activeScene;
    if (current) game.scene.stop(current);
    chapterView.querySelectorAll(':scope > :not(.chapter-toolbar)').forEach((panel) => panel.remove());
  }

  function open(chapter: ChapterInfo): void {
    infoView.hidden = true;
    dataSourcesView.hidden = true;
    playerScreen.hidden = true;
    playerFormScreen.hidden = true;
    leaveCurrentScene();
    const activeSlot = getActiveSaveSlotId();
    if (activeSlot) {
      try {
        saveSlots = updateLastChapter(loadGameSaveSlots(), activeSlot, chapter.id);
        saveGameSaveSlots(saveSlots);
      } catch (error) {
        showSaveError(error instanceof Error ? error.message : 'The mission could not be saved.');
      }
    }
    const lockMissionScroll = chapter.stage === 'Exploration' || chapter.stage === 'Establishing a presence';
    document.documentElement.classList.toggle('mission-no-scroll', lockMissionScroll);
    document.body.classList.toggle('mission-no-scroll', lockMissionScroll);
    game.scene.start(chapter.id);
    chapterLabel.textContent = chapter.title;
    home.hidden = true;
    chapterView.hidden = false;
    app.dataset.screen = 'chapter';
    window.scrollTo(0, 0);
  }

  function showInfo(chapter: ChapterInfo): void {
    leaveCurrentScene();
    document.documentElement.classList.remove('mission-no-scroll');
    document.body.classList.remove('mission-no-scroll');
    const story = chapter.story.map((item) => `<li>${escapeHtml(item)}</li>`).join('');
    const focus = chapter.focus.map((item) => `<span class="info-focus-chip">${escapeHtml(item)}</span>`).join('');
    infoView.innerHTML = `<div class="info-shell"><button class="info-back" type="button">← All missions</button><section class="info-card"><p class="eyebrow">MISSION BRIEFING</p><h1 id="info-title">${escapeHtml(chapter.title)}</h1><p class="info-lead">${escapeHtml(chapter.briefing)}</p><div class="info-grid"><section class="info-story"><h2>What you should know</h2><ul>${story}</ul></section><aside class="info-challenge"><span class="info-orbit" aria-hidden="true">◉</span><p class="info-kicker">YOUR CHALLENGE</p><p>${escapeHtml(chapter.challenge)}</p><div class="info-focus">${focus}</div></aside></div></section><div class="info-actions"><span>Ready to take command?</span><button class="info-continue" type="button">Continue to mission <span aria-hidden="true">→</span></button></div></div>`;
    infoView.querySelector('.info-back')!.addEventListener('click', returnToDirectory);
    infoView.querySelector('.info-continue')!.addEventListener('click', () => open(chapter));
    home.hidden = true;
    chapterView.hidden = true;
    infoView.hidden = false;
    app.dataset.screen = 'info';
    window.scrollTo(0, 0);
  }

  function returnToDirectory(): void {
    game.scene.start('menu');
    infoView.hidden = true;
    dataSourcesView.hidden = true;
    home.hidden = false;
    app.dataset.screen = 'home';
    renderDirectory();
  }

  function escapeHtml(value: string): string {
    return value.replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]!);
  }

  app.querySelector<HTMLButtonElement>('#data-sources-button')!.addEventListener('click', () => {
    leaveCurrentScene();
    document.documentElement.classList.remove('mission-no-scroll');
    document.body.classList.remove('mission-no-scroll');
    home.hidden = true;
    infoView.hidden = true;
    chapterView.hidden = true;
    dataSourcesView.hidden = false;
    app.dataset.screen = 'data-sources';
    mountDataSourcesScreen(dataSourcesView, returnToDirectory);
    window.scrollTo(0, 0);
  });

  renderDirectory();
  app.querySelector<HTMLButtonElement>('#back-button')!.addEventListener('click', () => {
    leaveCurrentScene();
    game.scene.start('menu');
    document.documentElement.classList.remove('mission-no-scroll');
    document.body.classList.remove('mission-no-scroll');
    chapterView.hidden = true;
    returnToDirectory();
  });

  game.events.once('ready', () => {
    for (const scene of game.scene.getScenes(false)) {
      scene.events.on('start', () => { app.dataset.activeScene = scene.scene.key; });
    }
    app.dataset.activeScene = 'splash';
    ready = true;
    grid.querySelectorAll<HTMLButtonElement>('button').forEach((button) => { button.disabled = false; });
    startMenuAfterSplash();
  });
}

document.addEventListener('DOMContentLoaded', boot);
