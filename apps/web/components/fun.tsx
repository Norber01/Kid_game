'use client';

/**
 * Small pieces of the fun layer used across the learner pages: the read-aloud
 * button, the sound and read-aloud switches, the pet, and the level-up party.
 */
import { ACCESSORIES, levelFor, petEmoji, petStage, type PetState } from '@funpath/shared';
import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { canSpeak, play, readAloudOn, setPref, speak, stopSpeaking, usePref } from '@/lib/fun';

/** Reading aloud is on for this learner (their choice, or on by default for KG1–P2). */
export function useAutoRead(level?: string): boolean {
  const pref = usePref('read');
  const [saved, setSaved] = useState<string | undefined>();
  useEffect(() => setSaved(localStorage.getItem('funpath-class-level') ?? undefined), []);
  return readAloudOn(pref, level ?? saved);
}

/** Pages for a young child turn on reading every new prompt out loud. */
const AutoRead = createContext(false);
export function AutoReadProvider({ level, children }: { level?: string; children: ReactNode }) {
  return <AutoRead.Provider value={useAutoRead(level)}>{children}</AutoRead.Provider>;
}

/**
 * 🔊 reads `text` out loud. With `auto`, it also reads it once when it first
 * appears (for children who cannot read yet).
 */
export function SpeakButton({ text, auto: autoProp, className = '' }: { text: string; auto?: boolean; className?: string }) {
  const auto = useContext(AutoRead) && autoProp !== false;
  const [ok, setOk] = useState(false);
  const [talking, setTalking] = useState(false);
  useEffect(() => setOk(canSpeak()), []);
  const said = useRef<string | null>(null);
  useEffect(() => {
    if (!ok || !auto || said.current === text) return;
    said.current = text;
    // A short pause so a new screen has settled before the voice starts.
    const t = setTimeout(() => speak(text, { slow: true }), 350);
    return () => clearTimeout(t);
  }, [ok, auto, text]);
  useEffect(() => () => stopSpeaking(), []);
  if (!ok) return null;
  return (
    <button
      type="button"
      aria-label="Read this to me"
      title="Read this to me"
      onClick={(e) => {
        e.stopPropagation();
        setTalking(true);
        speak(text, { slow: true, onEnd: () => setTalking(false) });
        setTimeout(() => setTalking(false), 8000);
      }}
      className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border-2 border-ink bg-sun text-lg shadow-[0_2px_0_0_#142050] active:translate-y-0.5 ${talking ? 'animate-pulse' : ''} ${className}`}
      data-testid="speak"
    >
      🔊
    </button>
  );
}

/** Sound and read-aloud switches, for the account menu. */
export function FunSwitches({ level }: { level?: string }) {
  const sound = usePref('sound');
  const read = useAutoRead(level);
  const soundOn = sound !== 'off';
  const row = 'flex w-full items-center justify-between rounded-xl border-2 border-ink/15 px-3 py-2 text-sm font-bold';
  return (
    <div className="mt-3 space-y-2">
      <button
        className={row}
        onClick={() => {
          setPref('sound', soundOn ? 'off' : 'on');
          if (!soundOn) setTimeout(() => play('pop'), 50);
        }}
        data-testid="sound-switch"
      >
        <span>{soundOn ? '🔔 Sounds on' : '🔕 Sounds off'}</span>
        <Switch on={soundOn} />
      </button>
      <button className={row} onClick={() => setPref('read', read ? 'off' : 'on')} data-testid="read-switch">
        <span>🗣️ Read to me</span>
        <Switch on={read} />
      </button>
    </div>
  );
}

const Switch = ({ on }: { on: boolean }) => (
  <span className={`relative h-6 w-11 rounded-full border-2 border-ink transition ${on ? 'bg-leaf' : 'bg-ink/15'}`}>
    <span className={`absolute top-0.5 h-4 w-4 rounded-full border-2 border-ink bg-white transition-all ${on ? 'left-5' : 'left-0.5'}`} />
  </span>
);

/** The pet with whatever it is wearing. It gets bigger as the learner earns XP. */
export function PetAvatar({ pet, xp, size = 96, bounce = true }: { pet: PetState | null | undefined; xp: number; size?: number; bounce?: boolean }) {
  const kind = pet?.kind ?? 'chick';
  const stage = petStage(xp);
  const px = Math.round(size * stage.size * 0.62);
  const wear = (slot: string) => ACCESSORIES.find((a) => a.slot === slot && pet?.wear.includes(a.id));
  const hat = wear('hat');
  const neck = wear('neck');
  const face = wear('face');
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size * 1.1, height: size * 1.1 }} data-testid="pet">
      <span className={`relative leading-none select-none ${bounce ? 'animate-float' : ''}`} style={{ fontSize: px }} aria-label={pet ? `${pet.name} the ${kind}` : 'Your pet'}>
        {petEmoji(kind, xp)}
        {hat ? (
          <span className="absolute left-1/2 -translate-x-1/2" style={{ top: -px * 0.42, fontSize: px * 0.5 }}>
            {hat.emoji}
          </span>
        ) : null}
        {face ? (
          <span className="absolute left-1/2 -translate-x-1/2" style={{ top: px * 0.12, fontSize: px * 0.38 }}>
            {face.emoji}
          </span>
        ) : null}
        {neck ? (
          <span className="absolute left-1/2 -translate-x-1/2" style={{ bottom: -px * 0.1, fontSize: px * 0.38 }}>
            {neck.emoji}
          </span>
        ) : null}
      </span>
    </div>
  );
}

/**
 * A party when the learner reaches a new level: drum roll, confetti and the pet.
 * The last level seen is kept on this device, so each level is celebrated once.
 */
export function LevelUp({ uid, xp, pet }: { uid: string; xp: number; pet?: PetState | null }) {
  const level = levelFor(xp).level;
  const [show, setShow] = useState<number | null>(null);
  useEffect(() => {
    const key = `funpath-level-${uid}`;
    const seen = Number(localStorage.getItem(key) ?? 0);
    if (!seen) localStorage.setItem(key, String(level));
    else if (level > seen) {
      localStorage.setItem(key, String(level));
      setShow(level);
      play('level');
    }
  }, [uid, level]);
  if (!show) return null;
  return (
    <div className="fixed inset-0 z-[60] grid place-items-center bg-ink/70 p-6" role="dialog" aria-label="Level up" data-testid="level-up" onClick={() => setShow(null)}>
      <Sparks />
      <div className="animate-pop relative w-full max-w-sm rounded-[32px] border-2 border-ink bg-white p-6 text-center shadow-[0_8px_0_0_#FF7A1A]">
        <div className="text-sm font-extrabold tracking-widest text-tomato uppercase">Level up!</div>
        <div className="mt-1 font-display text-6xl font-extrabold">Level {show}</div>
        <div className="mt-3">
          <PetAvatar pet={pet} xp={xp} size={110} />
        </div>
        <p className="mt-2 font-bold">{pet ? `${pet.name} is so proud of you!` : 'You are growing fast!'}</p>
        <button className="btn-pop mt-4 rounded-full border-2 border-ink bg-sun px-6 py-3 font-display text-lg font-bold" onClick={() => setShow(null)}>
          Yay! 🎉
        </button>
      </div>
    </div>
  );
}

/** Lots of confetti, for the biggest moments. */
function Sparks() {
  const [pieces] = useState(() =>
    Array.from({ length: 120 }, (_, i) => ({
      left: Math.random() * 100,
      delay: Math.random() * 1.2,
      dur: 2.2 + Math.random() * 2,
      color: ['#FFC83D', '#0E9384', '#F26D0F', '#2F80ED', '#7B4BD6', '#E5484D'][i % 6],
      size: 8 + Math.random() * 10,
    })),
  );
  return (
    <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden>
      {pieces.map((p, i) => (
        <span
          key={i}
          className="absolute top-0 rounded-sm"
          style={{ left: `${p.left}%`, width: p.size, height: p.size * 0.6, background: p.color, animation: `confetti-fall ${p.dur}s ${p.delay}s ease-in forwards` }}
        />
      ))}
    </div>
  );
}
