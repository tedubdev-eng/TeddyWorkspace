-- =============================================================================
-- Teddy Workspace - Funciones PL/pgSQL con intercambio JSONB (02_functions.sql)
-- =============================================================================

-- Evitar ciclos jerárquicos en carpetas
create or replace function public.tw_prevent_folder_cycle()
returns trigger
language plpgsql
set search_path = ''
as $$
declare
  v_parent uuid := new.parent_folder_id;
  v_hops integer := 0;
begin
  while v_parent is not null loop
    if v_parent = new.id then
      raise exception 'FOLDER_CYCLE: No se puede mover una carpeta dentro de sí misma o de un descendiente.';
    end if;
    v_hops := v_hops + 1;
    if v_hops > 64 then
      raise exception 'FOLDER_DEPTH_EXCEEDED: Profundidad máxima de carpetas alcanzada.';
    end if;
    select parent_folder_id into v_parent from public.tw_folders where id = v_parent;
  end loop;
  return new;
end;
$$;

drop trigger if exists trg_tw_folders_no_cycle on public.tw_folders;
create trigger trg_tw_folders_no_cycle
  before insert or update of parent_folder_id on public.tw_folders
  for each row execute function public.tw_prevent_folder_cycle();

-- -----------------------------------------------------------------------------
-- Guardado de escena con control de concurrencia optimista (JSONB IN/OUT)
-- -----------------------------------------------------------------------------
create or replace function public.tw_save_diagram_scene(p_payload jsonb)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_diagram_id uuid := (p_payload->>'diagramId')::uuid;
  v_user_id uuid := nullif(p_payload->>'userId', '')::uuid;
  v_expected_version integer := (p_payload->>'expectedVersionNo')::integer;
  v_client_session text := p_payload->>'clientSessionId';
  v_title text := nullif(btrim(p_payload->>'title'), '');
  v_scene jsonb := p_payload->'sceneJson';
  v_app_state jsonb := coalesce(p_payload->'appStateJson', '{}'::jsonb);
  v_content_hash text := p_payload->>'contentHash';
  v_create_snapshot boolean := coalesce((p_payload->>'createSnapshot')::boolean, false);
  v_snapshot_note text := nullif(p_payload->>'snapshotNote', '');
  v_current public.tw_diagrams%rowtype;
  v_next_version integer;
begin
  select *
    into v_current
    from public.tw_diagrams
   where id = v_diagram_id
     and deleted_at is null
     for update;

  if not found then
    return jsonb_build_object(
      'ok', false,
      'code', 'NOT_FOUND',
      'message', 'Diagrama no encontrado o eliminado.'
    );
  end if;

  if v_current.current_version_no <> v_expected_version then
    return jsonb_build_object(
      'ok', false,
      'code', 'CONFLICT_VERSION',
      'message', 'El diagrama fue modificado en otra sesión o pestaña.',
      'data', jsonb_build_object(
        'currentVersionNo', v_current.current_version_no,
        'updatedAt', v_current.updated_at,
        'lastSessionId', v_current.last_session_id
      )
    );
  end if;

  -- Evitar incremento innecesario si el contenido es idéntico y no se pidió snapshot
  if v_content_hash is not null
     and v_current.content_hash = v_content_hash
     and not v_create_snapshot
     and (v_title is null or v_title = v_current.title) then
    return jsonb_build_object(
      'ok', true,
      'code', 'UNCHANGED',
      'data', jsonb_build_object(
        'diagramId', v_current.id,
        'versionNo', v_current.current_version_no,
        'updatedAt', v_current.updated_at,
        'contentHash', v_current.content_hash
      )
    );
  end if;

  v_next_version := v_current.current_version_no + 1;

  update public.tw_diagrams
     set title = coalesce(v_title, title),
         scene_json = v_scene,
         app_state_json = v_app_state,
         content_hash = v_content_hash,
         current_version_no = v_next_version,
         last_session_id = v_client_session,
         updated_by = v_user_id,
         updated_at = timezone('utc', now())
   where id = v_diagram_id
   returning * into v_current;

  if v_create_snapshot then
    insert into public.tw_diagram_versions (
      diagram_id, version_no, scene_json, app_state_json,
      content_hash, snapshot_note, created_by
    ) values (
      v_diagram_id, v_next_version, v_scene, v_app_state,
      v_content_hash, coalesce(v_snapshot_note, 'Guardado manual'), v_user_id
    );
  end if;

  return jsonb_build_object(
    'ok', true,
    'code', 'SAVED',
    'data', jsonb_build_object(
      'diagramId', v_current.id,
      'versionNo', v_current.current_version_no,
      'updatedAt', v_current.updated_at,
      'contentHash', v_current.content_hash,
      'snapshotCreated', v_create_snapshot
    )
  );
end;
$$;

-- -----------------------------------------------------------------------------
-- Restauración segura de versión anterior (crea snapshot de respaldo previo)
-- -----------------------------------------------------------------------------
create or replace function public.tw_restore_diagram_version(
  p_diagram_id uuid,
  p_version_id uuid,
  p_user_id uuid
)
returns jsonb
language plpgsql
set search_path = ''
as $$
declare
  v_diagram public.tw_diagrams%rowtype;
  v_target public.tw_diagram_versions%rowtype;
  v_backup_version integer;
  v_restored_version integer;
begin
  select * into v_diagram
    from public.tw_diagrams
   where id = p_diagram_id and deleted_at is null
     for update;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'NOT_FOUND', 'message', 'Diagrama no encontrado.');
  end if;

  select * into v_target
    from public.tw_diagram_versions
   where id = p_version_id and diagram_id = p_diagram_id;

  if not found then
    return jsonb_build_object('ok', false, 'code', 'VERSION_NOT_FOUND', 'message', 'Versión no encontrada.');
  end if;

  -- Respaldo del estado actual antes de restaurar
  v_backup_version := v_diagram.current_version_no;
  insert into public.tw_diagram_versions (
    diagram_id, version_no, scene_json, app_state_json,
    content_hash, snapshot_note, created_by
  ) values (
    p_diagram_id, v_backup_version, v_diagram.scene_json, v_diagram.app_state_json,
    v_diagram.content_hash, 'Respaldo automático antes de restaurar v' || v_target.version_no, p_user_id
  ) on conflict (diagram_id, version_no) do nothing;

  v_restored_version := v_backup_version + 1;

  update public.tw_diagrams
     set scene_json = v_target.scene_json,
         app_state_json = v_target.app_state_json,
         content_hash = v_target.content_hash,
         current_version_no = v_restored_version,
         updated_by = p_user_id,
         updated_at = timezone('utc', now())
   where id = p_diagram_id;

  insert into public.tw_diagram_versions (
    diagram_id, version_no, scene_json, app_state_json,
    content_hash, snapshot_note, created_by
  ) values (
    p_diagram_id, v_restored_version, v_target.scene_json, v_target.app_state_json,
    v_target.content_hash, 'Restaurado desde v' || v_target.version_no, p_user_id
  );

  return jsonb_build_object(
    'ok', true,
    'code', 'RESTORED',
    'data', jsonb_build_object(
      'diagramId', p_diagram_id,
      'versionNo', v_restored_version,
      'restoredFromVersionNo', v_target.version_no
    )
  );
end;
$$;
