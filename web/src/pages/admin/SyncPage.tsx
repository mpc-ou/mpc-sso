import { RefreshCw } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { post } from '@/lib/api';
import { useFetch } from '@/lib/useFetch';

const fmt = (iso?: string) => (iso ? new Date(iso).toLocaleString() : undefined);

export default function SyncPage() {
  const { t } = useTranslation();
  const { data, loading, reload } = useFetch<any>('/api/admin/sync');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();

  const run = async () => {
    setBusy(true); setMsg(undefined);
    try { const r = await post('/api/admin/sync'); setMsg({ ok: true, text: t('admin.sync.ok', { n: r.fetched }) }); }
    catch (e: any) { setMsg({ ok: false, text: e.message }); }
    finally { setBusy(false); reload(); }
  };

  const stale = data?.last_run_at && !data.last_error ? Date.now() - new Date(data.last_synced_at ?? data.last_run_at).getTime() > 24 * 3600e3 : false;
  const Row = ({ k, v }: { k: string; v: any }) => (
    <div className="flex justify-between gap-4 border-b border-slate-100 py-2 text-sm last:border-0"><span className="text-slate-500">{k}</span><span className="text-right font-medium">{v}</span></div>
  );

  return (
    <div className="max-w-2xl space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-slate-900">{t('admin.sync.title')}</h1>
        <Button onClick={run} disabled={busy}><RefreshCw className={`mr-1 h-4 w-4 ${busy ? 'animate-spin' : ''}`} />{busy ? t('admin.sync.running') : t('admin.sync.now')}</Button>
      </div>
      <p className="text-sm text-slate-500">{t('admin.sync.desc')}</p>
      {msg && <p className={`rounded-md p-2 text-sm ${msg.ok ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>{msg.text}</p>}
      {data && data.members === 0 && <p className="rounded-md bg-amber-50 p-2 text-sm text-amber-800">{t('admin.sync.empty')}</p>}
      {stale && <p className="rounded-md bg-amber-50 p-2 text-sm text-amber-800">{t('admin.sync.stale')}</p>}
      <Card className="p-4">
        {loading && !data ? <Skeleton className="h-32" /> : (
          <>
            <Row k={t('admin.sync.members')} v={data.members} />
            <Row k={t('admin.sync.allowed')} v={data.allowed} />
            <Row k={t('admin.sync.lastRun')} v={fmt(data.last_run_at) ?? t('admin.sync.never')} />
            <Row k={t('admin.sync.lastFull')} v={fmt(data.last_full_at) ?? t('admin.sync.never')} />
            <Row k={t('admin.sync.source')} v={data.last_source || '—'} />
            {data.last_error && <Row k={t('admin.sync.error')} v={<span className="text-red-600">{data.last_error}</span>} />}
          </>
        )}
      </Card>
    </div>
  );
}
