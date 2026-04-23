import React from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import { LayoutDashboard, ClipboardList, BookOpen, Users, Truck, Package, Receipt, Clock, LogOut, Search } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Avatar, AvatarFallback, AvatarImage } from './ui/avatar';
import { Button } from './ui/button';
import { Input } from './ui/input';

const NAV = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, test: 'nav-dashboard' },
  { to: '/actividades', label: 'Actividades', icon: ClipboardList, test: 'nav-actividades' },
  { to: '/bitacora', label: 'Bitácora', icon: BookOpen, test: 'nav-bitacora' },
  { to: '/clientes', label: 'Clientes', icon: Users, test: 'nav-clientes' },
  { to: '/proveedores', label: 'Proveedores', icon: Truck, test: 'nav-proveedores' },
  { to: '/inventario', label: 'Inventario', icon: Package, test: 'nav-inventario' },
  { to: '/ventas', label: 'Ventas', icon: Receipt, test: 'nav-ventas' },
  { to: '/horas', label: 'Horas Hombre', icon: Clock, test: 'nav-horas' },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="min-h-screen flex bg-[#F8F9FA]">
      {/* Sidebar */}
      <aside className="w-64 shrink-0 border-r border-slate-200 bg-[#F1F5F9] flex flex-col" data-testid="sidebar">
        <div className="h-16 px-5 flex items-center gap-2 border-b border-slate-200">
          <div className="h-8 w-8 rounded bg-slate-900 text-white flex items-center justify-center font-extrabold">N</div>
          <div>
            <div className="font-extrabold tracking-tight text-slate-900 leading-none">Núcleo ERP</div>
            <div className="text-[10px] text-slate-500 uppercase tracking-widest">servicios · cl</div>
          </div>
        </div>
        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          <p className="px-2 pt-2 pb-1 text-[10px] font-bold uppercase tracking-[0.2em] text-slate-500">Módulos</p>
          {NAV.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              data-testid={n.test}
              className={({ isActive }) =>
                `group flex items-center gap-3 px-3 py-2 rounded-md text-sm tr ${
                  isActive
                    ? 'bg-white text-slate-900 border border-slate-200 shadow-sm'
                    : 'text-slate-600 hover:bg-white/70 hover:text-slate-900'
                }`
              }
            >
              <n.icon className="h-4 w-4" strokeWidth={1.8} />
              <span>{n.label}</span>
            </NavLink>
          ))}
        </nav>
        <div className="p-3 border-t border-slate-200">
          <div className="flex items-center gap-3 px-2 py-2">
            <Avatar className="h-8 w-8">
              <AvatarImage src={user?.picture} alt={user?.name} />
              <AvatarFallback>{user?.name?.charAt(0)?.toUpperCase() || 'U'}</AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium text-slate-900 truncate" data-testid="user-name">{user?.name}</div>
              <div className="text-[11px] text-slate-500 truncate capitalize">{user?.role}</div>
            </div>
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8 text-slate-500 hover:text-rose-600"
              onClick={logout}
              data-testid="logout-btn"
            >
              <LogOut className="h-4 w-4" />
            </Button>
          </div>
        </div>
      </aside>

      {/* Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        <header className="h-16 border-b border-slate-200 bg-white/70 backdrop-blur-xl flex items-center px-6 sticky top-0 z-10">
          <div className="flex-1 max-w-md relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              data-testid="global-search"
              placeholder="Buscar actividades, clientes, documentos…"
              className="pl-9 h-9 bg-slate-50 border-slate-200 focus-visible:ring-blue-600"
            />
          </div>
          <div className="ml-auto flex items-center gap-3">
            <Button variant="outline" size="sm" onClick={() => navigate('/actividades')} data-testid="quick-new-activity">
              + Nueva actividad
            </Button>
          </div>
        </header>

        <main className="flex-1 overflow-y-auto">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
