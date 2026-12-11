import landingCall from '../../../../assets/audio/eagle-has-landed.mp3?url';
import type { TrainingChallenge } from '../../../rules/chapter5/training';

export type SurvivalSoundCue = TrainingChallenge | 'landing' | 'send' | 'choice' | 'success' | 'safe-return';

export const survivalSoundAssets = {
  landing: landingCall,
} as const;

export const survivalTonePatterns = {
  'Into the dark': [196, 261.6],
  'Storm alert': [392, 493.9, 587.3],
  'Can you hear us?': [440, 523.3, 659.3],
  'Fresh food': [523.3, 659.3, 783.9],
  'Ice to air': [440, 659.3, 880],
  choice: [392],
  send: [659.3, 523.3, 440],
  success: [523.3, 659.3, 783.9],
  'safe-return': [440, 523.3, 659.3],
} as const satisfies Record<Exclude<SurvivalSoundCue, keyof typeof survivalSoundAssets>, readonly number[]>;

export const SURVIVAL_LANDING_AUDIO_DURATION_MS = 1960;

const TONE_NOTE_SPACING_SECONDS = 0.12;
const TONE_NOTE_DURATION_SECONDS = 0.16;
const SINGLE_TONE_DURATION_SECONDS = 0.07;

export function survivalToneDurationMs(frequencies: readonly number[]): number {
  const noteDuration = frequencies.length === 1 ? SINGLE_TONE_DURATION_SECONDS : TONE_NOTE_DURATION_SECONDS;
  return ((frequencies.length - 1) * TONE_NOTE_SPACING_SECONDS + noteDuration) * 1000;
}

function isAssetCue(cue: SurvivalSoundCue): cue is keyof typeof survivalSoundAssets {
  return cue in survivalSoundAssets;
}

export class SurvivalSoundEffects {
  private active = true;
  private audioContext: AudioContext | null = null;
  private readonly audioPlayers = new Map<HTMLAudioElement, (notifyCompletion: boolean) => void>();
  private readonly oscillators = new Set<OscillatorNode>();

  constructor(private readonly onError: (message: string) => void) {}

  get enabled(): boolean {
    return this.active;
  }

  setEnabled(enabled: boolean): void {
    this.active = enabled;
    if (enabled) return;
    this.stopAudioPlayers(true);
    for (const oscillator of this.oscillators) oscillator.stop();
    this.oscillators.clear();
  }

  play(cue: SurvivalSoundCue, onComplete?: () => void): void {
    if (!this.active) {
      onComplete?.();
      return;
    }
    if (isAssetCue(cue)) {
      this.playAsset(survivalSoundAssets[cue], onComplete, SURVIVAL_LANDING_AUDIO_DURATION_MS);
      return;
    }
    this.playTone(survivalTonePatterns[cue]);
  }

  stop(): void {
    this.stopAudioPlayers(false);
    for (const oscillator of this.oscillators) oscillator.stop();
    this.oscillators.clear();
  }

  dispose(): void {
    this.active = false;
    this.stop();
    const context = this.audioContext;
    this.audioContext = null;
    if (context) void context.close().catch(() => this.onError('Sound effects could not be stopped cleanly.'));
  }

  private playAsset(url: string, onComplete: (() => void) | undefined, durationMs: number): void {
    const player = new Audio(url);
    player.preload = 'auto';
    player.volume = 0.18;
    let completed = false;
    const completionTimer = window.setTimeout(() => finish(true), durationMs + 100);
    const finish = (notifyCompletion: boolean) => {
      if (completed) return;
      completed = true;
      window.clearTimeout(completionTimer);
      this.audioPlayers.delete(player);
      if (notifyCompletion) onComplete?.();
    };
    this.audioPlayers.set(player, finish);
    player.addEventListener('ended', () => finish(true), { once: true });
    player.addEventListener('error', () => {
      finish(true);
      this.onError('A Survival sound effect could not be loaded.');
    }, { once: true });
    void player.play().catch(() => {
      finish(true);
      this.onError('Sound effects could not play. Check your browser audio settings.');
    });
  }

  private stopAudioPlayers(notifyCompletion: boolean): void {
    for (const [player, finish] of this.audioPlayers) {
      player.pause();
      player.currentTime = 0;
      finish(notifyCompletion);
    }
    this.audioPlayers.clear();
  }

  private playTone(frequencies: readonly number[]): void {
    if (!window.AudioContext) {
      this.onError('Sound effects are not supported by this browser.');
      return;
    }
    let context = this.audioContext;
    if (!context) {
      try {
        context = new window.AudioContext();
      } catch {
        this.onError('Sound effects could not start in this browser.');
        return;
      }
      this.audioContext = context;
    }
    if (context.state === 'suspended') {
      void context.resume().catch(() => this.onError('Sound effects could not play. Check your browser audio settings.'));
    }
    const start = context.currentTime;
    const duration = frequencies.length === 1 ? SINGLE_TONE_DURATION_SECONDS : TONE_NOTE_DURATION_SECONDS;
    frequencies.forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const begins = start + index * TONE_NOTE_SPACING_SECONDS;
      oscillator.type = 'sine';
      oscillator.frequency.setValueAtTime(frequency, begins);
      gain.gain.setValueAtTime(0.0001, begins);
      gain.gain.exponentialRampToValueAtTime(0.035, begins + 0.018);
      gain.gain.exponentialRampToValueAtTime(0.0001, begins + duration);
      oscillator.connect(gain);
      gain.connect(context.destination);
      this.oscillators.add(oscillator);
      oscillator.addEventListener('ended', () => {
        this.oscillators.delete(oscillator);
        oscillator.disconnect();
        gain.disconnect();
      }, { once: true });
      oscillator.start(begins);
      oscillator.stop(begins + duration);
    });
  }
}
