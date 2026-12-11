import { useCallback, useEffect, useState } from 'react';
import { api } from './api';

export function useFetch<T = any>(url: string) {
  const [data, setData] = useState<T>();
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string>();
  const reload = useCallback(() => {
    setLoading(true);
    api<T>(url).then((d) => { setData(d); setError(undefined); }).catch((e) => setError(e.message)).finally(() => setLoading(false));
  }, [url]);
  useEffect(reload, [reload]);
  return { data, loading, error, reload };
}
