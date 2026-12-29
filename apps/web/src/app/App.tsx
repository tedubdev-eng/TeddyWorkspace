import { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppLayout } from './AppLayout';
import { AuthPage } from '../modules/auth/AuthPage';
import { useAuthStore } from '../modules/auth/authStore';
import { DashboardPage } from '../modules/dashboard/DashboardPage';
import { LibraryPage } from '../modules/library/LibraryPage';
import { SettingsPage } from '../modules/settings/SettingsPage';
import { useSettingsStore } from '../modules/settings/settingsStore';
import { TemplatesPage } from '../modules/templates/TemplatesPage';
import { TrashPage } from '../modules/trash/TrashPage';
import { AdminPage } from '../modules/users/AdminPage';
import { WorkspacesPage } from '../modules/workspaces/WorkspacesPage';

const EditorPage = lazy(() =>
  import('../modules/editor/EditorPage').then((m) => ({ default: m.EditorPage }))
);

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, initialized } = useAuthStore();
  if (!initialized) {
    return (
      <div style={{ display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center' }}>
        Iniciando Teddy Workspace...
      </div>
    );
  }
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export function App() {
  const bootstrap = useAuthStore((s) => s.bootstrap);
  const user = useAuthStore((s) => s.user);
  const loadFromServer = useSettingsStore((s) => s.loadFromServer);

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (user) {
      void loadFromServer();
    }
  }, [user, loadFromServer]);

  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={user ? <Navigate to="/" replace /> : <AuthPage />} />
        <Route
          path="/editor/:diagramId"
          element={
            <ProtectedRoute>
              <Suspense
                fallback={
                  <div style={{ display: 'flex', height: '100vh', alignItems: 'center', justifyContent: 'center' }}>
                    Cargando motor gráfico...
                  </div>
                }
              >
                <EditorPage />
              </Suspense>
            </ProtectedRoute>
          }
        />
        <Route
          path="/"
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route index element={<DashboardPage />} />
          <Route path="workspaces" element={<WorkspacesPage />} />
          <Route path="templates" element={<TemplatesPage />} />
          <Route path="library" element={<LibraryPage />} />
          <Route path="trash" element={<TrashPage />} />
          <Route path="admin" element={<AdminPage />} />
          <Route path="settings" element={<SettingsPage />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  );
}
