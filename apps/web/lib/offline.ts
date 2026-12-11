'use client';

/**
 * Lessons finished without a connection wait here, on the phone, and are sent
 * to the server (which still checks the answers and gives the XP) as soon as
 * the connection is back. Quizzes and games are never queued: their clocks
 * and scores must be checked live.
 */
import { useCallback, useEffect, useState } from 'react';
import type { Backend } from './backend';

const KEY = 'funpath-outbox';

export interface QueuedLesson {
  orgId: string;
  lessonId: string;
  classId?: string;
  checkAnswers: Record<string, string>;
  at: number;
}

function read(): QueuedLesson[] {
  try {
    return JSON.parse(localStorage.getItem(KEY) ?? '[]') as QueuedLesson[];
  } catch {
    return [];
  }
}
function write(list: QueuedLesson[]) {
  localStorage.setItem(KEY, JSON.stringify(list));
  window.dispatchEvent(new Event('funpath-outbox'));
}

export const isOffline = () => typeof navigator !== 'undefined' && navigator.onLine === false;

/** Was this error caused by having no connection? */
export function isNetworkError(e: unknown): boolean {
  const m = `${(e as { code?: string })?.code ?? ''} ${(e as Error)?.message ?? ''}`.toLowerCase();
  return isOffline() || /unavailable|network|offline|failed to fetch|deadline/.test(m);
}

export function queueLesson(item: Omit<QueuedLesson, 'at'>) {
  // One entry per lesson: the latest answers win.
  write([...read().filter((q) => !(q.orgId === item.orgId && q.lessonId === item.lessonId)), { ...item, at: Date.now() }]);
}

export const outboxSize = () => (typeof localStorage === 'undefined' ? 0 : read().length);

let sending = false;
/** Send everything waiting. Keeps what fails for lack of a connection; drops what the server refuses. */
export async function flushOutbox(backend: Backend): Promise<number> {
  if (sending || isOffline()) return 0;
  sending = true;
  let sent = 0;
  try {
    for (const q of read()) {
      try {
        await backend.call('completeLesson', { orgId: q.orgId, lessonId: q.lessonId, classId: q.classId, checkAnswers: q.checkAnswers });
        sent++;
      } catch (e) {
        if (isNetworkError(e)) break;
      }
      write(read().filter((x) => !(x.orgId === q.orgId && x.lessonId === q.lessonId && x.at === q.at)));
    }
  } finally {
    sending = false;
  }
  return sent;
}

/** Online or not, and how many lessons are waiting to be sent. Sends them when the connection returns. */
export function useConnection(backend: Backend | null) {
  const [online, setOnline] = useState(true);
  const [waiting, setWaiting] = useState(0);
  const [justSent, setJustSent] = useState(0);
  useEffect(() => {
    const update = () => {
      setOnline(!isOffline());
      setWaiting(outboxSize());
    };
    const flush = () => {
      update();
      if (backend && !isOffline() && outboxSize())
        flushOutbox(backend).then((n) => {
          update();
          if (n) setJustSent(n);
        });
    };
    flush();
    window.addEventListener('online', flush);
    window.addEventListener('offline', update);
    window.addEventListener('funpath-outbox', update);
    const t = setInterval(flush, 60_000);
    return () => {
      window.removeEventListener('online', flush);
      window.removeEventListener('offline', update);
      window.removeEventListener('funpath-outbox', update);
      clearInterval(t);
    };
  }, [backend]);
  const clearSent = useCallback(() => setJustSent(0), []);
  return { online, waiting, justSent, clearSent };
}
