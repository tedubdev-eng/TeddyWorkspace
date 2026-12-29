import { type FormEvent, useCallback, useEffect, useState } from 'react';
import { Plus, ShieldCheck, UserCheck, UserX, Users } from 'lucide-react';
import type { AuditLogDTO, RoleCode } from '@teddy/shared';
import { apiRequest } from '../../core/apiClient';
import { useAuthStore } from '../auth/authStore';

interface AdminUserRow {
  id: string;
  email: string;
  fullName: string;
  isActive: boolean;
  roles: RoleCode[];
  lastLoginAt: string | null;
}

export function AdminPage() {
  const currentUser = useAuthStore((s) => s.user);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [logs, setLogs] = useState<AuditLogDTO[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [showCreate, setShowCreate] = useState(false);

  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [roleCode, setRoleCode] = useState<RoleCode>('EDITOR');
  const [submitting, setSubmitting] = useState(false);

  const loadData = useCallback(async () => {
    try {
      setError(null);
      const [u, l] = await Promise.all([
        apiRequest<AdminUserRow[]>('/users'),
        apiRequest<AuditLogDTO[]>('/users/audit/logs?limit=50'),
      ]);
      setUsers(u);
      setLogs(l);
    } catch (err) {
      setError((err as Error).message);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateUser = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setNotice(null);
    try {
      await apiRequest('/users', {
        method: 'POST',
        body: JSON.stringify({ fullName, email, password, roleCode }),
      });
      setFullName('');
      setEmail('');
      setPassword('');
      setRoleCode('EDITOR');
      setShowCreate(false);
      setNotice('Usuario creado correctamente.');
      await loadData();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateRole = async (id: string, nextRole: RoleCode) => {
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ roleCode: nextRole }),
      });
      setNotice('Rol actualizado.');
      await loadData();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  const handleToggleActive = async (u: AdminUserRow) => {
    setError(null);
    setNotice(null);
    try {
      await apiRequest(`/users/${u.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ isActive: !u.isActive }),
      });
      setNotice(u.isActive ? 'Usuario desactivado.' : 'Usuario activado.');
      await loadData();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Administración y auditoría</h1>
          <p className="page-subtitle">Control de usuarios, roles y registro de eventos de seguridad.</p>
        </div>
        <button type="button" className="btn btn-primary" onClick={() => setShowCreate(true)}>
          <Plus size={15} /> Nuevo usuario
        </button>
      </div>

      {error && (
        <div className="alert alert-danger" style={{ marginBottom: 14 }}>
          {error}
        </div>
      )}
      {notice && (
        <div className="alert" style={{ marginBottom: 14, borderColor: 'var(--success)' }}>
          {notice}
        </div>
      )}

      <div className="card" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, marginBottom: 12 }}>
          <Users size={16} /> Usuarios registrados ({users.length})
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Nombre</th>
                <th>Correo</th>
                <th>Rol</th>
                <th>Estado</th>
                <th>Último acceso</th>
                <th style={{ textAlign: 'right' }}>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => {
                const isSelf = u.id === currentUser?.id;
                const activeRole = (u.roles[0] ?? 'VIEWER') as RoleCode;
                return (
                  <tr key={u.id}>
                    <td style={{ fontWeight: 600 }}>{u.fullName}</td>
                    <td>{u.email}</td>
                    <td>
                      <select
                        className="select"
                        style={{ width: 'auto', padding: '4px 8px', fontSize: 12 }}
                        value={activeRole}
                        disabled={isSelf}
                        title={isSelf ? 'No puedes cambiar tu propio rol' : 'Cambiar rol'}
                        onChange={(e) => void handleUpdateRole(u.id, e.target.value as RoleCode)}
                      >
                        <option value="ADMIN">ADMIN</option>
                        <option value="EDITOR">EDITOR</option>
                        <option value="VIEWER">VIEWER</option>
                      </select>
                    </td>
                    <td>
                      <span className={`badge ${u.isActive ? 'badge-success' : 'badge-danger'}`}>
                        {u.isActive ? 'Activo' : 'Inactivo'}
                      </span>
                    </td>
                    <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {u.lastLoginAt ? new Date(u.lastLoginAt).toLocaleString('es-ES') : '—'}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        className={`btn btn-sm ${u.isActive ? 'btn-danger' : 'btn-secondary'}`}
                        disabled={isSelf}
                        title={isSelf ? 'No puedes desactivar tu propia cuenta' : undefined}
                        onClick={() => void handleToggleActive(u)}
                      >
                        {u.isActive ? (
                          <>
                            <UserX size={13} /> Desactivar
                          </>
                        ) : (
                          <>
                            <UserCheck size={13} /> Activar
                          </>
                        )}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </div>

      <div className="card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 600, marginBottom: 12 }}>
          <ShieldCheck size={16} /> Registro de auditoría ({logs.length})
        </div>
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Fecha</th>
                <th>Usuario</th>
                <th>Acción</th>
                <th>Entidad</th>
                <th>IP</th>
              </tr>
            </thead>
            <tbody>
              {logs.map((l) => (
                <tr key={l.id}>
                  <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                    {new Date(l.createdAt).toLocaleString('es-ES')}
                  </td>
                  <td>{l.userEmail ?? '—'}</td>
                  <td><span className="badge">{l.actionCode}</span></td>
                  <td>{l.entityType ?? '—'}</td>
                  <td style={{ fontSize: 12 }}>{l.ipAddress ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {showCreate && (
        <div className="modal-backdrop" onClick={() => setShowCreate(false)}>
          <div className="modal-card" onClick={(e) => e.stopPropagation()}>
            <h3 style={{ marginTop: 0 }}>Registrar nuevo usuario</h3>
            <form onSubmit={handleCreateUser} style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="field">
                <label className="field-label" htmlFor="newUserName">Nombre completo</label>
                <input
                  id="newUserName"
                  className="input"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  minLength={2}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="newUserEmail">Correo electrónico</label>
                <input
                  id="newUserEmail"
                  type="email"
                  className="input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  required
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="newUserPass">Contraseña temporal (mín. 8 caracteres)</label>
                <input
                  id="newUserPass"
                  type="password"
                  className="input"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  required
                  minLength={8}
                />
              </div>
              <div className="field">
                <label className="field-label" htmlFor="newUserRole">Rol inicial</label>
                <select
                  id="newUserRole"
                  className="select"
                  value={roleCode}
                  onChange={(e) => setRoleCode(e.target.value as RoleCode)}
                >
                  <option value="EDITOR">Editor (crea y edita proyectos/diagramas)</option>
                  <option value="VIEWER">Lector (solo lectura en proyectos compartidos)</option>
                  <option value="ADMIN">Administrador (control total)</option>
                </select>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowCreate(false)}>
                  Cancelar
                </button>
                <button type="submit" className="btn btn-primary" disabled={submitting}>
                  {submitting ? 'Creando...' : 'Crear usuario'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
