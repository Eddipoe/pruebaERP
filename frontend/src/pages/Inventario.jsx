import React, { useEffect, useState } from 'react';
import { Plus, Pencil, Trash2, ArrowDownUp } from 'lucide-react';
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
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../components/ui/tabs';
import api from '../lib/api';
import { formatCLP, formatDateTimeCL, formatNumber } from '../lib/format';

const EMPTY = { sku: '', name: '', kind: 'producto', unit: 'UN', cost: 0, price: 0, stock: 0, min_stock: 0 };
const MOV_EMPTY = { product_id: '', kind: 'entrada', quantity: 1, reason: '' };

export default function Inventario() {
  const [products, setProducts] = useState([]);
  const [movements, setMovements] = useState([]);
  const [loading, setLoading] = useState(true);
  const [prodOpen, setProdOpen] = useState(false);
  const [movOpen, setMovOpen] = useState(false);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState(EMPTY);
  const [mov, setMov] = useState(MOV_EMPTY);

  const load = async () => {
    setLoading(true);
    const [p, m] = await Promise.all([api.get('/products'), api.get('/movements')]);
    setProducts(p.data); setMovements(m.data);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const openNew = () => { setEditing(null); setForm(EMPTY); setProdOpen(true); };
  const openEdit = (row) => {
    setEditing(row);
    setForm({ sku: row.sku, name: row.name, kind: row.kind, unit: row.unit, cost: row.cost, price: row.price, stock: row.stock, min_stock: row.min_stock });
    setProdOpen(true);
  };

  const save = async (e) => {
    e.preventDefault();
    if (!form.sku.trim() || !form.name.trim()) return toast.error('SKU y nombre son obligatorios');
    const payload = {
      ...form,
      cost: Number(form.cost) || 0,
      price: Number(form.price) || 0,
      stock: Number(form.stock) || 0,
      min_stock: Number(form.min_stock) || 0,
    };
    try {
      if (editing) { await api.put(`/products/${editing.id}`, payload); toast.success('Actualizado'); }
      else { await api.post('/products', payload); toast.success('Creado'); }
      setProdOpen(false); load();
    } catch { toast.error('Error'); }
  };

  const saveMov = async (e) => {
    e.preventDefault();
    if (!mov.product_id) return toast.error('Selecciona producto');
    try {
      await api.post('/movements', { ...mov, quantity: Number(mov.quantity) || 0 });
      toast.success('Movimiento registrado');
      setMovOpen(false); setMov(MOV_EMPTY); load();
    } catch { toast.error('Error'); }
  };

  const remove = async (row) => {
    if (!window.confirm(`¿Eliminar ${row.name}?`)) return;
    await api.delete(`/products/${row.id}`);
    toast.success('Eliminado'); load();
  };

  return (
    <div className="p-6 sm:p-8 max-w-[1400px] mx-auto">
      <PageHeader
        overline="Stock"
        title="Inventario"
        subtitle="Catálogo de productos y servicios con trazabilidad de movimientos."
        actions={
          <div className="flex gap-2">
            <Button variant="outline" onClick={() => setMovOpen(true)} data-testid="new-movement-btn">
              <ArrowDownUp className="h-4 w-4 mr-1"/> Movimiento
            </Button>
            <Button onClick={openNew} className="bg-cibernos-blue hover:bg-cibernos-blue-dark" data-testid="new-product-btn">
              <Plus className="h-4 w-4 mr-1"/> Nuevo producto
            </Button>
          </div>
        }
      />

      <Tabs defaultValue="catalogo">
        <TabsList className="mb-4">
          <TabsTrigger value="catalogo" data-testid="tab-catalog">Catálogo</TabsTrigger>
          <TabsTrigger value="movimientos" data-testid="tab-movements">Movimientos</TabsTrigger>
        </TabsList>

        <TabsContent value="catalogo">
          <Card className="border-slate-200 shadow-none overflow-hidden">
            <Table data-testid="products-table">
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead>SKU</TableHead>
                  <TableHead>Nombre</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead className="text-right">Costo</TableHead>
                  <TableHead className="text-right">Precio</TableHead>
                  <TableHead className="text-right">Stock</TableHead>
                  <TableHead className="text-right">Mínimo</TableHead>
                  <TableHead className="text-right w-[100px]">Acciones</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {loading && <TableRow><TableCell colSpan={8} className="text-center py-12 text-slate-500">Cargando…</TableCell></TableRow>}
                {!loading && products.length === 0 && <TableRow><TableCell colSpan={8} className="text-center py-12 text-slate-500">Sin productos. Agrega el primero.</TableCell></TableRow>}
                {products.map((p) => {
                  const low = p.stock <= p.min_stock;
                  return (
                    <TableRow key={p.id} data-testid={`product-row-${p.id}`}>
                      <TableCell className="mono text-xs text-slate-500">{p.sku}</TableCell>
                      <TableCell className="font-medium text-slate-900">{p.name}</TableCell>
                      <TableCell className="capitalize text-slate-600">{p.kind}</TableCell>
                      <TableCell className="text-right tabular-nums text-slate-600">{formatCLP(p.cost)}</TableCell>
                      <TableCell className="text-right tabular-nums text-slate-900 font-medium">{formatCLP(p.price)}</TableCell>
                      <TableCell className={`text-right tabular-nums font-medium ${low ? 'text-rose-600' : 'text-slate-900'}`}>{formatNumber(p.stock)} {p.unit}</TableCell>
                      <TableCell className="text-right tabular-nums text-slate-500">{formatNumber(p.min_stock)}</TableCell>
                      <TableCell className="text-right">
                        <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => openEdit(p)}><Pencil className="h-4 w-4"/></Button>
                        <Button variant="ghost" size="icon" className="h-8 w-8 text-rose-600" onClick={() => remove(p)}><Trash2 className="h-4 w-4"/></Button>
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>

        <TabsContent value="movimientos">
          <Card className="border-slate-200 shadow-none overflow-hidden">
            <Table data-testid="movements-table">
              <TableHeader className="bg-slate-50">
                <TableRow>
                  <TableHead>Fecha</TableHead>
                  <TableHead>Producto</TableHead>
                  <TableHead>Tipo</TableHead>
                  <TableHead className="text-right">Cantidad</TableHead>
                  <TableHead>Motivo</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {movements.length === 0 && <TableRow><TableCell colSpan={5} className="text-center py-12 text-slate-500">Sin movimientos.</TableCell></TableRow>}
                {movements.map((m) => (
                  <TableRow key={m.id}>
                    <TableCell className="text-slate-600 mono text-xs">{formatDateTimeCL(m.created_at)}</TableCell>
                    <TableCell className="font-medium text-slate-900">{m.product_name}</TableCell>
                    <TableCell className="capitalize">{m.kind}</TableCell>
                    <TableCell className="text-right tabular-nums">{formatNumber(m.quantity)}</TableCell>
                    <TableCell className="text-slate-600">{m.reason || '—'}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </Card>
        </TabsContent>
      </Tabs>

      <Dialog open={prodOpen} onOpenChange={setProdOpen}>
        <DialogContent data-testid="product-dialog">
          <DialogHeader><DialogTitle>{editing ? 'Editar' : 'Nuevo'} producto</DialogTitle></DialogHeader>
          <form onSubmit={save} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div><Label>SKU *</Label><Input data-testid="product-sku" value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })}/></div>
              <div><Label>Unidad</Label><Input value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}/></div>
            </div>
            <div><Label>Nombre *</Label><Input data-testid="product-name" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })}/></div>
            <div><Label>Tipo</Label>
              <Select value={form.kind} onValueChange={(v) => setForm({ ...form, kind: v })}>
                <SelectTrigger><SelectValue/></SelectTrigger>
                <SelectContent>
                  <SelectItem value="producto">Producto</SelectItem>
                  <SelectItem value="servicio">Servicio</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div className="grid grid-cols-2 gap-4">
              <div><Label>Costo (CLP)</Label><Input type="number" value={form.cost} onChange={(e) => setForm({ ...form, cost: e.target.value })}/></div>
              <div><Label>Precio (CLP)</Label><Input type="number" value={form.price} onChange={(e) => setForm({ ...form, price: e.target.value })}/></div>
              <div><Label>Stock actual</Label><Input type="number" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })}/></div>
              <div><Label>Stock mínimo</Label><Input type="number" value={form.min_stock} onChange={(e) => setForm({ ...form, min_stock: e.target.value })}/></div>
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setProdOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-cibernos-blue hover:bg-cibernos-blue-dark" data-testid="save-product">Guardar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <Dialog open={movOpen} onOpenChange={setMovOpen}>
        <DialogContent data-testid="movement-dialog">
          <DialogHeader><DialogTitle>Registrar movimiento</DialogTitle></DialogHeader>
          <form onSubmit={saveMov} className="space-y-4">
            <div><Label>Producto</Label>
              <Select value={mov.product_id} onValueChange={(v) => setMov({ ...mov, product_id: v })}>
                <SelectTrigger data-testid="mov-product"><SelectValue placeholder="Selecciona producto"/></SelectTrigger>
                <SelectContent>
                  {products.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>
            <div><Label>Tipo</Label>
              <Select value={mov.kind} onValueChange={(v) => setMov({ ...mov, kind: v })}>
                <SelectTrigger><SelectValue/></SelectTrigger>
                <SelectContent>
                  <SelectItem value="entrada">Entrada</SelectItem>
                  <SelectItem value="salida">Salida</SelectItem>
                  <SelectItem value="ajuste">Ajuste (stock absoluto)</SelectItem>
                </SelectContent>
              </Select>
            </div>
            <div><Label>Cantidad</Label><Input type="number" value={mov.quantity} onChange={(e) => setMov({ ...mov, quantity: e.target.value })}/></div>
            <div><Label>Motivo</Label><Textarea rows={2} value={mov.reason} onChange={(e) => setMov({ ...mov, reason: e.target.value })}/></div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setMovOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-cibernos-blue hover:bg-cibernos-blue-dark" data-testid="save-movement">Registrar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
