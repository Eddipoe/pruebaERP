import React from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import '@/App.css';
import { Toaster } from 'sonner';
import { AuthProvider } from './context/AuthContext';
import ProtectedRoute from './components/ProtectedRoute';
import Layout from './components/Layout';
import Login from './pages/Login';
import AuthCallback from './pages/AuthCallback';
import Dashboard from './pages/Dashboard';
import Actividades from './pages/Actividades';
import Bitacora from './pages/Bitacora';
import Clientes from './pages/Clientes';
import Proveedores from './pages/Proveedores';
import Inventario from './pages/Inventario';
import Ventas from './pages/Ventas';
import Horas from './pages/Horas';
import Trabajadores from './pages/Trabajadores';
import Proyectos from './pages/Proyectos';
import Rendiciones from './pages/Rendiciones';
import Informes from './pages/Informes';

function AppRouter() {
  const location = useLocation();
  if (location.hash?.includes('session_id=')) {
    return <AuthCallback />;
  }
  return (
    <Routes>
      <Route path="/login" element={<Login />} />
      <Route path="/" element={<Navigate to="/dashboard" replace />} />
      <Route
        element={
          <ProtectedRoute>
            <Layout />
          </ProtectedRoute>
        }
      >
        <Route path="/dashboard" element={<Dashboard />} />
        <Route path="/actividades" element={<Actividades />} />
        <Route path="/bitacora" element={<Bitacora />} />
        <Route path="/proyectos" element={<Proyectos />} />
        <Route path="/horas" element={<Horas />} />
        <Route path="/ventas" element={<Ventas />} />
        <Route path="/rendiciones" element={<Rendiciones />} />
        <Route path="/inventario" element={<Inventario />} />
        <Route path="/clientes" element={<Clientes />} />
        <Route path="/proveedores" element={<Proveedores />} />
        <Route path="/trabajadores" element={<Trabajadores />} />
        <Route path="/informes" element={<Informes />} />
      </Route>
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRouter />
        <Toaster position="top-right" richColors />
      </AuthProvider>
    </BrowserRouter>
  );
}
