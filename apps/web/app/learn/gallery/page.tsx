'use client';

import type { GalleryDoc } from '@funpath/core';
import { REACTIONS } from '@funpath/core';
import { useState } from 'react';
import { GamePreview } from '@/components/block-editor';
import { Shell, LEARNER_NAV, staffNav } from '@/components/shell';
import { SitePreview, type SiteData } from '@/components/site-builder';
import { Button, Card, Empty, SectionTitle, Toast } from '@/components/ui';
import { useList, useSession } from '@/lib/session';

export default function GalleryPage() {
  const { user } = useSession();
  const isStudent = user?.claims?.role === 'student';
  return (
    <Shell allow={['student', 'teacher', 'centreAdmin', 'orgAdmin']} nav={isStudent ? LEARNER_NAV : staffNav(user?.claims?.role)}>
      <Gallery />
    </Shell>
  );
}

function Gallery() {
  const { user, backend } = useSession();
  const orgId = user?.claims?.orgId;
  const items = useList<GalleryDoc>(orgId ? 'gallery' : null, orgId ? [['orgId', '==', orgId], ['hidden', '==', false]] : []);
  const [open, setOpen] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const staff = user?.claims?.role !== 'student';

  const act = async (fn: () => Promise<unknown>, ok: string) => {
    try {
      await fn();
      setToast(ok);
    } catch (e) {
      setToast((e as Error).message);
    }
  };

  return (
    <div className="mx-auto max-w-6xl">
      <SectionTitle emoji="🖼️" title="Community Gallery" />
      <p className="-mt-3 mb-6 text-muted">Games and websites made by learners in your organisation. Every one was approved by a teacher. Creators are shown by a fun nickname, never their real name.</p>
      {items && items.length === 0 ? <Empty emoji="🎨" title="The gallery is empty">Approved projects appear here.</Empty> : null}
      <div className="grid gap-5 md:grid-cols-2">
        {items?.map((g) => {
          const data = g.data.data as { program?: unknown } & SiteData;
          return (
            <Card key={g.id} className="flex flex-col !p-4">
              <div className="flex items-center gap-2">
                <span className="text-2xl">{g.data.type === 'game' ? '🎮' : '🌐'}</span>
                <div className="flex-1">
                  <div className="font-display text-xl font-bold">{g.data.title}</div>
                  <div className="text-xs font-bold text-plum">by {g.data.pseudonym}</div>
                </div>
              </div>
              <div className="mt-3">
                {g.data.type === 'game' ? (
                  open === g.id ? (
                    <GamePreview program={data.program} />
                  ) : (
                    <button onClick={() => setOpen(g.id)} className="grid aspect-[4/3] w-full place-items-center rounded-[22px] border-2 border-ink text-6xl" style={{ background: (data.program as { background?: string })?.background ?? '#BDE7FF' }}>
                      <span>
                        {(data.program as { player?: string })?.player ?? '🎮'}
                        <span className="mt-2 block rounded-full bg-ink px-4 py-1 font-display text-lg text-white">▶ Play</span>
                      </span>
                    </button>
                  )
                ) : (
                  <div className="max-h-80 overflow-y-auto rounded-[22px]">
                    <SitePreview
                      site={data}
                      compact
                      onRemovePhoto={staff ? (section) => act(() => backend!.call('removeProjectPhoto', { orgId, projectId: g.data.projectId, section }), 'Photo removed. The learner has been told.') : undefined}
                    />
                  </div>
                )}
              </div>
              <div className="mt-3 flex flex-wrap items-center gap-1.5">
                {REACTIONS.map((r) => (
                  <button
                    key={r}
                    onClick={() => act(() => backend!.call('react', { orgId, itemId: g.id, emoji: r }), 'Thanks for cheering them on!')}
                    className="rounded-full border-2 border-ink/15 bg-paper px-2.5 py-1 text-sm font-bold hover:border-ink"
                  >
                    {r} {g.data.reactions[r] ?? ''}
                  </button>
                ))}
                <span className="ml-auto flex gap-2">
                  {staff ? (
                    <Button size="sm" tone="tomato" onClick={() => act(() => backend!.call('hideItem', { orgId, itemId: g.id }), 'Taken down.')}>
                      Take down
                    </Button>
                  ) : null}
                  <button className="text-xs font-bold text-muted underline" onClick={() => act(() => backend!.call('reportItem', { orgId, itemId: g.id, reason: 'unkind' }), 'Report sent to your teachers. Thank you.')}>
                    🚩 Report
                  </button>
                </span>
              </div>
            </Card>
          );
        })}
      </div>
      <Toast message={toast} onDone={() => setToast(null)} />
    </div>
  );
}
