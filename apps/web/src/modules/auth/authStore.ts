import { create } from 'zustand';
import type { UserSummary } from '@teddy/shared';
import {
  apiRequest,
  setAccessToken,
  setUnauthorizedHandler,
} from '../../core/apiClient';

interface AuthState {
  user: UserSummary | null;
  initialized: boolean;
  loading: boolean;
  error: string | null;
  bootstrap: () => Promise<void>;
  login: (email: string, password: string) => Promise<void>;
  register: (fullName: string, email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
  clearError: () => void;
}

export const useAuthStore = create<AuthState>((set) => {
  setUnauthorizedHandler(() => {
    set({ user: null });
  });

  return {
    user: null,
    initialized: false,
    loading: false,
    error: null,

    async bootstrap() {
      try {
        const res = await fetch('/api/v1/auth/refresh', {
          method: 'POST',
          credentials: 'include',
        });
        if (res.ok) {
          const json = (await res.json()) as {
            ok: boolean;
            data?: { accessToken: string; user: UserSummary };
          };
          if (json.ok && json.data) {
            setAccessToken(json.data.accessToken);
            set({ user: json.data.user, initialized: true });
            return;
          }
        }
      } catch {
        // API apagada o sin sesión
      }
      setAccessToken(null);
      set({ user: null, initialized: true });
    },

    async login(email, password) {
      set({ loading: true, error: null });
      try {
        const data = await apiRequest<{ accessToken: string; user: UserSummary }>(
          '/auth/login',
          { method: 'POST', body: JSON.stringify({ email, password }) },
          false
        );
        setAccessToken(data.accessToken);
        set({ user: data.user, loading: false });
      } catch (err) {
        set({ loading: false, error: (err as Error).message });
        throw err;
      }
    },

    async register(fullName, email, password) {
      set({ loading: true, error: null });
      try {
        const data = await apiRequest<{ accessToken: string; user: UserSummary }>(
          '/auth/register',
          { method: 'POST', body: JSON.stringify({ fullName, email, password }) },
          false
        );
        setAccessToken(data.accessToken);
        set({ user: data.user, loading: false });
      } catch (err) {
        set({ loading: false, error: (err as Error).message });
        throw err;
      }
    },

    async logout() {
      try {
        await apiRequest('/auth/logout', { method: 'POST' }, false);
      } catch {
        // noop
      }
      setAccessToken(null);
      set({ user: null });
    },

    clearError() {
      set({ error: null });
    },
  };
});
