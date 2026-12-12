'use client';

import Link from 'next/link';
import { useEffect, useState, type ButtonHTMLAttributes, type ReactNode } from 'react';
import { play } from '@/lib/fun';

type Tone = 'sun' | 'leaf' | 'tomato' | 'sky' | 'plum' | 'ink' | 'white';

const TONE: Record<Tone, string> = {
  sun: 'bg-sun text-ink',
  leaf: 'bg-leaf text-white',
  tomato: 'bg-tomato text-white',
  sky: 'bg-sky text-white',
  plum: 'bg-plum text-white',
  ink: 'bg-ink text-white',
  white: 'bg-white text-ink',
};

const SOFT: Record<Tone, string> = {
  sun: 'bg-sun-soft text-ink',
  leaf: 'bg-leaf-soft text-leaf',
  tomato: 'bg-tomato-soft text-tomato',
  sky: 'bg-sky-soft text-sky',
  plum: 'bg-plum-soft text-plum',
  ink: 'bg-ink/10 text-ink',
  white: 'bg-white text-ink',
};

export function Button({
  tone = 'sun',
  size = 'md',
  className = '',
  busy,
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { tone?: Tone; size?: 'sm' | 'md' | 'lg'; busy?: boolean }) {
  const sz = size === 'sm' ? 'px-3 py-1.5 text-sm' : size === 'lg' ? 'px-7 py-3.5 text-lg' : 'px-5 py-2.5';
  return (
    <button
      {...rest}
      disabled={rest.disabled || busy}
      className={`btn-pop inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-ink font-display font-bold disabled:cursor-not-allowed disabled:opacity-50 ${TONE[tone]} ${sz} ${className}`}
    >
      {busy ? <span className="inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent" /> : null}
      {children}
    </button>
  );
}

export function LinkButton({ href, tone = 'sun', size = 'md', className = '', children }: { href: string; tone?: Tone; size?: 'sm' | 'md' | 'lg'; className?: string; children: ReactNode }) {
  const sz = size === 'sm' ? 'px-3 py-1.5 text-sm' : size === 'lg' ? 'px-7 py-3.5 text-lg' : 'px-5 py-2.5';
  return (
    <Link href={href} className={`btn-pop inline-flex items-center justify-center gap-2 rounded-2xl border-2 border-ink font-display font-bold ${TONE[tone]} ${sz} ${className}`}>
      {children}
    </Link>
  );
}

export function Card({ className = '', children, tone }: { className?: string; children: ReactNode; tone?: Tone }) {
  return <div className={`rounded-[var(--radius-blob)] border-2 border-ink/90 p-5 shadow-[var(--shadow-card)] ${tone ? SOFT[tone] : 'bg-white'} ${className}`}>{children}</div>;
}

export function Pill({ tone = 'ink', children, className = '' }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-bold ${SOFT[tone]} ${className}`}>{children}</span>;
}

export function Field({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-bold">{label}</span>
      {children}
      {hint ? <span className="mt-1 block text-xs text-muted">{hint}</span> : null}
    </label>
  );
}

export const inputCls = 'w-full rounded-xl border-2 border-ink/20 bg-white px-3 py-2 outline-none focus:border-sky';

export function Coins({ units, className = '' }: { units: number; className?: string }) {
  const sign = units < 0 ? '−' : '';
  const abs = Math.abs(units);
  return (
    <span className={`font-display font-bold tabular-nums ${className}`}>
      {sign}
      {Math.floor(abs / 100)}
      <span className="opacity-60">.{String(abs % 100).padStart(2, '0')}</span>
    </span>
  );
}

export function ProgressBar({ value, max, tone = 'leaf' }: { value: number; max: number; tone?: Tone }) {
  const pct = max > 0 ? Math.min(100, Math.round((value / max) * 100)) : 0;
  return (
    <div className="h-3 w-full overflow-hidden rounded-full border-2 border-ink/80 bg-white" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
      <div className={`h-full ${TONE[tone]} transition-all duration-500`} style={{ width: `${pct}%` }} />
    </div>
  );
}

export function Ring({ value, size = 64, label }: { value: number; size?: number; label?: string }) {
  const r = (size - 10) / 2;
  const c = 2 * Math.PI * r;
  const color = value >= 80 ? 'var(--color-leaf)' : value >= 50 ? 'var(--color-sun)' : 'var(--color-tomato)';
  return (
    <div className="relative inline-grid place-items-center" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="#eee6d6" strokeWidth="8" />
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke={color} strokeWidth="8" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - value / 100)} />
      </svg>
      <span className="absolute font-display text-sm font-bold">{label ?? `${value}%`}</span>
    </div>
  );
}

export function Empty({ emoji, title, children }: { emoji: string; title: string; children?: ReactNode }) {
  return (
    <div className="rounded-[var(--radius-blob)] border-2 border-dashed border-ink/25 p-8 text-center">
      <div className="text-4xl">{emoji}</div>
      <div className="mt-2 font-display text-lg font-bold">{title}</div>
      {children ? <div className="mt-1 text-sm text-muted">{children}</div> : null}
    </div>
  );
}

export function ComingSoon({ emoji, title, milestone, children }: { emoji: string; title: string; milestone: string; children: ReactNode }) {
  return (
    <Card className="dots relative overflow-hidden">
      <Pill tone="plum" className="absolute top-4 right-4">Coming soon · {milestone}</Pill>
      <div className="text-5xl">{emoji}</div>
      <h2 className="mt-3 text-2xl font-bold">{title}</h2>
      <p className="mt-1 max-w-xl text-muted">{children}</p>
    </Card>
  );
}

export function Toast({ message, tone = 'leaf', onDone }: { message: string | null; tone?: Tone; onDone: () => void }) {
  useEffect(() => {
    if (!message) return;
    const t = setTimeout(onDone, 3500);
    return () => clearTimeout(t);
  }, [message, onDone]);
  if (!message) return null;
  return (
    <div className={`animate-pop fixed bottom-6 left-1/2 z-50 -translate-x-1/2 rounded-2xl border-2 border-ink px-5 py-3 font-bold shadow-[var(--shadow-pop)] ${TONE[tone]}`} role="status">
      {message}
    </div>
  );
}

export function ErrorNote({ error }: { error: string | null }) {
  if (!error) return null;
  // With no connection the server's message means nothing to a child: say what is going on.
  const offline = typeof navigator !== 'undefined' && navigator.onLine === false;
  const text = offline ? '📶 No internet right now. This needs a connection. Try again when you are back online.' : error;
  return <div className="animate-shake rounded-xl border-2 border-tomato bg-tomato-soft px-3 py-2 text-sm font-bold text-tomato" role="alert">{text}</div>;
}

const CONFETTI = ['#FFC83D', '#0E9384', '#F26D0F', '#2F80ED', '#7B4BD6'];

export function Confetti({ show }: { show: boolean }) {
  const [pieces] = useState(() =>
    Array.from({ length: 60 }, (_, i) => ({ left: Math.random() * 100, delay: Math.random() * 0.8, dur: 2 + Math.random() * 1.5, color: CONFETTI[i % CONFETTI.length], size: 6 + Math.random() * 8 })),
  );
  useEffect(() => {
    if (show) play('cheer');
  }, [show]);
  if (!show) return null;
  return (
    <div className="pointer-events-none fixed inset-0 z-40 overflow-hidden" aria-hidden>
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

/** The FuNPath logo: path-and-star icon with the orange "FuN" / navy "Path" wordmark. */
export function Logo({ className = '', variant = 'full', onDark = false, height = 36 }: { className?: string; variant?: 'full' | 'icon'; onDark?: boolean; height?: number }) {
  if (variant === 'icon') {
    // eslint-disable-next-line @next/next/no-img-element
    return <img src="/brand/funpath-icon.png" alt="FuNPath" width={height} height={height} className={`inline-block rounded-[22%] ${className}`} />;
  }
  return (
    // eslint-disable-next-line @next/next/no-img-element
    <img
      src={onDark ? '/brand/funpath-logo-on-dark.png' : '/brand/funpath-logo.png'}
      alt="FuNPath"
      height={height}
      style={{ height, width: 'auto' }}
      className={`inline-block ${className}`}
    />
  );
}

export function SectionTitle({ emoji, title, children }: { emoji: string; title: string; children?: ReactNode }) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <h1 className="flex items-center gap-3 text-3xl font-extrabold md:text-4xl">
        <span className="animate-float inline-block">{emoji}</span> {title}
      </h1>
      {children}
    </div>
  );
}

export function timeAgo(ms: number): string {
  const s = Math.round((Date.now() - ms) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  return `${Math.round(s / 86400)} d ago`;
}

export function dueLabel(ms: number): string {
  const d = Math.round((ms - Date.now()) / 86_400_000);
  if (d < 0) return 'Overdue';
  if (d === 0) return 'Due today';
  if (d === 1) return 'Due tomorrow';
  return `Due in ${d} days`;
}
