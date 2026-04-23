import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import PageHeader from '../components/PageHeader';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Switch } from '../components/ui/switch';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import api from '../lib/api';
import { formatRUT, formatCLP } from '../lib/format';

const EMPTY = { name: '', rut: '', position: '', email: '', phone: '', hourly_rate: 0, active: true };

export default function Trabajadores() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);

  const load = async () => {
    setLoading(true);
    const { data } = await api.get('/workers');
    setItems(data); setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const openNew = () => { setEditing(null); setForm(EMPTY); setOpen(true); };
  const openEdit = (row) => { setEditing(row); setForm({ ...EMPTY, ...row }); setOpen(true); };

  const save = async (e) => {
    e.preventDefault();
    if (!form.name.trim() || !form.rut.trim()) return toast.error('Nombre y RUT son obligatorios');
    const payload = { ...form, hourly_rate: Number(form.hourly_rate) || 0 };
    try {
      if (editing) { await api.put(`/workers/${editing.id}`, payload); toast.success('Actualizado'); }
      else { await api.post('/workers', payload); toast.success('Creado'); }
      setOpen(false); load();
    } catch { toast.error('Error al guardar'); }
  };

  const remove = async (row) => {
    if (!window.confirm(`¿Eliminar ${row.name}?`)) return;
    await api.delete(`/workers/${row.id}`);
    toast.success('Eliminado'); load();
  };

  return (
    <div className="p-6 sm:p-8 max-w-[1400px] mx-auto">
      <PageHeader
        overline="Recursos humanos"
        title="Trabajadores"
        subtitle="Equipo Cibernos asignable a actividades, proyectos y horas hombre."
        actions={
          <Button onClick={openNew} className="bg-cibernos-blue hover:bg-cibernos-blue-dark" data-testid="new-worker-btn">
            <Plus className="h-4 w-4 mr-1"/> Nuevo trabajador
          </Button>
        }
      />

      <Card className="border-slate-200 shadow-none overflow-hidden">
        <Table data-testid="workers-table">
          <TableHeader className="bg-slate-50">
            <TableRow>
              <TableHead>Nombre</TableHead>
              <TableHead>RUT</TableHead>
              <TableHead>Cargo</TableHead>
              <TableHead>Email</TableHead>
              <TableHead className="text-right">Tarifa/hr</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="w-[100px] text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && <TableRow><TableCell colSpan={7} className="text-center py-12 text-slate-500">Cargando…</TableCell></TableRow>}
            {!loading && items.length === 0 && <TableRow><TableCell colSpan={7} className="text-center py-12 text-slate-500">Sin trabajadores. Crea el primero.</TableCell></TableRow>}
            {items.map((w) => (
              <TableRow key={w.id} data-testid={`worker-row-${w.id}`}>
                <TableCell className="font-medium text-slate-900">{w.name}</TableCell>
                <TableCell className="mono text-slate-600">{formatRUT(w.rut)}</TableCell>
                <TableCell className="text-slate-600">{w.position || '—'}</TableCell>
                <TableCell className="text-slate-600">{w.email || '—'}</TableCell>
                <TableCell className="text-right tabular-nums">{formatCLP(w.hourly_rate)}</TableCell>
                <TableCell>
                  <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${w.active ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-slate-100 text-slate-600 border-slate-200'}`}>
                    {w.active ? 'Activo' : 'Inactivo'}
                  </span>
                </TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(w)}><Pencil className="h-4 w-4"/></Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-rose-600" onClick={() => remove(w)}><Trash2 className="h-4 w-4"/></Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent data-testid="worker-dialog">
          <DialogHeader><DialogTitle>{editing ? 'Editar' : 'Nuevo'} trabajador</DialogTitle></DialogHeader>
          <form onSubmit={save} className="space-y-4">
            <div><Label>Nombre completo *</Label><Input data-testid="worker-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}/></div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>RUT *</Label><Input data-testid="worker-rut" value={form.rut} onChange={(e) => setForm({ ...form, rut: e.target.value })} placeholder="12.345.678-9"/></div>
              <div><Label>Cargo</Label><Input value={form.position} onChange={(e) => setForm({ ...form, position: e.target.value })}/></div>
              <div><Label>Email</Label><Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })}/></div>
              <div><Label>Teléfono</Label><Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })}/></div>
              <div className="col-span-2"><Label>Tarifa hora (CLP)</Label><Input type="number" value={form.hourly_rate} onChange={(e) => setForm({ ...form, hourly_rate: e.target.value })}/></div>
            </div>
            <div className="flex items-center gap-3">
              <Switch checked={form.active} onCheckedChange={(v) => setForm({ ...form, active: v })}/>
              <span className="text-sm text-slate-700">Trabajador activo</span>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-cibernos-blue hover:bg-cibernos-blue-dark" data-testid="save-worker">Guardar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
