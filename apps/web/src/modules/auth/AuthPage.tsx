import { type FormEvent, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, CheckCircle2, Layers, Lock, Shield } from 'lucide-react';
import { apiHealth } from '../../core/apiClient';
import { useAuthStore } from './authStore';

export function AuthPage() {
  const navigate = useNavigate();
  const { login, register, loading, error, clearError } = useAuthStore();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [fullName, setFullName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [health, setHealth] = useState<{
    database: 'connected' | 'unconfigured' | 'error';
    authConfigured: boolean;
  } | null>(null);

  useEffect(() => {
    apiHealth()
      .then((h) => setHealth(h))
      .catch(() => setHealth({ database: 'error', authConfigured: false }));
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    try {
      if (mode === 'login') {
        await login(email, password);
      } else {
        await register(fullName, email, password);
      }
      navigate('/');
    } catch {
      // Error ya reflejado en el store
    }
  };

  return (
    <div className="auth-page">
      <section className="auth-hero">
        <div>
          <div className="brand-header" style={{ padding: 0, marginBottom: 42 }}>
            <div className="brand-mark">TW</div>
            <div>
              <div className="brand-title" style={{ color: '#fff', fontSize: 18 }}>
                Teddy Workspace
              </div>
              <div className="brand-subtitle" style={{ color: '#cbd5e1' }}>
                Plataforma integral de trabajo visual
              </div>
            </div>
          </div>

          <h1 style={{ fontSize: 34, lineHeight: 1.18, margin: '0 0 18px', letterSpacing: '-0.02em' }}>
            Diagramación, documentación y control empresarial en un solo entorno.
          </h1>
          <p style={{ color: '#cbd5e1', fontSize: 15, lineHeight: 1.65, maxWidth: 500 }}>
            Lienzo infinito basado en Excalidraw (MIT) con persistencia permanente en Supabase
            (PostgreSQL), versionado con control de concurrencia, gestión documental y
            almacenamiento privado.
          </p>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 16 }}>
          <div style={{ background: 'rgba(255,255,255,0.06)', borderRadius: 10, padding: 14 }}>
            <Layers size={18} />
            <div style={{ fontSize: 12.5, fontWeight: 600, marginTop: 8 }}>Motor gráfico</div>
            <div style={{ fontSize: 11.5, color: '#cbd5e1', marginTop: 2 }}>
              Excalidraw 0.18 con identidad propia
            </div>
          </div>
          <div style={{ background: 'rgba(255,255,255,0.06)', borderRadius: 10, padding: 14 }}>
            <CheckCircle2 size={18} />
            <div style={{ fontSize: 12.5, fontWeight: 600, marginTop: 8 }}>Persistencia real</div>
            <div style={{ fontSize: 11.5, color: '#cbd5e1', marginTop: 2 }}>
              Guardado automático y versiones
            </div>
          </div>
          <div style={{ background: 'rgba(255,255,255,0.06)', borderRadius: 10, padding: 14 }}>
            <Shield size={18} />
            <div style={{ fontSize: 12.5, fontWeight: 600, marginTop: 8 }}>Seguridad RBAC</div>
            <div style={{ fontSize: 11.5, color: '#cbd5e1', marginTop: 2 }}>
              Roles, permisos y auditoría
            </div>
          </div>
        </div>
      </section>

      <section className="auth-panel">
        <div className="auth-card card">
          <div style={{ marginBottom: 20 }}>
            <h2 style={{ margin: '0 0 6px', fontSize: 22 }}>
              {mode === 'login' ? 'Iniciar sesión' : 'Crear cuenta'}
            </h2>
            <p style={{ margin: 0, color: 'var(--text-secondary)', fontSize: 13.5 }}>
              {mode === 'login'
                ? 'Accede a tus espacios de trabajo y diagramas.'
                : 'El primer usuario registrado recibe el rol de Administrador.'}
            </p>
          </div>

          {health && (health.database !== 'connected' || !health.authConfigured) && (
            <div className="alert alert-warning" style={{ marginBottom: 16 }}>
              <AlertTriangle size={17} style={{ flexShrink: 0, marginTop: 1 }} />
              <div>
                <strong>Configuración pendiente del backend:</strong>{' '}
                {health.database === 'unconfigured'
                  ? 'DATABASE_URL (Supabase) no está configurada en apps/api/.env.'
                  : health.database === 'error'
                  ? 'No se pudo conectar con Supabase o la API.'
                  : 'Faltan secretos JWT en apps/api/.env.'}
              </div>
            </div>
          )}

          {error && (
            <div className="alert alert-danger" style={{ marginBottom: 16 }}>
              <Lock size={16} style={{ flexShrink: 0, marginTop: 1 }} />
              <div>{error}</div>
            </div>
          )}

          <form onSubmit={handleSubmit} style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
            {mode === 'register' && (
              <div className="field">
                <label className="field-label" htmlFor="fullName">
                  Nombre completo
                </label>
                <input
                  id="fullName"
                  className="input"
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  required
                  minLength={2}
                />
              </div>
            )}

            <div className="field">
              <label className="field-label" htmlFor="email">
                Correo electrónico
              </label>
              <input
                id="email"
                type="email"
                className="input"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
              />
            </div>

            <div className="field">
              <label className="field-label" htmlFor="password">
                Contraseña
              </label>
              <input
                id="password"
                type="password"
                className="input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                minLength={mode === 'register' ? 8 : 1}
              />
            </div>

            <button type="submit" className="btn btn-primary" disabled={loading} style={{ marginTop: 4 }}>
              {loading
                ? 'Procesando...'
                : mode === 'login'
                ? 'Ingresar a Teddy Workspace'
                : 'Registrar cuenta'}
            </button>
          </form>

          <div style={{ marginTop: 18, textAlign: 'center', fontSize: 13, color: 'var(--text-secondary)' }}>
            {mode === 'login' ? '¿Aún no tienes cuenta?' : '¿Ya tienes una cuenta?'}{' '}
            <button
              type="button"
              className="btn-ghost"
              style={{
                border: 'none',
                padding: 0,
                color: 'var(--accent)',
                fontWeight: 600,
                cursor: 'pointer',
              }}
              onClick={() => {
                clearError();
                setMode(mode === 'login' ? 'register' : 'login');
              }}
            >
              {mode === 'login' ? 'Crear cuenta' : 'Iniciar sesión'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
