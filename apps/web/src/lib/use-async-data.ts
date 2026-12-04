'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { getErrorMessage } from './errors';

export interface AsyncState<T> {
  data: T | null;
  loading: boolean;
  error: string | null;
}

/**
 * Small data-loading hook for the admin pages. The loader identity is kept in
 * a ref so callers can pass an inline closure; `deps` controls re-fetching.
 */
export function useAsyncData<T>(loader: () => Promise<T>, deps: readonly unknown[] = []) {
  const loaderRef = useRef(loader);
  loaderRef.current = loader;

  const [state, setState] = useState<AsyncState<T>>({
    data: null,
    loading: true,
    error: null,
  });
  const [version, setVersion] = useState(0);
  const reload = useCallback(() => setVersion((value) => value + 1), []);

  useEffect(() => {
    let cancelled = false;
    setState((previous) => ({ ...previous, loading: true, error: null }));
    loaderRef
      .current()
      .then((data) => {
        if (!cancelled) setState({ data, loading: false, error: null });
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setState((previous) => ({
            ...previous,
            loading: false,
            error: getErrorMessage(error),
          }));
        }
      });
    return () => {
      cancelled = true;
    };
  }, [...deps, version]);

  return {
    ...state,
    reload,
    setData: (data: T) => setState({ data, loading: false, error: null }),
  };
}
