import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import PageHeader from '../components/PageHeader';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Textarea } from '../components/ui/textarea';
import { Label } from '../components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import api from '../lib/api';
import { formatRUT } from '../lib/format';

const CATEGORIES = { activo: 'Activo', riesgo: 'Riesgo', preferido: 'Preferido' };
const CAT_COLORS = {
  activo: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  riesgo: 'bg-rose-50 text-rose-700 border-rose-200',
  preferido: 'bg-blue-50 text-blue-700 border-blue-200',
};

export default function PartyList({ kind, title, overline, subtitle }) {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const empty = { kind, business_name: '', rut: '', email: '', phone: '', address: '', category: 'activo', notes: '' };
  const [form, setForm] = useState(empty);

  const load = async () => {
    setLoading(true);
    const { data } = await api.get(`/parties?kind=${kind}`);
    setItems(data);
    setLoading(false);
  };
  useEffect(() => { load(); }, [kind]);

  const openNew = () => { setEditing(null); setForm(empty); setOpen(true); };
  const openEdit = (row) => { setEditing(row); setForm({ ...empty, ...row }); setOpen(true); };

  const submit = async (e) => {
    e.preventDefault();
    if (!form.business_name.trim() || !form.rut.trim()) return toast.error('Razón social y RUT son obligatorios');
    try {
      if (editing) { await api.put(`/parties/${editing.id}`, form); toast.success('Actualizado'); }
      else { await api.post('/parties', form); toast.success('Creado'); }
      setOpen(false); load();
    } catch { toast.error('Error al guardar'); }
  };

  const remove = async (row) => {
    if (!window.confirm(`¿Eliminar ${row.business_name}?`)) return;
    await api.delete(`/parties/${row.id}`);
    toast.success('Eliminado'); load();
  };

  return (
    <div className="p-6 sm:p-8 max-w-[1400px] mx-auto">
      <PageHeader
        overline={overline}
        title={title}
        subtitle={subtitle}
        actions={
          <Button onClick={openNew} className="bg-cibernos-blue hover:bg-cibernos-blue-dark" data-testid={`new-${kind}-btn`}>
            <Plus className="h-4 w-4 mr-1" /> Nuevo
          </Button>
        }
      />

      <Card className="border-slate-200 shadow-none overflow-hidden">
        <Table data-testid={`${kind}-table`}>
          <TableHeader className="bg-slate-50">
            <TableRow>
              <TableHead>Razón social</TableHead>
              <TableHead>RUT</TableHead>
              <TableHead>Email</TableHead>
              <TableHead>Teléfono</TableHead>
              <TableHead>Categoría</TableHead>
              <TableHead className="w-[100px] text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {loading && <TableRow><TableCell colSpan={6} className="text-center py-12 text-slate-500">Cargando…</TableCell></TableRow>}
            {!loading && items.length === 0 && <TableRow><TableCell colSpan={6} className="text-center py-12 text-slate-500">Sin registros. Crea el primero.</TableCell></TableRow>}
            {items.map((row) => (
              <TableRow key={row.id} data-testid={`party-row-${row.id}`}>
                <TableCell className="font-medium text-slate-900">{row.business_name}</TableCell>
                <TableCell className="mono text-slate-600">{formatRUT(row.rut)}</TableCell>
                <TableCell className="text-slate-600">{row.email || '—'}</TableCell>
                <TableCell className="text-slate-600 mono">{row.phone || '—'}</TableCell>
                <TableCell>
                  <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${CAT_COLORS[row.category]}`}>{CATEGORIES[row.category]}</span>
                </TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(row)}><Pencil className="h-4 w-4"/></Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-rose-600" onClick={() => remove(row)}><Trash2 className="h-4 w-4"/></Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent data-testid={`${kind}-dialog`}>
          <DialogHeader><DialogTitle>{editing ? 'Editar' : 'Nuevo'} {kind === 'cliente' ? 'cliente' : 'proveedor'}</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div>
              <Label>Razón social *</Label>
              <Input data-testid="party-name" value={form.business_name} onChange={(e) => setForm({ ...form, business_name: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>RUT *</Label>
                <Input data-testid="party-rut" value={form.rut} onChange={(e) => setForm({ ...form, rut: e.target.value })} placeholder="12.345.678-9" />
              </div>
              <div>
                <Label>Categoría</Label>
                <Select value={form.category} onValueChange={(v) => setForm({ ...form, category: v })}>
                  <SelectTrigger><SelectValue/></SelectTrigger>
                  <SelectContent>
                    {Object.entries(CATEGORIES).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Email</Label>
                <Input type="email" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
              </div>
              <div>
                <Label>Teléfono</Label>
                <Input value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
              </div>
            </div>
            <div>
              <Label>Dirección</Label>
              <Input value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
            </div>
            <div>
              <Label>Notas</Label>
              <Textarea rows={2} value={form.notes} onChange={(e) => setForm({ ...form, notes: e.target.value })} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-cibernos-blue hover:bg-cibernos-blue-dark" data-testid="save-party">Guardar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
