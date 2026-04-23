import React from 'react';
import { Button } from '../components/ui/button';
import { ArrowRight, LineChart, Package, Receipt, Users, Clock, FileText } from 'lucide-react';

// REMINDER: DO NOT HARDCODE THE URL, OR ADD ANY FALLBACKS OR REDIRECT URLS, THIS BREAKS THE AUTH
const handleLogin = () => {
  const redirectUrl = window.location.origin + '/dashboard';
  window.location.href = `https://auth.emergentagent.com/?redirect=${encodeURIComponent(redirectUrl)}`;
};

const features = [
  { icon: LineChart, label: 'Dashboard ejecutivo con KPIs' },
  { icon: FileText, label: 'Actividades y bitácora de sucesos' },
  { icon: Users, label: 'Clientes y proveedores' },
  { icon: Package, label: 'Inventario y trazabilidad' },
  { icon: Receipt, label: 'Ventas: cotizaciones, facturas, boletas' },
  { icon: Clock, label: 'Horas hombre y rentabilidad' },
];

export default function Login() {
  return (
    <div className="min-h-screen grid lg:grid-cols-2 bg-white" data-testid="login-page">
      {/* Left - brand panel */}
      <div className="hidden lg:flex flex-col justify-between p-12 bg-slate-900 text-white relative overflow-hidden">
        <div className="absolute inset-0 opacity-20" style={{backgroundImage:'radial-gradient(circle at 20% 20%, #0047FF 0, transparent 40%), radial-gradient(circle at 80% 70%, #1d4ed8 0, transparent 45%)'}} />
        <div className="relative z-10">
          <div className="flex items-center gap-2">
            <div className="h-9 w-9 rounded bg-white text-slate-900 flex items-center justify-center font-extrabold">N</div>
            <span className="font-extrabold tracking-tight text-lg">Núcleo ERP</span>
          </div>
        </div>
        <div className="relative z-10 space-y-8">
          <h1 className="text-4xl sm:text-5xl font-extrabold tracking-tighter leading-[1.05]">
            Control total de<br/>tu operación<br/>
            <span className="text-blue-400">sin fricción.</span>
          </h1>
          <p className="text-slate-300 max-w-md">
            Plataforma centralizada para gestionar actividades, inventario, ventas y horas
            hombre. Diseñada para empresas chilenas de servicios.
          </p>
          <div className="grid grid-cols-2 gap-3 max-w-lg">
            {features.map((f) => (
              <div key={f.label} className="flex items-center gap-2 text-sm text-slate-200">
                <f.icon className="h-4 w-4 text-blue-400" strokeWidth={1.8}/>
                <span>{f.label}</span>
              </div>
            ))}
          </div>
        </div>
        <div className="relative z-10 text-xs text-slate-400 mono">
          v1.0 · es-CL · CLP · SII-ready
        </div>
      </div>

      {/* Right - login */}
      <div className="flex items-center justify-center p-6 sm:p-12">
        <div className="w-full max-w-md space-y-8">
          <div>
            <div className="lg:hidden mb-8 flex items-center gap-2">
              <div className="h-9 w-9 rounded bg-slate-900 text-white flex items-center justify-center font-extrabold">N</div>
              <span className="font-extrabold tracking-tight text-lg">Núcleo ERP</span>
            </div>
            <p className="text-xs font-bold uppercase tracking-[0.2em] text-slate-500 mb-3">Acceso</p>
            <h2 className="text-3xl sm:text-4xl font-extrabold tracking-tighter text-slate-900">Inicia sesión</h2>
            <p className="mt-3 text-slate-600">
              Ingresa con tu cuenta de Google para acceder al panel de operaciones.
            </p>
          </div>

          <div className="space-y-4">
            <Button
              data-testid="google-login-btn"
              onClick={handleLogin}
              className="w-full h-12 bg-slate-900 hover:bg-slate-800 text-white gap-3 tr"
            >
              <svg className="h-5 w-5" viewBox="0 0 48 48"><path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3c-1.6 4.6-6 8-11.3 8-6.6 0-12-5.4-12-12s5.4-12 12-12c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20c11 0 19.7-8 19.7-20 0-1.3-.1-2.3-.1-3.5z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8C14.7 16 18.9 13 24 13c3 0 5.8 1.1 7.9 3l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.6 8.3 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 10-2 13.6-5.2l-6.3-5.2c-2 1.4-4.5 2.3-7.3 2.3-5.3 0-9.7-3.4-11.3-8L6 32.7C9.3 39.1 16.1 44 24 44z"/><path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.3-2.3 4.3-4.3 5.6l6.3 5.2C41 34.4 44 29.8 44 24c0-1.3-.1-2.3-.4-3.5z"/></svg>
              Continuar con Google
              <ArrowRight className="h-4 w-4 ml-auto" />
            </Button>
            <p className="text-xs text-slate-500 text-center">
              Al continuar aceptas el uso interno de la plataforma. Tu cuenta será creada
              automáticamente en el primer acceso.
            </p>
          </div>

          <div className="pt-8 border-t border-slate-200 text-xs text-slate-500">
            <p>Roles soportados: administrador, operaciones, finanzas, lectura.</p>
          </div>
        </div>
      </div>
    </div>
  );
}
