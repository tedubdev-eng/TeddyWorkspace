import { useState } from 'react';
import { useSettingsStore } from './settingsStore';

export function SettingsPage() {
  const settings = useSettingsStore();
  const [savedNotice, setSavedNotice] = useState(false);

  const patch = async (next: Parameters<typeof settings.updateSettings>[0]) => {
    setSavedNotice(false);
    await settings.updateSettings(next);
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 1800);
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Configuración</h1>
          <p className="page-subtitle">Preferencias visuales del editor y guardado automático.</p>
        </div>
        {savedNotice && <span className="badge badge-success">Preferencias guardadas</span>}
      </div>

      <div className="card" style={{ maxWidth: 620, display: 'flex', flexDirection: 'column', gap: 18 }}>
        <div className="field">
          <label className="field-label">Tema de la interfaz</label>
          <select
            className="select"
            value={settings.themeMode}
            onChange={(e) => void patch({ themeMode: e.target.value as 'dark' | 'light' })}
          >
            <option value="dark">Modo oscuro corporativo</option>
            <option value="light">Modo claro corporativo</option>
          </select>
        </div>

        <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span>Mostrar cuadrícula por defecto en el editor</span>
          <input
            type="checkbox"
            checked={settings.gridEnabled}
            onChange={(e) => void patch({ gridEnabled: e.target.checked })}
          />
        </label>

        <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span>Mostrar reglas y coordenadas</span>
          <input
            type="checkbox"
            checked={settings.showRulers}
            onChange={(e) => void patch({ showRulers: e.target.checked })}
          />
        </label>

        <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span>Habilitar guardado automático</span>
          <input
            type="checkbox"
            checked={settings.autosaveEnabled}
            onChange={(e) => void patch({ autosaveEnabled: e.target.checked })}
          />
        </label>

        <div className="field">
          <label className="field-label">Intervalo de guardado automático (ms)</label>
          <input
            type="number"
            className="input"
            min={1000}
            max={60000}
            step={500}
            value={settings.autosaveIntervalMs}
            onChange={(e) => void patch({ autosaveIntervalMs: Number(e.target.value) })}
          />
        </div>
      </div>
    </div>
  );
}
