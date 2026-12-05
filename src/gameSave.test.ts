import { describe, expect, it } from 'vitest';
import {
  emptyGameSaveSlots,
  gameSaveStorageKey,
  isGameSaveSlots,
  legacySurvivalStorageKey,
  loadGameSaveSlots,
  saveGameSaveSlots,
  saveMissionCheckpoint,
  startNewGame,
  updateLastChapter,
  updatePlayerDetails,
  type SaveStorage,
} from './gameSave';

class MemoryStorage implements SaveStorage {
  private readonly values = new Map<string, string>();

  getItem(key: string): string | null {
    return this.values.get(key) ?? null;
  }

  setItem(key: string, value: string): void {
    this.values.set(key, value);
  }

  removeItem(key: string): void {
    this.values.delete(key);
  }
}

describe('two-player game saves', () => {
  it('starts with two independent empty slots and validates stored data', () => {
    const storage = new MemoryStorage();
    expect(loadGameSaveSlots(storage)).toEqual(emptyGameSaveSlots());

    const started = startNewGame(emptyGameSaveSlots(), 'player-1', 'Ari', '7-9', 10);
    expect(started.slots['player-1']).toMatchObject({ playerName: 'Ari', ageRange: '7-9', updatedAt: 10 });
    expect(started.slots['player-2']).toBeNull();
    expect(isGameSaveSlots(started)).toBe(true);
  });

  it('saves and restores independent mission checkpoints for each player', () => {
    const slots = startNewGame(emptyGameSaveSlots(), 'player-1', 'Ari', '7-9', 10);
    const withSecondPlayer = startNewGame(slots, 'player-2', 'Kai', '10-12', 20);
    const firstMission = updateLastChapter(withSecondPlayer, 'player-1', 'flyby', 30);
    const saved = saveMissionCheckpoint(firstMission, 'player-1', 'flyby', {
      phase: 'cruise',
      fuel: 42,
    }, 40);
    const storage = new MemoryStorage();
    saveGameSaveSlots(saved, storage);

    const restored = loadGameSaveSlots(storage);
    expect(restored.slots['player-1']?.checkpoints.flyby).toEqual({
      savedAt: 40,
      data: { phase: 'cruise', fuel: 42 },
    });
    expect(restored.slots['player-2']).toEqual(withSecondPlayer.slots['player-2']);
  });

  it('starts over in only the selected slot', () => {
    const first = startNewGame(emptyGameSaveSlots(), 'player-1', 'Ari', '7-9', 10);
    const second = startNewGame(first, 'player-2', 'Kai', '10-12', 20);
    const saved = saveMissionCheckpoint(second, 'player-1', 'robots', { phase: 'driving' }, 30);
    const restarted = startNewGame(saved, 'player-1', 'Ari', '7-9', 40);

    expect(restarted.slots['player-1']).toEqual({
      playerName: 'Ari',
      ageRange: '7-9',
      lastChapterId: null,
      updatedAt: 40,
      checkpoints: {},
    });
    expect(restarted.slots['player-2']).toEqual(second.slots['player-2']);
  });

  it('migrates existing Survival completion into player one and removes the legacy key', () => {
    const storage = new MemoryStorage();
    storage.setItem(legacySurvivalStorageKey, 'complete');

    const migrated = loadGameSaveSlots(storage, 123);

    expect(migrated.slots['player-1']).toMatchObject({
      playerName: 'Player 1',
      ageRange: null,
      lastChapterId: 'survival',
      checkpoints: {
        survival: {
          savedAt: 123,
          data: { completedChallenges: ['Into the dark', 'Storm alert', 'Can you hear us?', 'Fresh food', 'Ice to air'] },
        },
      },
    });
    expect(migrated.slots['player-2']).toBeNull();
    expect(storage.getItem(legacySurvivalStorageKey)).toBeNull();
    expect(storage.getItem(gameSaveStorageKey)).not.toBeNull();
  });

  it('preserves a migrated Survival checkpoint when the player completes setup', () => {
    const storage = new MemoryStorage();
    storage.setItem(legacySurvivalStorageKey, 'complete');
    const migrated = loadGameSaveSlots(storage, 123);
    const updated = updatePlayerDetails(migrated, 'player-1', 'Mae', '10-12', 456);
    saveGameSaveSlots(updated, storage);

    const restored = loadGameSaveSlots(storage);
    expect(restored.slots['player-1']).toMatchObject({
      playerName: 'Mae',
      ageRange: '10-12',
      lastChapterId: 'survival',
      checkpoints: { survival: { data: { completedChallenges: ['Into the dark', 'Storm alert', 'Can you hear us?', 'Fresh food', 'Ice to air'] } } },
    });
  });

  it('rejects malformed or unknown-version saves instead of silently resetting them', () => {
    const storage = new MemoryStorage();
    storage.setItem(gameSaveStorageKey, JSON.stringify({ version: 99, slots: {} }));
    expect(() => loadGameSaveSlots(storage)).toThrow('The saved games are not valid.');

    expect(() => startNewGame(emptyGameSaveSlots(), 'player-1', '  ', '7-9')).toThrow('Enter a name');
  });
});
