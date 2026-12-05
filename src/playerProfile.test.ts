import { describe, expect, it } from 'vitest';
import { getPlayerProfile, setAgeRange, setPlayerProfile } from './playerProfile';

describe('shared player profile', () => {
  it('makes the selected age available to every chapter without replacing existing snapshots', () => {
    const before = getPlayerProfile();
    setPlayerProfile('Ari', '7-9');
    setAgeRange('7-9');
    expect(getPlayerProfile().ageRange).toBe('7-9');
    setAgeRange('10-12');
    expect(getPlayerProfile().ageRange).toBe('10-12');
    expect(getPlayerProfile().playerName).toBe('Ari');
    expect(before).not.toBe(getPlayerProfile());
  });

  it('sets the player name and age together when loading a saved player', () => {
    setPlayerProfile('Kai', '10-12');
    expect(getPlayerProfile()).toEqual({ playerName: 'Kai', ageRange: '10-12' });
  });
});
