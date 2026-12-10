'use client';

import { GHANA_LEVELS, SUBJECTS, type Quiz, type QuizKey, type QuizQuestion } from '@funpath/shared';
import { useState } from 'react';
import { TeacherShell } from '@/components/shell';
import { Button, Card, ErrorNote, Field, inputCls, Pill, SectionTitle, Toast } from '@/components/ui';
import { useDoc, useList, useSession } from '@/lib/session';
import { attempt, useStaff } from '@/lib/staff';

export default function QuizBankPage() {
  return (
    <TeacherShell>
      <QuizBank />
    </TeacherShell>
  );
}

const TYPE_LABEL: Record<QuizQuestion['type'], string> = {
  single: 'One answer',
  multi: 'Pick all',
  trueFalse: 'True / false',
  number: 'Number',
  short: 'Short word',
};

function QuizBank() {
  const s = useStaff();
  const quizzes = useList<Quiz>(s ? `orgs/${s.orgId}/quizzes` : null);
  const [subject, setSubject] = useState<string>('All');
  const [open, setOpen] = useState<string | null>(null);
  const [building, setBuilding] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  if (!s) return null;
  const shown = (quizzes ?? []).filter((q) => subject === 'All' || q.data.subject === subject).sort((a, b) => a.data.title.localeCompare(b.data.title));

  return (
    <div className="mx-auto max-w-6xl">
      <SectionTitle emoji="🎯" title="Quiz bank">
        <Button onClick={() => setBuilding((v) => !v)}>{building ? 'Close builder' : '＋ Write a quiz'}</Button>
      </SectionTitle>
      <p className="-mt-3 mb-5 text-muted">
        {quizzes?.length ?? 0} quizzes ready to assign. Learners never receive the answers: the server marks every quiz, and answer keys are visible to staff only.
      </p>
      {building ? (
        <Builder
          orgId={s.orgId}
          onDone={(m) => {
            setBuilding(false);
            setToast(m);
          }}
        />
      ) : null}
      <div className="mb-5 flex flex-wrap gap-2">
        {['All', ...SUBJECTS].map((x) => (
          <button key={x} onClick={() => setSubject(x)} className={`rounded-full border-2 px-3 py-1 text-sm font-bold ${subject === x ? 'border-ink bg-ink text-white' : 'border-ink/20 bg-white'}`}>
            {x}
          </button>
        ))}
      </div>
      <div className="grid gap-4 md:grid-cols-2">
        {shown.map((q) => (
          <Card key={q.id} className="!p-4">
            <button className="flex w-full items-center gap-3 text-left" onClick={() => setOpen(open === q.id ? null : q.id)}>
              <span className="text-4xl">{q.data.emoji}</span>
              <span className="flex-1">
                <span className="block font-display text-lg font-bold">{q.data.title}</span>
                <span className="text-xs text-muted">
                  {q.data.subject} · {q.data.level} · {q.data.questions.length} questions · {q.data.timeLimit ? `${Math.round(q.data.timeLimit / 60)} min` : 'untimed'}
                </span>
              </span>
              <Pill tone={q.data.mode === 'exam' ? 'tomato' : 'leaf'}>{q.data.mode}</Pill>
            </button>
            {open === q.id ? <QuizDetail orgId={s.orgId} quiz={q.data} /> : null}
          </Card>
        ))}
      </div>
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}

function QuizDetail({ orgId, quiz }: { orgId: string; quiz: Quiz }) {
  const keys = useDoc<{ keys: Record<string, QuizKey> }>(`orgs/${orgId}/quizzes/${quiz.id}/keys/answers`);
  const fmt = (k?: QuizKey) => (k ? (Array.isArray(k.answer) ? k.answer.join(', ') : String(k.answer)) : '…');
  return (
    <ol className="mt-4 space-y-2 border-t-2 border-dashed border-ink/10 pt-3 text-sm">
      {quiz.questions.map((qq, i) => (
        <li key={qq.id} className="rounded-xl bg-paper p-3">
          <div className="flex gap-2">
            <b>{i + 1}.</b>
            <span className="flex-1">{qq.prompt}</span>
            <Pill tone="ink">{TYPE_LABEL[qq.type]}</Pill>
          </div>
          <div className="mt-1 text-xs">
            <span className="font-bold text-leaf">✓ {fmt(keys?.keys[qq.id])}</span>
            {keys?.keys[qq.id]?.explain ? <span className="text-muted"> · {keys.keys[qq.id]!.explain}</span> : null}
          </div>
        </li>
      ))}
    </ol>
  );
}

interface Draft {
  type: 'single' | 'trueFalse' | 'number' | 'short';
  prompt: string;
  options: string[];
  answer: string;
  explain: string;
}

const blank = (): Draft => ({ type: 'single', prompt: '', options: ['', '', '', ''], answer: '', explain: '' });

function Builder({ orgId, onDone }: { orgId: string; onDone: (m: string) => void }) {
  const { backend } = useSession();
  const [title, setTitle] = useState('');
  const [subject, setSubject] = useState<string>('Maths');
  const [level, setLevel] = useState<string>('JHS1');
  const [emoji, setEmoji] = useState('🧠');
  const [minutes, setMinutes] = useState(5);
  const [qs, setQs] = useState<Draft[]>([blank()]);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = (i: number, d: Partial<Draft>) => setQs(qs.map((q, j) => (j === i ? { ...q, ...d } : q)));

  const problems = qs
    .map((q, i) => {
      if (!q.prompt.trim()) return `Question ${i + 1} needs a question.`;
      if (q.type === 'single' && q.options.filter((o) => o.trim()).length < 2) return `Question ${i + 1} needs at least two options.`;
      if (!q.answer.trim()) return `Question ${i + 1} needs the right answer.`;
      if (q.type === 'number' && Number.isNaN(Number(q.answer))) return `Question ${i + 1}: the answer must be a number.`;
      return null;
    })
    .filter(Boolean);

  const save = async () => {
    if (!backend) return;
    if (problems.length) return setError(problems[0]!);
    const id = `t-${title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'quiz'}-${Math.random().toString(36).slice(2, 6)}`;
    const questions: QuizQuestion[] = [];
    const keys: Record<string, QuizKey> = {};
    qs.forEach((q, i) => {
      const qid = `q${i + 1}`;
      const options = q.type === 'single' ? q.options.map((o) => o.trim()).filter(Boolean) : q.type === 'trueFalse' ? ['True', 'False'] : undefined;
      questions.push({ id: qid, type: q.type, prompt: q.prompt.trim(), ...(options ? { options } : {}), points: 1 });
      keys[qid] = {
        answer: q.type === 'number' ? Number(q.answer) : q.answer.trim(),
        explain: q.explain.trim() || 'Well done!',
        ...(q.type === 'number' ? { tolerance: 0.001 } : {}),
        ...(q.type === 'short' ? { accept: [] } : {}),
      };
    });
    const quiz: Quiz = { id, title: title.trim(), subject, level, emoji, mode: 'practice', timeLimit: minutes * 60, questions };
    setBusy(true);
    setError(null);
    const r = await attempt(() => backend.call('saveQuiz', { orgId, quiz, keys }), setError);
    setBusy(false);
    if (r) onDone(`"${quiz.title}" is in the quiz bank 🎯`);
  };

  return (
    <Card tone="sun" className="animate-pop mb-6">
      <h2 className="text-xl font-bold">Write a quiz</h2>
      <div className="mt-3 grid gap-3 md:grid-cols-5">
        <div className="md:col-span-2">
          <Field label="Title">
            <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Ghana's regions" />
          </Field>
        </div>
        <Field label="Subject">
          <select className={inputCls} value={subject} onChange={(e) => setSubject(e.target.value)}>
            {SUBJECTS.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </Field>
        <Field label="Level">
          <select className={inputCls} value={level} onChange={(e) => setLevel(e.target.value)}>
            {GHANA_LEVELS.map((x) => (
              <option key={x}>{x}</option>
            ))}
          </select>
        </Field>
        <div className="grid grid-cols-2 gap-2">
          <Field label="Emoji">
            <input className={inputCls} value={emoji} maxLength={4} onChange={(e) => setEmoji(e.target.value)} />
          </Field>
          <Field label="Minutes">
            <input type="number" className={inputCls} value={minutes} min={0} max={60} onChange={(e) => setMinutes(Number(e.target.value))} />
          </Field>
        </div>
      </div>

      <div className="mt-5 space-y-4">
        {qs.map((q, i) => (
          <div key={i} className="rounded-2xl border-2 border-ink/15 bg-white p-4">
            <div className="flex flex-wrap items-center gap-2">
              <b className="font-display text-lg">Q{i + 1}</b>
              {(['single', 'trueFalse', 'number', 'short'] as const).map((t) => (
                <button
                  key={t}
                  onClick={() => set(i, { type: t, answer: t === 'trueFalse' ? 'True' : '' })}
                  className={`rounded-full border-2 px-2.5 py-0.5 text-xs font-bold ${q.type === t ? 'border-ink bg-ink text-white' : 'border-ink/20'}`}
                >
                  {TYPE_LABEL[t]}
                </button>
              ))}
              <span className="flex-1" />
              {qs.length > 1 ? (
                <button className="text-xs font-bold text-tomato" onClick={() => setQs(qs.filter((_, j) => j !== i))}>
                  Remove
                </button>
              ) : null}
            </div>
            <input className={`${inputCls} mt-2`} value={q.prompt} onChange={(e) => set(i, { prompt: e.target.value })} placeholder="Type the question" />
            {q.type === 'single' ? (
              <div className="mt-2 grid gap-2 sm:grid-cols-2">
                {q.options.map((o, k) => (
                  <label key={k} className="flex items-center gap-2">
                    <input type="radio" name={`ans-${i}`} checked={!!o && q.answer === o} onChange={() => set(i, { answer: o })} title="Mark as the right answer" />
                    <input
                      className={inputCls}
                      value={o}
                      onChange={(e) => {
                        const options = q.options.map((x, j) => (j === k ? e.target.value : x));
                        set(i, { options, answer: q.answer === o ? e.target.value : q.answer });
                      }}
                      placeholder={`Option ${k + 1}`}
                    />
                  </label>
                ))}
                <div className="text-xs text-muted sm:col-span-2">Tick the circle next to the right answer.</div>
              </div>
            ) : q.type === 'trueFalse' ? (
              <div className="mt-2 flex gap-2">
                {['True', 'False'].map((t) => (
                  <button key={t} onClick={() => set(i, { answer: t })} className={`rounded-xl border-2 px-4 py-1.5 font-bold ${q.answer === t ? 'border-ink bg-leaf text-white' : 'border-ink/20'}`}>
                    {t}
                  </button>
                ))}
              </div>
            ) : (
              <input className={`${inputCls} mt-2`} value={q.answer} onChange={(e) => set(i, { answer: e.target.value })} placeholder={q.type === 'number' ? 'Right answer, e.g. 42' : 'Right answer, e.g. Kumasi'} />
            )}
            <input className={`${inputCls} mt-2 text-sm`} value={q.explain} onChange={(e) => set(i, { explain: e.target.value })} placeholder="Why? (shown to learners after they submit)" />
          </div>
        ))}
      </div>
      <div className="mt-4 flex flex-wrap items-center gap-3">
        <Button tone="white" onClick={() => setQs([...qs, blank()])}>
          ＋ Add question
        </Button>
        <Button tone="leaf" busy={busy} disabled={!title.trim()} onClick={save}>
          💾 Save to quiz bank
        </Button>
        <ErrorNote error={error} />
      </div>
    </Card>
  );
}
