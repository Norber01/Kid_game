/**
 * The fun layer: a pet that grows with XP, things for it to wear, a daily
 * challenge with a prize wheel, stickers, treasure chests on the lesson map
 * and certificates. Everything here is worked out from the learner's
 * progress, so the server can check every claim (nothing is trusted from
 * the phone).
 */
import { createRng, shuffle } from '@funpath/sim';
import { CATALOG_LESSONS } from './content';
import { lessonGameQuestions, lessonPath, type GameQuestion } from './lesson-flow';
import type { Lesson } from './models';

// ---------------------------------------------------------------- pets

export const PETS = [
  { id: 'chick', name: 'Chick', stages: ['🐣', '🐥', '🐤', '🐓'] },
  { id: 'goat', name: 'Goat', stages: ['🐐', '🐐', '🐐', '🐐'] },
  { id: 'tortoise', name: 'Tortoise', stages: ['🐢', '🐢', '🐢', '🐢'] },
  { id: 'parrot', name: 'Parrot', stages: ['🥚', '🐦', '🦜', '🦜'] },
] as const;
export type PetKind = (typeof PETS)[number]['id'];

/** Grows with XP: baby, little, big, champion. */
export const PET_STAGES = [
  { name: 'Baby', from: 0, size: 1 },
  { name: 'Little', from: 100, size: 1.2 },
  { name: 'Big', from: 400, size: 1.4 },
  { name: 'Champion', from: 1000, size: 1.6 },
] as const;

export function petStage(xp: number): { index: number; name: string; size: number; next: number | null } {
  let index = 0;
  PET_STAGES.forEach((s, i) => {
    if (xp >= s.from) index = i;
  });
  const next = PET_STAGES[index + 1]?.from ?? null;
  return { index, name: PET_STAGES[index]!.name, size: PET_STAGES[index]!.size, next };
}

export function petEmoji(kind: string, xp: number): string {
  const pet = PETS.find((p) => p.id === kind) ?? PETS[0];
  return pet.stages[petStage(xp).index]!;
}

/** What a learner has done, as far as unlocking things goes. */
export interface FunStats {
  xp: number;
  lessons: number;
  streak: number;
  badges: number;
  dailies: number;
}

export function funStats(p: {
  xp: number;
  lessonsDone: string[];
  streak: { days: number };
  badges: string[];
  daily?: { count: number } | null;
}): FunStats {
  return { xp: p.xp, lessons: p.lessonsDone.length, streak: p.streak.days, badges: p.badges.length, dailies: p.daily?.count ?? 0 };
}

type Unlock = { stat: keyof FunStats; n: number };
export const ACCESSORIES = [
  { id: 'cap', slot: 'hat', emoji: '🧢', name: 'Cap', unlock: { stat: 'lessons', n: 1 }, hint: 'Finish 1 lesson' },
  { id: 'flower', slot: 'hat', emoji: '🌺', name: 'Flower', unlock: { stat: 'dailies', n: 1 }, hint: 'Do 1 daily challenge' },
  { id: 'tophat', slot: 'hat', emoji: '🎩', name: 'Top hat', unlock: { stat: 'xp', n: 200 }, hint: 'Earn 200 XP' },
  { id: 'gradcap', slot: 'hat', emoji: '🎓', name: 'Graduation cap', unlock: { stat: 'lessons', n: 10 }, hint: 'Finish 10 lessons' },
  { id: 'crown', slot: 'hat', emoji: '👑', name: 'Crown', unlock: { stat: 'xp', n: 1000 }, hint: 'Earn 1000 XP' },
  { id: 'kente', slot: 'neck', emoji: '🧣', name: 'Kente scarf', unlock: { stat: 'badges', n: 2 }, hint: 'Win 2 badges' },
  { id: 'bowtie', slot: 'neck', emoji: '🎀', name: 'Bow', unlock: { stat: 'lessons', n: 3 }, hint: 'Finish 3 lessons' },
  { id: 'medal', slot: 'neck', emoji: '🏅', name: 'Medal', unlock: { stat: 'dailies', n: 7 }, hint: 'Do 7 daily challenges' },
  { id: 'shades', slot: 'face', emoji: '🕶️', name: 'Sunglasses', unlock: { stat: 'streak', n: 3 }, hint: 'Learn 3 days in a row' },
  { id: 'glasses', slot: 'face', emoji: '👓', name: 'Reading glasses', unlock: { stat: 'lessons', n: 6 }, hint: 'Finish 6 lessons' },
  { id: 'star', slot: 'face', emoji: '🌟', name: 'Star sparkle', unlock: { stat: 'streak', n: 7 }, hint: 'Learn 7 days in a row' },
] as const satisfies readonly { id: string; slot: 'hat' | 'neck' | 'face'; emoji: string; name: string; unlock: Unlock; hint: string }[];
export type AccessoryId = (typeof ACCESSORIES)[number]['id'];

export const isUnlocked = (id: string, s: FunStats): boolean => {
  const a = ACCESSORIES.find((x) => x.id === id);
  return !!a && s[a.unlock.stat] >= a.unlock.n;
};

export interface PetState {
  kind: PetKind;
  name: string;
  /** Accessory ids, at most one per slot. */
  wear: string[];
}

/** Check a pet the learner wants to save: a real pet, a sensible name, only things they have unlocked, one per slot. */
export function checkPet(p: PetState, s: FunStats): string | null {
  if (!PETS.some((x) => x.id === p.kind)) return 'Pick one of the pets.';
  const name = p.name.trim();
  if (!name || name.length > 20) return 'Give your pet a name (up to 20 letters).';
  if (!/^[\p{L}\p{N} '\-]+$/u.test(name)) return 'Use letters and numbers only in the name.';
  const slots = new Set<string>();
  for (const id of p.wear) {
    const a = ACCESSORIES.find((x) => x.id === id);
    if (!a) return 'Unknown item.';
    if (!isUnlocked(id, s)) return `${a.name} is still locked: ${a.hint.toLowerCase()}.`;
    if (slots.has(a.slot)) return 'One item per place: one hat, one for the neck, one for the face.';
    slots.add(a.slot);
  }
  return null;
}

// ---------------------------------------------------------------- daily challenge

export const DAILY_QUESTIONS = 5;

/** Today's five questions for a class level, the same for everyone in it. */
export function dailyQuestions(level: string | undefined, day: string): GameQuestion[] {
  const { main, extra } = level ? lessonPath(level) : { main: [] as Lesson[], extra: [] as Lesson[] };
  const pool = main.length + extra.length ? [...main, ...extra] : CATALOG_LESSONS;
  const rng = createRng(`daily:${level ?? 'all'}:${day}`);
  const out: GameQuestion[] = [];
  const seen = new Set<string>();
  for (const lesson of shuffle([...pool], rng)) {
    for (const q of lessonGameQuestions(lesson, `daily:${day}`)) {
      if (seen.has(q.prompt)) continue;
      seen.add(q.prompt);
      out.push(q);
      break; // one question per lesson, for variety
    }
    if (out.length === DAILY_QUESTIONS) break;
  }
  return out;
}

/** The prize wheel. XP prizes stay small; stickers go in the sticker book. */
export const WHEEL = [
  { kind: 'xp', amount: 5, label: '+5 XP', color: '#FFC83D' },
  { kind: 'sticker', amount: 0, label: 'Sticker', color: '#0E9384' },
  { kind: 'xp', amount: 10, label: '+10 XP', color: '#F26D0F' },
  { kind: 'sticker', amount: 0, label: 'Sticker', color: '#2F80ED' },
  { kind: 'xp', amount: 15, label: '+15 XP', color: '#7B4BD6' },
  { kind: 'sticker', amount: 0, label: 'Sticker', color: '#0E9384' },
  { kind: 'xp', amount: 20, label: '+20 XP', color: '#E5484D' },
  { kind: 'sticker', amount: 0, label: 'Sticker', color: '#2F80ED' },
] as const;

export const STICKERS = ['🦁', '🐘', '🦒', '🐊', '🦓', '🐬', '🦋', '🌻', '🍍', '🥭', '🚀', '🌈', '⚽', '🥁', '🎨', '🦉', '🐙', '🌍', '🏆', '🎈'] as const;

function hash(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) h = Math.imul(h ^ s.charCodeAt(i), 16777619);
  return h >>> 0;
}

/** Where the wheel stops and what it gives. Fixed per learner per day, so spinning again changes nothing. */
export function spinWheel(uid: string, day: string, have: readonly string[]): { slot: number; xp: number; sticker: string | null } {
  const slot = hash(`${uid}:${day}`) % WHEEL.length;
  const w = WHEEL[slot]!;
  if (w.kind === 'xp') return { slot, xp: w.amount, sticker: null };
  const left = STICKERS.filter((s) => !have.includes(s));
  // A full sticker book gets XP instead.
  if (!left.length) return { slot, xp: 10, sticker: null };
  return { slot, xp: 0, sticker: left[hash(`${uid}:${day}:sticker`) % left.length]! };
}

/** XP for the questions themselves: 4 per right answer. */
export const dailyXp = (correct: number) => correct * 4;

// ---------------------------------------------------------------- map and certificates

export const MAP_ZONES = [
  { name: 'Village', emoji: '🛖', tone: '#FFF3CF' },
  { name: 'Market', emoji: '🧺', tone: '#FFE4D6' },
  { name: 'Forest', emoji: '🌳', tone: '#DDF5EC' },
  { name: 'River', emoji: '🛶', tone: '#DCEBFF' },
  { name: 'City', emoji: '🏙️', tone: '#EDE4FF' },
  { name: 'Mountain', emoji: '⛰️', tone: '#F1EEE6' },
] as const;
export const ZONE_SIZE = 3;

/** Lessons in zones of three, with a treasure chest at the end of each. */
export function mapZones(lessons: Lesson[]): { zone: (typeof MAP_ZONES)[number]; lessons: Lesson[]; start: number }[] {
  // Long paths get bigger zones, so the journey still ends at the Mountain.
  const size = Math.max(ZONE_SIZE, Math.ceil(lessons.length / MAP_ZONES.length));
  const out = [];
  for (let i = 0; i < lessons.length; i += size)
    out.push({ zone: MAP_ZONES[(i / size) % MAP_ZONES.length]!, lessons: lessons.slice(i, i + size), start: i });
  return out;
}

export interface Certificate {
  id: string;
  level: string;
  subject: string;
  lessons: number;
}

export const ALL_SUBJECTS = 'All subjects';

/**
 * Certificates: one for each class level whose lessons are all done, and one
 * for each subject in a level that has two or more lessons, all done.
 */
export function certificatesFor(lessonsDone: readonly string[]): Certificate[] {
  const done = new Set(lessonsDone);
  const groups = new Map<string, Lesson[]>();
  const add = (k: string, l: Lesson) => groups.set(k, [...(groups.get(k) ?? []), l]);
  for (const l of CATALOG_LESSONS) {
    add(`${l.level}|${ALL_SUBJECTS}`, l);
    add(`${l.level}|${l.subject}`, l);
  }
  const out: Certificate[] = [];
  for (const [k, ls] of groups) {
    const [level, subject] = k.split('|') as [string, string];
    if ((subject !== ALL_SUBJECTS && ls.length < 2) || !ls.every((l) => done.has(l.id))) continue;
    out.push({ id: `${level}-${subject === ALL_SUBJECTS ? 'all' : subject}`.toLowerCase().replace(/\s+/g, '-'), level, subject, lessons: ls.length });
  }
  return out;
}

/** How far a learner is towards each certificate at a level: the whole class first. */
export function certificateProgress(level: string, lessonsDone: readonly string[]) {
  const done = new Set(lessonsDone);
  const ls = CATALOG_LESSONS.filter((x) => x.level === level);
  const bySubject = new Map<string, { done: number; total: number }>();
  for (const l of ls) {
    const s = bySubject.get(l.subject) ?? { done: 0, total: 0 };
    s.total++;
    if (done.has(l.id)) s.done++;
    bySubject.set(l.subject, s);
  }
  const all = { subject: ALL_SUBJECTS, done: ls.filter((l) => done.has(l.id)).length, total: ls.length };
  return [all, ...[...bySubject].filter(([, s]) => s.total >= 2).map(([subject, s]) => ({ subject, ...s }))];
}

// ---------------------------------------------------------------- class team goal

export const DEFAULT_TEAM_GOAL = 500;
export const DEFAULT_TEAM_REWARD = 'A class party 🎉';

export interface TeamGoal {
  goal: number;
  reward: string;
  xp: number;
  startedAt: number;
  reachedAt?: number;
}
