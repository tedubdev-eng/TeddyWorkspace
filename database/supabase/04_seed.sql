-- =============================================================================
-- Teddy Workspace - Datos semilla del sistema (04_seed.sql)
-- SOLO catálogos del sistema: roles, permisos, categorías y plantillas base.
-- NO incluye usuarios ficticios ni contraseñas predeterminadas.
-- =============================================================================

-- Roles
insert into public.tw_roles (code, name, description, is_system) values
  ('ADMIN',  'Administrador', 'Control total de usuarios, roles, auditoría y configuración del sistema.', true),
  ('EDITOR', 'Editor',        'Crea, edita y comparte espacios, proyectos, diagramas y documentos.', true),
  ('VIEWER', 'Lector',        'Consulta proyectos y diagramas compartidos en modo solo lectura.', true)
on conflict (code) do update set
  name = excluded.name,
  description = excluded.description;

-- Permisos
insert into public.tw_permissions (code, name, module_code) values
  ('users:read',         'Ver usuarios',                  'users'),
  ('users:write',        'Gestionar usuarios',            'users'),
  ('roles:manage',       'Administrar roles y permisos',  'users'),
  ('workspaces:create',  'Crear espacios de trabajo',     'workspaces'),
  ('workspaces:manage',  'Administrar espacios',          'workspaces'),
  ('projects:create',    'Crear proyectos',               'projects'),
  ('projects:share',     'Compartir proyectos',           'projects'),
  ('diagrams:edit',      'Crear y editar diagramas',      'diagrams'),
  ('library:publish',    'Publicar biblioteca global',    'library'),
  ('trash:purge',        'Eliminar definitivamente',      'trash'),
  ('audit:read',         'Consultar auditoría',           'audit'),
  ('settings:system',    'Configurar sistema',            'settings')
on conflict (code) do update set
  name = excluded.name,
  module_code = excluded.module_code;

-- Asignación de permisos por rol
insert into public.tw_role_permissions (role_id, permission_id)
select r.id, p.id
  from public.tw_roles r
  cross join public.tw_permissions p
 where r.code = 'ADMIN'
on conflict do nothing;

insert into public.tw_role_permissions (role_id, permission_id)
select r.id, p.id
  from public.tw_roles r
  join public.tw_permissions p on p.code in (
    'workspaces:create', 'projects:create', 'projects:share', 'diagrams:edit'
  )
 where r.code = 'EDITOR'
on conflict do nothing;

-- Categorías iniciales de la biblioteca de componentes
insert into public.tw_library_categories (code, name, description, sort_order) values
  ('GEOMETRY',       'Figuras geométricas',         'Formas básicas, contenedores y conectores.', 1),
  ('FLOWCHART',      'Diagramas de flujo',          'Procesos, decisiones, inicio/fin y datos.', 2),
  ('NETWORK',        'Componentes de redes',        'Routers, switches, firewalls y balanceadores.', 3),
  ('SERVERS',        'Servidores',                  'Servidores físicos, virtuales y nodos de cómputo.', 4),
  ('DATABASES',      'Bases de datos',              'Instancias relacionales, réplicas y almacenes.', 5),
  ('INFRASTRUCTURE', 'Infraestructura',             'Nube, clústeres, zonas y almacenamiento.', 6),
  ('ARCHITECTURE',   'Arquitectura de software',    'Microservicios, API gateways, colas y capas.', 7),
  ('APP_COMPONENTS', 'Componentes de aplicaciones', 'Módulos UI, servicios de dominio y clientes.', 8),
  ('UML',            'Símbolos UML',                'Clases, actores, casos de uso y secuencia.', 9),
  ('DOCUMENTATION',  'Elementos de documentación',  'Notas técnicas, llamadas, títulos y anotaciones.', 10)
on conflict (code) do update set
  name = excluded.name,
  description = excluded.description,
  sort_order = excluded.sort_order;

-- Configuración global inicial
insert into public.tw_system_settings (key, value_json, description) values
  ('app.brand', '{"name":"Teddy Workspace","language":"es-ES"}'::jsonb, 'Identidad y configuración regional'),
  ('autosave.defaults', '{"intervalMs":2000,"maxFlushMs":15000}'::jsonb, 'Parámetros por defecto de guardado automático'),
  ('uploads.policy', '{"maxMb":25,"allowedExtensions":["pdf","png","jpg","jpeg","webp","svg","txt","md","json","yaml","yml","csv","docx","xlsx","pptx","xml","conf","ini","excalidraw","excalidrawlib"]}'::jsonb, 'Política de archivos permitidos')
on conflict (key) do nothing;

-- Plantillas iniciales reales (escenas Excalidraw v2 válidas)
insert into public.tw_diagram_templates (id, name, description, diagram_type, category_code, is_system, scene_json)
values
(
  '00000000-0000-4000-8000-000000000101',
  'Diagrama de flujo base',
  'Flujo inicial con nodos de inicio, proceso, decisión y fin.',
  'FLOWCHART', 'FLOWCHART', true,
  '{
    "type": "excalidraw",
    "version": 2,
    "source": "teddy-workspace",
    "elements": [
      {"id":"fc-start","type":"ellipse","x":360,"y":60,"width":160,"height":70,"strokeColor":"#1e3a5f","backgroundColor":"#dbeafe","fillStyle":"solid","strokeWidth":2,"roughness":0,"opacity":100,"roundness":null,"groupIds":[],"frameId":null,"seed":101,"version":1,"versionNonce":1,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"},
      {"id":"fc-start-txt","type":"text","x":415,"y":83,"width":52,"height":24,"text":"Inicio","fontSize":18,"fontFamily":2,"textAlign":"center","verticalAlign":"middle","containerId":null,"originalText":"Inicio","strokeColor":"#0f172a","backgroundColor":"transparent","fillStyle":"solid","strokeWidth":1,"roughness":0,"opacity":100,"roundness":null,"groupIds":[],"frameId":null,"seed":102,"version":1,"versionNonce":2,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"},
      {"id":"fc-a1","type":"arrow","x":440,"y":130,"width":0,"height":60,"points":[[0,0],[0,60]],"strokeColor":"#334155","backgroundColor":"transparent","fillStyle":"solid","strokeWidth":2,"roughness":0,"opacity":100,"roundness":null,"groupIds":[],"frameId":null,"seed":103,"version":1,"versionNonce":3,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid","endArrowhead":"arrow"},
      {"id":"fc-proc","type":"rectangle","x":320,"y":190,"width":240,"height":80,"strokeColor":"#1e3a5f","backgroundColor":"#f1f5f9","fillStyle":"solid","strokeWidth":2,"roughness":0,"opacity":100,"roundness":{"type":3},"groupIds":[],"frameId":null,"seed":104,"version":1,"versionNonce":4,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"},
      {"id":"fc-proc-txt","type":"text","x":358,"y":218,"width":164,"height":24,"text":"Ejecutar proceso","fontSize":18,"fontFamily":2,"textAlign":"center","verticalAlign":"middle","containerId":null,"originalText":"Ejecutar proceso","strokeColor":"#0f172a","backgroundColor":"transparent","fillStyle":"solid","strokeWidth":1,"roughness":0,"opacity":100,"roundness":null,"groupIds":[],"frameId":null,"seed":105,"version":1,"versionNonce":5,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"},
      {"id":"fc-a2","type":"arrow","x":440,"y":270,"width":0,"height":60,"points":[[0,0],[0,60]],"strokeColor":"#334155","backgroundColor":"transparent","fillStyle":"solid","strokeWidth":2,"roughness":0,"opacity":100,"roundness":null,"groupIds":[],"frameId":null,"seed":106,"version":1,"versionNonce":6,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid","endArrowhead":"arrow"},
      {"id":"fc-dec","type":"diamond","x":350,"y":330,"width":180,"height":120,"strokeColor":"#1e3a5f","backgroundColor":"#fef3c7","fillStyle":"solid","strokeWidth":2,"roughness":0,"opacity":100,"roundness":null,"groupIds":[],"frameId":null,"seed":107,"version":1,"versionNonce":7,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"},
      {"id":"fc-dec-txt","type":"text","x":395,"y":378,"width":92,"height":24,"text":"¿Válido?","fontSize":18,"fontFamily":2,"textAlign":"center","verticalAlign":"middle","containerId":null,"originalText":"¿Válido?","strokeColor":"#0f172a","backgroundColor":"transparent","fillStyle":"solid","strokeWidth":1,"roughness":0,"opacity":100,"roundness":null,"groupIds":[],"frameId":null,"seed":108,"version":1,"versionNonce":8,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"},
      {"id":"fc-a3","type":"arrow","x":440,"y":450,"width":0,"height":60,"points":[[0,0],[0,60]],"strokeColor":"#334155","backgroundColor":"transparent","fillStyle":"solid","strokeWidth":2,"roughness":0,"opacity":100,"roundness":null,"groupIds":[],"frameId":null,"seed":109,"version":1,"versionNonce":9,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid","endArrowhead":"arrow"},
      {"id":"fc-end","type":"ellipse","x":360,"y":510,"width":160,"height":70,"strokeColor":"#14532d","backgroundColor":"#dcfce7","fillStyle":"solid","strokeWidth":2,"roughness":0,"opacity":100,"roundness":null,"groupIds":[],"frameId":null,"seed":110,"version":1,"versionNonce":10,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"},
      {"id":"fc-end-txt","type":"text","x":425,"y":533,"width":30,"height":24,"text":"Fin","fontSize":18,"fontFamily":2,"textAlign":"center","verticalAlign":"middle","containerId":null,"originalText":"Fin","strokeColor":"#0f172a","backgroundColor":"transparent","fillStyle":"solid","strokeWidth":1,"roughness":0,"opacity":100,"roundness":null,"groupIds":[],"frameId":null,"seed":111,"version":1,"versionNonce":11,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"}
    ],
    "appState": {"viewBackgroundColor": "#ffffff"}
  }'::jsonb
),
(
  '00000000-0000-4000-8000-000000000102',
  'Arquitectura de 3 capas',
  'Cliente web, API modular, base de datos y almacenamiento privado.',
  'ARCHITECTURE', 'ARCHITECTURE', true,
  '{
    "type": "excalidraw",
    "version": 2,
    "source": "teddy-workspace",
    "elements": [
      {"id":"ar-web","type":"rectangle","x":80,"y":180,"width":210,"height":110,"strokeColor":"#1e3a5f","backgroundColor":"#dbeafe","fillStyle":"solid","strokeWidth":2,"roughness":0,"opacity":100,"roundness":{"type":3},"groupIds":[],"frameId":null,"seed":201,"version":1,"versionNonce":1,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"},
      {"id":"ar-web-t","type":"text","x":118,"y":214,"width":134,"height":44,"text":"Frontend Web\nReact + Vite","fontSize":17,"fontFamily":2,"textAlign":"center","verticalAlign":"middle","containerId":null,"originalText":"Frontend Web\nReact + Vite","strokeColor":"#0f172a","backgroundColor":"transparent","fillStyle":"solid","strokeWidth":1,"roughness":0,"opacity":100,"roundness":null,"groupIds":[],"frameId":null,"seed":202,"version":1,"versionNonce":2,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"},
      {"id":"ar-api","type":"rectangle","x":380,"y":180,"width":220,"height":110,"strokeColor":"#1e3a5f","backgroundColor":"#e2e8f0","fillStyle":"solid","strokeWidth":2,"roughness":0,"opacity":100,"roundness":{"type":3},"groupIds":[],"frameId":null,"seed":203,"version":1,"versionNonce":3,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"},
      {"id":"ar-api-t","type":"text","x":418,"y":214,"width":144,"height":44,"text":"API Backend\nNode + Express","fontSize":17,"fontFamily":2,"textAlign":"center","verticalAlign":"middle","containerId":null,"originalText":"API Backend\nNode + Express","strokeColor":"#0f172a","backgroundColor":"transparent","fillStyle":"solid","strokeWidth":1,"roughness":0,"opacity":100,"roundness":null,"groupIds":[],"frameId":null,"seed":204,"version":1,"versionNonce":4,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"},
      {"id":"ar-db","type":"rectangle","x":690,"y":100,"width":220,"height":105,"strokeColor":"#14532d","backgroundColor":"#dcfce7","fillStyle":"solid","strokeWidth":2,"roughness":0,"opacity":100,"roundness":{"type":3},"groupIds":[],"frameId":null,"seed":205,"version":1,"versionNonce":5,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"},
      {"id":"ar-db-t","type":"text","x":730,"y":131,"width":140,"height":44,"text":"Supabase DB\nPostgreSQL","fontSize":17,"fontFamily":2,"textAlign":"center","verticalAlign":"middle","containerId":null,"originalText":"Supabase DB\nPostgreSQL","strokeColor":"#0f172a","backgroundColor":"transparent","fillStyle":"solid","strokeWidth":1,"roughness":0,"opacity":100,"roundness":null,"groupIds":[],"frameId":null,"seed":206,"version":1,"versionNonce":6,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"},
      {"id":"ar-st","type":"rectangle","x":690,"y":265,"width":220,"height":105,"strokeColor":"#7c2d12","backgroundColor":"#ffedd5","fillStyle":"solid","strokeWidth":2,"roughness":0,"opacity":100,"roundness":{"type":3},"groupIds":[],"frameId":null,"seed":207,"version":1,"versionNonce":7,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"},
      {"id":"ar-st-t","type":"text","x":725,"y":296,"width":150,"height":44,"text":"Storage privado\nAdjuntos / Files","fontSize":17,"fontFamily":2,"textAlign":"center","verticalAlign":"middle","containerId":null,"originalText":"Storage privado\nAdjuntos / Files","strokeColor":"#0f172a","backgroundColor":"transparent","fillStyle":"solid","strokeWidth":1,"roughness":0,"opacity":100,"roundness":null,"groupIds":[],"frameId":null,"seed":208,"version":1,"versionNonce":8,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"},
      {"id":"ar-l1","type":"arrow","x":290,"y":235,"width":90,"height":0,"points":[[0,0],[90,0]],"strokeColor":"#334155","backgroundColor":"transparent","fillStyle":"solid","strokeWidth":2,"roughness":0,"opacity":100,"roundness":null,"groupIds":[],"frameId":null,"seed":209,"version":1,"versionNonce":9,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid","endArrowhead":"arrow"},
      {"id":"ar-l2","type":"arrow","x":600,"y":220,"width":90,"height":-65,"points":[[0,0],[90,-65]],"strokeColor":"#334155","backgroundColor":"transparent","fillStyle":"solid","strokeWidth":2,"roughness":0,"opacity":100,"roundness":null,"groupIds":[],"frameId":null,"seed":210,"version":1,"versionNonce":10,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid","endArrowhead":"arrow"},
      {"id":"ar-l3","type":"arrow","x":600,"y":250,"width":90,"height":65,"points":[[0,0],[90,65]],"strokeColor":"#334155","backgroundColor":"transparent","fillStyle":"solid","strokeWidth":2,"roughness":0,"opacity":100,"roundness":null,"groupIds":[],"frameId":null,"seed":211,"version":1,"versionNonce":11,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid","endArrowhead":"arrow"}
    ],
    "appState": {"viewBackgroundColor": "#ffffff"}
  }'::jsonb
),
(
  '00000000-0000-4000-8000-000000000103',
  'Modelo entidad-relación inicial',
  'Dos entidades relacionadas con claves primarias y foráneas.',
  'ER', 'DATABASES', true,
  '{
    "type": "excalidraw",
    "version": 2,
    "source": "teddy-workspace",
    "elements": [
      {"id":"er-a","type":"rectangle","x":140,"y":140,"width":240,"height":170,"strokeColor":"#1e3a5f","backgroundColor":"#f8fafc","fillStyle":"solid","strokeWidth":2,"roughness":0,"opacity":100,"roundness":{"type":3},"groupIds":[],"frameId":null,"seed":301,"version":1,"versionNonce":1,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"},
      {"id":"er-a-t","type":"text","x":165,"y":160,"width":190,"height":120,"text":"ENTIDAD_A\n----------------\nPK id : uuid\n   nombre : text\n   estado : text\n   creado_en : tz","fontSize":16,"fontFamily":3,"textAlign":"left","verticalAlign":"top","containerId":null,"originalText":"ENTIDAD_A\n----------------\nPK id : uuid\n   nombre : text\n   estado : text\n   creado_en : tz","strokeColor":"#0f172a","backgroundColor":"transparent","fillStyle":"solid","strokeWidth":1,"roughness":0,"opacity":100,"roundness":null,"groupIds":[],"frameId":null,"seed":302,"version":1,"versionNonce":2,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"},
      {"id":"er-b","type":"rectangle","x":520,"y":140,"width":240,"height":170,"strokeColor":"#1e3a5f","backgroundColor":"#f8fafc","fillStyle":"solid","strokeWidth":2,"roughness":0,"opacity":100,"roundness":{"type":3},"groupIds":[],"frameId":null,"seed":303,"version":1,"versionNonce":3,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"},
      {"id":"er-b-t","type":"text","x":545,"y":160,"width":190,"height":120,"text":"ENTIDAD_B\n----------------\nPK id : uuid\nFK entidad_a_id\n   detalle : text\n   orden : int","fontSize":16,"fontFamily":3,"textAlign":"left","verticalAlign":"top","containerId":null,"originalText":"ENTIDAD_B\n----------------\nPK id : uuid\nFK entidad_a_id\n   detalle : text\n   orden : int","strokeColor":"#0f172a","backgroundColor":"transparent","fillStyle":"solid","strokeWidth":1,"roughness":0,"opacity":100,"roundness":null,"groupIds":[],"frameId":null,"seed":304,"version":1,"versionNonce":4,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"},
      {"id":"er-rel","type":"arrow","x":380,"y":225,"width":140,"height":0,"points":[[0,0],[140,0]],"strokeColor":"#334155","backgroundColor":"transparent","fillStyle":"solid","strokeWidth":2,"roughness":0,"opacity":100,"roundness":null,"groupIds":[],"frameId":null,"seed":305,"version":1,"versionNonce":5,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid","endArrowhead":"arrow"}
    ],
    "appState": {"viewBackgroundColor": "#ffffff"}
  }'::jsonb
),
(
  '00000000-0000-4000-8000-000000000104',
  'Mapa mental ejecutivo',
  'Nodo central con cuatro ramas principales para organización de ideas.',
  'MINDMAP', 'DOCUMENTATION', true,
  '{
    "type": "excalidraw",
    "version": 2,
    "source": "teddy-workspace",
    "elements": [
      {"id":"mm-c","type":"ellipse","x":360,"y":210,"width":220,"height":90,"strokeColor":"#1e3a5f","backgroundColor":"#1e3a5f","fillStyle":"solid","strokeWidth":2,"roughness":0,"opacity":100,"roundness":null,"groupIds":[],"frameId":null,"seed":401,"version":1,"versionNonce":1,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"},
      {"id":"mm-ct","type":"text","x":408,"y":243,"width":124,"height":24,"text":"Tema central","fontSize":18,"fontFamily":2,"textAlign":"center","verticalAlign":"middle","containerId":null,"originalText":"Tema central","strokeColor":"#ffffff","backgroundColor":"transparent","fillStyle":"solid","strokeWidth":1,"roughness":0,"opacity":100,"roundness":null,"groupIds":[],"frameId":null,"seed":402,"version":1,"versionNonce":2,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"},
      {"id":"mm-r1","type":"rectangle","x":80,"y":90,"width":180,"height":64,"strokeColor":"#1e3a5f","backgroundColor":"#dbeafe","fillStyle":"solid","strokeWidth":2,"roughness":0,"opacity":100,"roundness":{"type":3},"groupIds":[],"frameId":null,"seed":403,"version":1,"versionNonce":3,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"},
      {"id":"mm-r2","type":"rectangle","x":680,"y":90,"width":180,"height":64,"strokeColor":"#14532d","backgroundColor":"#dcfce7","fillStyle":"solid","strokeWidth":2,"roughness":0,"opacity":100,"roundness":{"type":3},"groupIds":[],"frameId":null,"seed":404,"version":1,"versionNonce":4,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"},
      {"id":"mm-r3","type":"rectangle","x":80,"y":360,"width":180,"height":64,"strokeColor":"#7c2d12","backgroundColor":"#ffedd5","fillStyle":"solid","strokeWidth":2,"roughness":0,"opacity":100,"roundness":{"type":3},"groupIds":[],"frameId":null,"seed":405,"version":1,"versionNonce":5,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"},
      {"id":"mm-r4","type":"rectangle","x":680,"y":360,"width":180,"height":64,"strokeColor":"#4c1d95","backgroundColor":"#ede9fe","fillStyle":"solid","strokeWidth":2,"roughness":0,"opacity":100,"roundness":{"type":3},"groupIds":[],"frameId":null,"seed":406,"version":1,"versionNonce":6,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"},
      {"id":"mm-l1","type":"line","x":260,"y":122,"width":120,"height":115,"points":[[0,0],[120,115]],"strokeColor":"#64748b","backgroundColor":"transparent","fillStyle":"solid","strokeWidth":2,"roughness":0,"opacity":100,"roundness":null,"groupIds":[],"frameId":null,"seed":407,"version":1,"versionNonce":7,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"},
      {"id":"mm-l2","type":"line","x":560,"y":237,"width":120,"height":-115,"points":[[0,0],[120,-115]],"strokeColor":"#64748b","backgroundColor":"transparent","fillStyle":"solid","strokeWidth":2,"roughness":0,"opacity":100,"roundness":null,"groupIds":[],"frameId":null,"seed":408,"version":1,"versionNonce":8,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"},
      {"id":"mm-l3","type":"line","x":260,"y":392,"width":120,"height":-115,"points":[[0,0],[120,-115]],"strokeColor":"#64748b","backgroundColor":"transparent","fillStyle":"solid","strokeWidth":2,"roughness":0,"opacity":100,"roundness":null,"groupIds":[],"frameId":null,"seed":409,"version":1,"versionNonce":9,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"},
      {"id":"mm-l4","type":"line","x":560,"y":277,"width":120,"height":115,"points":[[0,0],[120,115]],"strokeColor":"#64748b","backgroundColor":"transparent","fillStyle":"solid","strokeWidth":2,"roughness":0,"opacity":100,"roundness":null,"groupIds":[],"frameId":null,"seed":410,"version":1,"versionNonce":10,"isDeleted":false,"boundElements":null,"updated":1,"link":null,"locked":false,"angle":0,"strokeStyle":"solid"}
    ],
    "appState": {"viewBackgroundColor": "#ffffff"}
  }'::jsonb
)
on conflict (id) do nothing;
