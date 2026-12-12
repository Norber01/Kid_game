'use client';

/**
 * My pet: pick a buddy, name it, dress it. It grows with XP, and finishing
 * lessons, daily challenges and streaks unlock things for it to wear.
 */
import { ACCESSORIES, funStats, isUnlocked, PET_STAGES, petEmoji, petStage, PETS, type PetKind, type PetState } from '@funpath/shared';
import { useEffect, useState } from 'react';
import { PetAvatar, SpeakButton } from '@/components/fun';
import { LearnerShell } from '@/components/shell';
import { Button, ErrorNote, inputCls, LinkButton, ProgressBar } from '@/components/ui';
import { play } from '@/lib/fun';
import { useLearner } from '@/lib/learner';
import { useSession } from '@/lib/session';

const SLOTS = [
  { id: 'hat', label: 'On the head' },
  { id: 'face', label: 'On the face' },
  { id: 'neck', label: 'Round the neck' },
] as const;

export default function PetPage() {
  return (
    <LearnerShell>
      <Pet />
    </LearnerShell>
  );
}

function Pet() {
  const me = useLearner();
  const { backend } = useSession();
  const saved = me?.progress?.pet;
  const [draft, setDraft] = useState<PetState | null>(null);
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cheer, setCheer] = useState<string | null>(null);
  useEffect(() => {
    if (me && !draft) setDraft(saved ?? { kind: 'chick', name: '', wear: [] });
  }, [me, saved, draft]);
  if (!me || !draft) return null;

  const xp = me.progress?.xp ?? 0;
  const stats = funStats(me.progress ?? { xp: 0, lessonsDone: [], streak: { days: 0 }, badges: [] });
  const stage = petStage(xp);
  const changed = JSON.stringify(draft) !== JSON.stringify(saved ?? null);

  const save = async (next = draft) => {
    setBusy(true);
    setError(null);
    try {
      await backend!.call('setPet', { orgId: me.orgId, pet: next });
      play('cheer');
      setCheer(`${next.name} loves it!`);
      setChoosing(false);
      setTimeout(() => setCheer(null), 2500);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  // First visit (or changing pet): pick one and name it.
  if (!saved || choosing) {
    return (
      <div className="mx-auto max-w-2xl text-center" data-testid="pet-picker">
        <h1 className="flex items-center justify-center gap-3 text-4xl font-extrabold">
          Pick your pet!
          <SpeakButton text="Pick your pet! Then give it a name." />
        </h1>
        <p className="mt-1 text-muted">It grows bigger every time you learn.</p>
        <div className="mt-6 grid grid-cols-2 gap-4 sm:grid-cols-4">
          {PETS.map((p) => (
            <button
              key={p.id}
              onClick={() => {
                play('pop');
                setDraft({ ...draft, kind: p.id as PetKind });
              }}
              className={`btn-pop rounded-[26px] border-2 border-ink p-4 ${draft.kind === p.id ? 'bg-sun ring-4 ring-sun/50' : 'bg-white'}`}
              data-testid={`pet-${p.id}`}
            >
              <div className="text-6xl">{p.stages[1]}</div>
              <div className="mt-2 font-display text-lg font-bold">{p.name}</div>
            </button>
          ))}
        </div>
        <label className="mx-auto mt-6 block max-w-sm text-left font-bold">
          Name your {PETS.find((p) => p.id === draft.kind)?.name.toLowerCase()}
          <input className={`${inputCls} mt-1 text-lg`} maxLength={20} value={draft.name} placeholder="e.g. Bobo" onChange={(e) => setDraft({ ...draft, name: e.target.value })} data-testid="pet-name" />
        </label>
        <div className="mx-auto mt-3 max-w-sm">
          <ErrorNote error={error} />
        </div>
        <div className="mt-5 flex justify-center gap-3">
          {saved ? (
            <Button tone="white" onClick={() => (setDraft(saved), setChoosing(false))}>
              Cancel
            </Button>
          ) : null}
          <Button size="lg" disabled={busy || !draft.name.trim()} onClick={() => save()}>
            {busy ? 'Saving…' : `Meet ${draft.name.trim() || 'my pet'}! 🎉`}
          </Button>
        </div>
      </div>
    );
  }

  const toggle = (id: string, slot: string) => {
    play('pop');
    const others = draft.wear.filter((w) => ACCESSORIES.find((a) => a.id === w)?.slot !== slot);
    setDraft({ ...draft, wear: draft.wear.includes(id) ? others : [...others, id] });
  };

  return (
    <div className="mx-auto max-w-4xl">
      <div className="grid gap-6 md:grid-cols-[1fr_1.2fr]">
        <div className="relative rounded-[32px] border-2 border-ink bg-gradient-to-b from-sky-soft to-leaf-soft p-6 text-center shadow-[0_6px_0_0_#142050]">
          {cheer ? <div className="animate-pop absolute inset-x-6 top-4 rounded-full bg-white px-3 py-1 font-bold">💬 {cheer}</div> : null}
          <div className="mt-8">
            <PetAvatar pet={draft} xp={xp} size={150} />
          </div>
          <h1 className="mt-2 text-4xl font-extrabold" data-testid="pet-title">
            {saved.name}
          </h1>
          <div className="font-bold text-muted">
            {stage.name} {PETS.find((p) => p.id === saved.kind)?.name.toLowerCase()}
          </div>
          {stage.next !== null ? (
            <div className="mx-auto mt-4 max-w-xs text-left">
              <div className="mb-1 text-sm font-bold">
                {stage.next - xp} XP until {saved.name} grows to {PET_STAGES[stage.index + 1]!.name}! {petEmoji(saved.kind, stage.next)}
              </div>
              <ProgressBar value={xp - PET_STAGES[stage.index]!.from} max={stage.next - PET_STAGES[stage.index]!.from} tone="sun" />
            </div>
          ) : (
            <div className="mt-4 font-bold">👑 Fully grown champion!</div>
          )}
          <button className="mt-4 text-sm font-bold text-muted underline" onClick={() => setChoosing(true)}>
            Change pet or name
          </button>
        </div>

        <div>
          <h2 className="text-2xl font-extrabold">👗 Dress up {saved.name}</h2>
          <p className="text-sm text-muted">Learn more to unlock more. One thing for each place.</p>
          {SLOTS.map((slot) => (
            <div key={slot.id} className="mt-4">
              <div className="mb-2 text-xs font-extrabold tracking-wider text-muted uppercase">{slot.label}</div>
              <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
                {ACCESSORIES.filter((a) => a.slot === slot.id).map((a) => {
                  const open = isUnlocked(a.id, stats);
                  const on = draft.wear.includes(a.id);
                  return (
                    <button
                      key={a.id}
                      disabled={!open}
                      onClick={() => toggle(a.id, a.slot)}
                      title={open ? a.name : a.hint}
                      className={`rounded-2xl border-2 p-2 text-center ${on ? 'border-ink bg-sun' : open ? 'border-ink/30 bg-white hover:border-ink' : 'border-dashed border-ink/20 bg-white/50'}`}
                      data-testid={`wear-${a.id}`}
                    >
                      <div className={`text-3xl ${open ? '' : 'opacity-30 grayscale'}`}>{open ? a.emoji : '🔒'}</div>
                      <div className="text-[11px] leading-tight font-bold">{open ? a.name : a.hint}</div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
          <div className="mt-4">
            <ErrorNote error={error} />
          </div>
          <div className="mt-4 flex flex-wrap gap-3">
            <Button disabled={!changed || busy} onClick={() => save()} data-testid="pet-save">
              {busy ? 'Saving…' : changed ? '💾 Save outfit' : '✓ Saved'}
            </Button>
            <LinkButton href="/learn/daily/" tone="white">
              🎡 Daily challenge
            </LinkButton>
          </div>
        </div>
      </div>
    </div>
  );
}
