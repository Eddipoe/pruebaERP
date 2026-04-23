// Utilidades de formato para es-CL

export const formatCLP = (value) => {
  const n = Number(value || 0);
  return new Intl.NumberFormat('es-CL', {
    style: 'currency',
    currency: 'CLP',
    maximumFractionDigits: 0,
  }).format(n);
};

export const formatNumber = (value) => {
  const n = Number(value || 0);
  return new Intl.NumberFormat('es-CL').format(n);
};

export const formatDateCL = (iso) => {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    return d.toLocaleDateString('es-CL', { day: '2-digit', month: '2-digit', year: 'numeric' });
  } catch { return String(iso); }
};

export const formatDateTimeCL = (iso) => {
  if (!iso) return '—';
  try {
    const d = new Date(iso);
    return d.toLocaleString('es-CL', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
  } catch { return String(iso); }
};

// Format RUT like 12.345.678-9
export const formatRUT = (rut) => {
  if (!rut) return '';
  const clean = String(rut).replace(/[^0-9kK]/g, '').toUpperCase();
  if (clean.length < 2) return clean;
  const body = clean.slice(0, -1);
  const dv = clean.slice(-1);
  const formatted = body.replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return `${formatted}-${dv}`;
};

export const STATUS_LABELS = {
  pendiente: 'Pendiente',
  en_proceso: 'En proceso',
  terminado: 'Terminado',
  facturado: 'Facturado',
  cerrado: 'Cerrado',
};

export const PRIORITY_LABELS = {
  baja: 'Baja',
  media: 'Media',
  alta: 'Alta',
  critica: 'Crítica',
};

export const STATUS_COLORS = {
  pendiente: 'bg-slate-100 text-slate-700 border-slate-200',
  en_proceso: 'bg-blue-50 text-blue-700 border-blue-200',
  terminado: 'bg-emerald-50 text-emerald-700 border-emerald-200',
  facturado: 'bg-violet-50 text-violet-700 border-violet-200',
  cerrado: 'bg-zinc-100 text-zinc-600 border-zinc-200',
};

export const PRIORITY_COLORS = {
  baja: 'bg-slate-50 text-slate-600 border-slate-200',
  media: 'bg-sky-50 text-sky-700 border-sky-200',
  alta: 'bg-amber-50 text-amber-700 border-amber-200',
  critica: 'bg-rose-50 text-rose-700 border-rose-200',
};
