# Núcleo ERP — PRD

## Problem Statement
Plataforma ERP centralizada para empresas de servicios en Chile. Gestiona operaciones, inventario, ventas, clientes/proveedores y horas hombre con trazabilidad completa y visibilidad financiera. Todo en español (es-CL), CLP, RUT, dd/mm/yyyy.

## Stack
- **Frontend:** React 19 + React Router 7 + Shadcn UI + Tailwind. Fonts: Manrope + IBM Plex Sans.
- **Backend:** FastAPI + Motor (MongoDB async)
- **Auth:** Emergent-managed Google OAuth (primer usuario se convierte en `admin` automáticamente)

## User Personas
- **Administrador**: gestión total, finanzas, roles
- **Operaciones**: actividades, bitácora, inventario, horas
- **Finanzas**: ventas, cobranza, rentabilidad
- **Lectura**: solo visualización

## Core Requirements (static)
- Dashboard con KPIs ejecutivos
- Actividades con ciclo de vida (pendiente → en proceso → terminado → facturado → cerrado)
- Bitácora cronológica con eventos automáticos y manuales
- Directorio de clientes y proveedores con RUT
- Inventario con movimientos (entrada/salida/ajuste)
- Documentos de venta (cotización / prefactura / factura / boleta) con IVA 19%
- Horas hombre con cálculo de sobretiempo × 1.5
- Formato chileno: CLP, dd/mm/yyyy, RUT XX.XXX.XXX-X

## Implemented (2026-02-23)
- ✅ Google OAuth login + AuthCallback + ProtectedRoute
- ✅ Sidebar navigation (8 módulos) + búsqueda global (UI)
- ✅ Dashboard con 8 KPIs + distribución por estado + timeline bitácora reciente
- ✅ CRUD Actividades con badges de estado/prioridad, filtros por estado
- ✅ Bitácora timeline con tipos (incidente, observación, nota, actividad, cambio_estado)
- ✅ CRUD Clientes y Proveedores con formato RUT
- ✅ Inventario: productos + movimientos (tabs), alerta visual de stock crítico
- ✅ Ventas: documentos con IVA 19%, numeración automática (COT-/PRF-/FAC-/BOL-), cambio de estado inline
- ✅ Horas Hombre con cálculo automático de costo (regular + overtime × 1.5)
- ✅ 22 tests pytest de backend 100% pasando
- ✅ E2E frontend testing 100% pasando

## Backlog

### P1 (próxima iteración)
- Módulo de Compras (purchase orders) completo
- Módulo de Honorarios (contratistas) + asociación con actividades
- Exportación Excel/PDF de listados y documentos
- RBAC real (rol → permisos efectivos por endpoint)
- Análisis BI: rentabilidad por cliente/actividad, detección de actividades sin facturar
- Conversión de documentos (cotización → factura)
- Validación RUT (dígito verificador)

### P2 (fase 2)
- Integración electrónica SII (DTE)
- Multi-empresa
- Notificaciones internas (websocket)
- Auditoría de cambios (audit log per registro)
- Dashboard adicional con gráficos (Recharts) de series temporales
- Cascade delete / soft-delete de registros relacionados

## Next Tasks
1. Expansión P1: Compras + Honorarios + exportaciones
2. Reforzar RBAC en endpoints backend
3. Agregar cascade o soft-delete a actividades

## Test credentials
Ver `/app/memory/test_credentials.md` — Auth vía Google (primer usuario = admin).
