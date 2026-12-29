-- =============================================================================
-- Teddy Workspace - Esquema PostgreSQL para Supabase (01_schema.sql)
-- Ejecutar en Supabase SQL Editor o vía migración Supabase CLI.
-- =============================================================================

create extension if not exists "pgcrypto";

-- Función utilitaria para updated_at automático
create or replace function public.tw_set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 1. Seguridad, usuarios, roles, permisos y sesiones
-- -----------------------------------------------------------------------------
create table if not exists public.tw_users (
  id uuid primary key default gen_random_uuid(),
  email varchar(180) not null unique,
  full_name varchar(120) not null,
  password_hash text not null,
  avatar_url text,
  is_active boolean not null default true,
  failed_attempts integer not null default 0,
  locked_until timestamptz,
  last_login_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_tw_users_email on public.tw_users (lower(email));

create table if not exists public.tw_roles (
  id uuid primary key default gen_random_uuid(),
  code varchar(40) not null unique,
  name varchar(80) not null,
  description varchar(255),
  is_system boolean not null default false,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.tw_permissions (
  id uuid primary key default gen_random_uuid(),
  code varchar(80) not null unique,
  name varchar(120) not null,
  module_code varchar(40) not null
);

create table if not exists public.tw_role_permissions (
  role_id uuid not null references public.tw_roles(id) on delete cascade,
  permission_id uuid not null references public.tw_permissions(id) on delete cascade,
  primary key (role_id, permission_id)
);

create table if not exists public.tw_user_roles (
  user_id uuid not null references public.tw_users(id) on delete cascade,
  role_id uuid not null references public.tw_roles(id) on delete cascade,
  assigned_by uuid references public.tw_users(id) on delete set null,
  assigned_at timestamptz not null default timezone('utc', now()),
  primary key (user_id, role_id)
);

create table if not exists public.tw_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.tw_users(id) on delete cascade,
  refresh_token_hash text not null unique,
  ip_address varchar(64),
  user_agent varchar(400),
  expires_at timestamptz not null,
  revoked_at timestamptz,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_tw_sessions_user on public.tw_sessions (user_id, revoked_at);

-- -----------------------------------------------------------------------------
-- 2. Espacios de trabajo, carpetas, proyectos, etiquetas, favoritos y miembros
-- -----------------------------------------------------------------------------
create table if not exists public.tw_workspaces (
  id uuid primary key default gen_random_uuid(),
  name varchar(120) not null,
  description varchar(500),
  color_hex char(7) not null default '#1E3A5F',
  owner_id uuid not null references public.tw_users(id) on delete restrict,
  created_by uuid references public.tw_users(id) on delete set null,
  updated_by uuid references public.tw_users(id) on delete set null,
  deleted_at timestamptz,
  deleted_by uuid references public.tw_users(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_tw_workspaces_owner on public.tw_workspaces (owner_id, deleted_at);

create table if not exists public.tw_folders (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.tw_workspaces(id) on delete cascade,
  parent_folder_id uuid references public.tw_folders(id) on delete cascade,
  name varchar(120) not null,
  sort_order integer not null default 0,
  created_by uuid references public.tw_users(id) on delete set null,
  deleted_at timestamptz,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_tw_folders_workspace on public.tw_folders (workspace_id, parent_folder_id, deleted_at);

create table if not exists public.tw_projects (
  id uuid primary key default gen_random_uuid(),
  workspace_id uuid not null references public.tw_workspaces(id) on delete cascade,
  folder_id uuid references public.tw_folders(id) on delete set null,
  name varchar(140) not null,
  description varchar(800),
  category_code varchar(60),
  owner_id uuid not null references public.tw_users(id) on delete restrict,
  created_by uuid references public.tw_users(id) on delete set null,
  updated_by uuid references public.tw_users(id) on delete set null,
  deleted_at timestamptz,
  deleted_by uuid references public.tw_users(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_tw_projects_workspace on public.tw_projects (workspace_id, folder_id, deleted_at);
create index if not exists idx_tw_projects_owner on public.tw_projects (owner_id, deleted_at);

create table if not exists public.tw_project_members (
  project_id uuid not null references public.tw_projects(id) on delete cascade,
  user_id uuid not null references public.tw_users(id) on delete cascade,
  access_level varchar(16) not null check (access_level in ('VIEW', 'EDIT', 'ADMIN')),
  granted_by uuid references public.tw_users(id) on delete set null,
  granted_at timestamptz not null default timezone('utc', now()),
  primary key (project_id, user_id)
);

create index if not exists idx_tw_project_members_user on public.tw_project_members (user_id);

create table if not exists public.tw_tags (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.tw_users(id) on delete cascade,
  name varchar(60) not null,
  color_hex char(7) not null default '#475569',
  created_at timestamptz not null default timezone('utc', now()),
  unique (owner_id, name)
);

create table if not exists public.tw_project_tags (
  project_id uuid not null references public.tw_projects(id) on delete cascade,
  tag_id uuid not null references public.tw_tags(id) on delete cascade,
  primary key (project_id, tag_id)
);

create table if not exists public.tw_favorites (
  user_id uuid not null references public.tw_users(id) on delete cascade,
  entity_type varchar(20) not null check (entity_type in ('WORKSPACE', 'PROJECT', 'DIAGRAM')),
  entity_id uuid not null,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (user_id, entity_type, entity_id)
);

-- -----------------------------------------------------------------------------
-- 3. Archivos binarios (almacenados en storage/ privado local)
-- -----------------------------------------------------------------------------
create table if not exists public.tw_files (
  id uuid primary key default gen_random_uuid(),
  storage_key varchar(300) not null unique,
  original_name varchar(255) not null,
  mime_type varchar(150) not null,
  size_bytes bigint not null check (size_bytes >= 0),
  sha256_hash varchar(64) not null,
  bucket_type varchar(30) not null check (bucket_type in ('DIAGRAM_IMAGE', 'DOCUMENT', 'EXPORT')),
  uploaded_by uuid references public.tw_users(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now())
);

-- -----------------------------------------------------------------------------
-- 4. Diagramas, versiones inmutables y documentación por elemento
-- -----------------------------------------------------------------------------
create table if not exists public.tw_diagrams (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.tw_projects(id) on delete cascade,
  title varchar(160) not null,
  description varchar(800),
  diagram_type varchar(30) not null default 'FREEFORM' check (
    diagram_type in (
      'FREEFORM','FLOWCHART','MINDMAP','UML','ER','ARCHITECTURE',
      'NETWORK','INFRASTRUCTURE','BPMN','ORG_CHART','SEQUENCE','ACTIVITY'
    )
  ),
  scene_json jsonb not null default '{"type":"excalidraw","version":2,"source":"teddy-workspace","elements":[],"appState":{}}'::jsonb,
  app_state_json jsonb not null default '{}'::jsonb,
  content_hash varchar(128),
  current_version_no integer not null default 1 check (current_version_no >= 1),
  last_session_id varchar(120),
  created_by uuid references public.tw_users(id) on delete set null,
  updated_by uuid references public.tw_users(id) on delete set null,
  deleted_at timestamptz,
  deleted_by uuid references public.tw_users(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_tw_diagrams_project on public.tw_diagrams (project_id, deleted_at, updated_at desc);

create table if not exists public.tw_diagram_versions (
  id uuid primary key default gen_random_uuid(),
  diagram_id uuid not null references public.tw_diagrams(id) on delete cascade,
  version_no integer not null,
  scene_json jsonb not null,
  app_state_json jsonb not null default '{}'::jsonb,
  content_hash varchar(128),
  snapshot_note varchar(300),
  created_by uuid references public.tw_users(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  unique (diagram_id, version_no)
);

create index if not exists idx_tw_diagram_versions_diagram on public.tw_diagram_versions (diagram_id, version_no desc);

create table if not exists public.tw_diagram_files (
  diagram_id uuid not null references public.tw_diagrams(id) on delete cascade,
  file_id uuid not null references public.tw_files(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (diagram_id, file_id)
);

create table if not exists public.tw_diagram_element_docs (
  id uuid primary key default gen_random_uuid(),
  diagram_id uuid not null references public.tw_diagrams(id) on delete cascade,
  element_id varchar(120) not null,
  title varchar(160) not null,
  doc_markdown text not null default '',
  updated_by uuid references public.tw_users(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now()),
  unique (diagram_id, element_id)
);

-- -----------------------------------------------------------------------------
-- 5. Gestión documental por proyecto
-- -----------------------------------------------------------------------------
create table if not exists public.tw_documents (
  id uuid primary key default gen_random_uuid(),
  project_id uuid not null references public.tw_projects(id) on delete cascade,
  file_id uuid references public.tw_files(id) on delete set null,
  doc_type varchar(10) not null check (doc_type in ('FILE', 'LINK')),
  title varchar(180) not null,
  description varchar(800),
  external_url varchar(1000),
  created_by uuid references public.tw_users(id) on delete set null,
  deleted_at timestamptz,
  deleted_by uuid references public.tw_users(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_tw_documents_project on public.tw_documents (project_id, deleted_at);

-- -----------------------------------------------------------------------------
-- 6. Biblioteca de componentes y plantillas de diagramas
-- -----------------------------------------------------------------------------
create table if not exists public.tw_library_categories (
  id uuid primary key default gen_random_uuid(),
  code varchar(50) not null unique,
  name varchar(100) not null,
  description varchar(300),
  sort_order integer not null default 0
);

create table if not exists public.tw_library_items (
  id uuid primary key default gen_random_uuid(),
  category_id uuid not null references public.tw_library_categories(id) on delete restrict,
  name varchar(140) not null,
  description varchar(500),
  scope varchar(20) not null default 'PRIVATE' check (scope in ('SYSTEM', 'WORKSPACE', 'PRIVATE')),
  workspace_id uuid references public.tw_workspaces(id) on delete cascade,
  items_json jsonb not null,
  created_by uuid references public.tw_users(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_tw_library_items_cat on public.tw_library_items (category_id, scope);

create table if not exists public.tw_diagram_templates (
  id uuid primary key default gen_random_uuid(),
  name varchar(140) not null,
  description varchar(500),
  diagram_type varchar(30) not null,
  category_code varchar(60),
  scene_json jsonb not null,
  is_system boolean not null default false,
  created_by uuid references public.tw_users(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now())
);

-- -----------------------------------------------------------------------------
-- 7. Auditoría y configuración
-- -----------------------------------------------------------------------------
create table if not exists public.tw_audit_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.tw_users(id) on delete set null,
  user_email varchar(180),
  action_code varchar(80) not null,
  entity_type varchar(40),
  entity_id uuid,
  ip_address varchar(64),
  correlation_id varchar(64),
  meta_json jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_tw_audit_logs_created on public.tw_audit_logs (created_at desc);
create index if not exists idx_tw_audit_logs_entity on public.tw_audit_logs (entity_type, entity_id);

create table if not exists public.tw_user_settings (
  user_id uuid primary key references public.tw_users(id) on delete cascade,
  theme_mode varchar(10) not null default 'dark' check (theme_mode in ('dark', 'light')),
  grid_enabled boolean not null default true,
  snap_to_grid boolean not null default false,
  show_rulers boolean not null default true,
  autosave_enabled boolean not null default true,
  autosave_interval_ms integer not null default 2000 check (autosave_interval_ms between 1000 and 60000),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.tw_system_settings (
  key varchar(80) primary key,
  value_json jsonb not null,
  description varchar(300),
  updated_by uuid references public.tw_users(id) on delete set null,
  updated_at timestamptz not null default timezone('utc', now())
);

-- Triggers updated_at
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'tw_users', 'tw_workspaces', 'tw_folders', 'tw_projects',
    'tw_diagrams', 'tw_diagram_element_docs', 'tw_documents',
    'tw_library_items', 'tw_user_settings', 'tw_system_settings'
  ] loop
    execute format('drop trigger if exists trg_%I_updated_at on public.%I', tbl, tbl);
    execute format(
      'create trigger trg_%I_updated_at before update on public.%I for each row execute function public.tw_set_updated_at()',
      tbl, tbl
    );
  end loop;
end;
$$;
