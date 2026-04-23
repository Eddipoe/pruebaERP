import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, Eye } from 'lucide-react';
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
import FileUpload from '../components/FileUpload';
import api from '../lib/api';
import { formatCLP, formatDateCL } from '../lib/format';

const CONCEPTOS = [
  { k: 'alojamiento', label: 'Alojamiento' },
  { k: 'transporte', label: 'Transporte' },
  { k: 'pasaje', label: 'Pasaje' },
  { k: 'almuerzo', label: 'Almuerzo' },
  { k: 'peaje', label: 'Peaje' },
  { k: 'combustible', label: 'Combustible' },
  { k: 'otros', label: 'Otros' },
];

const STATUS = {
  borrador: 'Borrador', enviada: 'Enviada', aprobada: 'Aprobada',
  rechazada: 'Rechazada', pagada: 'Pagada',
};
const STATUS_COLOR = {
  borrador: 'bg-slate-100 text-slate-700 border-slate-200',
  enviada: 'bg-blue-50 text-blue-700 border-blue-200',
  aprobada: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  rechazada: 'bg-rose-50 text-rose-700 border-rose-200',
  pagada: 'bg-violet-50 text-violet-700 border-violet-200',
};

const EMPTY = {
  project_id: '', worker_id: '', activity_id: '', cost_center: '',
  date: new Date().toISOString().slice(0, 10),
  items: [{ concept: 'transporte', amount: 0, description: '', attachment_id: null, attachment_name: null }],
  status: 'borrador', notes: '',
};

export default function Rendiciones() {
  const [items, setItems] = useState([]);
  const [projects, setProjects] = useState([]);
  const [workers, setWorkers] = useState([]);
  const [activities, setActivities] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [viewing, setViewing] = useState(null);

  const load = async () => {
    setLoading(true);
    const [r, p, w, a] = await Promise.all([
      api.get('/rendiciones'), api.get('/projects'),
      api.get('/workers'), api.get('/activities'),
    ]);
    setItems(r.data); setProjects(p.data); setWorkers(w.data); setActivities(a.data);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const openNew = () => { setEditing(null); setForm(EMPTY); setOpen(true); };
  const openEdit = (row) => {
    setEditing(row);
    setForm({
      ...EMPTY, ...row,
      project_id: row.project_id || '', worker_id: row.worker_id || '',
      activity_id: row.activity_id || '', cost_center: row.cost_center || '',
      date: row.date, notes: row.notes || '',
      items: (row.items && row.items.length) ? row.items : EMPTY.items,
    });
    setOpen(true);
  };

  const addItem = () => setForm({ ...form, items: [...form.items, { concept: 'otros', amount: 0, description: '', attachment_id: null, attachment_name: null }] });
  const rmItem = (i) => setForm({ ...form, items: form.items.filter((_, idx) => idx !== i) });
  const updItem = (i, patch) => {
    const items = [...form.items];
    items[i] = { ...items[i], ...patch };
    setForm({ ...form, items });
  };
  const setAttachment = (i, fileRef) => {
    updItem(i, {
      attachment_id: fileRef?.file_id || null,
      attachment_name: fileRef?.filename || null,
    });
  };

  const total = () => form.items.reduce((s, it) => s + (Number(it.amount) || 0), 0);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.date) return toast.error('Fecha obligatoria');
    if (form.items.some((it) => !it.concept || !(Number(it.amount) > 0))) return toast.error('Cada concepto requiere monto mayor a 0');
    const payload = {
      ...form,
      project_id: form.project_id || null,
      worker_id: form.worker_id || null,
      activity_id: form.activity_id || null,
      items: form.items.map((it) => ({
        concept: it.concept, amount: Number(it.amount) || 0,
        description: it.description || null,
        attachment_id: it.attachment_id || null,
        attachment_name: it.attachment_name || null,
      })),
    };
    try {
      if (editing) { await api.put(`/rendiciones/${editing.id}`, payload); toast.success('Actualizada'); }
      else { await api.post('/rendiciones', payload); toast.success('Rendición creada'); }
      setOpen(false); load();
    } catch { toast.error('Error al guardar'); }
  };

  const changeStatus = async (id, status) => {
    await api.put(`/rendiciones/${id}/status?status=${status}`);
    toast.success('Estado actualizado'); load();
  };

  const remove = async (id) => {
    if (!window.confirm('¿Eliminar rendición?')) return;
    await api.delete(`/rendiciones/${id}`);
    toast.success('Eliminada'); load();
  };

  return (
    <div className="p-6 sm:p-8 max-w-[1400px] mx-auto">
      <PageHeader
        overline="Gastos"
        title="Rendiciones por proyecto"
        subtitle="Rendición de gastos con boletas adjuntas, asignada a trabajador y proyecto."
        actions={
          <Button onClick={openNew} className="bg-cibernos-blue hover:bg-cibernos-blue-dark" data-testid="new-rendicion-btn">
            <Plus className="h-4 w-4 mr-1"/> Nueva rendición
          </Button>
        }
      />

      <Card className="border-slate-200 shadow-none overflow-hidden">
        <Table data-testid="rendiciones-table">
          <TableHeader className="bg-slate-50">
            <TableRow>
              <TableHead>N°</TableHead>
              <TableHead>Fecha</TableHead>
              <TableHead>Proyecto</TableHead>
              <TableHead>Trabajador</TableHead>
              <TableHead>Conceptos</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="w-[140px] text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && <TableRow><TableCell colSpan={8} className="text-center py-12 text-slate-500">Cargando…</TableCell></TableRow>}
            {!loading && items.length === 0 && <TableRow><TableCell colSpan={8} className="text-center py-12 text-slate-500">Sin rendiciones aún.</TableCell></TableRow>}
            {items.map((r) => (
              <TableRow key={r.id} data-testid={`rendicion-row-${r.id}`}>
                <TableCell className="mono font-medium text-slate-900">{r.number}</TableCell>
                <TableCell className="tabular-nums text-slate-600">{formatDateCL(r.date)}</TableCell>
                <TableCell className="text-slate-600">{r.project_name || '—'}</TableCell>
                <TableCell className="text-slate-900">{r.worker_name || '—'}</TableCell>
                <TableCell className="text-xs text-slate-600">{r.items?.length || 0} ítem(s)</TableCell>
                <TableCell className="text-right tabular-nums font-semibold">{formatCLP(r.total)}</TableCell>
                <TableCell>
                  <Select value={r.status} onValueChange={(v) => changeStatus(r.id, v)}>
                    <SelectTrigger className={`h-7 text-[11px] w-[110px] border ${STATUS_COLOR[r.status]}`}><SelectValue/></SelectTrigger>
                    <SelectContent>
                      {Object.entries(STATUS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setViewing(r)}><Eye className="h-4 w-4"/></Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(r)}><Pencil className="h-4 w-4"/></Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-rose-600" onClick={() => remove(r.id)}><Trash2 className="h-4 w-4"/></Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      {/* Create/Edit dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-4xl max-h-[90vh] overflow-y-auto" data-testid="rendicion-dialog">
          <DialogHeader><DialogTitle>{editing ? 'Editar' : 'Nueva'} rendición</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div className="grid grid-cols-3 gap-4">
              <div><Label>Fecha *</Label><Input type="date" value={form.date} onChange={(e) => setForm({ ...form, date: e.target.value })}/></div>
              <div><Label>Proyecto</Label>
                <Select value={form.project_id || 'none'} onValueChange={(v) => setForm({ ...form, project_id: v === 'none' ? '' : v })}>
                  <SelectTrigger data-testid="rendicion-project"><SelectValue placeholder="Sin proyecto"/></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sin proyecto</SelectItem>
                    {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.code} · {p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div><Label>Trabajador</Label>
                <Select value={form.worker_id || 'none'} onValueChange={(v) => setForm({ ...form, worker_id: v === 'none' ? '' : v })}>
                  <SelectTrigger data-testid="rendicion-worker"><SelectValue placeholder="Sin trabajador"/></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sin trabajador</SelectItem>
                    {workers.map((w) => <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div><Label>Actividad relacionada</Label>
                <Select value={form.activity_id || 'none'} onValueChange={(v) => setForm({ ...form, activity_id: v === 'none' ? '' : v })}>
                  <SelectTrigger><SelectValue placeholder="Sin actividad"/></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sin actividad</SelectItem>
                    {activities.map((a) => <SelectItem key={a.id} value={a.id}>{a.title}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div><Label>Centro de costo</Label><Input value={form.cost_center} onChange={(e) => setForm({ ...form, cost_center: e.target.value })} placeholder="CC-01"/></div>
              <div><Label>Estado</Label>
                <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                  <SelectTrigger><SelectValue/></SelectTrigger>
                  <SelectContent>
                    {Object.entries(STATUS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Conceptos y boletas</Label>
                <Button type="button" variant="outline" size="sm" onClick={addItem}>+ Agregar concepto</Button>
              </div>
              <div className="space-y-2">
                {form.items.map((it, i) => (
                  <div key={i} className="border border-slate-200 rounded-md p-3 bg-slate-50/50">
                    <div className="grid grid-cols-12 gap-2 items-start">
                      <div className="col-span-3">
                        <Label className="text-xs">Concepto</Label>
                        <Select value={it.concept} onValueChange={(v) => updItem(i, { concept: v })}>
                          <SelectTrigger data-testid={`item-concept-${i}`}><SelectValue/></SelectTrigger>
                          <SelectContent>
                            {CONCEPTOS.map((c) => <SelectItem key={c.k} value={c.k}>{c.label}</SelectItem>)}
                          </SelectContent>
                        </Select>
                      </div>
                      <div className="col-span-3">
                        <Label className="text-xs">Monto (CLP)</Label>
                        <Input type="number" value={it.amount} onChange={(e) => updItem(i, { amount: e.target.value })} data-testid={`item-amount-${i}`}/>
                      </div>
                      <div className="col-span-4">
                        <Label className="text-xs">Descripción</Label>
                        <Input value={it.description || ''} onChange={(e) => updItem(i, { description: e.target.value })} placeholder="Detalle"/>
                      </div>
                      <div className="col-span-2 flex items-end gap-1">
                        <Button type="button" variant="ghost" size="icon" className="h-9 w-9 text-rose-600" onClick={() => rmItem(i)} disabled={form.items.length <= 1}>
                          <Trash2 className="h-4 w-4"/>
                        </Button>
                      </div>
                    </div>
                    <div className="mt-2">
                      <Label className="text-xs text-slate-500">Boleta / comprobante</Label>
                      <FileUpload
                        compact
                        testId={`item-file-${i}`}
                        value={it.attachment_id ? { file_id: it.attachment_id, filename: it.attachment_name } : null}
                        onChange={(ref) => setAttachment(i, ref)}
                      />
                    </div>
                  </div>
                ))}
              </div>
              <div className="flex justify-end text-right pt-2">
                <div className="bg-slate-900 text-white rounded-md px-4 py-2 tabular-nums">
                  <span className="text-xs uppercase tracking-[0.18em] text-cibernos-green mr-3">Total</span>
                  <span className="font-bold text-lg">{formatCLP(total())}</span>
                </div>
              </div>
            </div>

            <div><Label>Notas</Label><Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })}/></div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-cibernos-blue hover:bg-cibernos-blue-dark" data-testid="save-rendicion">Guardar rendición</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* View dialog */}
      <Dialog open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>{viewing?.number} · Rendición</DialogTitle>
          </DialogHeader>
          {viewing && (
            <div className="space-y-3">
              <div className="grid grid-cols-3 gap-3 text-sm">
                <div><span className="text-slate-500 text-xs">Fecha</span><div className="font-medium">{formatDateCL(viewing.date)}</div></div>
                <div><span className="text-slate-500 text-xs">Proyecto</span><div className="font-medium">{viewing.project_name || '—'}</div></div>
                <div><span className="text-slate-500 text-xs">Trabajador</span><div className="font-medium">{viewing.worker_name || '—'}</div></div>
              </div>
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead>Concepto</TableHead>
                    <TableHead>Descripción</TableHead>
                    <TableHead className="text-right">Monto</TableHead>
                    <TableHead>Boleta</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {viewing.items?.map((it, i) => (
                    <TableRow key={i}>
                      <TableCell className="capitalize">{it.concept}</TableCell>
                      <TableCell className="text-slate-600">{it.description || '—'}</TableCell>
                      <TableCell className="text-right tabular-nums font-medium">{formatCLP(it.amount)}</TableCell>
                      <TableCell>
                        {it.attachment_id ? (
                          <FileUpload
                            compact
                            value={{ file_id: it.attachment_id, filename: it.attachment_name }}
                            onChange={() => {}}
                          />
                        ) : <span className="text-xs text-slate-400">—</span>}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="bg-slate-50 rounded-md p-4 flex justify-between font-bold">
                <span>Total</span>
                <span className="tabular-nums text-lg">{formatCLP(viewing.total)}</span>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
