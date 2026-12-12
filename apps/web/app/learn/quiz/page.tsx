'use client';

import { catalogQuiz, type Quiz, type QuizResult } from '@funpath/shared';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { LearnerShell } from '@/components/shell';
import { Button, Card, Confetti, ErrorNote, inputCls, LinkButton, Pill, ProgressBar, Ring } from '@/components/ui';
import { useLearner } from '@/lib/learner';
import { useDoc, useParam, useSession } from '@/lib/session';
import { AutoReadProvider, SpeakButton } from '@/components/fun';

type Answer = string | number | string[];

export default function QuizPage() {
  return (
    <LearnerShell>
      <AutoReadProvider>
        <Player />
      </AutoReadProvider>
    </LearnerShell>
  );
}

function Player() {
  const id = useParam('id');
  const classId = useParam('class');
  const me = useLearner();
  const { backend } = useSession();
  const orgQuiz = useDoc<Quiz>(me && id ? `orgs/${me.orgId}/quizzes/${id}` : null);
  // Starter quizzes added after the school signed up come from the catalog.
  // Only once we know who is signed in and the school has no copy of it.
  const quiz = !me ? undefined : orgQuiz === null && id ? (catalogQuiz(id)?.quiz ?? null) : orgQuiz;
  const [attempt, setAttempt] = useState<{ attemptId: string; startedAt: number; timeLimit: number } | null>(null);
  const [answers, setAnswers] = useState<Record<string, Answer>>({});
  const [index, setIndex] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [result, setResult] = useState<(QuizResult & { xp: number; newBadges: string[] }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!attempt || result) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [attempt, result]);

  const remaining = attempt && attempt.timeLimit ? Math.max(0, attempt.timeLimit - Math.floor((now - attempt.startedAt) / 1000)) : null;

  const submit = async () => {
    if (!attempt || !quiz || busy) return;
    setBusy(true);
    setError(null);
    try {
      const r = await backend!.call('submitQuiz', { orgId: me!.orgId, quizId: quiz.id, attemptId: attempt.attemptId, answers });
      setResult(r);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  useEffect(() => {
    if (remaining === 0 && !result) void submit();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining]);

  if (!quiz) return null;

  if (!attempt) {
    return (
      <div className="mx-auto max-w-xl pt-6 text-center">
        <div className="animate-float text-8xl">{quiz.emoji}</div>
        <h1 className="mt-4 text-4xl font-extrabold">{quiz.title}</h1>
        <div className="mt-3 flex justify-center gap-2">
          <Pill tone="sky">{quiz.subject}</Pill>
          <Pill>{quiz.level}</Pill>
          <Pill tone="sun">{quiz.questions.length} questions</Pill>
          <Pill tone={quiz.mode === 'exam' ? 'tomato' : 'leaf'}>{quiz.mode === 'exam' ? 'Exam' : 'Practice'}</Pill>
        </div>
        <Card className="mt-6 text-left">
          <ul className="space-y-2 font-bold">
            <li>⏱ {quiz.timeLimit ? `${Math.round(quiz.timeLimit / 60)} minutes. The clock runs on the server.` : 'No timer: take your time.'}</li>
            <li>🧠 Answers and explanations appear when you finish.</li>
            <li>⭐ Earn XP for every quiz. Beat your best score!</li>
          </ul>
        </Card>
        <ErrorNote error={error} />
        <Button
          size="lg"
          className="mt-6"
          busy={busy}
          onClick={async () => {
            setBusy(true);
            try {
              const a = await backend!.call('startQuiz', { orgId: me!.orgId, quizId: quiz.id, classId: classId ?? undefined });
              setAttempt(a);
              setNow(Date.now());
            } catch (e) {
              setError((e as Error).message);
            } finally {
              setBusy(false);
            }
          }}
        >
          Start quiz 🚀
        </Button>
      </div>
    );
  }

  if (result) {
    return (
      <div className="mx-auto max-w-3xl">
        <Confetti show={result.percent >= 70} />
        <div className="rounded-[32px] border-2 border-ink bg-ink p-8 text-center text-white">
          <div className="inline-block rounded-full bg-white p-2">
            <Ring value={result.percent} size={110} />
          </div>
          <h1 className="mt-3 text-4xl font-extrabold">{result.percent >= 90 ? 'Superstar! 🌟' : result.percent >= 70 ? 'Great job! 🎉' : result.percent >= 40 ? 'Good try! 💪' : 'Keep practising! 📚'}</h1>
          <p className="mt-1 text-white/80">
            {result.score} of {result.maxScore} points · +{result.xp} XP {result.late ? '· submitted after the time limit' : ''}
          </p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <LinkButton href="/learn/quizzes/" tone="white">
              Back to the Arena
            </LinkButton>
            <Button tone="sun" onClick={() => location.reload()}>
              Try again ↻
            </Button>
          </div>
        </div>
        <h2 className="mt-8 mb-3 text-2xl font-extrabold">Let&apos;s review</h2>
        <div className="space-y-3">
          {quiz.questions.map((q, i) => {
            const g = result.questions.find((x) => x.id === q.id)!;
            const show = (v: unknown) => (Array.isArray(v) ? v.join(', ') : v === null || v === undefined || v === '' ? '—' : String(v));
            return (
              <div key={q.id} className={`rounded-2xl border-2 p-4 ${g.correct ? 'border-leaf bg-leaf-soft/50' : 'border-tomato/60 bg-tomato-soft/50'}`}>
                <div className="flex gap-3">
                  <span className="text-2xl">{g.correct ? '✅' : '❌'}</span>
                  <div>
                    <div className="font-bold">
                      {i + 1}. {q.prompt}
                    </div>
                    <div className="mt-1 text-sm">
                      Your answer: <b>{show(g.given)}</b>
                      {!g.correct ? (
                        <>
                          {' '}
                          · Correct: <b>{show(g.answer)}</b>
                        </>
                      ) : null}
                    </div>
                    <div className="mt-1 text-sm text-muted">💡 {g.explain}</div>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  const q = quiz.questions[index]!;
  const a = answers[q.id];
  const set = (v: Answer) => setAnswers({ ...answers, [q.id]: v });
  const answeredCount = Object.keys(answers).length;
  const last = index === quiz.questions.length - 1;

  return (
    <div className="mx-auto max-w-3xl">
      <div className="flex items-center gap-3">
        <Link href="/learn/quizzes/" className="text-2xl">
          ✕
        </Link>
        <div className="flex-1">
          <ProgressBar value={index + 1} max={quiz.questions.length} tone="sky" />
        </div>
        {remaining !== null ? (
          <span className={`rounded-xl border-2 border-ink px-3 py-1 font-display text-lg font-bold tabular-nums ${remaining < 30 ? 'animate-pulse bg-tomato text-white' : 'bg-white'}`}>
            ⏱ {Math.floor(remaining / 60)}:{String(remaining % 60).padStart(2, '0')}
          </span>
        ) : null}
      </div>

      <div key={q.id} className="animate-pop mt-6 rounded-[32px] border-2 border-ink bg-white p-6 shadow-[0_6px_0_0_#142050] md:p-8">
        <div className="flex items-center justify-between">
          <Pill tone="plum">
            Question {index + 1} of {quiz.questions.length}
          </Pill>
          <Pill tone="sun">
            {q.points} {q.points === 1 ? 'point' : 'points'}
          </Pill>
        </div>
        <h2 className="mt-4 flex items-start gap-3 text-2xl leading-snug font-extrabold md:text-3xl">
          <span className="flex-1">{q.prompt}</span>
          <SpeakButton text={[q.prompt, ...(q.options ?? [])].join('? ... ')} />
        </h2>
        {q.type === 'multi' ? <p className="mt-1 text-sm font-bold text-muted">Choose all that apply.</p> : null}

        <div className="mt-6">
          {q.type === 'single' || q.type === 'trueFalse' ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {q.options!.map((o, i) => (
                <button
                  key={o}
                  onClick={() => set(o)}
                  className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-4 text-left text-lg font-bold transition ${a === o ? 'border-ink bg-sun shadow-[0_3px_0_0_#142050]' : 'border-ink/20 bg-paper hover:border-ink'}`}
                >
                  <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg border-2 border-ink bg-white text-sm">{'ABCDEF'[i]}</span>
                  {o}
                </button>
              ))}
            </div>
          ) : q.type === 'multi' ? (
            <div className="grid gap-3 sm:grid-cols-2">
              {q.options!.map((o) => {
                const list = Array.isArray(a) ? a : [];
                const on = list.includes(o);
                return (
                  <button
                    key={o}
                    onClick={() => set(on ? list.filter((x) => x !== o) : [...list, o])}
                    className={`flex items-center gap-3 rounded-2xl border-2 px-4 py-4 text-left text-lg font-bold ${on ? 'border-ink bg-teal text-white' : 'border-ink/20 bg-paper hover:border-ink'}`}
                  >
                    <span className="grid h-7 w-7 place-items-center rounded-md border-2 border-current">{on ? '✓' : ''}</span>
                    {o}
                  </button>
                );
              })}
            </div>
          ) : (
            <input
              autoFocus
              className={`${inputCls} !py-4 text-center font-display text-3xl`}
              inputMode={q.type === 'number' ? 'decimal' : 'text'}
              placeholder={q.type === 'number' ? '0' : 'Type your answer'}
              value={(a as string | number | undefined) ?? ''}
              onChange={(e) => set(e.target.value)}
              onKeyDown={(e) => e.key === 'Enter' && !last && setIndex(index + 1)}
            />
          )}
        </div>
      </div>

      <ErrorNote error={error} />
      <div className="mt-6 flex items-center justify-between">
        <Button tone="white" disabled={index === 0} onClick={() => setIndex(index - 1)}>
          ← Back
        </Button>
        <div className="hidden gap-1 sm:flex">
          {quiz.questions.map((x, i) => (
            <button key={x.id} onClick={() => setIndex(i)} className={`h-3 w-3 rounded-full ${i === index ? 'bg-ink' : answers[x.id] !== undefined ? 'bg-teal' : 'bg-ink/15'}`} aria-label={`Question ${i + 1}`} />
          ))}
        </div>
        {last ? (
          <Button tone="leaf" busy={busy} onClick={submit}>
            Submit ({answeredCount}/{quiz.questions.length}) ✓
          </Button>
        ) : (
          <Button onClick={() => setIndex(index + 1)}>Next →</Button>
        )}
      </div>
    </div>
  );
}
