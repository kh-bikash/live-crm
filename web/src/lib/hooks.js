import { useCallback, useEffect, useState } from 'react';
import { api } from './api';

/** Generic "load once, expose refresh" fetcher used by the list/detail pages. */
export function useAsync(fn, deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);

  const run = useCallback(async () => {
    setLoading(true);
    try {
      setData(await fn());
      setError(null);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    run();
  }, [run]);

  return { data, error, loading, refresh: run, setData };
}

// The enum vocabulary is small and static — fetch it once per page load.
let metaCache = null;

export function useMeta() {
  const [meta, setMeta] = useState(metaCache);

  useEffect(() => {
    if (metaCache) return;
    api.meta().then((data) => {
      metaCache = data;
      setMeta(data);
    });
  }, []);

  return meta;
}

export function useUsers() {
  const [users, setUsers] = useState([]);
  useEffect(() => {
    api
      .users()
      .then(({ items }) => setUsers(items))
      .catch(() => setUsers([]));
  }, []);
  return users;
}
