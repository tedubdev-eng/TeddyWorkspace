import { create } from 'zustand';
import type { UserSettingsDTO } from '@teddy/shared';
import { apiRequest } from '../../core/apiClient';

interface SettingsState extends UserSettingsDTO {
  loaded: boolean;
  loadFromServer: () => Promise<void>;
  updateSettings: (patch: Partial<UserSettingsDTO>) => Promise<void>;
  applyTheme: (theme: 'dark' | 'light') => void;
}

function setDomTheme(theme: 'dark' | 'light'): void {
  document.documentElement.setAttribute('data-theme', theme);
}

export const useSettingsStore = create<SettingsState>((set, get) => ({
  themeMode: 'dark',
  gridEnabled: true,
  snapToGrid: false,
  showRulers: true,
  autosaveEnabled: true,
  autosaveIntervalMs: 2000,
  loaded: false,

  applyTheme(theme) {
    setDomTheme(theme);
    set({ themeMode: theme });
  },

  async loadFromServer() {
    try {
      const data = await apiRequest<UserSettingsDTO>('/settings/me');
      setDomTheme(data.themeMode);
      set({ ...data, loaded: true });
    } catch {
      setDomTheme(get().themeMode);
    }
  },

  async updateSettings(patch) {
    const previous = get();
    if (patch.themeMode) setDomTheme(patch.themeMode);
    set(patch);
    try {
      const saved = await apiRequest<UserSettingsDTO>('/settings/me', {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      setDomTheme(saved.themeMode);
      set(saved);
    } catch (err) {
      setDomTheme(previous.themeMode);
      set({
        themeMode: previous.themeMode,
        gridEnabled: previous.gridEnabled,
        snapToGrid: previous.snapToGrid,
        showRulers: previous.showRulers,
        autosaveEnabled: previous.autosaveEnabled,
        autosaveIntervalMs: previous.autosaveIntervalMs,
      });
      throw err;
    }
  },
}));
