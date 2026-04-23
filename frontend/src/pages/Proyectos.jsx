import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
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
import { formatCLP, formatDateCL } from '../lib/format';

const EMPTY = {
  code: '', name: '', client_id: '', status: 'activo',
  budget: 0, cost_center: '', starts_at: '', ends_at: '', notes: '',
};

const STATUS_COLORS = {
  activo: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  pausado: 'bg-amber-50 text-amber-700 border-amber-200',
  finalizado: 'bg-slate-100 text-slate-600 border-slate-200',
};

export default function Proyectos() {
  const [items, setItems] = useState([]);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);

  const load = async () => {
    setLoading(true);
    const [p, c] = await Promise.all([api.get('/projects'), api.get('/parties?kind=cliente')]);
    setItems(p.data); setClients(c.data); setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const openNew = () => { setEditing(null); setForm(EMPTY); setOpen(true); };
  const openEdit = (row) => {
    setEditing(row);
    setForm({ ...EMPTY, ...row, starts_at: row.starts_at || '', ends_at: row.ends_at || '' });
    setOpen(true);
  };

  const save = async (e) => {
    e.preventDefault();
    if (!form.code.trim() || !form.name.trim()) return toast.error('Código y nombre son obligatorios');
    const payload = {
      ...form,
      budget: Number(form.budget) || 0,
      client_id: form.client_id || null,
      starts_at: form.starts_at || null,
      ends_at: form.ends_at || null,
    };
    try {
      if (editing) { await api.put(`/projects/${editing.id}`, payload); toast.success('Actualizado'); }
      else { await api.post('/projects', payload); toast.success('Creado'); }
      setOpen(false); load();
    } catch { toast.error('Error al guardar'); }
  };

  const remove = async (row) => {
    if (!window.confirm(`¿Eliminar ${row.name}?`)) return;
    await api.delete(`/projects/${row.id}`);
    toast.success('Eliminado'); load();
  };

  return (
    <div className="p-6 sm:p-8 max-w-[1400px] mx-auto">
      <PageHeader
        overline="Operación"
        title="Proyectos"
        subtitle="Administra proyectos Cibernos con presupuesto, centro de costo y cliente asociado."
        actions={
          <Button onClick={openNew} className="bg-cibernos-blue hover:bg-cibernos-blue-dark" data-testid="new-project-btn">
            <Plus className="h-4 w-4 mr-1"/> Nuevo proyecto
          </Button>
        }
      />

      <Card className="border-slate-200 shadow-none overflow-hidden">
        <Table data-testid="projects-table">
          <TableHeader className="bg-slate-50">
            <TableRow>
              <TableHead>Código</TableHead>
              <TableHead>Nombre</TableHead>
              <TableHead>Cliente</TableHead>
              <TableHead>Centro costo</TableHead>
              <TableHead>Periodo</TableHead>
              <TableHead className="text-right">Presupuesto</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="w-[100px] text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && <TableRow><TableCell colSpan={8} className="text-center py-12 text-slate-500">Cargando…</TableCell></TableRow>}
            {!loading && items.length === 0 && <TableRow><TableCell colSpan={8} className="text-center py-12 text-slate-500">Sin proyectos. Crea el primero.</TableCell></TableRow>}
            {items.map((p) => (
              <TableRow key={p.id} data-testid={`project-row-${p.id}`}>
                <TableCell className="mono text-xs text-slate-500">{p.code}</TableCell>
                <TableCell className="font-medium text-slate-900">{p.name}</TableCell>
                <TableCell className="text-slate-600">{p.client_name || '—'}</TableCell>
                <TableCell className="text-slate-600 mono text-xs">{p.cost_center || '—'}</TableCell>
                <TableCell className="text-slate-600 tabular-nums text-xs">
                  {formatDateCL(p.starts_at)} · {formatDateCL(p.ends_at)}
                </TableCell>
                <TableCell className="text-right tabular-nums">{formatCLP(p.budget)}</TableCell>
                <TableCell>
                  <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium capitalize ${STATUS_COLORS[p.status]}`}>
                    {p.status}
                  </span>
                </TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(p)}><Pencil className="h-4 w-4"/></Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-rose-600" onClick={() => remove(p)}><Trash2 className="h-4 w-4"/></Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-2xl" data-testid="project-dialog">
          <DialogHeader><DialogTitle>{editing ? 'Editar' : 'Nuevo'} proyecto</DialogTitle></DialogHeader>
          <form onSubmit={save} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Código *</Label><Input data-testid="project-code" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} placeholder="PROY-001"/></div>
              <div><Label>Estado</Label>
                <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                  <SelectTrigger><SelectValue/></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="activo">Activo</SelectItem>
                    <SelectItem value="pausado">Pausado</SelectItem>
                    <SelectItem value="finalizado">Finalizado</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>
            <div><Label>Nombre *</Label><Input data-testid="project-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}/></div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Cliente</Label>
                <Select value={form.client_id || 'none'} onValueChange={(v) => setForm({ ...form, client_id: v === 'none' ? '' : v })}>
                  <SelectTrigger data-testid="project-client"><SelectValue placeholder="Sin cliente"/></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sin cliente</SelectItem>
                    {clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.business_name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div><Label>Centro de costo</Label><Input value={form.cost_center} onChange={(e) => setForm({ ...form, cost_center: e.target.value })} placeholder="CC-01"/></div>
              <div><Label>Inicio</Label><Input type="date" value={form.starts_at || ''} onChange={(e) => setForm({ ...form, starts_at: e.target.value })}/></div>
              <div><Label>Término</Label><Input type="date" value={form.ends_at || ''} onChange={(e) => setForm({ ...form, ends_at: e.target.value })}/></div>
              <div className="col-span-2"><Label>Presupuesto (CLP)</Label><Input type="number" value={form.budget} onChange={(e) => setForm({ ...form, budget: e.target.value })}/></div>
            </div>
            <div><Label>Notas</Label><Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })}/></div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-cibernos-blue hover:bg-cibernos-blue-dark" data-testid="save-project">Guardar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
