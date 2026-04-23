import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import PageHeader from '../components/PageHeader';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Textarea } from '../components/ui/textarea';
import { Label } from '../components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogTrigger } from '../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { StatusBadge, PriorityBadge } from '../components/StatusBadge';
import { formatDateCL, STATUS_LABELS, PRIORITY_LABELS } from '../lib/format';
import api from '../lib/api';

const EMPTY = {
  title: '', description: '', client_id: '', assignee_name: '',
  status: 'pendiente', priority: 'media', due_date: '',
};

export default function Actividades() {
  const [items, setItems] = useState([]);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState(EMPTY);
  const [editing, setEditing] = useState(null);
  const [filter, setFilter] = useState('all');

  const load = async () => {
    setLoading(true);
    const [a, c] = await Promise.all([
      api.get('/activities'),
      api.get('/parties?kind=cliente'),
    ]);
    setItems(a.data);
    setClients(c.data);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const openNew = () => { setEditing(null); setForm(EMPTY); setOpen(true); };
  const openEdit = (row) => {
    setEditing(row);
    setForm({
      title: row.title, description: row.description || '',
      client_id: row.client_id || '',
      project_id: row.project_id || '',
      worker_id: row.worker_id || '',
      status: row.status, priority: row.priority,
      due_date: row.due_date || '',
    });
    setOpen(true);
  };

  const submit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return toast.error('El título es obligatorio');
    const payload = {
      ...form,
      client_id: form.client_id || null,
      project_id: form.project_id || null,
      worker_id: form.worker_id || null,
      due_date: form.due_date || null,
    };
    try {
      if (editing) {
        await api.put(`/activities/${editing.id}`, payload);
        toast.success('Actividad actualizada');
      } else {
        await api.post('/activities', payload);
        toast.success('Actividad creada');
      }
      setOpen(false); load();
    } catch {
      toast.error('No se pudo guardar');
    }
  };

  const remove = async (row) => {
    if (!window.confirm(`¿Eliminar "${row.title}"?`)) return;
    await api.delete(`/activities/${row.id}`);
    toast.success('Actividad eliminada');
    load();
  };

  const filtered = filter === 'all' ? items : items.filter((i) => i.status === filter);

  return (
    <div className="p-6 sm:p-8 max-w-[1400px] mx-auto">
      <PageHeader
        overline="Operación"
        title="Actividades"
        subtitle="Gestiona tickets, asignaciones y el ciclo de vida operativo."
        actions={
          <Button onClick={openNew} className="bg-cibernos-blue hover:bg-cibernos-blue-dark" data-testid="new-activity-btn">
            <Plus className="h-4 w-4 mr-1" /> Nueva actividad
          </Button>
        }
      />

      <div className="flex flex-wrap items-center gap-2 mb-4">
        <button
          onClick={() => setFilter('all')}
          data-testid="filter-all"
          className={`text-xs px-3 py-1 rounded-full border tr ${filter==='all' ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'}`}
        >Todas ({items.length})</button>
        {Object.entries(STATUS_LABELS).map(([k, v]) => {
          const n = items.filter(i => i.status === k).length;
          return (
            <button
              key={k}
              onClick={() => setFilter(k)}
              data-testid={`filter-${k}`}
              className={`text-xs px-3 py-1 rounded-full border tr ${filter===k ? 'bg-slate-900 text-white border-slate-900' : 'bg-white text-slate-700 border-slate-200 hover:border-slate-400'}`}
            >{v} ({n})</button>
          );
        })}
      </div>

      <Card className="border-slate-200 shadow-none overflow-hidden">
        <Table data-testid="activities-table">
          <TableHeader className="bg-slate-50">
            <TableRow>
              <TableHead className="w-[30%]">Título</TableHead>
              <TableHead>Cliente</TableHead>
              <TableHead>Responsable</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead>Prioridad</TableHead>
              <TableHead>Vence</TableHead>
              <TableHead className="w-[100px] text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && <TableRow><TableCell colSpan={7} className="text-center py-12 text-slate-500">Cargando…</TableCell></TableRow>}
            {!loading && filtered.length === 0 && (
              <TableRow><TableCell colSpan={7} className="text-center py-12 text-slate-500">Sin actividades. Crea la primera.</TableCell></TableRow>
            )}
            {filtered.map((row) => {
              const client = clients.find((c) => c.id === row.client_id);
              const project = projects.find((p) => p.id === row.project_id);
              return (
                <TableRow key={row.id} data-testid={`activity-row-${row.id}`}>
                  <TableCell className="font-medium text-slate-900">{row.title}</TableCell>
                  <TableCell className="text-slate-600">{client?.business_name || '—'}</TableCell>
                  <TableCell className="text-slate-600">{row.worker_name || '—'}</TableCell>
                  <TableCell><StatusBadge status={row.status} /></TableCell>
                  <TableCell><PriorityBadge priority={row.priority} /></TableCell>
                  <TableCell className="text-slate-600 tabular-nums">{formatDateCL(row.due_date)}</TableCell>
                  <TableCell className="text-right">
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(row)} data-testid={`edit-${row.id}`}><Pencil className="h-4 w-4"/></Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8 text-rose-600" onClick={() => remove(row)} data-testid={`delete-${row.id}`}><Trash2 className="h-4 w-4"/></Button>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl" data-testid="activity-dialog">
          <DialogHeader>
            <DialogTitle>{editing ? 'Editar actividad' : 'Nueva actividad'}</DialogTitle>
          </DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div>
              <Label>Título *</Label>
              <Input data-testid="activity-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </div>
            <div>
              <Label>Descripción</Label>
              <Textarea rows={3} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Cliente</Label>
                <Select value={form.client_id || 'none'} onValueChange={(v) => setForm({ ...form, client_id: v === 'none' ? '' : v })}>
                  <SelectTrigger data-testid="activity-client"><SelectValue placeholder="Selecciona cliente" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sin cliente</SelectItem>
                    {clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.business_name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Proyecto</Label>
                <Select value={form.project_id || 'none'} onValueChange={(v) => setForm({ ...form, project_id: v === 'none' ? '' : v })}>
                  <SelectTrigger><SelectValue placeholder="Sin proyecto"/></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sin proyecto</SelectItem>
                    {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.code} · {p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Responsable</Label>
                <Select value={form.worker_id || 'none'} onValueChange={(v) => setForm({ ...form, worker_id: v === 'none' ? '' : v })}>
                  <SelectTrigger><SelectValue placeholder="Sin asignar"/></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sin asignar</SelectItem>
                    {workers.map((w) => <SelectItem key={w.id} value={w.id}>{w.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Estado</Label>
                <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                  <SelectTrigger data-testid="activity-status"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(STATUS_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Prioridad</Label>
                <Select value={form.priority} onValueChange={(v) => setForm({ ...form, priority: v })}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(PRIORITY_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="col-span-2">
                <Label>Fecha de vencimiento</Label>
                <Input type="date" value={form.due_date || ''} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
              </div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-cibernos-blue hover:bg-cibernos-blue-dark" data-testid="save-activity">Guardar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
