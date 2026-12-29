export const ROLES = {
  ADMIN: 'ADMIN',
  EDITOR: 'EDITOR',
  VIEWER: 'VIEWER',
} as const;

export type RoleCode = (typeof ROLES)[keyof typeof ROLES];

export const PERMISSIONS = {
  USERS_READ: 'users:read',
  USERS_WRITE: 'users:write',
  ROLES_MANAGE: 'roles:manage',
  WORKSPACES_CREATE: 'workspaces:create',
  WORKSPACES_MANAGE: 'workspaces:manage',
  PROJECTS_CREATE: 'projects:create',
  PROJECTS_SHARE: 'projects:share',
  DIAGRAMS_EDIT: 'diagrams:edit',
  LIBRARY_PUBLISH: 'library:publish',
  TRASH_PURGE: 'trash:purge',
  AUDIT_READ: 'audit:read',
  SETTINGS_SYSTEM: 'settings:system',
} as const;

export type PermissionCode = (typeof PERMISSIONS)[keyof typeof PERMISSIONS];

export const ACCESS_LEVELS = {
  VIEW: 'VIEW',
  EDIT: 'EDIT',
  ADMIN: 'ADMIN',
} as const;

export type AccessLevel = (typeof ACCESS_LEVELS)[keyof typeof ACCESS_LEVELS];

export const DIAGRAM_TYPES = [
  { code: 'FREEFORM', label: 'Lienzo libre' },
  { code: 'FLOWCHART', label: 'Diagrama de flujo' },
  { code: 'MINDMAP', label: 'Mapa mental' },
  { code: 'UML', label: 'Diagrama UML' },
  { code: 'ER', label: 'Entidad-relación' },
  { code: 'ARCHITECTURE', label: 'Arquitectura de software' },
  { code: 'NETWORK', label: 'Topología de red' },
  { code: 'INFRASTRUCTURE', label: 'Infraestructura' },
  { code: 'BPMN', label: 'Procesos empresariales' },
  { code: 'ORG_CHART', label: 'Organigrama' },
  { code: 'SEQUENCE', label: 'Diagrama de secuencia' },
  { code: 'ACTIVITY', label: 'Diagrama de actividad' },
] as const;

export type DiagramType = (typeof DIAGRAM_TYPES)[number]['code'];

export const LIBRARY_CATEGORIES = [
  { code: 'GEOMETRY', label: 'Figuras geométricas' },
  { code: 'FLOWCHART', label: 'Diagramas de flujo' },
  { code: 'NETWORK', label: 'Componentes de redes' },
  { code: 'SERVERS', label: 'Servidores' },
  { code: 'DATABASES', label: 'Bases de datos' },
  { code: 'INFRASTRUCTURE', label: 'Infraestructura' },
  { code: 'ARCHITECTURE', label: 'Arquitectura de software' },
  { code: 'APP_COMPONENTS', label: 'Componentes de aplicaciones' },
  { code: 'UML', label: 'Símbolos UML' },
  { code: 'DOCUMENTATION', label: 'Elementos de documentación' },
] as const;
