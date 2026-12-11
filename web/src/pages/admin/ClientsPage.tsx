import { Copy, Plus, Trash2 } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { useOutletContext } from 'react-router-dom';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Skeleton } from '@/components/ui/skeleton';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { api, post } from '@/lib/api';
import { useFetch } from '@/lib/useFetch';
import type { AdminCtx } from './AdminLayout';

const asList = (v: unknown): string[] => (Array.isArray(v) ? v : typeof v === 'string' ? (() => { try { return JSON.parse(v); } catch { return [v]; } })() : []);

function CopyField({ label, value }: { label: string; value: string }) {
  const { t } = useTranslation();
  const [done, setDone] = useState(false);
  return (
    <div className="space-y-1">
      <Label>{label}</Label>
      <div className="flex gap-2">
        <Input readOnly value={value} className="font-mono text-xs" onFocus={(e) => e.currentTarget.select()} />
        <Button type="button" variant="outline" size="icon" title={t('common.copy')} onClick={() => { navigator.clipboard.writeText(value); setDone(true); setTimeout(() => setDone(false), 1500); }}>
          {done ? '✓' : <Copy className="h-4 w-4" />}
        </Button>
      </div>
    </div>
  );
}

export default function ClientsPage() {
  const { t } = useTranslation();
  const { issuer } = useOutletContext<AdminCtx>();
  const { data, loading, error, reload } = useFetch<{ data: any[] }>('/api/admin/clients');
  const [open, setOpen] = useState(false);
  const [created, setCreated] = useState<any>(null);
  const [form, setForm] = useState({ name: '', uris: '', skipConsent: false });
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const create = async (e: FormEvent) => {
    e.preventDefault(); setBusy(true); setErr('');
    try {
      const r = await post('/api/admin/clients', {
        name: form.name.trim(),
        redirectUris: form.uris.split('\n').map((s) => s.trim()).filter(Boolean),
        skipConsent: form.skipConsent,
      });
      setCreated(r); setOpen(false); setForm({ name: '', uris: '', skipConsent: false }); reload();
    } catch (x: any) { setErr(x.message); } finally { setBusy(false); }
  };
  const remove = async (c: any) => {
    if (!confirm(t('admin.clients.confirmDelete', { name: c.name }))) return;
    await api(`/api/admin/clients/${c.clientId}`, { method: 'DELETE' }); reload();
  };

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-semibold text-slate-900">{t('admin.clients.title')}</h1>
        <Button onClick={() => { setErr(''); setOpen(true); }}><Plus className="mr-1 h-4 w-4" />{t('admin.clients.add')}</Button>
      </div>
      <p className="text-sm text-slate-500">{t('admin.clients.issuer')}: <code className="rounded bg-slate-100 px-1.5 py-0.5 text-xs">{issuer}</code></p>

      <Card className="p-0">
        {error && <p className="p-4 text-sm text-red-600">{error}</p>}
        {loading && !data ? <Skeleton className="m-4 h-32" /> : (
          <Table>
            <TableHeader><TableRow>
              <TableHead>{t('common.name')}</TableHead><TableHead>{t('admin.clients.id')}</TableHead><TableHead>{t('admin.clients.uris')}</TableHead><TableHead />
            </TableRow></TableHeader>
            <TableBody>
              {data?.data.length === 0 && <TableRow><TableCell colSpan={4} className="py-8 text-center text-slate-400">{t('common.empty')}</TableCell></TableRow>}
              {data?.data.map((c) => (
                <TableRow key={c.id}>
                  <TableCell className="font-medium">
                    {c.name}{' '}
                    <Badge variant={c.skipConsent ? 'secondary' : 'outline'}>{c.skipConsent ? t('admin.clients.firstParty') : t('admin.clients.thirdParty')}</Badge>
                    {c.disabled && <Badge variant="destructive" className="ml-1">{t('admin.clients.disabled')}</Badge>}
                  </TableCell>
                  <TableCell className="font-mono text-xs">{c.clientId}</TableCell>
                  <TableCell className="max-w-xs text-xs text-slate-500">{asList(c.redirectUris).map((u) => <div key={u} className="truncate">{u}</div>)}</TableCell>
                  <TableCell className="text-right"><Button size="icon" variant="ghost" title={t('common.delete')} onClick={() => remove(c)}><Trash2 className="h-4 w-4 text-red-600" /></Button></TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <form onSubmit={create} className="space-y-4">
            <DialogHeader><DialogTitle>{t('admin.clients.add')}</DialogTitle></DialogHeader>
            {err && <p className="rounded-md bg-red-50 p-2 text-sm text-red-700">{err}</p>}
            <div className="space-y-1"><Label htmlFor="cn">{t('admin.clients.name')}</Label><Input id="cn" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></div>
            <div className="space-y-1">
              <Label htmlFor="cu">{t('admin.clients.uris')}</Label>
              <Textarea id="cu" required rows={3} placeholder="https://portal.example.com/api/auth/callback/sso" value={form.uris} onChange={(e) => setForm({ ...form, uris: e.target.value })} />
              <p className="text-xs text-slate-500">{t('admin.clients.urisHint')}</p>
            </div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.skipConsent} onChange={(e) => setForm({ ...form, skipConsent: e.target.checked })} />{t('admin.clients.skipConsent')}</label>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>{t('common.cancel')}</Button>
              <Button type="submit" disabled={busy}>{t('common.create')}</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={!!created} onOpenChange={(o) => !o && setCreated(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{t('admin.clients.created')}</DialogTitle>
            <DialogDescription className="text-amber-700">{t('admin.clients.secretOnce')}</DialogDescription>
          </DialogHeader>
          {created && (<div className="space-y-3">
            <CopyField label="client_id" value={created.client_id} />
            <CopyField label="client_secret" value={created.client_secret ?? ''} />
            <CopyField label="issuer" value={issuer} />
          </div>)}
          <DialogFooter><Button onClick={() => setCreated(null)}>OK</Button></DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
