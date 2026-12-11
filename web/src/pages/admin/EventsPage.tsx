import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pager } from '@/components/Pager';
import { Badge } from '@/components/ui/badge';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { useFetch } from '@/lib/useFetch';

const LIMIT = 25;

export default function EventsPage() {
  const { t } = useTranslation();
  const [page, setPage] = useState(1);
  const { data, loading, error } = useFetch<{ data: any[]; total: number }>(`/api/admin/login-events?page=${page}&limit=${LIMIT}`);
  return (
    <div className="space-y-4">
      <h1 className="text-xl font-semibold text-slate-900">{t('admin.events.title')}</h1>
      <Card className="p-0">
        {error && <p className="p-4 text-sm text-red-600">{error}</p>}
        {loading && !data ? <Skeleton className="m-4 h-40" /> : (
          <Table>
            <TableHeader><TableRow>
              <TableHead>{t('admin.events.time')}</TableHead><TableHead>{t('admin.events.user')}</TableHead>
              <TableHead>{t('admin.events.method')}</TableHead><TableHead>{t('admin.events.ip')}</TableHead><TableHead>{t('admin.events.result')}</TableHead>
            </TableRow></TableHeader>
            <TableBody>
              {data?.data.length === 0 && <TableRow><TableCell colSpan={5} className="py-8 text-center text-slate-400">{t('common.empty')}</TableCell></TableRow>}
              {data?.data.map((e) => (
                <TableRow key={e.id}>
                  <TableCell className="text-slate-500">{new Date(e.createdAt).toLocaleString()}</TableCell>
                  <TableCell>{e.email ?? e.userId ?? '—'}</TableCell>
                  <TableCell><Badge variant="secondary">{e.method}</Badge></TableCell>
                  <TableCell className="font-mono text-xs text-slate-500">{e.ip ?? '—'}</TableCell>
                  <TableCell><Badge variant={e.result === 'success' ? 'secondary' : 'destructive'}>{e.result}</Badge></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>
      {data && <Pager page={page} limit={LIMIT} total={data.total} onPage={setPage} />}
    </div>
  );
}
