-- =============================================================================
-- Teddy Workspace - Row Level Security para Supabase (03_rls.sql)
-- El acceso público (anon) y Data API (authenticated) quedan bloqueados por
-- defecto en todas las tablas tw_*; el backend Express se conecta como rol de
-- servidor y aplica RBAC explícito en cada endpoint.
-- =============================================================================

do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'tw_users', 'tw_roles', 'tw_permissions', 'tw_role_permissions',
    'tw_user_roles', 'tw_sessions', 'tw_workspaces', 'tw_folders',
    'tw_projects', 'tw_project_members', 'tw_tags', 'tw_project_tags',
    'tw_favorites', 'tw_files', 'tw_diagrams', 'tw_diagram_versions',
    'tw_diagram_files', 'tw_diagram_element_docs', 'tw_documents',
    'tw_library_categories', 'tw_library_items', 'tw_diagram_templates',
    'tw_audit_logs', 'tw_user_settings', 'tw_system_settings'
  ] loop
    execute format('alter table public.%I enable row level security', tbl);
    execute format('revoke all on public.%I from public, anon, authenticated', tbl);
  end loop;
end;
$$;

-- Revocar ejecución pública de funciones internas en PostgREST
revoke all on function public.tw_set_updated_at() from public, anon, authenticated;
revoke all on function public.tw_prevent_folder_cycle() from public, anon, authenticated;
revoke all on function public.tw_save_diagram_scene(jsonb) from public, anon, authenticated;
revoke all on function public.tw_restore_diagram_version(uuid, uuid, uuid) from public, anon, authenticated;
