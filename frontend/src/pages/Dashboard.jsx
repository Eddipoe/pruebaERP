import React, { useEffect, useState } from 'react';
import PageHeader from '../components/PageHeader';
import { Card } from '../components/ui/card';
import { TrendingUp, TrendingDown, Wallet, Clock, ClipboardList, Package, Users, FileText } from 'lucide-react';
import api from '../lib/api';
import { formatCLP, formatNumber, formatDateTimeCL, STATUS_LABELS, STATUS_COLORS } from '../lib/format';

const KPI = ({ icon: Icon, label, value, sub, tone = 'slate', testId }) => {
  const tones = {
    blue: 'text-blue-700 bg-blue-50',
    emerald: 'text-emerald-700 bg-emerald-50',
    amber: 'text-amber-700 bg-amber-50',
    rose: 'text-rose-700 bg-rose-50',
    slate: 'text-slate-700 bg-slate-100',
    violet: 'text-violet-700 bg-violet-50',
  };
  return (
    <Card className="p-6 border-slate-200 shadow-none" data-testid={testId}>
      <div className="flex items-center justify-between mb-4">
        <span className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">{label}</span>
        <div className={`h-8 w-8 rounded flex items-center justify-center ${tones[tone]}`}>
          <Icon className="h-4 w-4" strokeWidth={1.8}/>
        </div>
      </div>
      <div className="text-3xl font-extrabold tracking-tighter text-slate-900 tabular-nums">{value}</div>
      {sub && <div className="mt-1 text-xs text-slate-500">{sub}</div>}
    </Card>
  );
};

export default function Dashboard() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    (async () => {
      try {
        const res = await api.get('/dashboard/kpis');
        setData(res.data);
      } finally {
        setLoading(false);
      }
    })();
  }, []);

  if (loading) return <div className="p-8 text-slate-500">Cargando indicadores…</div>;
  if (!data) return <div className="p-8 text-slate-500">Sin datos.</div>;

  const byStatus = data.by_status || {};
  const maxStatus = Math.max(1, ...Object.values(byStatus));

  return (
    <div className="p-6 sm:p-8 max-w-[1400px] mx-auto">
      <PageHeader
        overline="Panel ejecutivo"
        title="Dashboard"
        subtitle="Visión general de operaciones, ventas y rentabilidad en tiempo real."
      />

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <KPI testId="kpi-revenue" icon={TrendingUp} label="Ingresos facturados" value={formatCLP(data.revenue)} sub="Facturas y boletas emitidas o pagadas" tone="emerald" />
        <KPI testId="kpi-cost" icon={TrendingDown} label="Costo mano de obra" value={formatCLP(data.labor_cost)} sub="Basado en horas registradas" tone="rose" />
        <KPI testId="kpi-profit" icon={Wallet} label="Rentabilidad" value={formatCLP(data.profitability)} sub="Ingresos − costo HH" tone={data.profitability >= 0 ? 'blue' : 'rose'} />
        <KPI testId="kpi-receivable" icon={FileText} label="Por cobrar" value={formatCLP(data.receivable)} sub="Documentos emitidos sin pagar" tone="amber" />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-8">
        <KPI testId="kpi-pending" icon={ClipboardList} label="Actividades abiertas" value={formatNumber(data.activities_pending)} sub="Pendientes o en proceso" tone="blue" />
        <KPI testId="kpi-unbilled" icon={FileText} label="Sin facturar" value={formatNumber(data.activities_unbilled)} sub="Terminadas pendientes de factura" tone="violet" />
        <KPI testId="kpi-lowstock" icon={Package} label="Stock crítico" value={formatNumber(data.low_stock)} sub="Bajo stock mínimo" tone="amber" />
        <KPI testId="kpi-clients" icon={Users} label="Clientes activos" value={formatNumber(data.clients)} sub="Total registrados" tone="slate" />
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
        {/* Activities by status */}
        <Card className="p-6 border-slate-200 shadow-none lg:col-span-3">
          <div className="flex items-center justify-between mb-6">
            <div>
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">Operación</p>
              <h3 className="text-xl font-bold tracking-tight text-slate-900">Actividades por estado</h3>
            </div>
          </div>
          <div className="space-y-4">
            {Object.entries(byStatus).map(([k, v]) => (
              <div key={k} data-testid={`status-row-${k}`}>
                <div className="flex items-center justify-between text-sm mb-1">
                  <span className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${STATUS_COLORS[k]}`}>
                    {STATUS_LABELS[k]}
                  </span>
                  <span className="tabular-nums text-slate-700 font-medium">{v}</span>
                </div>
                <div className="h-2 bg-slate-100 rounded-full overflow-hidden">
                  <div className="h-full bg-cibernos-blue rounded-full tr" style={{ width: `${(v / maxStatus) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </Card>

        {/* Recent events */}
        <Card className="p-6 border-slate-200 shadow-none lg:col-span-2">
          <div className="mb-6">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">Actividad reciente</p>
            <h3 className="text-xl font-bold tracking-tight text-slate-900">Bitácora</h3>
          </div>
          {(!data.recent_events || data.recent_events.length === 0) && (
            <div className="text-sm text-slate-500 py-8 text-center border border-dashed border-slate-200 rounded-md">
              Aún no hay eventos registrados.
            </div>
          )}
          <ul className="space-y-4">
            {data.recent_events?.map((e) => (
              <li key={e.id} className="flex gap-3">
                <div className="h-2 w-2 mt-2 rounded-full bg-cibernos-green shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-medium text-slate-900 truncate">{e.title}</div>
                  <div className="text-xs text-slate-500">
                    {formatDateTimeCL(e.created_at)} · {e.author_name || 'sistema'}
                  </div>
                </div>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    </div>
  );
}
