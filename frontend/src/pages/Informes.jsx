import React, { useEffect, useState } from 'react';
import { Download, FileSpreadsheet, FileText, TrendingUp, TrendingDown } from 'lucide-react';
import PageHeader from '../components/PageHeader';
import { Card } from '../components/ui/card';
import { Button } from '../components/ui/button';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '../components/ui/table';
import api, { API } from '../lib/api';
import { formatCLP } from '../lib/format';

const REPORTS = [
  { key: 'rendiciones', title: 'Rendiciones por proyecto', desc: 'Detalle de gastos por concepto y proyecto.', icon: FileText },
  { key: 'financiero', title: 'Resumen financiero', desc: 'Ingresos, costos, márgenes por cliente y proyecto.', icon: TrendingUp },
  { key: 'actividades', title: 'Actividades', desc: 'Listado de tickets con estados, clientes y responsables.', icon: FileText },
  { key: 'ventas', title: 'Ventas', desc: 'Cotizaciones, facturas y boletas emitidas.', icon: FileSpreadsheet },
  { key: 'hhee', title: 'Horas hombre (HHEE)', desc: 'Horas trabajadas y costo por trabajador y proyecto.', icon: FileText },
];

const dl = (key, fmt) => {
  const url = `${API}/reports/${key}.${fmt}`;
  // Abre en pestaña nueva — cookies httpOnly viajarán automáticamente
  window.open(url, '_blank');
};

export default function Informes() {
  const [margins, setMargins] = useState({ by_client: [], by_project: [] });
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    api.get('/analytics/margins').then(({ data }) => setMargins(data)).finally(() => setLoading(false));
  }, []);

  return (
    <div className="p-6 sm:p-8 max-w-[1400px] mx-auto">
      <PageHeader
        overline="Business Intelligence"
        title="Informes ejecutivos"
        subtitle="Descarga informes en Excel y PDF. Análisis de márgenes por cliente y por proyecto."
      />

      {/* Report cards */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-10">
        {REPORTS.map((r) => (
          <Card key={r.key} className="p-6 border-slate-200 shadow-none hover:border-cibernos-blue tr" data-testid={`report-card-${r.key}`}>
            <div className="flex items-start justify-between mb-4">
              <div className="h-10 w-10 rounded bg-cibernos-blue/10 text-cibernos-blue flex items-center justify-center">
                <r.icon className="h-5 w-5" strokeWidth={1.8}/>
              </div>
            </div>
            <h3 className="font-bold text-slate-900 tracking-tight">{r.title}</h3>
            <p className="text-sm text-slate-600 mt-1 mb-5 h-10">{r.desc}</p>
            <div className="flex gap-2">
              <Button
                size="sm" variant="outline" className="flex-1"
                onClick={() => dl(r.key, 'xlsx')}
                data-testid={`download-${r.key}-xlsx`}
              >
                <FileSpreadsheet className="h-3.5 w-3.5 mr-1.5"/> Excel
              </Button>
              <Button
                size="sm"
                className="flex-1 bg-cibernos-blue hover:bg-cibernos-blue-dark text-white"
                onClick={() => dl(r.key, 'pdf')}
                data-testid={`download-${r.key}-pdf`}
              >
                <Download className="h-3.5 w-3.5 mr-1.5"/> PDF
              </Button>
            </div>
          </Card>
        ))}
      </div>

      {/* Margin analysis */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <Card className="border-slate-200 shadow-none overflow-hidden" data-testid="margins-by-client">
          <div className="p-5 border-b border-slate-200 bg-slate-50">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-cibernos-blue">Rentabilidad</p>
            <h3 className="text-lg font-bold text-slate-900">Margen por cliente</h3>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Cliente</TableHead>
                <TableHead className="text-right">Ingresos</TableHead>
                <TableHead className="text-right">Costos</TableHead>
                <TableHead className="text-right">Margen</TableHead>
                <TableHead className="text-right">%</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading && <TableRow><TableCell colSpan={5} className="text-center py-8 text-slate-500">Cargando…</TableCell></TableRow>}
              {!loading && margins.by_client.length === 0 && <TableRow><TableCell colSpan={5} className="text-center py-8 text-slate-500">Sin datos suficientes.</TableCell></TableRow>}
              {margins.by_client.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium text-slate-900">{r.name}</TableCell>
                  <TableCell className="text-right tabular-nums text-emerald-700">{formatCLP(r.revenue)}</TableCell>
                  <TableCell className="text-right tabular-nums text-rose-700">{formatCLP(r.cost)}</TableCell>
                  <TableCell className={`text-right tabular-nums font-semibold ${r.margin < 0 ? 'text-rose-700' : 'text-slate-900'}`}>{formatCLP(r.margin)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${r.margin_pct < 0 ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>
                      {r.margin_pct}%
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>

        <Card className="border-slate-200 shadow-none overflow-hidden" data-testid="margins-by-project">
          <div className="p-5 border-b border-slate-200 bg-slate-50">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-cibernos-blue">Rentabilidad</p>
            <h3 className="text-lg font-bold text-slate-900">Margen por proyecto</h3>
          </div>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Proyecto</TableHead>
                <TableHead className="text-right">Ingresos</TableHead>
                <TableHead className="text-right">Costos</TableHead>
                <TableHead className="text-right">Margen</TableHead>
                <TableHead className="text-right">%</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {loading && <TableRow><TableCell colSpan={5} className="text-center py-8 text-slate-500">Cargando…</TableCell></TableRow>}
              {!loading && margins.by_project.length === 0 && <TableRow><TableCell colSpan={5} className="text-center py-8 text-slate-500">Sin datos suficientes.</TableCell></TableRow>}
              {margins.by_project.map((r) => (
                <TableRow key={r.id}>
                  <TableCell className="font-medium text-slate-900">{r.name}</TableCell>
                  <TableCell className="text-right tabular-nums text-emerald-700">{formatCLP(r.revenue)}</TableCell>
                  <TableCell className="text-right tabular-nums text-rose-700">{formatCLP(r.cost)}</TableCell>
                  <TableCell className={`text-right tabular-nums font-semibold ${r.margin < 0 ? 'text-rose-700' : 'text-slate-900'}`}>{formatCLP(r.margin)}</TableCell>
                  <TableCell className="text-right tabular-nums">
                    <span className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-medium ${r.margin_pct < 0 ? 'bg-rose-50 text-rose-700' : 'bg-emerald-50 text-emerald-700'}`}>
                      {r.margin_pct}%
                    </span>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </Card>
      </div>
    </div>
  );
}
