# Base de datos Supabase (PostgreSQL) — Teddy Workspace

Ejecuta los scripts en este orden dentro del **SQL Editor** de tu proyecto Supabase (o mediante Supabase CLI):

1. [01_schema.sql](01_schema.sql) — Tablas `tw_*`, índices, constraints y triggers `updated_at`.
2. [02_functions.sql](02_functions.sql) — Funciones PL/pgSQL (`tw_save_diagram_scene` con concurrencia optimista, `tw_restore_diagram_version`, prevención de ciclos en carpetas).
3. [03_rls.sql](03_rls.sql) — Activación de Row Level Security (RLS) y revocación de permisos al rol público `anon`.
4. [04_seed.sql](04_seed.sql) — Roles, permisos, categorías de biblioteca, configuración global y plantillas base (sin usuarios demo ni contraseñas predeterminadas).

## Configuración del backend

En `apps/api/.env` (copia de `apps/api/.env.example`), configura:

- `DATABASE_URL`: cadena de conexión PostgreSQL del Pooler o directa de tu proyecto Supabase.
- `DATABASE_SSL=true`.
- `JWT_ACCESS_SECRET` y `JWT_REFRESH_SECRET`: secretos aleatorios de al menos 32 caracteres.

El primer usuario que se registre en el sistema recibe automáticamente el rol **ADMIN** (los siguientes reciben **EDITOR**), garantizando que nunca existan credenciales fijas en el código fuente.
