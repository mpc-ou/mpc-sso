import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pager } from '@/components/Pager';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { post } from '@/lib/api';
import { useFetch } from '@/lib/useFetch';

const LIMIT = 20;

export default function UsersPage() {
  const { t } = useTranslation();
  const [q, setQ] = useState('');
  const [dq, setDq] = useState('');
  const [page, setPage] = useState(1);
  useEffect(() => { const x = setTimeout(() => { setDq(q); setPage(1); }, 300); return () => clearTimeout(x); }, [q]);
  const { data, loading, error, reload } = useFetch<{ data: any[]; total: number }>(`/api/admin/users?page=${page}&limit=${LIMIT}&q=${encodeURIComponent(dq)}`);

  const toggle = async (u: any) => {
    if (u.banned) await post(`/api/admin/users/${u.id}/unban`);
    else {
      if (!confirm(t('admin.users.confirmBan', { email: u.email }))) return;
      const reason = prompt(t('admin.users.banReason')) || undefined;
      await post(`/api/admin/users/${u.id}/ban`, { reason });
    }
    reload();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-4">
        <h1 className="text-xl font-semibold text-slate-900">{t('admin.users.title')} {data && <span className="text-sm font-normal text-slate-500">· {t('admin.users.total', { n: data.total })}</span>}</h1>
        <Input className="max-w-xs bg-white" placeholder={t('common.search')} value={q} onChange={(e) => setQ(e.target.value)} />
      </div>
      <Card className="p-0">
        {error && <p className="p-4 text-sm text-red-600">{error}</p>}
        {loading && !data ? <Skeleton className="m-4 h-40" /> : (
          <Table>
            <TableHeader><TableRow>
              <TableHead>{t('common.email')}</TableHead><TableHead>{t('common.name')}</TableHead><TableHead>{t('admin.users.role')}</TableHead>
              <TableHead>{t('admin.users.status')}</TableHead><TableHead>{t('admin.users.joined')}</TableHead><TableHead />
            </TableRow></TableHeader>
            <TableBody>
              {data?.data.length === 0 && <TableRow><TableCell colSpan={6} className="py-8 text-center text-slate-400">{t('common.empty')}</TableCell></TableRow>}
              {data?.data.map((u) => (
                <TableRow key={u.id}>
                  <TableCell className="font-medium">{u.email}{!u.emailVerified && <span className="ml-2 text-xs text-amber-600">{t('admin.users.unverified')}</span>}</TableCell>
                  <TableCell>{u.name || '—'}</TableCell>
                  <TableCell><Badge variant={u.role === 'admin' ? 'default' : 'secondary'}>{u.role ?? 'user'}</Badge></TableCell>
                  <TableCell>{u.banned ? <Badge variant="destructive" title={u.banReason ?? ''}>{t('admin.users.banned')}</Badge> : <Badge variant="secondary">{t('admin.users.active')}</Badge>}</TableCell>
                  <TableCell className="text-slate-500">{new Date(u.createdAt).toLocaleDateString()}</TableCell>
                  <TableCell className="text-right"><Button size="sm" variant="outline" onClick={() => toggle(u)}>{u.banned ? t('admin.users.unban') : t('admin.users.ban')}</Button></TableCell>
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
