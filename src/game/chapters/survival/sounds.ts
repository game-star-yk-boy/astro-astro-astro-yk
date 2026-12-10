import landingCall from '../../../../assets/audio/eagle-has-landed.mp3?url';
import radioMessageIn from '../../../../assets/audio/radio-message-in.mp3?url';
import radioMessageOut from '../../../../assets/audio/radio-message-in-2.mp3?url';
import type { TrainingChallenge } from '../../../rules/chapter5/training';

export type SurvivalSoundCue = TrainingChallenge | 'landing' | 'send' | 'choice' | 'success' | 'safe-return';

export const survivalSoundAssets = {
  landing: landingCall,
  'Can you hear us?': radioMessageIn,
  send: radioMessageOut,
} as const;

export const survivalTonePatterns = {
  'Into the dark': [196, 261.6],
  'Storm alert': [392, 493.9, 587.3],
  'Fresh food': [523.3, 659.3, 783.9],
  'Ice to air': [440, 659.3, 880],
  choice: [392],
  success: [523.3, 659.3, 783.9],
  'safe-return': [440, 523.3, 659.3],
} as const satisfies Record<Exclude<SurvivalSoundCue, keyof typeof survivalSoundAssets>, readonly number[]>;

function isAssetCue(cue: SurvivalSoundCue): cue is keyof typeof survivalSoundAssets {
  return cue in survivalSoundAssets;
}

export class SurvivalSoundEffects {
  private active = true;
  private audioContext: AudioContext | null = null;
  private readonly audioPlayers = new Set<HTMLAudioElement>();
  private readonly oscillators = new Set<OscillatorNode>();

  constructor(private readonly onError: (message: string) => void) {}

  get enabled(): boolean {
    return this.active;
  }

  setEnabled(enabled: boolean): void {
    this.active = enabled;
    if (enabled) return;
    for (const player of this.audioPlayers) {
      player.pause();
      player.currentTime = 0;
    }
    this.audioPlayers.clear();
    for (const oscillator of this.oscillators) oscillator.stop();
    this.oscillators.clear();
  }

  play(cue: SurvivalSoundCue): void {
    if (!this.active) return;
    if (isAssetCue(cue)) {
      this.playAsset(survivalSoundAssets[cue]);
      return;
    }
    this.playTone(survivalTonePatterns[cue]);
  }

  dispose(): void {
    this.setEnabled(false);
    const context = this.audioContext;
    this.audioContext = null;
    if (context) void context.close().catch(() => this.onError('Sound effects could not be stopped cleanly.'));
  }

  private playAsset(url: string): void {
    const player = new Audio(url);
    player.preload = 'auto';
    player.volume = 0.18;
    this.audioPlayers.add(player);
    player.addEventListener('ended', () => this.audioPlayers.delete(player), { once: true });
    player.addEventListener('error', () => {
      this.audioPlayers.delete(player);
      this.onError('A Survival sound effect could not be loaded.');
    }, { once: true });
    void player.play().catch(() => {
      this.audioPlayers.delete(player);
      this.onError('Sound effects could not play. Check your browser audio settings.');
    });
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
    const duration = frequencies.length === 1 ? 0.07 : 0.16;
    frequencies.forEach((frequency, index) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const begins = start + index * 0.12;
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
