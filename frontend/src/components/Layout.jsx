import React from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard, ClipboardList, BookOpen, Users, Truck, Package, Receipt, Clock,
  LogOut, Search, FolderKanban, UserCog, Wallet, BarChart3,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { Avatar, AvatarFallback, AvatarImage } from './ui/avatar';
import { Button } from './ui/button';
import { Input } from './ui/input';
import { CibernosLogo } from './CibernosLogo';

const NAV_SECTIONS = [
  {
    section: 'General',
    items: [
      { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard, test: 'nav-dashboard' },
    ],
  },
  {
    section: 'Operación',
    items: [
      { to: '/actividades', label: 'Actividades', icon: ClipboardList, test: 'nav-actividades' },
      { to: '/bitacora', label: 'Bitácora', icon: BookOpen, test: 'nav-bitacora' },
      { to: '/proyectos', label: 'Proyectos', icon: FolderKanban, test: 'nav-proyectos' },
      { to: '/horas', label: 'Horas Hombre', icon: Clock, test: 'nav-horas' },
    ],
  },
  {
    section: 'Comercial',
    items: [
      { to: '/ventas', label: 'Ventas', icon: Receipt, test: 'nav-ventas' },
      { to: '/rendiciones', label: 'Rendiciones', icon: Wallet, test: 'nav-rendiciones' },
      { to: '/inventario', label: 'Inventario', icon: Package, test: 'nav-inventario' },
    ],
  },
  {
    section: 'Maestros',
    items: [
      { to: '/clientes', label: 'Clientes', icon: Users, test: 'nav-clientes' },
      { to: '/proveedores', label: 'Proveedores', icon: Truck, test: 'nav-proveedores' },
      { to: '/trabajadores', label: 'Trabajadores', icon: UserCog, test: 'nav-trabajadores' },
    ],
  },
  {
    section: 'Análisis',
    items: [
      { to: '/informes', label: 'Informes', icon: BarChart3, test: 'nav-informes' },
    ],
  },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  return (
    <div className="min-h-screen flex bg-[#F8F9FA]">
      {/* Sidebar */}
      <aside className="w-64 shrink-0 bg-black text-slate-200 flex flex-col" data-testid="sidebar">
        <div className="h-16 px-5 flex items-center border-b border-white/10">
          <CibernosLogo className="h-7 w-auto" />
        </div>
        <nav className="flex-1 p-3 space-y-4 overflow-y-auto">
          {NAV_SECTIONS.map((sec) => (
            <div key={sec.section}>
              <p className="px-2 pb-2 text-[10px] font-bold uppercase tracking-[0.2em] text-cibernos-green/80">
                {sec.section}
              </p>
              <div className="space-y-1">
                {sec.items.map((n) => (
                  <NavLink
                    key={n.to}
                    to={n.to}
                    data-testid={n.test}
                    className={({ isActive }) =>
                      `group flex items-center gap-3 px-3 py-2 rounded-md text-sm tr ${
                        isActive
                          ? 'bg-cibernos-blue text-white'
                          : 'text-slate-300 hover:bg-white/5 hover:text-white'
                      }`
                    }
                  >
                    <n.icon className="h-4 w-4" strokeWidth={1.8} />
                    <span>{n.label}</span>
                  </NavLink>
                ))}
              </div>
            </div>
          ))}
        </nav>
        <div className="p-3 border-t border-white/10">
          <div className="flex items-center gap-3 px-2 py-2">
            <Avatar className="h-8 w-8">
              <AvatarImage src={user?.picture} alt={user?.name} />
              <AvatarFallback className="bg-cibernos-blue text-white">{user?.name?.charAt(0)?.toUpperCase() || 'U'}</AvatarFallback>
            </Avatar>
            <div className="flex-1 min-w-0">
              <div className="text-sm font-medium text-white truncate" data-testid="user-name">{user?.name}</div>
              <div className="text-[11px] text-cibernos-green truncate capitalize">{user?.role}</div>
            </div>
            <Button
              size="icon"
              variant="ghost"
              className="h-8 w-8 text-slate-400 hover:text-white hover:bg-white/10"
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
        <header className="h-16 border-b border-slate-200 bg-white/80 backdrop-blur-xl flex items-center px-6 sticky top-0 z-10">
          <div>
            <p className="text-[10px] font-bold uppercase tracking-[0.2em] text-cibernos-blue">Cibernos</p>
            <h2 className="text-sm font-semibold text-slate-900 -mt-0.5">Control de Gestión Operativa</h2>
          </div>
          <div className="flex-1 max-w-md relative mx-8">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400" />
            <Input
              data-testid="global-search"
              placeholder="Buscar actividades, clientes, proyectos…"
              className="pl-9 h-9 bg-slate-50 border-slate-200 focus-visible:ring-cibernos-blue"
            />
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Button variant="outline" size="sm" onClick={() => navigate('/rendiciones')} data-testid="quick-new-rendicion">
              + Rendición
            </Button>
            <Button size="sm" className="bg-cibernos-blue hover:bg-cibernos-blue-dark text-white" onClick={() => navigate('/actividades')} data-testid="quick-new-activity">
              + Actividad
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
