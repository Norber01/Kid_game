'use client';

/**
 * Sounds and read-aloud. Both are made on the phone itself (Web Audio and the
 * phone's own voice), so they need no files, no internet and no data.
 * The child (or a teacher in class) can turn either off; the choice is kept
 * on this device.
 */
import { useEffect, useState } from 'react';

type Pref = 'sound' | 'read';
const KEY: Record<Pref, string> = { sound: 'funpath-sound', read: 'funpath-read-aloud' };

/** Sound is on unless turned off. Reading aloud: 'on', 'off', or unset (on for KG1–P2). */
export function getPref(p: Pref): string | null {
  try {
    return localStorage.getItem(KEY[p]);
  } catch {
    return null;
  }
}
export function setPref(p: Pref, v: 'on' | 'off') {
  try {
    localStorage.setItem(KEY[p], v);
  } catch {
    /* private mode */
  }
  window.dispatchEvent(new Event('funpath-prefs'));
}
export function usePref(p: Pref): string | null {
  const [v, setV] = useState<string | null>(null);
  useEffect(() => {
    const read = () => setV(getPref(p));
    read();
    window.addEventListener('funpath-prefs', read);
    return () => window.removeEventListener('funpath-prefs', read);
  }, [p]);
  return v;
}

/** Young classes hear everything read out unless they turn it off. */
export const YOUNG_LEVELS = ['KG1', 'KG2', 'P1', 'P2'];
export const readAloudOn = (pref: string | null, level?: string) => (pref ? pref === 'on' : YOUNG_LEVELS.includes(level ?? ''));

// ------------------------------------------------------------ sounds

let audio: AudioContext | null = null;
function tone(hz: number, at: number, len: number, type: OscillatorType = 'triangle', vol = 0.25, slideTo?: number) {
  if (!audio) return;
  const t = audio.currentTime + at;
  const o = audio.createOscillator();
  const g = audio.createGain();
  o.type = type;
  o.frequency.setValueAtTime(hz, t);
  if (slideTo) o.frequency.exponentialRampToValueAtTime(slideTo, t + len);
  g.gain.setValueAtTime(0.0001, t);
  g.gain.exponentialRampToValueAtTime(vol, t + 0.015);
  g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(audio.destination);
  o.start(t);
  o.stop(t + len + 0.02);
}

export type Sound = 'pop' | 'right' | 'wrong' | 'cheer' | 'level' | 'tick' | 'win' | 'chest';

const SOUNDS: Record<Sound, () => void> = {
  pop: () => tone(660, 0, 0.08, 'sine', 0.2, 990),
  right: () => {
    tone(784, 0, 0.12);
    tone(1047, 0.1, 0.18);
  },
  wrong: () => tone(220, 0, 0.25, 'sawtooth', 0.12, 150),
  tick: () => tone(1200, 0, 0.03, 'square', 0.06),
  cheer: () => [523, 659, 784, 1047].forEach((hz, i) => tone(hz, i * 0.09, 0.25)),
  win: () => [392, 523, 659, 784, 659, 784, 1047].forEach((hz, i) => tone(hz, i * 0.1, i === 6 ? 0.5 : 0.14, 'square', 0.12)),
  // A drum roll, then a fanfare.
  level: () => {
    for (let i = 0; i < 12; i++) tone(110 + (i % 2) * 20, i * 0.05, 0.06, 'triangle', 0.3);
    [523, 659, 784, 1047, 1319].forEach((hz, i) => tone(hz, 0.65 + i * 0.12, 0.4, 'square', 0.12));
  },
  chest: () => [880, 1175, 1568, 2093].forEach((hz, i) => tone(hz, i * 0.06, 0.3, 'sine', 0.18)),
};

export function play(s: Sound) {
  if (typeof window === 'undefined' || getPref('sound') === 'off') return;
  try {
    audio ??= new AudioContext();
    if (audio.state === 'suspended') void audio.resume();
    SOUNDS[s]();
  } catch {
    /* no sound on this phone: everything still shows on screen */
  }
}

// ------------------------------------------------------------ read aloud

export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window;

/** Emoji and symbols the voice would read as words ("red apple", "right arrow"): say them as written instead. */
function forSpeech(text: string): string {
  return text
    .replace(/[\p{Extended_Pictographic}\u{1F3FB}-\u{1F3FF}\u{FE0F}\u{200D}]/gu, ' ')
    .replace(/→/g, ' goes with ')
    .replace(/×/g, ' times ')
    .replace(/÷/g, ' divided by ')
    .replace(/(\d)\s*-\s*(\d)/g, '$1 minus $2')
    .replace(/(\d)\s*\+\s*(\d)/g, '$1 plus $2')
    .replace(/(\d)\s*=\s*\?/g, '$1 equals what?')
    .replace(/_{2,}/g, ' blank ')
    .replace(/\s+/g, ' ')
    .trim();
}

let voice: SpeechSynthesisVoice | null | undefined;
function pickVoice(): SpeechSynthesisVoice | null {
  if (voice !== undefined && voice) return voice;
  const all = window.speechSynthesis.getVoices();
  // Prefer a Ghanaian or Nigerian English voice where the phone has one, then British, then any English.
  voice = all.find((v) => /en[-_](GH|NG)/i.test(v.lang)) ?? all.find((v) => /en[-_]GB/i.test(v.lang)) ?? all.find((v) => /^en/i.test(v.lang)) ?? null;
  return voice;
}

/** Read text out loud. Calling it again stops the last one first. */
export function speak(text: string, opts: { slow?: boolean; onEnd?: () => void } = {}) {
  if (!canSpeak()) return;
  const synth = window.speechSynthesis;
  synth.cancel();
  const words = forSpeech(text);
  if (!words) return;
  const u = new SpeechSynthesisUtterance(words);
  const v = pickVoice();
  if (v) u.voice = v;
  u.lang = v?.lang ?? 'en-GB';
  u.rate = opts.slow ? 0.8 : 0.92;
  u.pitch = 1.05;
  if (opts.onEnd) u.onend = opts.onEnd;
  synth.speak(u);
}

export function stopSpeaking() {
  if (canSpeak()) window.speechSynthesis.cancel();
}
