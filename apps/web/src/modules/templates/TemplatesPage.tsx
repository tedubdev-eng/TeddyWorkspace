import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { LayoutTemplate, Plus } from 'lucide-react';
import type { DiagramSummaryDTO, ProjectDTO, TemplateDTO } from '@teddy/shared';
import { apiRequest } from '../../core/apiClient';

export function TemplatesPage() {
  const navigate = useNavigate();
  const [templates, setTemplates] = useState<TemplateDTO[]>([]);
  const [projects, setProjects] = useState<ProjectDTO[]>([]);
  const [selectedTemplate, setSelectedTemplate] = useState<TemplateDTO | null>(null);
  const [projectId, setProjectId] = useState('');
  const [title, setTitle] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    Promise.all([
      apiRequest<TemplateDTO[]>('/library/templates'),
      apiRequest<ProjectDTO[]>('/projects'),
    ])
      .then(([tpls, projs]) => {
        setTemplates(tpls);
        setProjects(projs);
        if (projs[0]) setProjectId(projs[0].id);
      })
      .catch((err: Error) => setError(err.message));
  }, []);

  const handleUseTemplate = async () => {
    if (!selectedTemplate || !projectId) return;
    try {
      const created = await apiRequest<DiagramSummaryDTO>('/diagrams', {
        method: 'POST',
        body: JSON.stringify({
          projectId,
          title: title.trim() || selectedTemplate.name,
          diagramType: selectedTemplate.diagramType,
          templateId: selectedTemplate.id,
        }),
      });
      navigate(`/editor/${created.id}`);
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Plantillas de diagramas</h1>
          <p className="page-subtitle">
            Inicia diagramas de flujo, arquitectura, entidad-relación, mapas mentales y más.
          </p>
        </div>
      </div>

      {error && <div className="alert alert-danger" style={{ marginBottom: 14 }}>{error}</div>}

      <div className="grid-cards">
        {templates.map((tpl) => (
          <div key={tpl.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <LayoutTemplate size={18} color="var(--accent)" />
              <span style={{ fontWeight: 700 }}>{tpl.name}</span>
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', flex: 1 }}>
              {tpl.description}
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="badge badge-accent">{tpl.diagramType}</span>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  setSelectedTemplate(tpl);
                  setTitle(tpl.name);
                }}
              >
                <Plus size={14} /> Usar
              </button>
            </div>
          </div>
        ))}
      </div>

      {templates.length === 0 && (
        <div className="card empty-state">
          No hay plantillas disponibles aún. Ejecuta <code>database/supabase/04_seed.sql</code> en Supabase.
        </div>
      )}

      {selectedTemplate && (
        <div className="modal-backdrop" onClick={() => setSelectedTemplate(null)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Crear desde: {selectedTemplate.name}</h3>
            {projects.length === 0 ? (
              <div className="alert alert-warning" style={{ marginBottom: 12 }}>
                Primero crea un espacio de trabajo y un proyecto para guardar el diagrama.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="field">
                  <label className="field-label">Título del diagrama</label>
                  <input className="input" value={title} onChange={(e) => setTitle(e.target.value)} />
                </div>
                <div className="field">
                  <label className="field-label">Proyecto destino</label>
                  <select className="select" value={projectId} onChange={(e) => setProjectId(e.target.value)}>
                    {projects.map((p) => (
                      <option key={p.id} value={p.id}>{p.name}</option>
                    ))}
                  </select>
                </div>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 16 }}>
              <button type="button" className="btn btn-secondary" onClick={() => setSelectedTemplate(null)}>
                Cancelar
              </button>
              <button
                type="button"
                className="btn btn-primary"
                disabled={projects.length === 0}
                onClick={() => void handleUseTemplate()}
              >
                Crear y abrir
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
