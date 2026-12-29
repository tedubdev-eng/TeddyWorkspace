import { z } from 'zod';
import type { AccessLevel, DiagramType, PermissionCode, RoleCode } from './permissions.js';

export interface ApiMeta {
  requestId: string;
  page?: number;
  pageSize?: number;
  total?: number;
}

export interface ApiErrorBody {
  code: string;
  message: string;
  details?: unknown;
}

export interface ApiResponse<T> {
  ok: boolean;
  data?: T;
  error?: ApiErrorBody;
  meta?: ApiMeta;
}

export interface UserSummary {
  id: string;
  email: string;
  fullName: string;
  avatarUrl: string | null;
  isActive: boolean;
  roles: RoleCode[];
  permissions: PermissionCode[];
  createdAt: string;
  lastLoginAt: string | null;
}

export interface WorkspaceDTO {
  id: string;
  name: string;
  description: string | null;
  colorHex: string;
  ownerId: string;
  projectCount: number;
  diagramCount: number;
  isFavorite: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface FolderDTO {
  id: string;
  workspaceId: string;
  parentFolderId: string | null;
  name: string;
  sortOrder: number;
  createdAt: string;
  updatedAt: string;
}

export interface TagDTO {
  id: string;
  name: string;
  colorHex: string;
}

export interface ProjectDTO {
  id: string;
  workspaceId: string;
  folderId: string | null;
  name: string;
  description: string | null;
  categoryCode: string | null;
  ownerId: string;
  accessLevel: AccessLevel;
  diagramCount: number;
  documentCount: number;
  isFavorite: boolean;
  tags: TagDTO[];
  createdAt: string;
  updatedAt: string;
}

export interface DiagramSummaryDTO {
  id: string;
  projectId: string;
  projectName?: string;
  workspaceId?: string;
  workspaceName?: string;
  title: string;
  description: string | null;
  diagramType: DiagramType;
  currentVersionNo: number;
  isFavorite: boolean;
  accessLevel: AccessLevel;
  updatedAt: string;
  createdAt: string;
  updatedByName?: string | null;
}

export interface DiagramDetailDTO extends DiagramSummaryDTO {
  sceneJson: Record<string, unknown>;
  appStateJson: Record<string, unknown>;
  contentHash: string | null;
  lastSessionId: string | null;
  fileRefs: Array<{
    fileId: string;
    mimeType: string;
    originalName: string;
  }>;
}

export interface DiagramVersionDTO {
  id: string;
  diagramId: string;
  versionNo: number;
  snapshotNote: string | null;
  contentHash: string | null;
  createdBy: string | null;
  createdByName?: string | null;
  createdAt: string;
}

export interface DiagramElementDocDTO {
  id: string;
  diagramId: string;
  elementId: string;
  title: string;
  docMarkdown: string;
  updatedAt: string;
}

export interface DocumentDTO {
  id: string;
  projectId: string;
  fileId: string | null;
  docType: 'FILE' | 'LINK';
  title: string;
  description: string | null;
  externalUrl: string | null;
  originalName: string | null;
  mimeType: string | null;
  sizeBytes: number | null;
  createdAt: string;
  updatedAt: string;
}

export interface LibraryCategoryDTO {
  id: string;
  code: string;
  name: string;
  description: string | null;
  sortOrder: number;
}

export interface LibraryItemDTO {
  id: string;
  categoryId: string;
  categoryCode?: string;
  name: string;
  description: string | null;
  scope: 'SYSTEM' | 'WORKSPACE' | 'PRIVATE';
  workspaceId: string | null;
  itemsJson: unknown[];
  createdBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface TemplateDTO {
  id: string;
  name: string;
  description: string | null;
  diagramType: DiagramType;
  categoryCode: string | null;
  sceneJson: Record<string, unknown>;
  isSystem: boolean;
  createdAt: string;
}

export interface AuditLogDTO {
  id: string;
  userId: string | null;
  userEmail: string | null;
  actionCode: string;
  entityType: string | null;
  entityId: string | null;
  ipAddress: string | null;
  metaJson: Record<string, unknown>;
  createdAt: string;
}

export interface DashboardSummaryDTO {
  projectCount: number;
  diagramCount: number;
  workspaceCount: number;
  sharedCount: number;
  recentDiagrams: DiagramSummaryDTO[];
  favoriteProjects: ProjectDTO[];
  sharedProjects: ProjectDTO[];
  recentActivity: AuditLogDTO[];
}

export interface TrashItemDTO {
  entityType: 'WORKSPACE' | 'PROJECT' | 'DIAGRAM' | 'DOCUMENT';
  id: string;
  name: string;
  parentName: string | null;
  deletedAt: string;
  deletedByName: string | null;
}

export interface UserSettingsDTO {
  themeMode: 'dark' | 'light';
  gridEnabled: boolean;
  snapToGrid: boolean;
  showRulers: boolean;
  autosaveEnabled: boolean;
  autosaveIntervalMs: number;
}

// Schemas Zod v4 compartidos
export const registerSchema = z.object({
  fullName: z.string().trim().min(2, 'Ingresa tu nombre completo').max(120),
  email: z.email('Correo electrónico inválido').max(180),
  password: z
    .string()
    .min(8, 'La contraseña debe tener al menos 8 caracteres')
    .max(128),
});

export const loginSchema = z.object({
  email: z.email('Correo electrónico inválido').max(180),
  password: z.string().min(1, 'Ingresa tu contraseña').max(128),
});

export const workspaceCreateSchema = z.object({
  name: z.string().trim().min(2, 'Nombre obligatorio').max(120),
  description: z.string().trim().max(500).nullable().optional(),
  colorHex: z
    .string()
    .regex(/^#[0-9a-fA-F]{6}$/, 'Color hexadecimal inválido')
    .optional(),
});

export const folderCreateSchema = z.object({
  name: z.string().trim().min(1, 'Nombre obligatorio').max(120),
  parentFolderId: z.uuid().nullable().optional(),
});

export const projectCreateSchema = z.object({
  workspaceId: z.uuid(),
  folderId: z.uuid().nullable().optional(),
  name: z.string().trim().min(2, 'Nombre obligatorio').max(140),
  description: z.string().trim().max(800).nullable().optional(),
  categoryCode: z.string().trim().max(60).nullable().optional(),
});

export const diagramCreateSchema = z.object({
  projectId: z.uuid(),
  title: z.string().trim().min(2, 'Título obligatorio').max(160),
  description: z.string().trim().max(800).nullable().optional(),
  diagramType: z
    .enum([
      'FREEFORM',
      'FLOWCHART',
      'MINDMAP',
      'UML',
      'ER',
      'ARCHITECTURE',
      'NETWORK',
      'INFRASTRUCTURE',
      'BPMN',
      'ORG_CHART',
      'SEQUENCE',
      'ACTIVITY',
    ])
    .default('FREEFORM'),
  templateId: z.uuid().optional(),
  sceneJson: z.record(z.string(), z.unknown()).optional(),
});

export const diagramSaveSceneSchema = z.object({
  title: z.string().trim().min(1).max(160).optional(),
  sceneJson: z.record(z.string(), z.unknown()),
  appStateJson: z.record(z.string(), z.unknown()).optional(),
  expectedVersionNo: z.number().int().min(1),
  clientSessionId: z.string().trim().min(4).max(120),
  contentHash: z.string().trim().min(8).max(128).optional(),
  createSnapshot: z.boolean().optional(),
  snapshotNote: z.string().trim().max(300).optional(),
  fileIds: z.array(z.uuid()).optional(),
});

export const elementDocUpsertSchema = z.object({
  elementId: z.string().trim().min(1).max(120),
  title: z.string().trim().min(1).max(160),
  docMarkdown: z.string().max(50000),
});

export const documentLinkCreateSchema = z.object({
  title: z.string().trim().min(2).max(180),
  description: z.string().trim().max(800).nullable().optional(),
  externalUrl: z.url('URL inválida').max(1000),
});

export const libraryItemCreateSchema = z.object({
  categoryId: z.uuid(),
  name: z.string().trim().min(2).max(140),
  description: z.string().trim().max(500).nullable().optional(),
  scope: z.enum(['SYSTEM', 'WORKSPACE', 'PRIVATE']).default('PRIVATE'),
  workspaceId: z.uuid().nullable().optional(),
  itemsJson: z.array(z.unknown()).min(1, 'El componente debe contener elementos'),
});

export const settingsUpdateSchema = z.object({
  themeMode: z.enum(['dark', 'light']).optional(),
  gridEnabled: z.boolean().optional(),
  snapToGrid: z.boolean().optional(),
  showRulers: z.boolean().optional(),
  autosaveEnabled: z.boolean().optional(),
  autosaveIntervalMs: z.number().int().min(1000).max(60000).optional(),
});
