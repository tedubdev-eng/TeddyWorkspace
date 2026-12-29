import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import {
  Copy,
  Download,
  FileText,
  FolderPlus,
  Link as LinkIcon,
  Plus,
  Share2,
  Star,
  Trash2,
  Upload,
} from 'lucide-react';
import {
  DIAGRAM_TYPES,
  type DiagramSummaryDTO,
  type DocumentDTO,
  type FolderDTO,
  type ProjectDTO,
  type WorkspaceDTO,
} from '@teddy/shared';
import { apiRequest, getAccessToken } from '../../core/apiClient';

export function WorkspacesPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [workspaces, setWorkspaces] = useState<WorkspaceDTO[]>([]);
  const [folders, setFolders] = useState<FolderDTO[]>([]);
  const [projects, setProjects] = useState<ProjectDTO[]>([]);
  const [diagrams, setDiagrams] = useState<DiagramSummaryDTO[]>([]);
  const [documents, setDocuments] = useState<DocumentDTO[]>([]);

  const selectedWsId = searchParams.get('workspace') ?? workspaces[0]?.id ?? '';
  const selectedProjectId = searchParams.get('project') ?? '';

  const [modal, setModal] = useState<
    null | 'ws' | 'folder' | 'project' | 'diagram' | 'share' | 'link'
  >(null);
  const [error, setError] = useState<string | null>(null);

  // Campos de formularios
  const [wsName, setWsName] = useState('');
  const [wsDesc, setWsDesc] = useState('');
  const [wsColor, setWsColor] = useState('#1E3A5F');
  const [folderName, setFolderName] = useState('');
  const [projName, setProjName] = useState('');
  const [projDesc, setProjDesc] = useState('');
  const [projFolder, setProjFolder] = useState('');
  const [diagTitle, setDiagTitle] = useState('');
  const [diagType, setDiagType] = useState<string>('FREEFORM');
  const [shareEmail, setShareEmail] = useState('');
  const [shareLevel, setShareLevel] = useState<'VIEW' | 'EDIT' | 'ADMIN'>('EDIT');
  const [linkTitle, setLinkTitle] = useState('');
  const [linkUrl, setLinkUrl] = useState('');

  const loadWorkspaces = useCallback(async () => {
    try {
      const list = await apiRequest<WorkspaceDTO[]>('/workspaces');
      setWorkspaces(list);
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  const loadWorkspaceContents = useCallback(async (wsId: string) => {
    if (!wsId) return;
    try {
      const [fList, pList] = await Promise.all([
        apiRequest<FolderDTO[]>(`/workspaces/${wsId}/folders`),
        apiRequest<ProjectDTO[]>(`/projects?workspaceId=${wsId}`),
      ]);
      setFolders(fList);
      setProjects(pList);
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  const loadProjectContents = useCallback(async (projectId: string) => {
    if (!projectId) {
      setDiagrams([]);
      setDocuments([]);
      return;
    }
    try {
      const [dList, docList] = await Promise.all([
        apiRequest<DiagramSummaryDTO[]>(`/diagrams?projectId=${projectId}`),
        apiRequest<DocumentDTO[]>(`/documents/project/${projectId}`),
      ]);
      setDiagrams(dList);
      setDocuments(docList);
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  useEffect(() => {
    void loadWorkspaces();
  }, [loadWorkspaces]);

  useEffect(() => {
    if (selectedWsId) void loadWorkspaceContents(selectedWsId);
  }, [selectedWsId, loadWorkspaceContents]);

  useEffect(() => {
    void loadProjectContents(selectedProjectId);
  }, [selectedProjectId, loadProjectContents]);

  const handleCreateWorkspace = async (e: FormEvent) => {
    e.preventDefault();
    try {
      const ws = await apiRequest<WorkspaceDTO>('/workspaces', {
        method: 'POST',
        body: JSON.stringify({ name: wsName, description: wsDesc || null, colorHex: wsColor }),
      });
      setWsName('');
      setWsDesc('');
      setModal(null);
      await loadWorkspaces();
      setSearchParams({ workspace: ws.id });
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleCreateFolder = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedWsId) return;
    try {
      await apiRequest(`/workspaces/${selectedWsId}/folders`, {
        method: 'POST',
        body: JSON.stringify({ name: folderName }),
      });
      setFolderName('');
      setModal(null);
      await loadWorkspaceContents(selectedWsId);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleCreateProject = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedWsId) return;
    try {
      const p = await apiRequest<ProjectDTO>('/projects', {
        method: 'POST',
        body: JSON.stringify({
          workspaceId: selectedWsId,
          folderId: projFolder || null,
          name: projName,
          description: projDesc || null,
        }),
      });
      setProjName('');
      setProjDesc('');
      setModal(null);
      await loadWorkspaceContents(selectedWsId);
      setSearchParams({ workspace: selectedWsId, project: p.id });
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleCreateDiagram = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId) return;
    try {
      const d = await apiRequest<DiagramSummaryDTO>('/diagrams', {
        method: 'POST',
        body: JSON.stringify({
          projectId: selectedProjectId,
          title: diagTitle,
          diagramType: diagType,
        }),
      });
      setDiagTitle('');
      setModal(null);
      navigate(`/editor/${d.id}`);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleShare = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId) return;
    try {
      await apiRequest(`/projects/${selectedProjectId}/members`, {
        method: 'POST',
        body: JSON.stringify({ email: shareEmail, accessLevel: shareLevel }),
      });
      setShareEmail('');
      setModal(null);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleAddLink = async (e: FormEvent) => {
    e.preventDefault();
    if (!selectedProjectId) return;
    try {
      await apiRequest(`/documents/project/${selectedProjectId}/link`, {
        method: 'POST',
        body: JSON.stringify({ title: linkTitle, externalUrl: linkUrl }),
      });
      setLinkTitle('');
      setLinkUrl('');
      setModal(null);
      await loadProjectContents(selectedProjectId);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleUploadDoc = async (file: File) => {
    if (!selectedProjectId) return;
    const form = new FormData();
    form.append('file', file);
    form.append('title', file.name);
    try {
      await apiRequest(`/documents/project/${selectedProjectId}/file`, {
        method: 'POST',
        body: form,
      });
      await loadProjectContents(selectedProjectId);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleDownloadWithAuth = async (url: string, fallbackName: string) => {
    const token = getAccessToken();
    const res = await fetch(url, {
      headers: token ? { Authorization: `Bearer ${token}` } : undefined,
      credentials: 'include',
    });
    if (!res.ok) {
      setError('No se pudo descargar el archivo.');
      return;
    }
    const blob = await res.blob();
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = fallbackName;
    a.click();
    URL.revokeObjectURL(a.href);
  };

  const selectedProject = projects.find((p) => p.id === selectedProjectId);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Espacios de trabajo y proyectos</h1>
          <p className="page-subtitle">Organiza carpetas, proyectos, diagramas y documentación asociada.</p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button type="button" className="btn btn-secondary" onClick={() => setModal('ws')}>
            <Plus size={15} /> Nuevo espacio
          </button>
          {selectedWsId && (
            <>
              <button type="button" className="btn btn-secondary" onClick={() => setModal('folder')}>
                <FolderPlus size={15} /> Carpeta
              </button>
              <button type="button" className="btn btn-primary" onClick={() => setModal('project')}>
                <Plus size={15} /> Nuevo proyecto
              </button>
            </>
          )}
        </div>
      </div>

      {error && (
        <div className="alert alert-danger" style={{ marginBottom: 14 }}>
          <span>{error}</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            style={{ marginLeft: 'auto' }}
            onClick={() => setError(null)}
          >
            Cerrar
          </button>
        </div>
      )}

      {/* Selector de espacios */}
      <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 18 }}>
        {workspaces.map((ws) => (
          <button
            key={ws.id}
            type="button"
            className={`btn ${ws.id === selectedWsId ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setSearchParams({ workspace: ws.id })}
          >
            <span
              style={{
                width: 9,
                height: 9,
                borderRadius: 99,
                background: ws.colorHex,
                border: '1px solid rgba(255,255,255,0.4)',
              }}
            />
            {ws.name}
            <span className="badge" style={{ marginLeft: 4 }}>
              {ws.projectCount}
            </span>
          </button>
        ))}
        {workspaces.length === 0 && (
          <div className="card" style={{ width: '100%' }}>
            <div className="empty-state">
              No tienes espacios de trabajo todavía. Crea el primero con el botón{' '}
              <strong>Nuevo espacio</strong>.
            </div>
          </div>
        )}
      </div>

      {selectedWsId && (
        <div className="grid-2" style={{ alignItems: 'start' }}>
          {/* Proyectos del espacio */}
          <section className="card">
            <div style={{ fontWeight: 600, marginBottom: 12 }}>
              Proyectos ({projects.length}) · Carpetas ({folders.length})
            </div>
            {folders.length > 0 && (
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
                {folders.map((f) => (
                  <span key={f.id} className="badge">
                    {f.name}
                  </span>
                ))}
              </div>
            )}
            {projects.length === 0 ? (
              <div className="empty-state">Este espacio aún no tiene proyectos.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {projects.map((p) => (
                  <div
                    key={p.id}
                    className="card"
                    style={{
                      padding: 12,
                      cursor: 'pointer',
                      borderColor:
                        p.id === selectedProjectId ? 'var(--accent)' : 'var(--border-subtle)',
                    }}
                    onClick={() => setSearchParams({ workspace: selectedWsId, project: p.id })}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ fontWeight: 600 }}>{p.name}</div>
                      <div style={{ display: 'flex', gap: 4 }} onClick={(e) => e.stopPropagation()}>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          title="Favorito"
                          onClick={async () => {
                            await apiRequest(`/projects/${p.id}/favorite`, { method: 'PATCH' });
                            await loadWorkspaceContents(selectedWsId);
                          }}
                        >
                          <Star
                            size={14}
                            fill={p.isFavorite ? 'var(--warning)' : 'none'}
                            color={p.isFavorite ? 'var(--warning)' : 'currentColor'}
                          />
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          title="Duplicar"
                          onClick={async () => {
                            await apiRequest(`/projects/${p.id}/duplicate`, { method: 'POST' });
                            await loadWorkspaceContents(selectedWsId);
                          }}
                        >
                          <Copy size={14} />
                        </button>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          title="Mover a papelera"
                          onClick={async () => {
                            await apiRequest(`/projects/${p.id}`, { method: 'DELETE' });
                            await loadWorkspaceContents(selectedWsId);
                            if (p.id === selectedProjectId) {
                              setSearchParams({ workspace: selectedWsId });
                            }
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </div>
                    {p.description && (
                      <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', marginTop: 4 }}>
                        {p.description}
                      </div>
                    )}
                    <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                      <span className="badge">{p.diagramCount} diagramas</span>
                      <span className="badge">{p.documentCount} adjuntos</span>
                      <span className="badge badge-accent">{p.accessLevel}</span>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Detalle del proyecto seleccionado */}
          <section className="card">
            {!selectedProject ? (
              <div className="empty-state">
                Selecciona un proyecto para gestionar sus diagramas, adjuntos y permisos.
              </div>
            ) : (
              <>
                <div className="page-header" style={{ marginBottom: 14 }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: 17 }}>{selectedProject.name}</div>
                    <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      Gestión de diagramas y documentación
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setModal('share')}
                    >
                      <Share2 size={14} /> Compartir
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() =>
                        void handleDownloadWithAuth(
                          `/api/v1/exports/project/${selectedProject.id}/archive`,
                          `${selectedProject.name}.zip`
                        )
                      }
                    >
                      <Download size={14} /> ZIP
                    </button>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={() => setModal('diagram')}
                    >
                      <Plus size={14} /> Nuevo diagrama
                    </button>
                  </div>
                </div>

                <div style={{ fontWeight: 600, fontSize: 13.5, marginBottom: 8 }}>
                  Diagramas ({diagrams.length})
                </div>
                {diagrams.length === 0 ? (
                  <div className="empty-state" style={{ padding: '18px 10px' }}>
                    Sin diagramas aún. Crea uno para abrir el editor gráfico.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginBottom: 18 }}>
                    {diagrams.map((d) => (
                      <div
                        key={d.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '9px 12px',
                          borderRadius: 8,
                          background: 'var(--bg-elevated)',
                          cursor: 'pointer',
                        }}
                        onClick={() => navigate(`/editor/${d.id}`)}
                      >
                        <div>
                          <div style={{ fontWeight: 600, fontSize: 13.5 }}>{d.title}</div>
                          <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            {d.diagramType} · v{d.currentVersionNo}
                          </div>
                        </div>
                        <button
                          type="button"
                          className="btn btn-ghost btn-sm"
                          onClick={async (e) => {
                            e.stopPropagation();
                            await apiRequest(`/diagrams/${d.id}`, { method: 'DELETE' });
                            await loadProjectContents(selectedProject.id);
                          }}
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    marginBottom: 8,
                    paddingTop: 12,
                    borderTop: '1px solid var(--border-subtle)',
                  }}
                >
                  <div style={{ fontWeight: 600, fontSize: 13.5 }}>
                    Documentación adjunta ({documents.length})
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      onClick={() => setModal('link')}
                    >
                      <LinkIcon size={13} /> Enlace
                    </button>
                    <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }}>
                      <Upload size={13} /> Adjuntar
                      <input
                        type="file"
                        hidden
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          if (file) void handleUploadDoc(file);
                          e.target.value = '';
                        }}
                      />
                    </label>
                  </div>
                </div>

                {documents.length === 0 ? (
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                    Sin archivos ni enlaces adjuntos.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {documents.map((doc) => (
                      <div
                        key={doc.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          padding: '8px 10px',
                          borderRadius: 7,
                          border: '1px solid var(--border-subtle)',
                          fontSize: 12.5,
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          {doc.docType === 'LINK' ? <LinkIcon size={14} /> : <FileText size={14} />}
                          {doc.docType === 'LINK' && doc.externalUrl ? (
                            <a href={doc.externalUrl} target="_blank" rel="noreferrer">
                              {doc.title}
                            </a>
                          ) : (
                            <span>{doc.title}</span>
                          )}
                        </div>
                        <div style={{ display: 'flex', gap: 4 }}>
                          {doc.fileId && (
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() =>
                                void handleDownloadWithAuth(
                                  `/api/v1/files/${doc.fileId}/download`,
                                  doc.originalName ?? doc.title
                                )
                              }
                            >
                              <Download size={13} />
                            </button>
                          )}
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            onClick={async () => {
                              await apiRequest(`/documents/${doc.id}`, { method: 'DELETE' });
                              await loadProjectContents(selectedProject.id);
                            }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </>
            )}
          </section>
        </div>
      )}

      {/* Modales */}
      {modal && (
        <div className="modal-backdrop" onClick={() => setModal(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            {modal === 'ws' && (
              <form onSubmit={handleCreateWorkspace} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <h3 style={{ margin: 0 }}>Nuevo espacio de trabajo</h3>
                <div className="field">
                  <label className="field-label">Nombre</label>
                  <input className="input" value={wsName} onChange={(e) => setWsName(e.target.value)} required />
                </div>
                <div className="field">
                  <label className="field-label">Descripción</label>
                  <textarea className="textarea" rows={2} value={wsDesc} onChange={(e) => setWsDesc(e.target.value)} />
                </div>
                <div className="field">
                  <label className="field-label">Color identificador</label>
                  <input type="color" value={wsColor} onChange={(e) => setWsColor(e.target.value)} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setModal(null)}>Cancelar</button>
                  <button type="submit" className="btn btn-primary">Crear espacio</button>
                </div>
              </form>
            )}

            {modal === 'folder' && (
              <form onSubmit={handleCreateFolder} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <h3 style={{ margin: 0 }}>Nueva carpeta</h3>
                <div className="field">
                  <label className="field-label">Nombre de la carpeta</label>
                  <input className="input" value={folderName} onChange={(e) => setFolderName(e.target.value)} required />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setModal(null)}>Cancelar</button>
                  <button type="submit" className="btn btn-primary">Crear carpeta</button>
                </div>
              </form>
            )}

            {modal === 'project' && (
              <form onSubmit={handleCreateProject} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <h3 style={{ margin: 0 }}>Nuevo proyecto</h3>
                <div className="field">
                  <label className="field-label">Nombre</label>
                  <input className="input" value={projName} onChange={(e) => setProjName(e.target.value)} required />
                </div>
                <div className="field">
                  <label className="field-label">Descripción</label>
                  <textarea className="textarea" rows={2} value={projDesc} onChange={(e) => setProjDesc(e.target.value)} />
                </div>
                {folders.length > 0 && (
                  <div className="field">
                    <label className="field-label">Carpeta (opcional)</label>
                    <select className="select" value={projFolder} onChange={(e) => setProjFolder(e.target.value)}>
                      <option value="">Sin carpeta</option>
                      {folders.map((f) => (
                        <option key={f.id} value={f.id}>{f.name}</option>
                      ))}
                    </select>
                  </div>
                )}
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setModal(null)}>Cancelar</button>
                  <button type="submit" className="btn btn-primary">Crear proyecto</button>
                </div>
              </form>
            )}

            {modal === 'diagram' && (
              <form onSubmit={handleCreateDiagram} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <h3 style={{ margin: 0 }}>Nuevo diagrama</h3>
                <div className="field">
                  <label className="field-label">Título</label>
                  <input className="input" value={diagTitle} onChange={(e) => setDiagTitle(e.target.value)} required />
                </div>
                <div className="field">
                  <label className="field-label">Tipo de diagrama</label>
                  <select className="select" value={diagType} onChange={(e) => setDiagType(e.target.value)}>
                    {DIAGRAM_TYPES.map((t) => (
                      <option key={t.code} value={t.code}>{t.label}</option>
                    ))}
                  </select>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setModal(null)}>Cancelar</button>
                  <button type="submit" className="btn btn-primary">Crear y abrir editor</button>
                </div>
              </form>
            )}

            {modal === 'share' && (
              <form onSubmit={handleShare} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <h3 style={{ margin: 0 }}>Compartir proyecto</h3>
                <div className="field">
                  <label className="field-label">Correo del usuario registrado</label>
                  <input type="email" className="input" value={shareEmail} onChange={(e) => setShareEmail(e.target.value)} required />
                </div>
                <div className="field">
                  <label className="field-label">Permiso</label>
                  <select className="select" value={shareLevel} onChange={(e) => setShareLevel(e.target.value as 'VIEW' | 'EDIT' | 'ADMIN')}>
                    <option value="VIEW">Lectura</option>
                    <option value="EDIT">Edición</option>
                    <option value="ADMIN">Administración</option>
                  </select>
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setModal(null)}>Cancelar</button>
                  <button type="submit" className="btn btn-primary">Asignar acceso</button>
                </div>
              </form>
            )}

            {modal === 'link' && (
              <form onSubmit={handleAddLink} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <h3 style={{ margin: 0 }}>Adjuntar enlace externo</h3>
                <div className="field">
                  <label className="field-label">Título</label>
                  <input className="input" value={linkTitle} onChange={(e) => setLinkTitle(e.target.value)} required />
                </div>
                <div className="field">
                  <label className="field-label">URL</label>
                  <input type="url" className="input" placeholder="https://..." value={linkUrl} onChange={(e) => setLinkUrl(e.target.value)} required />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
                  <button type="button" className="btn btn-secondary" onClick={() => setModal(null)}>Cancelar</button>
                  <button type="submit" className="btn btn-primary">Guardar enlace</button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
