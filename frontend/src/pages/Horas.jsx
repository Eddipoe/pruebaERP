import React, { useEffect, useState } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import PageHeader from '../components/PageHeader';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Textarea } from '../components/ui/textarea';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import api from '../lib/api';
import { formatCLP, formatDateCL, formatNumber } from '../lib/format';

const EMPTY = {
  worker_id: '', project_id: '', activity_id: '',
  date: new Date().toISOString().slice(0, 10),
  regular_hours: 0, overtime_hours: 0, hourly_rate: 0, notes: '',
};

export default function Horas() {
  const [items, setItems] = useState([]);
  const [activities, setActivities] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);

  const load = async () => {
    setLoading(true);
    const [t, a, w, p] = await Promise.all([
      api.get('/time-entries'), api.get('/activities'),
      api.get('/workers'), api.get('/projects'),
    ]);
    setItems(t.data); setActivities(a.data); setWorkers(w.data); setProjects(p.data);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.date) return toast.error('Fecha obligatoria');
    const activity = activities.find((a) => a.id === form.activity_id);
    const payload = {
      ...form,
      worker_id: form.worker_id || null,
      project_id: form.project_id || null,
      activity_id: form.activity_id || null,
      activity_title: activity?.title || null,
      regular_hours: Number(form.regular_hours) || 0,
      overtime_hours: Number(form.overtime_hours) || 0,
      hourly_rate: Number(form.hourly_rate) || 0,
    };
    try {
      await api.post('/time-entries', payload);
      toast.success('Registro guardado');
      setOpen(false); setForm(EMPTY); load();
    } catch { toast.error('Error al guardar'); }
  };

  const onWorker = (v) => {
    const w = workers.find((x) => x.id === v);
    setForm({ ...form, worker_id: v === 'none' ? '' : v, hourly_rate: w ? w.hourly_rate : form.hourly_rate });
  };

  const remove = async (id) => {
    if (!window.confirm('¿Eliminar registro?')) return;
    await api.delete(`/time-entries/${id}`);
    toast.success('Eliminado'); load();
  };

  const totals = items.reduce((acc, it) => ({
    reg: acc.reg + (it.regular_hours || 0),
    ot: acc.ot + (it.overtime_hours || 0),
    cost: acc.cost + (it.cost || 0),
  }), { reg: 0, ot: 0, cost: 0 });

  const preview = () => {
    const r = Number(form.regular_hours) || 0;
    const o = Number(form.overtime_hours) || 0;
    const rate = Number(form.hourly_rate) || 0;
    return Math.round(r * rate + o * rate * 1.5);
  };

  return (
    <div className="p-6 sm:p-8 max-w-[1400px] mx-auto">
      <PageHeader
        overline="Recursos"
        title="Horas Hombre (HHEE)"
        subtitle="Registra horas por trabajador y proyecto. Calcula costos y sobretiempo automáticamente."
        actions={
          <Button onClick={() => setOpen(true)} className="bg-cibernos-blue hover:bg-cibernos-blue-dark" data-testid="new-time-btn">
            <Plus className="h-4 w-4 mr-1"/> Registrar horas
          </Button>
        }
      />

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 mb-6">
        <Card className="p-6 border-slate-200 shadow-none">
          <div className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500 mb-2">Horas regulares</div>
          <div className="text-3xl font-extrabold tracking-tighter tabular-nums">{formatNumber(totals.reg)} hr</div>
        </Card>
        <Card className="p-6 border-slate-200 shadow-none">
          <div className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500 mb-2">Horas extras</div>
          <div className="text-3xl font-extrabold tracking-tighter tabular-nums text-amber-700">{formatNumber(totals.ot)} hr</div>
        </Card>
        <Card className="p-6 border-slate-200 shadow-none">
          <div className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500 mb-2">Costo total</div>
          <div className="text-3xl font-extrabold tracking-tighter tabular-nums">{formatCLP(totals.cost)}</div>
        </Card>
      </div>

      <Card className="border-slate-200 shadow-none overflow-hidden">
        <Table data-testid="time-table">
          <TableHeader className="bg-slate-50">
            <TableRow>
              <TableHead>Fecha</TableHead>
              <TableHead>Trabajador</TableHead>
              <TableHead>Proyecto</TableHead>
              <TableHead>Actividad</TableHead>
              <TableHead className="text-right">Hr reg.</TableHead>
              <TableHead className="text-right">Hr extra</TableHead>
              <TableHead className="text-right">Tarifa</TableHead>
              <TableHead className="text-right">Costo</TableHead>
              <TableHead className="w-[60px]"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && <TableRow><TableCell colSpan={9} className="text-center py-12 text-slate-500">Cargando…</TableCell></TableRow>}
            {!loading && items.length === 0 && <TableRow><TableCell colSpan={9} className="text-center py-12 text-slate-500">Sin registros.</TableCell></TableRow>}
            {items.map((t) => {
              const proj = projects.find((p) => p.id === t.project_id);
              return (
                <TableRow key={t.id} data-testid={`time-row-${t.id}`}>
                  <TableCell className="tabular-nums text-slate-600">{formatDateCL(t.date)}</TableCell>
                  <TableCell className="font-medium text-slate-900">{t.worker_name || t.user_name}</TableCell>
                  <TableCell className="text-slate-600">{proj?.name || '—'}</TableCell>
                  <TableCell className="text-slate-600">{t.activity_title || '—'}</TableCell>
                  <TableCell className="text-right tabular-nums">{formatNumber(t.regular_hours)}</TableCell>
                  <TableCell className="text-right tabular-nums text-amber-700">{formatNumber(t.overtime_hours)}</TableCell>
                  <TableCell className="text-right tabular-nums text-slate-600">{formatCLP(t.hourly_rate)}</TableCell>
                  <TableCell className="text-right tabular-nums font-semibold">{formatCLP(t.cost)}</TableCell>
                  <TableCell>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-rose-600" onClick={() => remove(t.id)}>
                      <Trash2 className="h-4 w-4"/>
                    </Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent data-testid="time-dialog">
          <DialogHeader><DialogTitle>Registrar horas</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Fecha *</Label><Input type="date" data-testid="time-date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })}/></div>
              <div><Label>Trabajador</Label>
                <Select value={form.worker_id || 'none'} onValueChange={onWorker}>
                  <SelectTrigger data-testid="time-worker"><SelectValue placeholder="Selecciona"/></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">—</SelectItem>
                    {workers.map((w) => <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div><Label>Proyecto</Label>
                <Select value={form.project_id || 'none'} onValueChange={(v) => setForm({ ...form, project_id: v === 'none' ? '' : v })}>
                  <SelectTrigger><SelectValue placeholder="Sin proyecto"/></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sin proyecto</SelectItem>
                    {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.code} · {p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div><Label>Actividad</Label>
                <Select value={form.activity_id || 'none'} onValueChange={(v) => setForm({ ...form, activity_id: v === 'none' ? '' : v })}>
                  <SelectTrigger><SelectValue placeholder="Sin actividad"/></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sin actividad</SelectItem>
                    {activities.map((a) => <SelectItem key={a.id} value={a.id}>{a.title}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div><Label>Tarifa/hora (CLP)</Label><Input type="number" data-testid="time-rate" value={form.hourly_rate} onChange={(e) => setForm({ ...form, hourly_rate: e.target.value })}/></div>
              <div></div>
              <div><Label>Horas regulares</Label><Input type="number" step="0.5" data-testid="time-reg" value={form.regular_hours} onChange={(e) => setForm({ ...form, regular_hours: e.target.value })}/></div>
              <div><Label>Horas extras (×1.5)</Label><Input type="number" step="0.5" data-testid="time-ot" value={form.overtime_hours} onChange={(e) => setForm({ ...form, overtime_hours: e.target.value })}/></div>
            </div>
            <div><Label>Notas</Label><Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })}/></div>
            <div className="bg-slate-50 rounded-md p-3 flex items-center justify-between">
              <span className="text-sm text-slate-600">Costo estimado</span>
              <span className="tabular-nums font-bold text-lg" data-testid="cost-preview">{formatCLP(preview())}</span>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-cibernos-blue hover:bg-cibernos-blue-dark" data-testid="save-time">Guardar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
