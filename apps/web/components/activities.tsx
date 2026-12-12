'use client';

/**
 * Fun lesson activities. They give instant feedback in the browser and are
 * low stakes; only the lesson's check questions are sent to the server.
 */
import type { LessonBlock } from '@funpath/shared';
import { createRng, shuffle } from '@funpath/sim';
import { useMemo, useState } from 'react';
import { play } from '@/lib/fun';
import { SpeakButton } from './fun';
import { Button, inputCls } from './ui';

type Block<T extends LessonBlock['type']> = Extract<LessonBlock, { type: T }>;

const shuffled = <T,>(items: T[], seed: string) => {
  const out = shuffle(items, createRng(seed));
  // Never start already solved.
  return out.length > 1 && out.every((x, i) => x === items[i]) ? [...out.slice(1), out[0]!] : out;
};

function Frame({ kind, emoji, prompt, done, children }: { kind: string; emoji: string; prompt: string; done: boolean; children: React.ReactNode }) {
  return (
    <div className={`rounded-[24px] border-2 p-5 transition ${done ? 'border-leaf bg-leaf-soft/60' : 'border-ink bg-white shadow-[0_4px_0_0_#142050]'}`}>
      <div className="flex items-center gap-2 text-xs font-extrabold tracking-wider text-muted uppercase">
        <span className="text-lg">{emoji}</span> {kind} {done ? <span className="ml-auto text-leaf">✓ Nice work!</span> : null}
      </div>
      <div className="mt-1 flex items-start gap-2">
        <div className="flex-1 font-display text-xl font-bold">{prompt}</div>
        <SpeakButton text={prompt} />
      </div>
      <div className="mt-4">{children}</div>
    </div>
  );
}

export function CheckActivity({ block, value, onChange }: { block: Block<'check'>; value?: string; onChange: (v: string) => void }) {
  const answered = value !== undefined;
  return (
    <Frame kind="Quick check" emoji="✅" prompt={block.prompt} done={answered && value === block.answer}>
      <div className="grid gap-2 sm:grid-cols-2">
        {block.options.map((o) => {
          const chosen = value === o;
          const right = answered && o === block.answer;
          return (
            <button
              key={o}
              disabled={answered}
              onClick={() => {
                play(o === block.answer ? 'right' : 'wrong');
                onChange(o);
              }}
              className={`rounded-2xl border-2 px-4 py-3 text-left font-bold transition ${
                right ? 'border-leaf bg-leaf text-white' : chosen ? 'animate-shake border-tomato bg-tomato-soft' : 'border-ink/20 bg-paper hover:border-ink'
              }`}
            >
              {o}
            </button>
          );
        })}
      </div>
      {answered ? <p className="mt-3 text-sm">{value === block.answer ? '🎉 Correct! ' : '💡 Not quite. '}{block.explain}</p> : null}
    </Frame>
  );
}

export function MatchActivity({ block, onDone }: { block: Block<'match'>; onDone: () => void }) {
  const rights = useMemo(() => shuffled(block.pairs.map((p) => p[1]), block.id), [block]);
  const [left, setLeft] = useState<number | null>(null);
  const [matched, setMatched] = useState<Set<number>>(new Set());
  const [wrong, setWrong] = useState<string | null>(null);
  const done = matched.size === block.pairs.length;

  const pick = (r: string) => {
    if (left === null) return;
    if (block.pairs[left]![1] === r) {
      const m = new Set(matched).add(left);
      setMatched(m);
      setLeft(null);
      play(m.size === block.pairs.length ? 'cheer' : 'right');
      if (m.size === block.pairs.length) onDone();
    } else {
      play('wrong');
      setWrong(r);
      setTimeout(() => setWrong(null), 400);
    }
  };

  return (
    <Frame kind="Match the pairs" emoji="🔗" prompt={block.prompt} done={done}>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-2">
          {block.pairs.map(([l], i) => (
            <button
              key={l}
              disabled={matched.has(i)}
              onClick={() => setLeft(i)}
              className={`w-full rounded-2xl border-2 px-3 py-3 font-bold ${matched.has(i) ? 'border-leaf bg-leaf text-white' : left === i ? 'border-ink bg-sun' : 'border-ink/20 bg-paper'}`}
            >
              {l}
            </button>
          ))}
        </div>
        <div className="space-y-2">
          {rights.map((r) => {
            const isMatched = [...matched].some((i) => block.pairs[i]![1] === r);
            return (
              <button
                key={r}
                disabled={isMatched || left === null}
                onClick={() => pick(r)}
                className={`w-full rounded-2xl border-2 px-3 py-3 font-bold ${isMatched ? 'border-leaf bg-leaf text-white' : wrong === r ? 'animate-shake border-tomato bg-tomato-soft' : 'border-ink/20 bg-white'} ${left !== null && !isMatched ? 'hover:border-ink' : ''}`}
              >
                {r}
              </button>
            );
          })}
        </div>
      </div>
      {!done ? <p className="mt-3 text-sm text-muted">Tap a card on the left, then its partner on the right.</p> : null}
    </Frame>
  );
}

export function OrderActivity({ block, onDone }: { block: Block<'order'>; onDone: () => void }) {
  const [items, setItems] = useState(() => shuffled(block.items, block.id));
  const [checked, setChecked] = useState<boolean | null>(null);
  const [misses, setMisses] = useState(0);
  const move = (i: number, d: -1 | 1) => {
    const j = i + d;
    if (j < 0 || j >= items.length) return;
    const next = [...items];
    [next[i], next[j]] = [next[j]!, next[i]!];
    setItems(next);
    setChecked(null);
  };
  const check = () => {
    const ok = items.every((x, i) => x === block.items[i]);
    setChecked(ok);
    play(ok ? 'cheer' : 'wrong');
    if (ok) onDone();
    else setMisses((m) => m + 1);
  };
  const reveal = () => {
    setItems([...block.items]);
    setChecked(true);
    onDone();
  };
  return (
    <Frame kind="Put in order" emoji="🔢" prompt={block.prompt} done={checked === true}>
      <ol className="space-y-2">
        {items.map((it, i) => (
          <li
            key={it}
            className={`flex items-center gap-2 rounded-2xl border-2 bg-paper px-3 py-2 font-bold ${checked === false && it !== block.items[i] ? 'border-tomato' : checked ? 'border-leaf' : 'border-ink/20'}`}
          >
            <span className="grid h-7 w-7 shrink-0 place-items-center rounded-full bg-ink text-sm text-white">{i + 1}</span>
            <span className="flex-1">{it}</span>
            <button aria-label="Move up" className="rounded-lg px-2 text-xl disabled:opacity-20" disabled={i === 0 || !!checked} onClick={() => move(i, -1)}>
              ⬆️
            </button>
            <button aria-label="Move down" className="rounded-lg px-2 text-xl disabled:opacity-20" disabled={i === items.length - 1 || !!checked} onClick={() => move(i, 1)}>
              ⬇️
            </button>
          </li>
        ))}
      </ol>
      {!checked ? (
        <Button size="sm" tone="sky" className="mt-3" onClick={check}>
          Check my order
        </Button>
      ) : null}
      {checked === false ? <p className="mt-2 text-sm font-bold text-tomato">Some are in the wrong place (red). Try again!</p> : null}
      {misses >= 2 && !checked ? (
        <button type="button" className="mt-2 block text-sm font-bold text-sky underline" onClick={reveal}>
          🙋🏾 Show me the right order
        </button>
      ) : null}
    </Frame>
  );
}

export function SortActivity({ block, onDone }: { block: Block<'sort'>; onDone: () => void }) {
  const items = useMemo(() => shuffled(block.items, block.id), [block]);
  const [placed, setPlaced] = useState<Record<string, 0 | 1>>({});
  const [sel, setSel] = useState<string | null>(null);
  const [wrong, setWrong] = useState<number | null>(null);
  const remaining = items.filter((i) => placed[i.text] === undefined);
  const done = remaining.length === 0;

  const drop = (bin: 0 | 1) => {
    const it = items.find((i) => i.text === sel);
    if (!it) return;
    if (it.bin === bin) {
      const next = { ...placed, [it.text]: bin };
      setPlaced(next);
      setSel(null);
      play(Object.keys(next).length === items.length ? 'cheer' : 'right');
      if (Object.keys(next).length === items.length) onDone();
    } else {
      play('wrong');
      setWrong(bin);
      setTimeout(() => setWrong(null), 400);
    }
  };

  return (
    <Frame kind="Sort it out" emoji="🗂️" prompt={block.prompt} done={done}>
      <div className="flex min-h-12 flex-wrap gap-2">
        {remaining.map((it) => (
          <button key={it.text} onClick={() => setSel(it.text)} className={`rounded-full border-2 px-4 py-2 font-bold ${sel === it.text ? 'border-ink bg-sun' : 'border-ink/20 bg-paper'}`}>
            {it.text}
          </button>
        ))}
        {done ? <span className="font-bold text-leaf">All sorted! 🎉</span> : null}
      </div>
      <div className="mt-3 grid grid-cols-2 gap-3">
        {block.bins.map((b, i) => (
          <button
            key={b}
            onClick={() => drop(i as 0 | 1)}
            disabled={!sel}
            className={`min-h-28 rounded-2xl border-2 border-dashed p-3 text-left transition ${wrong === i ? 'animate-shake border-tomato bg-tomato-soft' : sel ? 'border-ink bg-sky-soft' : 'border-ink/25 bg-white'}`}
          >
            <div className="font-display text-lg font-bold">{b}</div>
            <div className="mt-2 flex flex-wrap gap-1">
              {items
                .filter((it) => placed[it.text] === i)
                .map((it) => (
                  <span key={it.text} className="rounded-full bg-leaf px-2 py-0.5 text-xs font-bold text-white">
                    {it.text}
                  </span>
                ))}
            </div>
          </button>
        ))}
      </div>
      {!done ? <p className="mt-2 text-sm text-muted">Tap a word, then tap the box it belongs in.</p> : null}
    </Frame>
  );
}

export function FillActivity({ block, onDone }: { block: Block<'fill'>; onDone: () => void }) {
  const [v, setV] = useState('');
  const [state, setState] = useState<'idle' | 'right' | 'wrong'>('idle');
  const [showHint, setShowHint] = useState(false);
  const [misses, setMisses] = useState(0);
  const norm = (s: string) => s.trim().toLowerCase();
  const check = () => {
    const ok = [block.answer, ...(block.accept ?? [])].map(norm).includes(norm(v));
    setState(ok ? 'right' : 'wrong');
    play(ok ? 'right' : 'wrong');
    if (ok) onDone();
    else {
      setShowHint(true);
      setMisses((m) => m + 1);
    }
  };
  // Nobody stays stuck: after two tries, the answer can be shown.
  const reveal = () => {
    setV(block.answer);
    setState('right');
    onDone();
  };
  const [before, after] = block.prompt.split('___');
  return (
    <Frame kind="Fill the blank" emoji="✏️" prompt="Fill in the missing word or number." done={state === 'right'}>
      <form
        className="flex flex-wrap items-center gap-2 font-display text-xl font-bold"
        onSubmit={(e) => {
          e.preventDefault();
          check();
        }}
      >
        <span>{before}</span>
        <input
          className={`${inputCls} !w-36 text-center ${state === 'wrong' ? 'animate-shake !border-tomato' : state === 'right' ? '!border-leaf bg-leaf-soft' : ''}`}
          value={v}
          disabled={state === 'right'}
          onChange={(e) => {
            setV(e.target.value);
            setState('idle');
          }}
          aria-label="Your answer"
        />
        <span>{after}</span>
        {state !== 'right' ? (
          <Button size="sm" tone="sky" disabled={!v.trim()}>
            Check
          </Button>
        ) : null}
      </form>
      {showHint && state !== 'right' ? <p className="mt-2 text-sm">💡 Hint: {block.hint}</p> : null}
      {misses >= 2 && state !== 'right' ? (
        <button type="button" className="mt-2 text-sm font-bold text-sky underline" onClick={reveal}>
          🙋🏾 Show me the answer
        </button>
      ) : null}
    </Frame>
  );
}

export function Flashcards({ block, onDone }: { block: Block<'flashcards'>; onDone: () => void }) {
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [seen, setSeen] = useState(new Set<number>());
  const card = block.cards[i]!;
  const flip = () => {
    setFlipped(!flipped);
    const s = new Set(seen).add(i);
    setSeen(s);
    if (s.size === block.cards.length) onDone();
  };
  return (
    <Frame kind="Flashcards" emoji="🃏" prompt="Tap the card to flip it." done={seen.size === block.cards.length}>
      <button
        onClick={flip}
        className={`grid h-40 w-full place-items-center rounded-3xl border-2 border-ink p-4 text-center font-display text-3xl font-extrabold shadow-[0_5px_0_0_#142050] transition ${flipped ? 'bg-teal text-white' : 'bg-sun-soft'}`}
      >
        {flipped ? card.back : card.front}
      </button>
      <div className="mt-3 flex items-center justify-between">
        <Button size="sm" tone="white" disabled={i === 0} onClick={() => (setI(i - 1), setFlipped(false))}>
          ← Back
        </Button>
        <span className="text-sm font-bold text-muted">
          {i + 1} / {block.cards.length}
        </span>
        <Button size="sm" tone="white" disabled={i === block.cards.length - 1} onClick={() => (setI(i + 1), setFlipped(false))}>
          Next →
        </Button>
      </div>
    </Frame>
  );
}
