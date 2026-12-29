import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import type { DashboardSummaryDTO } from '@teddy/shared';
import {
  Activity,
  Clock,
  FileCode2,
  FolderKanban,
  LayoutTemplate,
  Plus,
  Share2,
  Star,
} from 'lucide-react';
import { apiRequest } from '../../core/apiClient';

export function DashboardPage() {
  const navigate = useNavigate();
  const [summary, setSummary] = useState<DashboardSummaryDTO | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<DashboardSummaryDTO>('/dashboard/summary')
      .then((data) => setSummary(data))
      .catch((err: Error) => setError(err.message))
      .finally(() => setLoading(false));
  }, []);

  const formatDate = (iso: string) =>
    new Date(iso).toLocaleString('es-ES', { dateStyle: 'short', timeStyle: 'short' });

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Panel principal</h1>
          <p className="page-subtitle">Resumen ejecutivo de tus espacios, proyectos y diagramas.</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => navigate('/templates')}
          >
            <LayoutTemplate size={15} /> Usar plantilla
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => navigate('/workspaces')}
          >
            <Plus size={15} /> Nuevo espacio / proyecto
          </button>
        </div>
      </div>

      {error && (
        <div className="alert alert-danger" style={{ marginBottom: 16 }}>
          {error}
        </div>
      )}

      {loading && <div className="card">Cargando resumen desde la base de datos...</div>}

      {!loading && summary && (
        <>
          <div className="stats-grid">
            <div className="card">
              <div className="stat-label">
                <FolderKanban size={15} /> Proyectos
              </div>
              <div className="stat-value">{summary.projectCount}</div>
            </div>
            <div className="card">
              <div className="stat-label">
                <FileCode2 size={15} /> Diagramas
              </div>
              <div className="stat-value">{summary.diagramCount}</div>
            </div>
            <div className="card">
              <div className="stat-label">
                <Star size={15} /> Favoritos
              </div>
              <div className="stat-value">{summary.favoriteProjects.length}</div>
            </div>
            <div className="card">
              <div className="stat-label">
                <Share2 size={15} /> Compartidos conmigo
              </div>
              <div className="stat-value">{summary.sharedCount}</div>
            </div>
          </div>

          <div className="grid-2" style={{ marginBottom: 16 }}>
            <section className="card">
              <div className="page-header" style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                  <Clock size={16} /> Últimos trabajos modificados
                </div>
              </div>
              {summary.recentDiagrams.length === 0 ? (
                <div className="empty-state">
                  Aún no hay diagramas creados. Crea un espacio de trabajo para comenzar.
                </div>
              ) : (
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>Diagrama</th>
                        <th>Proyecto</th>
                        <th>Versión</th>
                        <th>Actualizado</th>
                      </tr>
                    </thead>
                    <tbody>
                      {summary.recentDiagrams.map((d) => (
                        <tr
                          key={d.id}
                          style={{ cursor: 'pointer' }}
                          onClick={() => navigate(`/editor/${d.id}`)}
                        >
                          <td style={{ fontWeight: 600 }}>{d.title}</td>
                          <td style={{ color: 'var(--text-secondary)' }}>{d.projectName}</td>
                          <td>
                            <span className="badge badge-accent">v{d.currentVersionNo}</span>
                          </td>
                          <td style={{ color: 'var(--text-muted)', fontSize: 12 }}>
                            {formatDate(d.updatedAt)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="card">
              <div className="page-header" style={{ marginBottom: 12 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600 }}>
                  <Star size={16} /> Proyectos favoritos
                </div>
              </div>
              {summary.favoriteProjects.length === 0 ? (
                <div className="empty-state">
                  Marca tus proyectos clave con estrella para acceder más rápido.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {summary.favoriteProjects.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="nav-item"
                      style={{ justifyContent: 'space-between', border: '1px solid var(--border-subtle)' }}
                      onClick={() => navigate(`/workspaces?workspace=${p.workspaceId}&project=${p.id}`)}
                    >
                      <span>{p.name}</span>
                      <span className="badge">{p.diagramCount} diagramas</span>
                    </button>
                  ))}
                </div>
              )}
            </section>
          </div>

          <div className="grid-2">
            <section className="card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, marginBottom: 12 }}>
                <Share2 size={16} /> Trabajos compartidos
              </div>
              {summary.sharedProjects.length === 0 ? (
                <div className="empty-state">No hay proyectos compartidos contigo todavía.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {summary.sharedProjects.map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      className="nav-item"
                      style={{ justifyContent: 'space-between', border: '1px solid var(--border-subtle)' }}
                      onClick={() => navigate(`/workspaces?workspace=${p.workspaceId}&project=${p.id}`)}
                    >
                      <span>{p.name}</span>
                      <span className="badge badge-accent">{p.accessLevel}</span>
                    </button>
                  ))}
                </div>
              )}
            </section>

            <section className="card">
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, marginBottom: 12 }}>
                <Activity size={16} /> Actividad reciente
              </div>
              {summary.recentActivity.length === 0 ? (
                <div className="empty-state">Sin registros de actividad aún.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {summary.recentActivity.map((a) => (
                    <div
                      key={a.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        gap: 10,
                        fontSize: 12.5,
                        paddingBottom: 8,
                        borderBottom: '1px solid var(--border-subtle)',
                      }}
                    >
                      <span>
                        <strong>{a.actionCode}</strong>{' '}
                        <span style={{ color: 'var(--text-muted)' }}>{a.entityType ?? ''}</span>
                      </span>
                      <span style={{ color: 'var(--text-muted)' }}>{formatDate(a.createdAt)}</span>
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
