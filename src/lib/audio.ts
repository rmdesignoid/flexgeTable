// Web Audio sound effects and English speech synthesis helpers

let audioCtx: AudioContext | null = null;

function ensureAudioContext(): AudioContext | null {
  if (typeof window === 'undefined') return null;
  const AudioConstructor =
    window.AudioContext ||
    (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
  if (!AudioConstructor) return null;
  if (!audioCtx) audioCtx = new AudioConstructor();
  if (audioCtx.state === 'suspended') {
    audioCtx.resume().catch(() => undefined);
  }
  return audioCtx;
}

function beep(
  startHz: number,
  endHz: number,
  sec: number,
  volume: number,
  wave: OscillatorType,
  offsetSec = 0
): void {
  const ctx = ensureAudioContext();
  if (!ctx) return;
  const t = ctx.currentTime + offsetSec;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = wave;
  osc.frequency.setValueAtTime(startHz, t);
  osc.frequency.exponentialRampToValueAtTime(Math.max(40, endHz), t + sec);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(volume, t + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + sec);
  osc.connect(gain);
  gain.connect(ctx.destination);
  osc.start(t);
  osc.stop(t + sec + 0.02);
}

export function playDiceRollSound(): void {
  for (let i = 0; i < 5; i++) {
    beep(190 + i * 28, 120, 0.05, 0.05, 'triangle', i * 0.08);
  }
  beep(500, 680, 0.14, 0.065, 'sine', 0.45);
}

export function playHopSound(): void {
  beep(300, 510, 0.085, 0.055, 'sine');
}

export function playSuccessSound(): void {
  beep(523, 523, 0.12, 0.07, 'triangle', 0);
  beep(659, 659, 0.12, 0.07, 'triangle', 0.1);
  beep(784, 784, 0.2, 0.08, 'triangle', 0.2);
}

export function playCardFlipSound(): void {
  beep(410, 620, 0.06, 0.04, 'sine');
}

export function playStickerSound(): void {
  beep(700, 1020, 0.08, 0.06, 'sine', 0);
  beep(1020, 1280, 0.12, 0.05, 'triangle', 0.08);
}

export function playGentleWrongSound(): void {
  beep(330, 290, 0.11, 0.045, 'sine', 0);
  beep(280, 230, 0.14, 0.04, 'sine', 0.1);
}

export function playStickerEffectSound(stickerId: string): void {
  switch (stickerId) {
    case 'star':
      // Magical twinkling bell arpeggio
      beep(1046, 1046, 0.12, 0.06, 'sine', 0);
      beep(1318, 1318, 0.12, 0.06, 'sine', 0.08);
      beep(1568, 1568, 0.14, 0.06, 'sine', 0.16);
      beep(2093, 2093, 0.28, 0.07, 'triangle', 0.24);
      break;
    case 'rocket':
      // Rising rocket thruster whoosh + bright star pop
      beep(160, 720, 0.34, 0.06, 'sawtooth', 0);
      beep(320, 980, 0.28, 0.05, 'triangle', 0.12);
      beep(1180, 1480, 0.18, 0.065, 'sine', 0.36);
      break;
    case 'crown':
      // Short playful royal brass fanfare
      beep(392, 392, 0.1, 0.065, 'triangle', 0);
      beep(523, 523, 0.1, 0.065, 'triangle', 0.11);
      beep(659, 659, 0.12, 0.07, 'triangle', 0.22);
      beep(784, 784, 0.34, 0.08, 'triangle', 0.34);
      break;
    case 'fire':
      // Energetic crackle & ascending power burst
      beep(220, 340, 0.09, 0.06, 'sawtooth', 0);
      beep(310, 520, 0.11, 0.06, 'sawtooth', 0.09);
      beep(440, 740, 0.14, 0.065, 'triangle', 0.19);
      beep(660, 880, 0.2, 0.06, 'sine', 0.3);
      break;
    case 'heart':
      // Sweet bouncy xylophone chord
      beep(659, 680, 0.1, 0.06, 'sine', 0);
      beep(830, 860, 0.12, 0.06, 'sine', 0.09);
      beep(987, 1020, 0.14, 0.06, 'sine', 0.18);
      beep(1318, 1340, 0.24, 0.055, 'sine', 0.28);
      break;
    case 'target':
      // Crisp dart impact + bright bullseye chime
      beep(180, 95, 0.07, 0.075, 'triangle', 0);
      beep(880, 880, 0.12, 0.065, 'sine', 0.08);
      beep(1320, 1320, 0.28, 0.075, 'triangle', 0.18);
      break;
    default:
      playStickerSound();
  }
}

export function playTimerEndSound(): void {
  beep(880, 880, 0.18, 0.08, 'triangle', 0);
  beep(880, 880, 0.18, 0.08, 'triangle', 0.24);
  beep(1174, 1174, 0.35, 0.08, 'sine', 0.48);
}

export function playClickSound(): void {
  beep(480, 390, 0.035, 0.03, 'sine');
}

export type TtsAccent = 'en-US' | 'en-GB';

export function speakEnglish(
  text: string,
  accent: TtsAccent = 'en-US',
  rate = 0.95,
  onEnd?: () => void
): void {
  if (typeof window === 'undefined' || !('speechSynthesis' in window) || !text.trim()) {
    onEnd?.();
    return;
  }
  window.speechSynthesis.cancel();
  const utterance = new SpeechSynthesisUtterance(text);
  utterance.lang = accent;
  utterance.rate = rate;
  const available = window.speechSynthesis.getVoices();
  const selected =
    available.find((voice) => voice.lang.toLowerCase() === accent.toLowerCase()) ||
    available.find((voice) => voice.lang.toLowerCase().startsWith('en'));
  if (selected) utterance.voice = selected;
  utterance.onend = () => onEnd?.();
  utterance.onerror = () => onEnd?.();
  window.speechSynthesis.speak(utterance);
}

export function stopSpeech(): void {
  if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
    window.speechSynthesis.cancel();
  }
}
