'use client';

import Link from 'next/link';
import { LinkButton, Logo } from '@/components/ui';
import { useSession } from '@/lib/session';
import { homeFor } from '@/components/shell';

const PILLARS = [
  { emoji: '📚', title: 'Learn', text: 'Bite-size lessons with matching, sorting and story games built in.', tone: 'bg-sky-soft' },
  { emoji: '🎯', title: 'Quiz Arena', text: 'Timed quizzes graded on the server, with instant explanations.', tone: 'bg-tomato-soft' },
  { emoji: '🎮', title: 'Game Zone', text: 'Math Race, Typing Ninja and Word Hunter: practice that feels like play.', tone: 'bg-leaf-soft' },
  { emoji: '🍅', title: 'Business World', text: 'Run a tomato business for 8 weeks. Read the news, set prices, beat the rain.', tone: 'bg-sun-soft' },
  { emoji: '🛠️', title: 'Create Studio', text: 'Snap blocks together to make games and websites, then share them.', tone: 'bg-plum-soft' },
  { emoji: '🏫', title: 'For every centre', text: 'Schools, NGOs and clubs name their own branches, classes and roles.', tone: 'bg-white' },
];

export default function Landing() {
  const { user } = useSession();
  const start = user?.claims ? homeFor(user.claims.role) : '/signin/';
  return (
    <div className="dots min-h-screen">
      <header className="mx-auto flex max-w-6xl items-center justify-between px-5 py-5">
        <Logo />
        <div className="flex gap-2">
          <LinkButton href="/signup/" tone="white" size="sm" className="hidden sm:inline-flex">
            Start your organisation
          </LinkButton>
          <LinkButton href={start} size="sm">
            {user ? 'Open FuNPath' : 'Sign in'}
          </LinkButton>
        </div>
      </header>

      <section className="mx-auto grid max-w-6xl items-center gap-10 px-5 pt-6 pb-16 md:grid-cols-2 md:pt-14">
        <div>
          <div className="inline-block rotate-[-2deg] rounded-full border-2 border-ink bg-white px-3 py-1 text-sm font-bold shadow-[0_3px_0_0_#142050]">
            🇬🇭 Made for learners from KG to adult
          </div>
          <h1 className="mt-5 text-5xl leading-[1.02] font-extrabold md:text-7xl">
            Learn. Play.
            <br />
            <span className="relative inline-block">
              <span className="relative z-10">Create.</span>
              <span className="absolute inset-x-0 bottom-1 -z-0 h-4 rounded bg-sun md:h-6" />
            </span>{' '}
            Share.
            <br />
            <span className="text-tomato">Build.</span>
          </h1>
          <p className="mt-5 max-w-md text-lg text-muted">
            FuNPath walks every learner along a path: from first lessons to quizzes, games, their own creations and, one day, their own business.
          </p>
          <div className="mt-7 flex flex-wrap gap-3">
            <LinkButton href={start} size="lg">
              {user?.claims ? 'Continue →' : 'Sign in →'}
            </LinkButton>
            <LinkButton href="/signup/" size="lg" tone="white">
              Open a school or family account
            </LinkButton>
          </div>
          <p className="mt-3 text-sm text-muted">Works offline on low-cost phones. No child needs an email address.</p>
        </div>

        <div className="relative mx-auto w-full max-w-md">
          <div className="absolute -top-6 -left-4 animate-float text-6xl">🍊</div>
          <div className="absolute -right-2 -bottom-6 animate-float text-6xl" style={{ animationDelay: '1.2s' }}>
            🚀
          </div>
          <div className="rotate-2 rounded-[32px] border-2 border-ink bg-white p-5 shadow-[0_10px_0_0_#142050]">
            <div className="kente h-2 rounded-full" />
            <div className="mt-4 flex items-center justify-between">
              <div>
                <div className="text-sm text-muted">Good morning,</div>
                <div className="font-display text-2xl font-bold">Kofi 👋🏾</div>
              </div>
              <div className="rounded-2xl border-2 border-ink bg-sun px-3 py-1 font-display font-bold">⭐ 340 XP</div>
            </div>
            <div className="mt-4 grid grid-cols-2 gap-3">
              {[
                ['🍊', 'Fractions', 'bg-sky-soft'],
                ['🏎️', 'Math Race', 'bg-leaf-soft'],
                ['🍅', 'Week 4', 'bg-tomato-soft'],
                ['🧺', 'My game', 'bg-plum-soft'],
              ].map(([e, t, c]) => (
                <div key={t} className={`rounded-2xl border-2 border-ink/80 p-3 ${c}`}>
                  <div className="text-3xl">{e}</div>
                  <div className="mt-1 font-bold">{t}</div>
                </div>
              ))}
            </div>
            <div className="mt-4 rounded-2xl border-2 border-ink/80 bg-sun-soft p-3 text-sm">
              <b>📰 This week:</b> Heavy rain cuts tomato supply. Buy prices +25%!
            </div>
          </div>
        </div>
      </section>

      <div className="kente h-3" />

      <section className="mx-auto max-w-6xl px-5 py-16">
        <h2 className="text-center text-4xl font-extrabold">One path, six adventures</h2>
        <div className="mt-10 grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {PILLARS.map((p, i) => (
            <div key={p.title} className={`rounded-[28px] border-2 border-ink p-6 shadow-[0_5px_0_0_#142050] ${p.tone}`} style={{ rotate: `${(i % 3) - 1}deg` }}>
              <div className="text-5xl">{p.emoji}</div>
              <h3 className="mt-3 text-2xl font-bold">{p.title}</h3>
              <p className="mt-1 text-muted">{p.text}</p>
            </div>
          ))}
        </div>
      </section>

      <section className="mx-auto max-w-6xl px-5 pb-20">
        <div className="grid gap-6 rounded-[32px] border-2 border-ink bg-ink p-8 text-white md:grid-cols-3">
          <div>
            <div className="text-4xl">🛡️</div>
            <h3 className="mt-2 text-xl font-bold">Safe by design</h3>
            <p className="mt-1 text-white/70">No direct messages between learners. Teachers approve every shared project. Real names never appear in public.</p>
          </div>
          <div>
            <div className="text-4xl">🏆</div>
            <h3 className="mt-2 text-xl font-bold">Fair scores</h3>
            <p className="mt-1 text-white/70">The server grades every quiz and replays every game. A tampered score simply does not count.</p>
          </div>
          <div>
            <div className="text-4xl">📶</div>
            <h3 className="mt-2 text-xl font-bold">Light on data</h3>
            <p className="mt-1 text-white/70">Install it like an app. Lessons and games keep working when the connection drops.</p>
          </div>
        </div>
      </section>

      <footer className="border-t-2 border-ink/10 py-8 text-center text-sm text-muted">
        <Logo height={22} className="align-middle" /> · Learn. Play. Create. Share. Build. ·{' '}
        <Link className="underline" href="/signin/">
          Sign in
        </Link>
      </footer>
    </div>
  );
}
