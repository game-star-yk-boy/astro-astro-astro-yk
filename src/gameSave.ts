import { chapters, type ChapterInfo } from './game/chapters/catalog';
import type { AgeRange } from './playerProfile';

export const gameSaveStorageKey = 'junior-astronaut-game-slots-v1';
export const legacySurvivalStorageKey = 'junior-astronaut-chapter5-progress-v1';
export const saveSlotIds = ['player-1', 'player-2'] as const;
export type SaveSlotId = typeof saveSlotIds[number];
export type GameChapterId = ChapterInfo['id'];

export type MissionCheckpoint = Readonly<{
  savedAt: number;
  data: unknown;
}>;

export type PlayerGameSave = Readonly<{
  playerName: string;
  ageRange: AgeRange | null;
  lastChapterId: GameChapterId | null;
  updatedAt: number;
  checkpoints: Partial<Record<GameChapterId, MissionCheckpoint>>;
}>;

export type GameSaveSlots = Readonly<{
  version: 1;
  slots: Readonly<Record<SaveSlotId, PlayerGameSave | null>>;
}>;

export type SaveStorage = Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>;

const knownChapterIds = new Set(chapters.map(({ id }) => id));
const challengeNames = ['Into the dark', 'Storm alert', 'Can you hear us?', 'Fresh food', 'Ice to air'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isChapterId(value: unknown): value is GameChapterId {
  return typeof value === 'string' && knownChapterIds.has(value as GameChapterId);
}

function isSaveSlotId(value: string): value is SaveSlotId {
  return saveSlotIds.some((id) => id === value);
}

function isCheckpoint(value: unknown): value is MissionCheckpoint {
  return isRecord(value)
    && typeof value.savedAt === 'number'
    && Number.isFinite(value.savedAt)
    && Object.prototype.hasOwnProperty.call(value, 'data');
}

function isPlayerGameSave(value: unknown): value is PlayerGameSave {
  if (!isRecord(value)
    || typeof value.playerName !== 'string'
    || !value.playerName.trim()
    || value.playerName.length > 40
    || (value.ageRange !== null && value.ageRange !== '7-9' && value.ageRange !== '10-12')
    || (value.lastChapterId !== null && !isChapterId(value.lastChapterId))
    || typeof value.updatedAt !== 'number'
    || !Number.isFinite(value.updatedAt)
    || !isRecord(value.checkpoints)) return false;
  return Object.entries(value.checkpoints).every(([chapterId, checkpoint]) =>
    isChapterId(chapterId) && isCheckpoint(checkpoint));
}

export function isGameSaveSlots(value: unknown): value is GameSaveSlots {
  if (!isRecord(value) || value.version !== 1 || !isRecord(value.slots)) return false;
  if (!saveSlotIds.every((id) => Object.prototype.hasOwnProperty.call(value.slots, id))) return false;
  return Object.entries(value.slots).every(([id, slot]) =>
    isSaveSlotId(id) && (slot === null || isPlayerGameSave(slot)));
}

export function emptyGameSaveSlots(): GameSaveSlots {
  return { version: 1, slots: { 'player-1': null, 'player-2': null } };
}

function legacySurvivalCheckpoint(raw: string): unknown {
  if (raw === 'complete') return { completedChallenges: challengeNames };
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    throw new Error('The saved Survival progress could not be read.');
  }
  const completed = Array.isArray(parsed)
    ? parsed
    : isRecord(parsed) ? parsed.completed : undefined;
  if (!Array.isArray(completed)
    || completed.length > challengeNames.length
    || !completed.every((name, index) => name === challengeNames[index])) {
    throw new Error('The saved Survival progress is not valid.');
  }
  return { completedChallenges: completed };
}

export function loadGameSaveSlots(storage: SaveStorage = window.localStorage, now = Date.now()): GameSaveSlots {
  let raw: string | null;
  try {
    raw = storage.getItem(gameSaveStorageKey);
  } catch {
    throw new Error('Saved games are unavailable in this browser.');
  }
  if (raw !== null) {
    let parsed: unknown;
    try {
      parsed = JSON.parse(raw);
    } catch {
      throw new Error('The saved games could not be read.');
    }
    if (!isGameSaveSlots(parsed)) throw new Error('The saved games are not valid.');
    return parsed;
  }

  let legacy: string | null;
  try {
    legacy = storage.getItem(legacySurvivalStorageKey);
  } catch {
    throw new Error('Saved games are unavailable in this browser.');
  }
  if (legacy === null) return emptyGameSaveSlots();

  const migrated: GameSaveSlots = {
    version: 1,
    slots: {
      'player-1': {
        playerName: 'Player 1',
        ageRange: null,
        lastChapterId: 'survival',
        updatedAt: now,
        checkpoints: { survival: { savedAt: now, data: legacySurvivalCheckpoint(legacy) } },
      },
      'player-2': null,
    },
  };
  saveGameSaveSlots(migrated, storage);
  try {
    storage.removeItem(legacySurvivalStorageKey);
  } catch {
    throw new Error('The old Survival progress was copied, but could not be removed.');
  }
  return migrated;
}

export function saveGameSaveSlots(slots: GameSaveSlots, storage: SaveStorage = window.localStorage): void {
  if (!isGameSaveSlots(slots)) throw new Error('Refusing to save invalid game data.');
  try {
    storage.setItem(gameSaveStorageKey, JSON.stringify(slots));
  } catch {
    throw new Error('Your game could not be saved in this browser.');
  }
}

export function startNewGame(
  slots: GameSaveSlots,
  slotId: SaveSlotId,
  playerName: string,
  ageRange: AgeRange,
  now = Date.now(),
): GameSaveSlots {
  const normalizedName = playerName.trim();
  if (!normalizedName || normalizedName.length > 40) throw new Error('Enter a name between 1 and 40 characters.');
  const player: PlayerGameSave = {
    playerName: normalizedName,
    ageRange,
    lastChapterId: null,
    updatedAt: now,
    checkpoints: {},
  };
  return { ...slots, slots: { ...slots.slots, [slotId]: player } };
}

export function updatePlayerDetails(
  slots: GameSaveSlots,
  slotId: SaveSlotId,
  playerName: string,
  ageRange: AgeRange,
  now = Date.now(),
): GameSaveSlots {
  const player = slots.slots[slotId];
  if (!player) throw new Error('Choose a player slot before updating player details.');
  const normalizedName = playerName.trim();
  if (!normalizedName || normalizedName.length > 40) throw new Error('Enter a name between 1 and 40 characters.');
  const updated = { ...player, playerName: normalizedName, ageRange, updatedAt: now };
  return { ...slots, slots: { ...slots.slots, [slotId]: updated } };
}

export function updateLastChapter(
  slots: GameSaveSlots,
  slotId: SaveSlotId,
  chapterId: GameChapterId,
  now = Date.now(),
): GameSaveSlots {
  const player = slots.slots[slotId];
  if (!player) throw new Error('Choose a player slot before starting a mission.');
  const updated = { ...player, lastChapterId: chapterId, updatedAt: now };
  return { ...slots, slots: { ...slots.slots, [slotId]: updated } };
}

export function saveMissionCheckpoint(
  slots: GameSaveSlots,
  slotId: SaveSlotId,
  chapterId: GameChapterId,
  data: unknown,
  now = Date.now(),
): GameSaveSlots {
  const player = slots.slots[slotId];
  if (!player) throw new Error('Choose a player slot before saving a mission.');
  const updated: PlayerGameSave = {
    ...player,
    lastChapterId: chapterId,
    updatedAt: now,
    checkpoints: { ...player.checkpoints, [chapterId]: { savedAt: now, data } },
  };
  const result = { ...slots, slots: { ...slots.slots, [slotId]: updated } };
  if (!isGameSaveSlots(result)) throw new Error('The mission produced invalid save data.');
  return result;
}

let activeSlotId: SaveSlotId | null = null;
let lastSaveFailure: string | null = null;

export function setActiveSaveSlot(slotId: SaveSlotId | null): void {
  activeSlotId = slotId;
  lastSaveFailure = null;
}

export function getActiveSaveSlotId(): SaveSlotId | null {
  return activeSlotId;
}

export function reportGameSaveError(error: unknown): void {
  const message = error instanceof Error ? error.message : String(error);
  window.dispatchEvent(new CustomEvent('game-save-error', { detail: message }));
}

function persistActiveSlot(update: (slots: GameSaveSlots, slotId: SaveSlotId) => GameSaveSlots): void {
  if (!activeSlotId) throw new Error('Choose a player slot before saving.');
  const current = loadGameSaveSlots();
  saveGameSaveSlots(update(current, activeSlotId));
}

export function setActiveMission(chapterId: GameChapterId): void {
  persistActiveSlot((slots, slotId) => updateLastChapter(slots, slotId, chapterId));
}

export function saveActiveMissionCheckpoint(chapterId: GameChapterId, data: unknown): void {
  persistActiveSlot((slots, slotId) => saveMissionCheckpoint(slots, slotId, chapterId, data));
}

export function checkpointActiveMission(chapterId: GameChapterId, data: unknown): boolean {
  try {
    saveActiveMissionCheckpoint(chapterId, data);
    lastSaveFailure = null;
    return true;
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Your game could not be saved.';
    if (message !== lastSaveFailure) {
      lastSaveFailure = message;
      reportGameSaveError(message);
    }
    return false;
  }
}

export function loadActiveMissionCheckpoint(chapterId: GameChapterId): unknown | undefined {
  if (!activeSlotId) return undefined;
  const player = loadGameSaveSlots().slots[activeSlotId];
  return player?.checkpoints[chapterId]?.data;
}

export function clearGameSaveData(storage: SaveStorage = window.localStorage): void {
  try {
    storage.removeItem(gameSaveStorageKey);
    storage.removeItem(legacySurvivalStorageKey);
  } catch {
    throw new Error('Saved games could not be removed from this browser.');
  }
}
