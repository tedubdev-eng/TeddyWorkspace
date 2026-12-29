import { useCallback, useEffect, useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import type { TrashItemDTO } from '@teddy/shared';
import { apiRequest } from '../../core/apiClient';
import { useAuthStore } from '../auth/authStore';

export function TrashPage() {
  const user = useAuthStore((s) => s.user);
  const canPurge = Boolean(user?.roles.includes('ADMIN') || user?.permissions.includes('trash:purge'));
  const [items, setItems] = useState<TrashItemDTO[]>([]);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setItems(await apiRequest<TrashItemDTO[]>('/trash'));
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Papelera</h1>
          <p className="page-subtitle">Restaura elementos eliminados o purga registros definitivamente.</p>
        </div>
      </div>

      {error && <div className="alert alert-danger" style={{ marginBottom: 14 }}>{error}</div>}

      <div className="card">
        {items.length === 0 ? (
          <div className="empty-state">La papelera está vacía.</div>
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Tipo</th>
                  <th>Nombre</th>
                  <th>Ubicación</th>
                  <th>Eliminado</th>
                  <th style={{ textAlign: 'right' }}>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr key={`${item.entityType}-${item.id}`}>
                    <td><span className="badge">{item.entityType}</span></td>
                    <td style={{ fontWeight: 600 }}>{item.name}</td>
                    <td style={{ color: 'var(--text-secondary)' }}>{item.parentName ?? '—'}</td>
                    <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {new Date(item.deletedAt).toLocaleString('es-ES')}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: 6 }}>
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={async () => {
                            await apiRequest(`/trash/${item.entityType}/${item.id}/restore`, {
                              method: 'POST',
                            });
                            await load();
                          }}
                        >
                          <RotateCcw size={13} /> Restaurar
                        </button>
                        {canPurge && (
                          <button
                            type="button"
                            className="btn btn-danger btn-sm"
                            onClick={async () => {
                              await apiRequest(`/trash/${item.entityType}/${item.id}`, {
                                method: 'DELETE',
                              });
                              await load();
                            }}
                          >
                            <Trash2 size={13} /> Eliminar
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
