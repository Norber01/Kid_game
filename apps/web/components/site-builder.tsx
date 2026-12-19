'use client';

/**
 * Website builder: a page is a list of sections saved as JSON and rendered by
 * FuNPath itself, so beginners never write raw HTML and nothing is hosted elsewhere.
 */
import { useRef, useState } from 'react';
import { MAX_SITE_PHOTOS, MAX_SITE_PHOTO_CHARS, isSitePhoto } from '@funpath/shared';
import { Button, inputCls } from './ui';

export type Section =
  | { type: 'hero'; heading: string; text: string; emoji: string }
  | { type: 'text'; heading: string; text: string }
  | { type: 'list'; heading: string; items: string[] }
  /** photo: the learner's own picture, shrunk in the browser to a small JPEG data URL. */
  | { type: 'image'; emoji: string; caption: string; photo?: string }
  | { type: 'button'; text: string };

export interface SiteData {
  version: 1;
  theme: keyof typeof THEMES;
  sections: Section[];
}

export const THEMES = {
  sunset: { name: '🌅 Sunset', bg: 'linear-gradient(160deg,#FF7A1A,#FFC83D)', card: '#FFFFFF', ink: '#142050', accent: '#142050' },
  ocean: { name: '🌊 Ocean', bg: 'linear-gradient(160deg,#14B8A6,#2563EB)', card: '#FFFFFF', ink: '#142050', accent: '#FF7A1A' },
  night: { name: '🌙 Night', bg: 'linear-gradient(160deg,#142050,#3B2A7A)', card: '#1E2B66', ink: '#FFFFFF', accent: '#FFC83D' },
  forest: { name: '🌳 Forest', bg: 'linear-gradient(160deg,#0E9384,#9AD66B)', card: '#FFFFFF', ink: '#103B2E', accent: '#FF7A1A' },
} as const;

export const STARTER_SITE: SiteData = {
  version: 1,
  theme: 'sunset',
  sections: [
    { type: 'hero', heading: 'My awesome page', text: 'Tell the world what you love!', emoji: '✨' },
    { type: 'list', heading: 'Three things about me', items: ['I love football', 'My favourite food is jollof', 'I want to be an engineer'] },
    { type: 'button', text: 'Say hello! 👋' },
  ],
};

const NEW: Record<Section['type'], Section> = {
  hero: { type: 'hero', heading: 'Big title', text: 'A short line under it', emoji: '🌟' },
  text: { type: 'text', heading: 'A heading', text: 'Write a paragraph here.' },
  list: { type: 'list', heading: 'A list', items: ['First thing', 'Second thing'] },
  image: { type: 'image', emoji: '🦒', caption: 'My picture' },
  button: { type: 'button', text: 'Click me!' },
};

const LIBRARY = ['🦒', '🐘', '🌍', '⚽', '🎨', '🎵', '🚀', '🌳', '🏖️', '🍲', '📚', '💡', '🐟', '🦋', '🏆', '🇬🇭'];

/** onRemovePhoto: staff only, puts a "Remove photo" button on each learner photo. */
export function SitePreview({ site, compact = false, onRemovePhoto }: { site: SiteData; compact?: boolean; onRemovePhoto?: (section: number) => void }) {
  const t = THEMES[site.theme] ?? THEMES.sunset;
  return (
    <div className={`overflow-hidden rounded-[22px] border-2 border-ink ${compact ? 'p-3' : 'p-5'}`} style={{ background: t.bg }}>
      <div className="space-y-3">
        {site.sections.map((s, i) => {
          const card = { background: t.card, color: t.ink };
          switch (s.type) {
            case 'hero':
              return (
                <div key={i} className="rounded-2xl p-5 text-center" style={card}>
                  <div className={compact ? 'text-4xl' : 'text-6xl'}>{s.emoji}</div>
                  <div className={`font-display font-extrabold ${compact ? 'text-xl' : 'text-3xl'}`}>{s.heading}</div>
                  <div className="opacity-80">{s.text}</div>
                </div>
              );
            case 'text':
              return (
                <div key={i} className="rounded-2xl p-4" style={card}>
                  <div className="font-display text-xl font-bold">{s.heading}</div>
                  <p className="mt-1 opacity-90">{s.text}</p>
                </div>
              );
            case 'list':
              return (
                <div key={i} className="rounded-2xl p-4" style={card}>
                  <div className="font-display text-xl font-bold">{s.heading}</div>
                  <ul className="mt-1 space-y-1">
                    {s.items.map((it, j) => (
                      <li key={j}>
                        <span style={{ color: t.accent }}>★</span> {it}
                      </li>
                    ))}
                  </ul>
                </div>
              );
            case 'image':
              return (
                <figure key={i} className="rounded-2xl p-4 text-center" style={card}>
                  {isSitePhoto(s.photo) ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img src={s.photo} alt={s.caption} className="mx-auto max-h-72 rounded-xl object-contain" data-testid="site-photo" />
                  ) : (
                    <div className="text-7xl">{s.emoji}</div>
                  )}
                  <figcaption className="opacity-80">{s.caption}</figcaption>
                  {onRemovePhoto && isSitePhoto(s.photo) ? (
                    <button
                      onClick={() => {
                        if (window.confirm('Remove this photo from the page? The learner will be told.')) onRemovePhoto(i);
                      }}
                      className="mt-2 rounded-full border-2 border-ink bg-tomato px-3 py-1 text-sm font-bold text-white"
                      data-testid="remove-photo"
                    >
                      🗑️ Remove photo
                    </button>
                  ) : null}
                </figure>
              );
            case 'button':
              return (
                <div key={i} className="text-center">
                  <span className="inline-block rounded-2xl border-2 border-ink px-6 py-3 font-display text-lg font-bold shadow-[0_4px_0_0_#142050]" style={{ background: t.accent, color: t.accent === '#FFC83D' ? '#142050' : '#fff' }}>
                    {s.text}
                  </span>
                </div>
              );
          }
        })}
      </div>
    </div>
  );
}

export function SiteEditor({ site, onChange }: { site: SiteData; onChange: (s: SiteData) => void }) {
  const update = (i: number, patch: Partial<Section>) => onChange({ ...site, sections: site.sections.map((s, j) => (j === i ? ({ ...s, ...patch } as Section) : s)) });
  const move = (i: number, d: number) => {
    const j = i + d;
    if (j < 0 || j >= site.sections.length) return;
    const next = [...site.sections];
    [next[i], next[j]] = [next[j]!, next[i]!];
    onChange({ ...site, sections: next });
  };
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2">
        {(Object.keys(THEMES) as (keyof typeof THEMES)[]).map((k) => (
          <button key={k} onClick={() => onChange({ ...site, theme: k })} className={`rounded-full border-2 px-3 py-1 text-sm font-bold ${site.theme === k ? 'border-ink bg-sun' : 'border-ink/15 bg-white'}`}>
            {THEMES[k].name}
          </button>
        ))}
      </div>
      {site.sections.map((s, i) => (
        <div key={i} className="rounded-2xl border-2 border-ink/15 bg-white p-3">
          <div className="mb-2 flex items-center gap-2 text-xs font-extrabold text-muted uppercase">
            {s.type}
            <span className="ml-auto flex gap-1">
              <button onClick={() => move(i, -1)} aria-label="Move up">⬆️</button>
              <button onClick={() => move(i, 1)} aria-label="Move down">⬇️</button>
              <button onClick={() => onChange({ ...site, sections: site.sections.filter((_, j) => j !== i) })} aria-label="Delete">🗑️</button>
            </span>
          </div>
          <div className="grid gap-2">
            {'heading' in s ? <input className={inputCls} value={s.heading} maxLength={60} onChange={(e) => update(i, { heading: e.target.value })} /> : null}
            {'text' in s ? <textarea className={inputCls} rows={s.type === 'text' ? 3 : 1} maxLength={400} value={s.text} onChange={(e) => update(i, { text: e.target.value })} /> : null}
            {s.type === 'list' ? <textarea className={inputCls} rows={3} value={s.items.join('\n')} onChange={(e) => update(i, { items: e.target.value.split('\n').slice(0, 8) })} /> : null}
            {s.type === 'image' ? (
              <PhotoPicker
                photo={s.photo}
                full={!s.photo && site.sections.filter((x) => x.type === 'image' && x.photo).length >= MAX_SITE_PHOTOS}
                onPick={(photo) => update(i, { photo } as Partial<Section>)}
              />
            ) : null}
            {'emoji' in s ? (
              <div className="flex flex-wrap gap-1">
                {LIBRARY.map((e) => (
                  <button key={e} onClick={() => update(i, ('photo' in s ? { emoji: e, photo: undefined } : { emoji: e }) as Partial<Section>)} className={`h-9 w-9 rounded-lg text-xl ${s.emoji === e && !('photo' in s && s.photo) ? 'bg-sun' : 'bg-paper'}`}>
                    {e}
                  </button>
                ))}
              </div>
            ) : null}
            {s.type === 'image' ? <input className={inputCls} value={s.caption} maxLength={80} onChange={(e) => update(i, { caption: e.target.value })} /> : null}
          </div>
        </div>
      ))}
      <div className="flex flex-wrap gap-2">
        {(Object.keys(NEW) as Section['type'][]).map((k) => (
          <Button key={k} size="sm" tone="white" disabled={site.sections.length >= 12} onClick={() => onChange({ ...site, sections: [...site.sections, NEW[k]] })}>
            + {k}
          </Button>
        ))}
      </div>
      <p className="text-xs text-muted">🛡️ Pick a picture from the FuNPath library or your own gallery. Your teacher checks your page before anyone else sees it. Never show your face, home or school, and never write your full name or phone number.</p>
    </div>
  );
}

/** Shrinks a photo to a small JPEG. Redrawing it also drops hidden data such as the GPS location. */
async function shrinkPhoto(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((ok, fail) => {
      const im = new Image();
      im.onload = () => ok(im);
      im.onerror = () => fail(new Error('That file is not a picture we can open.'));
      im.src = url;
    });
    for (const [side, quality] of [[640, 0.75], [480, 0.7], [400, 0.6], [320, 0.55], [240, 0.5]] as const) {
      const scale = Math.min(1, side / Math.max(img.naturalWidth, img.naturalHeight));
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
      canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
      const g = canvas.getContext('2d')!;
      g.fillStyle = '#fff';
      g.fillRect(0, 0, canvas.width, canvas.height);
      g.drawImage(img, 0, 0, canvas.width, canvas.height);
      const out = canvas.toDataURL('image/jpeg', quality);
      if (out.length <= MAX_SITE_PHOTO_CHARS) return out;
    }
    throw new Error('That picture is too big. Try another one.');
  } finally {
    URL.revokeObjectURL(url);
  }
}

function PhotoPicker({ photo, full, onPick }: { photo?: string; full: boolean; onPick: (photo: string | undefined) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        ref={input}
        type="file"
        accept="image/*"
        className="hidden"
        data-testid="photo-input"
        onChange={async (e) => {
          const file = e.target.files?.[0];
          e.target.value = '';
          if (!file) return;
          setErr('');
          setBusy(true);
          try {
            onPick(await shrinkPhoto(file));
          } catch (x) {
            setErr((x as Error).message);
          } finally {
            setBusy(false);
          }
        }}
      />
      <Button size="sm" tone="sun" disabled={busy || full} onClick={() => input.current?.click()} data-testid="photo-pick">
        {busy ? 'Shrinking…' : photo ? '🖼️ Change my photo' : '🖼️ From my gallery'}
      </Button>
      {photo ? (
        <>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img src={photo} alt="" className="h-12 w-12 rounded-lg border-2 border-ink/15 object-cover" />
          <button className="text-sm font-bold text-tomato underline" onClick={() => onPick(undefined)} data-testid="photo-remove">
            Remove photo
          </button>
        </>
      ) : null}
      {full ? <span className="text-xs text-muted">Up to {MAX_SITE_PHOTOS} photos per page.</span> : null}
      {err ? <span className="text-sm font-bold text-tomato">{err}</span> : null}
    </div>
  );
}

// ---------------- From blocks to real code ----------------

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/** The real HTML and CSS behind a page, so learners see what their blocks mean. */
export function siteToCode(site: SiteData): { html: string; css: string } {
  const t = THEMES[site.theme] ?? THEMES.sunset;
  const html = site.sections
    .map((s) => {
      switch (s.type) {
        case 'hero':
          return `<header class="card hero">\n  <div class="big">${s.emoji}</div>\n  <h1>${esc(s.heading)}</h1>\n  <p>${esc(s.text)}</p>\n</header>`;
        case 'text':
          return `<section class="card">\n  <h2>${esc(s.heading)}</h2>\n  <p>${esc(s.text)}</p>\n</section>`;
        case 'list':
          return `<section class="card">\n  <h2>${esc(s.heading)}</h2>\n  <ul>\n${s.items.map((i) => `    <li>${esc(i)}</li>`).join('\n')}\n  </ul>\n</section>`;
        case 'image':
          return `<figure class="card">\n  ${isSitePhoto(s.photo) ? `<img src="my-photo.jpg" alt="${esc(s.caption)}">` : `<div class="big">${s.emoji}</div>`}\n  <figcaption>${esc(s.caption)}</figcaption>\n</figure>`;
        case 'button':
          return `<button>${esc(s.text)}</button>`;
      }
    })
    .join('\n\n');
  const css = `/* style.css */
body {
  background: ${t.bg};
  font-family: sans-serif;
}
.card {
  background: ${t.card};
  color: ${t.ink};
  border-radius: 16px;
  padding: 16px;
}
.big { font-size: 64px; }
li::marker { content: "★ "; color: ${t.accent}; }
button {
  background: ${t.accent};
  border-radius: 16px;
  padding: 12px 24px;
}`;
  return { html, css };
}

// ---------------- Missions ----------------

export interface Mission {
  id: string;
  label: string;
  stars: number;
  done: boolean;
}

/** Small goals that teach each part of a web page. They tick themselves as the page grows. */
export function siteMissions(site: SiteData, shared: boolean): Mission[] {
  const has = (t: Section['type']) => site.sections.some((s) => s.type === t);
  const hero = site.sections.find((s) => s.type === 'hero') as Extract<Section, { type: 'hero' }> | undefined;
  return [
    { id: 'title', label: 'Give your page your own title', stars: 10, done: !!hero && hero.heading.trim() !== '' && hero.heading !== 'My awesome page' && hero.heading !== 'Big title' },
    { id: 'theme', label: 'Pick a colour theme', stars: 10, done: site.theme !== STARTER_SITE.theme },
    { id: 'picture', label: 'Add a picture', stars: 10, done: has('image') },
    { id: 'paragraph', label: 'Write a paragraph (20+ letters)', stars: 10, done: site.sections.some((s) => s.type === 'text' && s.text.length >= 20 && s.text !== 'Write a paragraph here.') },
    { id: 'button', label: 'Add a button', stars: 10, done: has('button') },
    { id: 'share', label: 'Share it with your teacher', stars: 50, done: shared },
  ];
}
