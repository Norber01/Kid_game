'use client';

import type { ProjectDoc } from '@funpath/core';
import { useEffect, useRef, useState } from 'react';
import { BlockEditor, GamePreview, type GameProgram } from '@/components/block-editor';
import { LearnerShell } from '@/components/shell';
import { SiteEditor, siteMissions, SitePreview, siteToCode, STARTER_SITE, type SiteData } from '@/components/site-builder';
import { Button, Card, Confetti, ErrorNote, inputCls, Pill, SectionTitle, timeAgo, Toast } from '@/components/ui';
import { useLearner } from '@/lib/learner';
import { useList, useSession } from '@/lib/session';

const STATUS: Record<ProjectDoc['status'], { label: string; tone: 'sun' | 'sky' | 'leaf' | 'tomato' }> = {
  draft: { label: '✏️ Draft', tone: 'sun' },
  submitted: { label: '⏳ Waiting for teacher', tone: 'sky' },
  approved: { label: '✅ In the gallery', tone: 'leaf' },
  changesRequested: { label: '🔁 Changes requested', tone: 'tomato' },
};

export default function StudioPage() {
  return (
    <LearnerShell>
      <Studio />
    </LearnerShell>
  );
}

type Editing = { id?: string; type: 'game' | 'website'; title: string; data: Record<string, unknown> };

function Studio() {
  const me = useLearner();
  const projects = useList<ProjectDoc>(me ? `orgs/${me.orgId}/projects` : null, me ? [['ownerUid', '==', me.uid]] : []);
  const [editing, setEditing] = useState<Editing | null>(null);

  if (!me) return null;
  if (editing) return <Editor key={editing.id ?? 'new'} start={editing} onClose={() => setEditing(null)} />;

  return (
    <div className="mx-auto max-w-6xl">
      <SectionTitle emoji="🛠️" title="Create Studio" />
      <div className="grid gap-5 md:grid-cols-2">
        <button
          onClick={() => setEditing({ type: 'game', title: 'My catching game', data: {} })}
          className="group relative overflow-hidden rounded-[30px] border-2 border-ink bg-ink p-6 text-left text-white shadow-[0_6px_0_0_#FF7A1A] transition hover:-translate-y-1"
        >
          <div className="absolute -right-3 -bottom-6 text-[120px] opacity-30 transition group-hover:rotate-12">🧩</div>
          <div className="text-5xl">🎮</div>
          <div className="mt-3 font-display text-3xl font-extrabold">Build a game</div>
          <p className="mt-1 text-white/80">Snap blocks together: pick a player, drop mangoes and stones, set the rules. Play it instantly!</p>
        </button>
        <button
          onClick={() => setEditing({ type: 'website', title: 'My web page', data: STARTER_SITE as unknown as Record<string, unknown> })}
          className="group relative overflow-hidden rounded-[30px] border-2 border-ink bg-orange p-6 text-left text-ink shadow-[0_6px_0_0_#142050] transition hover:-translate-y-1"
        >
          <div className="absolute -right-3 -bottom-6 text-[120px] opacity-30 transition group-hover:-rotate-12">🌐</div>
          <div className="text-5xl">🌐</div>
          <div className="mt-3 font-display text-3xl font-extrabold">Make a website</div>
          <p className="mt-1">Stack sections like building blocks: a big title, a story, a list, pictures and a button.</p>
        </button>
      </div>

      <h2 className="mt-10 mb-3 text-2xl font-extrabold">My projects</h2>
      {projects?.length ? (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {projects
            .sort((a, b) => b.data.updatedAt - a.data.updatedAt)
            .map((p) => (
              <Card key={p.id} className="flex flex-col">
                <div className="flex items-center justify-between">
                  <span className="text-4xl">{p.data.type === 'game' ? '🎮' : '🌐'}</span>
                  <Pill tone={STATUS[p.data.status].tone}>{STATUS[p.data.status].label}</Pill>
                </div>
                <div className="mt-2 font-display text-xl font-bold">{p.data.title}</div>
                <div className="text-xs text-muted">Edited {timeAgo(p.data.updatedAt)}</div>
                {p.data.feedback ? <div className="mt-2 rounded-xl bg-sky-soft p-2 text-sm">💬 {p.data.feedback}</div> : null}
                <Button
                  size="sm"
                  tone="white"
                  className="mt-3"
                  disabled={p.data.status === 'submitted'}
                  onClick={() => setEditing({ id: p.id, type: p.data.type, title: p.data.title, data: p.data.data as Record<string, unknown> })}
                >
                  Open
                </Button>
              </Card>
            ))}
        </div>
      ) : (
        <p className="text-muted">Nothing yet. Start a game or a website above!</p>
      )}
    </div>
  );
}

function Editor({ start, onClose }: { start: Editing; onClose: () => void }) {
  const me = useLearner()!;
  const { backend } = useSession();
  const [id, setId] = useState(start.id);
  const [title, setTitle] = useState(start.title);
  const [program, setProgram] = useState<GameProgram | null>((start.data.program as GameProgram) ?? null);
  const workspace = useRef<object | null>((start.data.workspace as object) ?? null);
  const [site, setSite] = useState<SiteData>(start.type === 'website' ? (start.data as unknown as SiteData) : STARTER_SITE);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [shared, setShared] = useState(false);
  const [codeView, setCodeView] = useState(false);
  const [previewProgram, setPreviewProgram] = useState<GameProgram | null>(program);
  useEffect(() => {
    const t = setTimeout(() => setPreviewProgram(program), 500);
    return () => clearTimeout(t);
  }, [program]);

  const data = () => (start.type === 'game' ? { version: 1, workspace: workspace.current, program } : site);

  const save = async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await backend!.call('saveProject', { orgId: me.orgId, projectId: id, classId: me.classes[0]?.id ?? null, type: start.type, title, data: data() });
      setId(r.projectId);
      setToast('Saved! 💾');
      return r.projectId;
    } catch (e) {
      setError((e as Error).message);
      return null;
    } finally {
      setBusy(false);
    }
  };

  const submit = async () => {
    const pid = await save();
    if (!pid) return;
    try {
      await backend!.call('submitProject', { orgId: me.orgId, projectId: pid });
      setShared(true);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  return (
    <div className="mx-auto max-w-7xl">
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <button onClick={onClose} className="text-2xl" aria-label="Back">
          ←
        </button>
        <span className="text-3xl">{start.type === 'game' ? '🎮' : '🌐'}</span>
        <input className={`${inputCls} max-w-sm font-display text-xl font-bold`} value={title} maxLength={60} onChange={(e) => setTitle(e.target.value)} aria-label="Project title" />
        <div className="ml-auto flex gap-2">
          <Button tone="white" busy={busy} onClick={save}>
            💾 Save
          </Button>
          <Button tone="leaf" onClick={submit} disabled={busy || (start.type === 'game' && !program)}>
            🚀 Share with my teacher
          </Button>
        </div>
      </div>
      <ErrorNote error={error} />
      {start.type === 'game' ? (
        <div className="grid gap-5 lg:grid-cols-[1.3fr_1fr]">
          <BlockEditor
            initial={workspace.current}
            onChange={(ws, p) => {
              workspace.current = ws;
              setProgram(p);
            }}
          />
          <div>
            <GamePreview program={previewProgram} />
            <p className="mt-2 text-sm text-muted">▶ Tap the game to play. It updates as you change blocks. Games run in a safe sandbox with no internet.</p>
            {!program ? <p className="mt-2 font-bold text-tomato">Add a “🎮 Make a catching game” block to start.</p> : null}
          </div>
        </div>
      ) : (
        <div className="grid gap-5 lg:grid-cols-[1fr_1.1fr]">
          <div>
            <Missions site={site} shared={shared} />
            <SiteEditor site={site} onChange={setSite} />
          </div>
          <div className="lg:sticky lg:top-6 lg:self-start">
            <div className="mb-2 flex items-center justify-between">
              <div className="flex rounded-full border-2 border-ink bg-white p-0.5 text-sm font-bold">
                <button className={`rounded-full px-3 py-1 ${!codeView ? 'bg-sun' : ''}`} onClick={() => setCodeView(false)}>
                  🎨 My page
                </button>
                <button className={`rounded-full px-3 py-1 ${codeView ? 'bg-ink text-white' : ''}`} onClick={() => setCodeView(true)}>
                  ⇄ See the code
                </button>
              </div>
              <span className="text-xs text-muted">{codeView ? 'Every block is real HTML and CSS.' : 'Updates as you type.'}</span>
            </div>
            {codeView ? <CodeView site={site} /> : <SitePreview site={site} />}
          </div>
        </div>
      )}
      {shared ? (
        <div className="fixed inset-0 z-50 grid place-items-center bg-ink/50 p-4">
          <Confetti show />
          <Card className="animate-pop max-w-md text-center">
            <div className="text-7xl">{start.type === 'game' ? '🎮' : '🎉'}</div>
            <h2 className="mt-2 text-3xl font-extrabold">{start.type === 'game' ? 'Your game is shared!' : 'Your website is live!'}</h2>
            <p className="mt-2 text-muted">
              Your teacher will look at it. Once they approve it, everyone in the Gallery can see it (with a secret code name, never your real name).
            </p>
            <div className="mt-3 inline-block rounded-full border-2 border-ink bg-sun px-3 py-1 font-bold">🏅 {start.type === 'game' ? 'Game Maker' : 'Web Designer'} · +50 ⭐</div>
            <div className="mt-5">
              <Button size="lg" onClick={onClose}>
                Back to my projects
              </Button>
            </div>
          </Card>
        </div>
      ) : null}
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}

function Missions({ site, shared }: { site: SiteData; shared: boolean }) {
  const missions = siteMissions(site, shared);
  const stars = missions.filter((m) => m.done).reduce((a, m) => a + m.stars, 0);
  return (
    <div className="mb-4 rounded-2xl border-2 border-ink bg-white p-3">
      <div className="flex items-center justify-between">
        <div className="font-display text-lg font-bold">🎯 Missions</div>
        <span className="rounded-full bg-sun px-2 py-0.5 text-sm font-bold">⭐ {stars}</span>
      </div>
      <ul className="mt-2 grid gap-1 sm:grid-cols-2">
        {missions.map((m) => (
          <li key={m.id} className={`flex items-center gap-2 rounded-lg px-2 py-1 text-sm ${m.done ? 'bg-leaf-soft font-bold' : 'bg-paper'}`}>
            <span className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 text-xs ${m.done ? 'border-leaf bg-leaf text-white' : 'border-ink/30'}`}>{m.done ? '✓' : ''}</span>
            <span className="flex-1">{m.label}</span>
            <span className="text-xs text-muted">+{m.stars}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function CodeView({ site }: { site: SiteData }) {
  const { html, css } = siteToCode(site);
  return (
    <div className="overflow-hidden rounded-[22px] border-2 border-ink bg-[#101833] text-[13px] leading-relaxed">
      <div className="flex items-center gap-1.5 border-b border-white/10 px-3 py-2">
        <span className="h-2.5 w-2.5 rounded-full bg-tomato" />
        <span className="h-2.5 w-2.5 rounded-full bg-sun" />
        <span className="h-2.5 w-2.5 rounded-full bg-leaf" />
        <span className="ml-2 font-mono text-xs text-white/60">index.html</span>
      </div>
      <pre className="max-h-[28rem] overflow-auto p-4 font-mono whitespace-pre-wrap">
        {html.split(/(<\/?[a-z0-9]+[^>]*>)/g).map((part, i) =>
          part.startsWith('<') ? (
            <span key={i} className="text-[#FF9E5E]">
              {part}
            </span>
          ) : (
            <span key={i} className="text-white">
              {part}
            </span>
          ),
        )}
        {'\n\n'}
        <span className="text-[#7FE3D6]">{css}</span>
      </pre>
    </div>
  );
}
