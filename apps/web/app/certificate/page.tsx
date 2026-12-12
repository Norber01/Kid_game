'use client';

/**
 * A printable certificate for finishing every lesson of a subject in a class
 * level. Children see their own; teachers and parents open their learners'
 * from the class page. It is only shown when the saved progress earns it.
 */
import type { OrgDoc, ProgressDoc } from '@funpath/core';
import { ALL_SUBJECTS, certificatesFor } from '@funpath/shared';
import { LEARNER_NAV, Shell, staffNav } from '@/components/shell';
import { Button, Logo } from '@/components/ui';
import { useDoc, useParam, useSession } from '@/lib/session';

export default function CertificatePage() {
  const { user } = useSession();
  const role = user?.claims?.role;
  return (
    <Shell allow={['student', 'teacher', 'centreAdmin', 'orgAdmin']} nav={role === 'student' ? LEARNER_NAV : staffNav(role)}>
      <Certificate />
    </Shell>
  );
}

function Certificate() {
  const { user } = useSession();
  const id = useParam('id');
  const learner = useParam('learner') ?? user?.uid;
  const orgId = user?.claims?.orgId;
  const progress = useDoc<ProgressDoc>(orgId && learner ? `orgs/${orgId}/progress/${learner}` : null);
  const org = useDoc<OrgDoc>(orgId ? `orgs/${orgId}` : null);
  if (progress === undefined) return null;
  const cert = progress ? certificatesFor(progress.lessonsDone).find((c) => c.id === id) : undefined;
  if (!progress || !cert)
    return (
      <div className="mx-auto max-w-md text-center">
        <div className="text-6xl">📜</div>
        <h1 className="mt-2 text-2xl font-extrabold">No certificate here yet</h1>
        <p className="text-muted">Finish every lesson of a subject in a class to earn one.</p>
      </div>
    );
  const date = new Date(progress.updatedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div className="mx-auto max-w-3xl">
      <div className="mb-4 flex justify-end gap-2 print:hidden">
        <Button onClick={() => window.print()} data-testid="print">
          🖨️ Print or save as PDF
        </Button>
      </div>
      <div className="relative overflow-hidden rounded-[28px] border-[6px] border-ink bg-white p-2 print:rounded-none print:border-4" data-testid="certificate">
        <div className="kente h-3 rounded-t-[18px] print:rounded-none" />
        <div className="border-2 border-dashed border-ink/30 px-6 py-10 text-center md:px-12">
          <Logo height={40} className="mx-auto" />
          <div className="mt-6 text-sm font-extrabold tracking-[0.3em] text-tomato uppercase">Certificate of achievement</div>
          <p className="mt-6 text-muted">This is to certify that</p>
          <div className="mt-2 font-display text-5xl font-extrabold md:text-6xl" data-testid="cert-name">
            {progress.displayName}
          </div>
          <p className="mx-auto mt-5 max-w-lg text-lg">
            has finished <b>{cert.subject === ALL_SUBJECTS ? `every lesson (${cert.lessons} in all)` : `all ${cert.lessons} ${cert.subject} lessons`}</b> for <b>{cert.level}</b> on FuNPath, answering the checks and playing every Lesson Blast.
          </p>
          <div className="mt-6 text-6xl">🏆</div>
          <div className="mt-8 flex items-end justify-between gap-6 text-left text-sm">
            <div>
              <div className="font-bold">{org?.name ?? ''}</div>
              <div className="text-muted">{date}</div>
            </div>
            <div className="text-right">
              <div className="font-display text-xl font-bold">Well done! ⭐</div>
              <div className="text-muted">
                {cert.level} · {cert.subject}
              </div>
            </div>
          </div>
        </div>
        <div className="kente h-3 rounded-b-[18px] print:rounded-none" />
      </div>
    </div>
  );
}
