import React, { useEffect, useState } from 'react';
import { Plus, AlertTriangle, Info, MessageSquare, ClipboardList, RefreshCcw, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import PageHeader from '../components/PageHeader';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Textarea } from '../components/ui/textarea';
import { Label } from '../components/ui/label';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from '../components/ui/dialog';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../components/ui/select';
import api from '../lib/api';
import { formatDateTimeCL } from '../lib/format';

const KIND_META = {
  incidente: { label: 'Incidente', icon: AlertTriangle, color: 'bg-rose-50 text-rose-700 border-rose-200' },
  observacion: { label: 'Observación', icon: Info, color: 'bg-amber-50 text-amber-700 border-amber-200' },
  actividad: { label: 'Actividad', icon: ClipboardList, color: 'bg-blue-50 text-blue-700 border-blue-200' },
  cambio_estado: { label: 'Cambio de estado', icon: RefreshCcw, color: 'bg-violet-50 text-violet-700 border-violet-200' },
  nota: { label: 'Nota', icon: MessageSquare, color: 'bg-slate-100 text-slate-700 border-slate-200' },
};

export default function Bitacora() {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ kind: 'nota', title: '', description: '' });

  const load = async () => {
    setLoading(true);
    const { data } = await api.get('/events');
    setItems(data);
    setLoading(false);
  };
  useEffect(() => { load(); }, []);

  const submit = async (e) => {
    e.preventDefault();
    if (!form.title.trim()) return toast.error('El título es obligatorio');
    try {
      await api.post('/events', form);
      toast.success('Evento registrado');
      setOpen(false); setForm({ kind: 'nota', title: '', description: '' });
      load();
    } catch { toast.error('No se pudo registrar'); }
  };

  const remove = async (id) => {
    if (!window.confirm('¿Eliminar evento?')) return;
    await api.delete(`/events/${id}`);
    toast.success('Eliminado');
    load();
  };

  return (
    <div className="p-6 sm:p-8 max-w-[1100px] mx-auto">
      <PageHeader
        overline="Trazabilidad"
        title="Bitácora de sucesos"
        subtitle="Registro cronológico de incidentes, observaciones y eventos operativos."
        actions={
          <Button onClick={() => setOpen(true)} className="bg-cibernos-blue hover:bg-cibernos-blue-dark" data-testid="new-event-btn">
            <Plus className="h-4 w-4 mr-1" /> Registrar suceso
          </Button>
        }
      />

      {loading && <div className="text-slate-500">Cargando…</div>}
      {!loading && items.length === 0 && (
        <Card className="p-12 border-dashed border-slate-200 text-center shadow-none">
          <p className="text-slate-500">La bitácora está vacía. Registra el primer suceso.</p>
        </Card>
      )}

      <ol className="relative border-l-2 border-slate-200 ml-4 space-y-6" data-testid="event-timeline">
        {items.map((e) => {
          const meta = KIND_META[e.kind] || KIND_META.nota;
          const Icon = meta.icon;
          return (
            <li key={e.id} className="ml-6 relative" data-testid={`event-${e.id}`}>
              <span className="absolute -left-[33px] top-1 flex items-center justify-center h-6 w-6 rounded-full bg-white border-2 border-slate-200">
                <Icon className="h-3 w-3 text-slate-700" strokeWidth={2} />
              </span>
              <Card className="p-5 border-slate-200 shadow-none">
                <div className="flex items-start justify-between gap-4 mb-2">
                  <div className="flex items-center gap-2">
                    <span className={`inline-flex rounded-full border px-2 py-0.5 text-[11px] font-medium ${meta.color}`}>{meta.label}</span>
                    <span className="text-xs text-slate-500 mono">{formatDateTimeCL(e.created_at)}</span>
                  </div>
                  <Button variant="ghost" size="icon" className="h-7 w-7 text-slate-400 hover:text-rose-600" onClick={() => remove(e.id)}>
                    <Trash2 className="h-3.5 w-3.5"/>
                  </Button>
                </div>
                <div className="font-semibold text-slate-900">{e.title}</div>
                {e.description && <div className="text-sm text-slate-600 mt-1">{e.description}</div>}
                {e.author_name && <div className="text-xs text-slate-500 mt-2">por {e.author_name}</div>}
              </Card>
            </li>
          );
        })}
      </ol>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent data-testid="event-dialog">
          <DialogHeader><DialogTitle>Registrar suceso</DialogTitle></DialogHeader>
          <form onSubmit={submit} className="space-y-4">
            <div>
              <Label>Tipo</Label>
              <Select value={form.kind} onValueChange={(v) => setForm({ ...form, kind: v })}>
                <SelectTrigger><SelectValue/></SelectTrigger>
                <SelectContent>
                  {Object.entries(KIND_META).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div>
              <Label>Título *</Label>
              <Input data-testid="event-title" value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} />
            </div>
            <div>
              <Label>Descripción</Label>
              <Textarea rows={4} value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>Cancelar</Button>
              <Button type="submit" className="bg-cibernos-blue hover:bg-cibernos-blue-dark" data-testid="save-event">Registrar</Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
