import { useEffect, useState } from 'react';
import { NavLink, Outlet, useNavigate } from 'react-router-dom';
import {
  FolderKanban,
  LayoutDashboard,
  Layers,
  LayoutTemplate,
  LogOut,
  Moon,
  Search,
  Settings,
  ShieldCheck,
  Sun,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../core/apiClient';
import { useAuthStore } from '../modules/auth/authStore';
import { useSettingsStore } from '../modules/settings/settingsStore';

interface SearchResult {
  workspaces: Array<{ id: string; name: string }>;
  projects: Array<{ id: string; workspaceId: string; name: string }>;
  diagrams: Array<{ id: string; projectId: string; projectName: string; title: string }>;
  documents: Array<{ id: string; projectId: string; title: string }>;
}

export function AppLayout() {
  const navigate = useNavigate();
  const { user, logout } = useAuthStore();
  const { themeMode, updateSettings, applyTheme } = useSettingsStore();
  const [query, setQuery] = useState('');
  const [results, setResults] = useState<SearchResult | null>(null);
  const [searchOpen, setSearchOpen] = useState(false);

  const isAdmin = Boolean(user?.roles.includes('ADMIN'));

  useEffect(() => {
    const trimmed = query.trim();
    if (trimmed.length < 2) {
      setResults(null);
      return;
    }
    const timer = window.setTimeout(async () => {
      try {
        const data = await apiRequest<SearchResult>(
          `/dashboard/search?q=${encodeURIComponent(trimmed)}`
        );
        setResults(data);
        setSearchOpen(true);
      } catch {
        setResults(null);
      }
    }, 260);
    return () => window.clearTimeout(timer);
  }, [query]);

  const toggleTheme = async () => {
    const next = themeMode === 'dark' ? 'light' : 'dark';
    applyTheme(next);
    try {
      await updateSettings({ themeMode: next });
    } catch {
      // Ya revertido en store
    }
  };

  return (
    <div className="app-shell">
      <aside className="app-sidebar">
        <div className="brand-header">
          <div className="brand-mark">TW</div>
          <div>
            <div className="brand-title">Teddy Workspace</div>
            <div className="brand-subtitle">Plataforma de diagramación</div>
          </div>
        </div>

        <nav className="nav-section">
          <div className="nav-label">Principal</div>
          <NavLink to="/" end className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <LayoutDashboard size={17} /> Panel principal
          </NavLink>
          <NavLink to="/workspaces" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <FolderKanban size={17} /> Espacios y proyectos
          </NavLink>
          <NavLink to="/templates" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <LayoutTemplate size={17} /> Plantillas
          </NavLink>
          <NavLink to="/library" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <Layers size={17} /> Biblioteca
          </NavLink>
        </nav>

        <nav className="nav-section">
          <div className="nav-label">Gestión</div>
          <NavLink to="/trash" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <Trash2 size={17} /> Papelera
          </NavLink>
          {isAdmin && (
            <NavLink to="/admin" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
              <ShieldCheck size={17} /> Administración
            </NavLink>
          )}
          <NavLink to="/settings" className={({ isActive }) => `nav-item${isActive ? ' active' : ''}`}>
            <Settings size={17} /> Configuración
          </NavLink>
        </nav>

        <div className="sidebar-footer">
          <div style={{ padding: '0 8px' }}>
            <div style={{ fontSize: 13, fontWeight: 600 }}>{user?.fullName}</div>
            <div style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>{user?.email}</div>
          </div>
          <button
            type="button"
            className="nav-item"
            onClick={async () => {
              await logout();
              navigate('/login');
            }}
          >
            <LogOut size={16} /> Cerrar sesión
          </button>
        </div>
      </aside>

      <div className="app-main">
        <header className="topbar">
          <div className="search-box" onBlur={() => window.setTimeout(() => setSearchOpen(false), 180)}>
            <Search size={15} />
            <input
              type="search"
              className="search-input"
              placeholder="Buscar espacios, proyectos, diagramas o documentos..."
              value={query}
              onFocus={() => results && setSearchOpen(true)}
              onChange={(e) => setQuery(e.target.value)}
            />
            {searchOpen && results && (
              <div
                className="card"
                style={{
                  position: 'absolute',
                  top: 42,
                  left: 0,
                  right: 0,
                  zIndex: 50,
                  padding: 10,
                  maxHeight: 340,
                  overflowY: 'auto',
                }}
              >
                {results.diagrams.length === 0 &&
                results.projects.length === 0 &&
                results.workspaces.length === 0 &&
                results.documents.length === 0 ? (
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: 8 }}>
                    Sin coincidencias para "{query}".
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {results.diagrams.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        className="nav-item"
                        onMouseDown={() => {
                          setSearchOpen(false);
                          setQuery('');
                          navigate(`/editor/${d.id}`);
                        }}
                      >
                        <LayoutTemplate size={14} />
                        <span>
                          {d.title}{' '}
                          <span style={{ color: 'var(--text-muted)', fontSize: 11 }}>
                            · {d.projectName}
                          </span>
                        </span>
                      </button>
                    ))}
                    {results.projects.map((p) => (
                      <button
                        key={p.id}
                        type="button"
                        className="nav-item"
                        onMouseDown={() => {
                          setSearchOpen(false);
                          setQuery('');
                          navigate(`/workspaces?workspace=${p.workspaceId}&project=${p.id}`);
                        }}
                      >
                        <FolderKanban size={14} />
                        <span>Proyecto: {p.name}</span>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={toggleTheme}
              title={themeMode === 'dark' ? 'Cambiar a modo claro' : 'Cambiar a modo oscuro'}
            >
              {themeMode === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
              {themeMode === 'dark' ? 'Claro' : 'Oscuro'}
            </button>
          </div>
        </header>

        <main className="page-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
