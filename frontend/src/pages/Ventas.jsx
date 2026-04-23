import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Eye } from 'lucide-react';
import { toast } from 'sonner';
import PageHeader from '../components/PageHeader';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import { Tabs, TabsList, TabsTrigger, TabsContent } from '../components/ui/tabs';
import api from '../lib/api';
import { formatCLP, formatDateCL } from '../lib/format';

const KINDS = { cotizacion: 'Cotización', prefactura: 'Prefactura', factura: 'Factura', boleta: 'Boleta' };
const STATUS = { borrador: 'Borrador', emitida: 'Emitida', pagada: 'Pagada', anulada: 'Anulada' };
const STATUS_COLOR = {
  borrador: 'bg-slate-100 text-slate-700 border-slate-200',
  emitida: 'bg-blue-50 text-blue-700 border-blue-200',
  pagada: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  anulada: 'bg-rose-50 text-rose-700 border-rose-200',
};

export default function Ventas() {
  const [docs, setDocs] = useState([]);
  const [clients, setClients] = useState([]);
  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [viewing, setViewing] = useState(null);
  const [form, setForm] = useState({
    kind: 'cotizacion', client_id: '', client_name: '', project_id: '',
    items: [{ description: '', quantity: 1, unit_price: 0 }],
    status: 'borrador',
    attachment_id: null, attachment_name: null,
  });

  const load = async () => {
    setLoading(true);
    const [d, c, p] = await Promise.all([api.get('/sales'), api.get('/parties?kind=cliente'), api.get('/projects')]);
    setDocs(d.data); setClients(c.data); setProjects(p.data);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const addItem = () => setForm({ ...form, items: [...form.items, { description: '', quantity: 1, unit_price: 0 }] });
  const rmItem = (i) => setForm({ ...form, items: form.items.filter((_, idx) => idx !== i) });
  const updItem = (i, k, v) => {
    const items = [...form.items];
    items[i] = { ...items[i], [k]: k === 'description' ? v : Number(v) || 0 };
    setForm({ ...form, items });
  };

  const totals = () => {
    const sub = form.items.reduce((s, it) => s + (Number(it.quantity) || 0) * (Number(it.unit_price) || 0), 0);
    const iva = Math.round(sub * 0.19);
    return { sub: Math.round(sub), iva, total: Math.round(sub) + iva };
  };

  const submit = async (e) => {
    e.preventDefault();
    if (form.items.some((i) => !i.description.trim())) return toast.error('Todos los ítems requieren descripción');
    const client = clients.find((c) => c.id === form.client_id);
    const payload = {
      ...form,
      client_id: form.client_id || null,
      project_id: form.project_id || null,
      client_name: client?.business_name || form.client_name || null,
    };
    try {
      await api.post('/sales', payload);
      toast.success('Documento creado');
      setOpen(false);
      setForm({ kind: 'cotizacion', client_id: '', client_name: '', project_id: '', items: [{ description: '', quantity: 1, unit_price: 0 }], status: 'borrador', attachment_id: null, attachment_name: null });
      load();
    } catch { toast.error('Error al crear'); }
  };

  const changeStatus = async (id, status) => {
    await api.put(`/sales/${id}/status?status=${status}`);
    toast.success('Estado actualizado');
    load();
    if (viewing?.id === id) setViewing({ ...viewing, status });
  };

  const remove = async (id) => {
    if (!window.confirm('¿Eliminar documento?')) return;
    await api.delete(`/sales/${id}`);
    toast.success('Eliminado'); load();
  };

  const t = totals();

  const renderTable = (kind) => {
    const list = kind === 'all' ? docs : docs.filter(d => d.kind === kind);
    return (
      <Card className="border-slate-200 shadow-none overflow-hidden">
        <Table data-testid={`sales-table-${kind}`}>
          <TableHeader className="bg-slate-50">
            <TableRow>
              <TableHead>Número</TableHead>
              <TableHead>Tipo</TableHead>
              <TableHead>Cliente</TableHead>
              <TableHead>Emitida</TableHead>
              <TableHead className="text-right">Total</TableHead>
              <TableHead>Estado</TableHead>
              <TableHead className="w-[160px] text-right">Acciones</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.length === 0 && <TableRow><TableCell colSpan={7} className="text-center py-12 text-slate-500">Sin documentos.</TableCell></TableRow>}
            {list.map((d) => (
              <TableRow key={d.id} data-testid={`sale-row-${d.id}`}>
                <TableCell className="mono font-medium text-slate-900">{d.number}</TableCell>
                <TableCell className="capitalize text-slate-600">{KINDS[d.kind]}</TableCell>
                <TableCell className="text-slate-900">{d.client_name || '—'}</TableCell>
                <TableCell className="text-slate-600 tabular-nums">{formatDateCL(d.issued_at)}</TableCell>
                <TableCell className="text-right tabular-nums font-semibold text-slate-900">{formatCLP(d.total)}</TableCell>
                <TableCell>
                  <Select value={d.status} onValueChange={(v) => changeStatus(d.id, v)}>
                    <SelectTrigger className={`h-7 text-[11px] w-[110px] border ${STATUS_COLOR[d.status]}`}><SelectValue/></SelectTrigger>
                    <SelectContent>
                      {Object.entries(STATUS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </TableCell>
                <TableCell className="text-right">
                  <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => setViewing(d)}><Eye className="h-4 w-4"/></Button>
                  <Button variant="ghost" size="icon" className="h-8 w-8 text-rose-600" onClick={() => remove(d.id)}><Trash2 className="h-4 w-4"/></Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </Card>
    );
  };

  return (
    <div className="p-6 sm:p-8 max-w-[1400px] mx-auto">
      <PageHeader
        overline="Comercial"
        title="Ventas"
        subtitle="Cotizaciones, prefacturas, facturas y boletas con IVA al 19%."
        actions={
          <Button onClick={() => setOpen(true)} className="bg-cibernos-blue hover:bg-cibernos-blue-dark" data-testid="new-sale-btn">
            <Plus className="h-4 w-4 mr-1"/> Nuevo documento
          </Button>
        }
      />

      <Tabs defaultValue="all">
        <TabsList className="mb-4">
          <TabsTrigger value="all" data-testid="tab-all">Todos ({docs.length})</TabsTrigger>
          <TabsTrigger value="cotizacion">Cotizaciones</TabsTrigger>
          <TabsTrigger value="prefactura">Prefacturas</TabsTrigger>
          <TabsTrigger value="factura">Facturas</TabsTrigger>
          <TabsTrigger value="boleta">Boletas</TabsTrigger>
        </TabsList>
        <TabsContent value="all">{renderTable('all')}</TabsContent>
        <TabsContent value="cotizacion">{renderTable('cotizacion')}</TabsContent>
        <TabsContent value="prefactura">{renderTable('prefactura')}</TabsContent>
        <TabsContent value="factura">{renderTable('factura')}</TabsContent>
        <TabsContent value="boleta">{renderTable('boleta')}</TabsContent>
      </Tabs>

      {loading && <div className="mt-4 text-slate-500">Cargando…</div>}

      {/* Create dialog */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-3xl" data-testid="sale-dialog">
          <DialogHeader><DialogTitle>Nuevo documento de venta</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div>
                <Label>Tipo</Label>
                <Select value={form.kind} onValueChange={(v) => setForm({ ...form, kind: v })}>
                  <SelectTrigger data-testid="sale-kind"><SelectValue/></SelectTrigger>
                  <SelectContent>
                    {Object.entries(KINDS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div>
                <Label>Cliente</Label>
                <Select value={form.client_id} onValueChange={(v) => setForm({ ...form, client_id: v })}>
                  <SelectTrigger data-testid="sale-client"><SelectValue placeholder="Selecciona cliente"/></SelectTrigger>
                  <SelectContent>
                    {clients.map((c) => <SelectItem key={c.id} value={c.id}>{c.business_name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
              <div className="col-span-2">
                <Label>Proyecto</Label>
                <Select value={form.project_id || 'none'} onValueChange={(v) => setForm({ ...form, project_id: v === 'none' ? '' : v })}>
                  <SelectTrigger><SelectValue placeholder="Sin proyecto"/></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sin proyecto</SelectItem>
                    {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.code} · {p.name}</SelectItem>)}
                  </SelectContent>
                </Select>
              </div>
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <Label>Ítems</Label>
                <Button type="button" variant="outline" size="sm" onClick={addItem}>+ Agregar ítem</Button>
              </div>
              {form.items.map((it, i) => (
                <div key={i} className="grid grid-cols-12 gap-2 items-center">
                  <Input className="col-span-6" placeholder="Descripción" value={it.description} onChange={(e) => updItem(i, 'description', e.target.value)} data-testid={`item-desc-${i}`}/>
                  <Input className="col-span-2" type="number" placeholder="Cant." value={it.quantity} onChange={(e) => updItem(i, 'quantity', e.target.value)}/>
                  <Input className="col-span-3" type="number" placeholder="Precio unit." value={it.unit_price} onChange={(e) => updItem(i, 'unit_price', e.target.value)}/>
                  <Button type="button" variant="ghost" size="icon" className="col-span-1 h-9 w-9 text-rose-600" onClick={() => rmItem(i)} disabled={form.items.length <= 1}>
                    <Trash2 className="h-4 w-4"/>
                  </Button>
                </div>
              ))}
            </div>

            <div className="bg-slate-50 rounded-md p-4 space-y-1 text-sm">
              <div className="flex justify-between"><span className="text-slate-600">Subtotal</span><span className="tabular-nums font-medium">{formatCLP(t.sub)}</span></div>
              <div className="flex justify-between"><span className="text-slate-600">IVA (19%)</span><span className="tabular-nums font-medium">{formatCLP(t.iva)}</span></div>
              <div className="flex justify-between pt-2 border-t border-slate-200"><span className="font-semibold">Total</span><span className="tabular-nums font-bold text-lg">{formatCLP(t.total)}</span></div>
            </div>

            <div>
              <Label>Estado</Label>
              <Select value={form.status} onValueChange={(v) => setForm({ ...form, status: v })}>
                <SelectTrigger><SelectValue/></SelectTrigger>
                <SelectContent>
                  {Object.entries(STATUS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}
                </SelectContent>
              </Select>
            </div>

            <div>
              <Label>Documento adjunto (PDF, imagen)</Label>
              <FileUpload
                value={form.attachment_id ? { file_id: form.attachment_id, filename: form.attachment_name } : null}
                onChange={(ref) => setForm({ ...form, attachment_id: ref?.file_id || null, attachment_name: ref?.filename || null })}
              />
            </div>

            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-cibernos-blue hover:bg-cibernos-blue-dark" data-testid="save-sale">Crear documento</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      {/* View dialog */}
      <Dialog open={!!viewing} onOpenChange={(o) => !o && setViewing(null)}>
        <DialogContent className="max-w-2xl">
          <DialogHeader>
            <DialogTitle>{viewing?.number} · {KINDS[viewing?.kind]}</DialogTitle>
          </DialogHeader>
          {viewing && (
            <div className="space-y-4">
              <div className="flex items-center justify-between text-sm">
                <span className="text-slate-600">Cliente: <span className="font-medium text-slate-900">{viewing.client_name || '—'}</span></span>
                <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${STATUS_COLOR[viewing.status]}`}>{STATUS[viewing.status]}</span>
              </div>
              <Table>
                <TableHeader className="bg-slate-50">
                  <TableRow>
                    <TableHead>Descripción</TableHead>
                    <TableHead className="text-right">Cant.</TableHead>
                    <TableHead className="text-right">Precio</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {viewing.items?.map((it, i) => (
                    <TableRow key={i}>
                      <TableCell>{it.description}</TableCell>
                      <TableCell className="text-right tabular-nums">{it.quantity}</TableCell>
                      <TableCell className="text-right tabular-nums">{formatCLP(it.unit_price)}</TableCell>
                      <TableCell className="text-right tabular-nums font-medium">{formatCLP(it.quantity * it.unit_price)}</TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
              <div className="bg-slate-50 rounded-md p-4 space-y-1 text-sm">
                <div className="flex justify-between"><span>Subtotal</span><span className="tabular-nums">{formatCLP(viewing.subtotal)}</span></div>
                <div className="flex justify-between"><span>IVA (19%)</span><span className="tabular-nums">{formatCLP(viewing.tax)}</span></div>
                <div className="flex justify-between pt-2 border-t border-slate-200 font-bold"><span>Total</span><span className="tabular-nums text-lg">{formatCLP(viewing.total)}</span></div>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
