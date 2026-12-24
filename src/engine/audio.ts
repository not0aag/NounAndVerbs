import type { PlayerSettings } from '../types';

type SoundName = 'correct' | 'wrong' | 'levelUp' | 'gameOver' | 'hint' | 'combo';

const FILES: Record<Exclude<SoundName, 'combo'>, string> = {
  correct: '/sounds/correct.mp3',
  wrong: '/sounds/wrong.mp3',
  levelUp: '/sounds/level-up.mp3',
  gameOver: '/sounds/game-over.mp3',
  hint: '/sounds/hint.mp3',
};

export class AudioBus {
  private settings: PlayerSettings;
  private clips = new Map<string, HTMLAudioElement>();
  private context: AudioContext | null = null;
  private musicTimer: number | null = null;

  constructor(settings: PlayerSettings) {
    this.settings = settings;
    if (typeof Audio !== 'undefined') {
      for (const [name, src] of Object.entries(FILES)) {
        const audio = new Audio(src);
        audio.preload = 'auto';
        this.clips.set(name, audio);
      }
    }
  }

  update(settings: PlayerSettings): void {
    this.settings = settings;
    if (!settings.music) this.stopMusic();
    else this.startMusic();
  }

  play(name: SoundName): void {
    if (!this.settings.sound) return;
    const clip = this.clips.get(name);
    if (clip) {
      clip.volume = this.settings.volume;
      clip.currentTime = 0;
      void clip.play().catch(() => this.blip(name));
      return;
    }
    this.blip(name);
  }

  startMusic(): void {
    if (!this.settings.music || this.musicTimer !== null) return;
    this.musicTimer = window.setInterval(() => {
      if (!this.settings.music) return;
      this.tone(196, 0.08, 0.03);
    }, 1400);
  }

  stopMusic(): void {
    if (this.musicTimer !== null) {
      window.clearInterval(this.musicTimer);
      this.musicTimer = null;
    }
  }

  private blip(name: SoundName): void {
    const freq = name === 'wrong' || name === 'gameOver' ? 180 : name === 'hint' ? 520 : 440;
    this.tone(freq, 0.12, this.settings.volume * 0.2);
  }

  private tone(frequency: number, duration: number, gainValue: number): void {
    const ctx = this.ensureContext();
    if (!ctx) return;
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    oscillator.frequency.value = frequency;
    oscillator.type = 'triangle';
    gain.gain.value = gainValue;
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start();
    oscillator.stop(ctx.currentTime + duration);
  }

  private ensureContext(): AudioContext | null {
    if (typeof AudioContext === 'undefined') return null;
    this.context ??= new AudioContext();
    return this.context;
  }
}

export function speakHindi(text: string): void {
  if (typeof speechSynthesis === 'undefined') return;
  speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = 'hi-IN';
  utterance.rate = 0.92;
  const voices = speechSynthesis.getVoices();
  const hindi = voices.find((voice) => voice.lang.toLowerCase().startsWith('hi'));
  if (hindi) utterance.voice = hindi;
  speechSynthesis.speak(utterance);
}
