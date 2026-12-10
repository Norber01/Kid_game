'use client';

import type { Doc, Where } from '@funpath/core';
import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { getBackend, type Backend, type SessionUser } from './backend';

interface SessionValue {
  backend: Backend | null;
  user: SessionUser | null;
  loading: boolean;
}

const SessionContext = createContext<SessionValue>({ backend: null, user: null, loading: true });

export function SessionProvider({ children }: { children: ReactNode }) {
  const [value, setValue] = useState<SessionValue>({ backend: null, user: null, loading: true });
  useEffect(() => {
    let off = () => {};
    getBackend().then(async (b) => {
      off = b.onAuth((user) => setValue({ backend: b, user, loading: false }));
      await b.ready();
      setValue({ backend: b, user: b.currentUser(), loading: false });
    });
    if ('serviceWorker' in navigator && process.env.NODE_ENV === 'production') {
      navigator.serviceWorker.register('/sw.js').catch(() => undefined);
    }
    return () => off();
  }, []);
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export const useSession = () => useContext(SessionContext);

export function useBackend(): Backend {
  const { backend } = useSession();
  if (!backend) throw new Error('Backend not ready');
  return backend;
}

/** Re-run a loader whenever data changes (after any server call). */
export function useData<T>(loader: (b: Backend) => Promise<T>, deps: unknown[] = []): { data: T | undefined; reload: () => void; loading: boolean } {
  const { backend } = useSession();
  const [data, setData] = useState<T>();
  const [loading, setLoading] = useState(true);
  const loaderRef = useRef(loader);
  loaderRef.current = loader;
  const [nonce, setNonce] = useState(0);
  const reload = useCallback(() => setNonce((n) => n + 1), []);

  useEffect(() => {
    if (!backend) return;
    return backend.onChange(reload);
  }, [backend, reload]);

  useEffect(() => {
    if (!backend) return;
    let live = true;
    loaderRef.current(backend).then((d) => {
      if (live) {
        setData(d);
        setLoading(false);
      }
    });
    return () => {
      live = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [backend, nonce, ...deps]);

  return { data, reload, loading };
}

export const useDoc = <T,>(path: string | null) => useData((b) => (path ? b.get<T>(path) : Promise.resolve(null)), [path]).data;
export const useList = <T,>(col: string | null, where: Where[] = []) =>
  useData((b) => (col ? b.list<T>(col, where) : Promise.resolve([] as Doc<T>[])), [col, JSON.stringify(where)]).data;

/** Read a query-string parameter on a static page. */
export function useParam(name: string): string | null {
  const [v, setV] = useState<string | null>(null);
  useEffect(() => {
    setV(new URLSearchParams(window.location.search).get(name));
  }, [name]);
  return v;
}
