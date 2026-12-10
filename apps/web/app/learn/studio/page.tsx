'use client';

import type { ProjectDoc } from '@funpath/core';
import { useEffect, useRef, useState } from 'react';
import { BlockEditor, GamePreview, type GameProgram } from '@/components/block-editor';
import { LearnerShell } from '@/components/shell';
import { SiteEditor, SitePreview, STARTER_SITE, type SiteData } from '@/components/site-builder';
import { Button, Card, ErrorNote, inputCls, Pill, SectionTitle, timeAgo, Toast } from '@/components/ui';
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
      setToast('Sent to your teacher for review! 🚀');
      setTimeout(onClose, 1200);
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
        <div className="grid gap-5 lg:grid-cols-2">
          <SiteEditor site={site} onChange={setSite} />
          <div className="lg:sticky lg:top-6 lg:self-start">
            <SitePreview site={site} />
          </div>
        </div>
      )}
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}
