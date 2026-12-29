# Teddy Workspace

Plataforma integral de diagramación, dibujo, documentación y gestión de espacios de trabajo.

## Arquitectura

- `packages/shared` — Contratos TypeScript, permisos RBAC y validaciones Zod compartidas.
- `apps/api` — Backend modular en Node.js + Express 5 + WebSockets + `pg` (Supabase PostgreSQL) + almacenamiento privado local.
- `apps/web` — Frontend React 19 + TypeScript + Vite + Zustand + motor gráfico `@excalidraw/excalidraw` (MIT) con identidad visual propia en español.
- `database/supabase` — Migraciones SQL, funciones PL/pgSQL (`JSONB IN/OUT` y concurrencia optimista), políticas RLS y catálogo semilla.
- `storage/` — Directorio privado local (ignorado en Git) para adjuntos, imágenes de diagramas y exportaciones.

## Puesta en marcha

1. **Base de datos Supabase**
   Ejecuta en orden los scripts de [database/supabase](database/supabase/README.md) dentro del SQL Editor de Supabase.

2. **Variables de entorno**
   Copia `apps/api/.env.example` a `apps/api/.env` y completa:
   - `DATABASE_URL` (cadena de conexión PostgreSQL de Supabase).
   - `JWT_ACCESS_SECRET` y `JWT_REFRESH_SECRET` (mínimo 32 caracteres aleatorios).

3. **Instalación y desarrollo**
   ```bash
   npm install
   npm run build:shared
   npm run dev:api   # http://localhost:4000
   npm run dev:web   # http://localhost:5173
   ```

4. **Compilación de producción**
   ```bash
   npm run build
   ```

> El primer usuario que se registre recibe automáticamente el rol **ADMIN**. No existen usuarios ficticios ni contraseñas predefinidas en el repositorio.
