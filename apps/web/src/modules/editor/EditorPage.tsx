import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import {
  Excalidraw,
  Footer,
  MainMenu,
  WelcomeScreen,
  exportToBlob,
  exportToSvg,
  restoreLibraryItems,
} from '@excalidraw/excalidraw';
import '@excalidraw/excalidraw/index.css';
import type { ExcalidrawImperativeAPI, AppState, BinaryFiles } from '@excalidraw/excalidraw/types';
import { jsPDF } from 'jspdf';
import 'svg2pdf.js';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CheckCircle2,
  Download,
  History,
  Loader2,
  RotateCcw,
  Ruler,
  Save,
  Upload,
} from 'lucide-react';
import type {
  DiagramDetailDTO,
  DiagramElementDocDTO,
  DiagramVersionDTO,
} from '@teddy/shared';
import { ApiError, apiRequest } from '../../core/apiClient';
import {
  clearRecoveryDraft,
  getRecoveryDraft,
  saveRecoveryDraft,
  type RecoveryDraft,
} from '../../core/recoveryCache';
import { useSettingsStore } from '../settings/settingsStore';

type SaveStatus = 'saved' | 'dirty' | 'saving' | 'error' | 'conflict';

async function sha256Hex(text: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function EditorPage() {
  const { diagramId } = useParams<{ diagramId: string }>();
  const navigate = useNavigate();
  const { themeMode, gridEnabled, showRulers, autosaveEnabled, autosaveIntervalMs, updateSettings } =
    useSettingsStore();

  const [excalidrawAPI, setExcalidrawAPI] = useState<ExcalidrawImperativeAPI | null>(null);
  const [diagram, setDiagram] = useState<DiagramDetailDTO | null>(null);
  const [title, setTitle] = useState('');
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [saveStatus, setSaveStatus] = useState<SaveStatus>('saved');
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [versionNo, setVersionNo] = useState<number>(1);
  const [recoveryOffer, setRecoveryOffer] = useState<RecoveryDraft | null>(null);

  const [sidePanel, setSidePanel] = useState<null | 'versions' | 'docs'>(null);
  const [versions, setVersions] = useState<DiagramVersionDTO[]>([]);
  const [elementDocs, setElementDocs] = useState<DiagramElementDocDTO[]>([]);
  const [selectedElementId, setSelectedElementId] = useState<string>('');
  const [docTitle, setDocTitle] = useState('');
  const [docMarkdown, setDocMarkdown] = useState('');

  const [viewport, setViewport] = useState({ scrollX: 0, scrollY: 0, zoom: 1 });
  const [exportMenuOpen, setExportMenuOpen] = useState(false);

  const sessionIdRef = useRef<string>(crypto.randomUUID());
  const versionNoRef = useRef<number>(1);
  const lastHashRef = useRef<string>('');
  const dirtyRef = useRef<boolean>(false);
  const debounceTimerRef = useRef<number | null>(null);
  const maxFlushTimerRef = useRef<number | null>(null);
  const savingRef = useRef<boolean>(false);
  const readyRef = useRef<boolean>(false);

  const latestSceneRef = useRef<{
    elements: readonly unknown[];
    appState: Partial<AppState>;
    files: BinaryFiles;
  } | null>(null);

  const isReadOnly = diagram?.accessLevel === 'VIEW';

  // Cargar diagrama desde la API real
  const loadDiagram = useCallback(async () => {
    if (!diagramId) return;
    setLoading(true);
    setLoadError(null);
    try {
      const data = await apiRequest<DiagramDetailDTO>(`/diagrams/${diagramId}`);
      setDiagram(data);
      setTitle(data.title);
      setVersionNo(data.currentVersionNo);
      versionNoRef.current = data.currentVersionNo;
      lastHashRef.current = data.contentHash ?? '';

      const draft = await getRecoveryDraft(diagramId);
      if (draft && draft.baseVersionNo >= data.currentVersionNo) {
        setRecoveryOffer(draft);
      }

      const docs = await apiRequest<DiagramElementDocDTO[]>(`/diagrams/${diagramId}/element-docs`);
      setElementDocs(docs);
      readyRef.current = true;
    } catch (err) {
      setLoadError((err as Error).message);
    } finally {
      setLoading(false);
    }
  }, [diagramId]);

  useEffect(() => {
    void loadDiagram();
  }, [loadDiagram]);

  const loadVersions = useCallback(async () => {
    if (!diagramId) return;
    const list = await apiRequest<DiagramVersionDTO[]>(`/diagrams/${diagramId}/versions`);
    setVersions(list);
  }, [diagramId]);

  const persistScene = useCallback(
    async (opts: { createSnapshot?: boolean; snapshotNote?: string } = {}) => {
      if (!diagramId || isReadOnly || savingRef.current || !latestSceneRef.current) return;
      savingRef.current = true;
      setSaveStatus('saving');
      setSaveMessage(null);

      try {
        const snapshot = latestSceneRef.current;
        const sceneJson = {
          type: 'excalidraw',
          version: 2,
          source: 'teddy-workspace',
          elements: snapshot.elements,
          appState: {
            viewBackgroundColor: snapshot.appState.viewBackgroundColor ?? '#ffffff',
            gridSize: snapshot.appState.gridSize ?? null,
          },
        };
        const serialized = JSON.stringify(sceneJson);
        const contentHash = await sha256Hex(serialized);

        if (contentHash === lastHashRef.current && !opts.createSnapshot) {
          dirtyRef.current = false;
          setSaveStatus('saved');
          savingRef.current = false;
          return;
        }

        const res = await apiRequest<{
          code: string;
          versionNo: number;
          contentHash: string;
        }>(`/diagrams/${diagramId}/scene`, {
          method: 'PUT',
          body: JSON.stringify({
            title: title.trim() || undefined,
            sceneJson,
            appStateJson: sceneJson.appState,
            expectedVersionNo: versionNoRef.current,
            clientSessionId: sessionIdRef.current,
            contentHash,
            createSnapshot: opts.createSnapshot ?? false,
            snapshotNote: opts.snapshotNote,
          }),
        });

        versionNoRef.current = res.versionNo;
        setVersionNo(res.versionNo);
        lastHashRef.current = res.contentHash ?? contentHash;
        dirtyRef.current = false;
        setSaveStatus('saved');
        await clearRecoveryDraft(diagramId);

        if (opts.createSnapshot && sidePanel === 'versions') {
          await loadVersions();
        }
      } catch (err) {
        if (err instanceof ApiError && err.code === 'CONFLICT_VERSION') {
          setSaveStatus('conflict');
          setSaveMessage(
            'El diagrama fue actualizado en otra pestaña o sesión. Recarga para evitar sobrescribir cambios.'
          );
        } else {
          setSaveStatus('error');
          setSaveMessage((err as Error).message);
        }
      } finally {
        savingRef.current = false;
      }
    },
    [diagramId, isReadOnly, loadVersions, sidePanel, title]
  );

  // Atajo Ctrl+S para snapshot manual
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 's') {
        e.preventDefault();
        void persistScene({ createSnapshot: true, snapshotNote: 'Guardado manual (Ctrl+S)' });
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [persistScene]);

  // Advertencia al cerrar con cambios pendientes
  useEffect(() => {
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      if (dirtyRef.current) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', onBeforeUnload);
    return () => window.removeEventListener('beforeunload', onBeforeUnload);
  }, []);

  // Limpiar timers al desmontar
  useEffect(() => {
    return () => {
      if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
      if (maxFlushTimerRef.current) window.clearTimeout(maxFlushTimerRef.current);
    };
  }, []);

  const handleCanvasChange = useCallback(
    (elements: readonly unknown[], appState: AppState, files: BinaryFiles) => {
      const nextZoom = appState.zoom?.value ?? 1;
      if (
        Math.abs(appState.scrollX - viewport.scrollX) > 2 ||
        Math.abs(appState.scrollY - viewport.scrollY) > 2 ||
        Math.abs(nextZoom - viewport.zoom) > 0.01
      ) {
        setViewport({ scrollX: appState.scrollX, scrollY: appState.scrollY, zoom: nextZoom });
      }

      // Actualizar elemento seleccionado para documentación técnica
      const selectedIds = Object.keys(appState.selectedElementIds ?? {}).filter(
        (k) => appState.selectedElementIds?.[k]
      );
      if (selectedIds.length === 1 && selectedIds[0] !== selectedElementId) {
        const elId = selectedIds[0];
        setSelectedElementId(elId);
        const existing = elementDocs.find((d) => d.elementId === elId);
        setDocTitle(existing?.title ?? `Elemento ${elId.slice(0, 6)}`);
        setDocMarkdown(existing?.docMarkdown ?? '');
      }

      if (!readyRef.current || isReadOnly) return;

      latestSceneRef.current = { elements, appState, files };
      dirtyRef.current = true;
      setSaveStatus((prev) => (prev === 'saving' || prev === 'conflict' ? prev : 'dirty'));

      // Guardar borrador temporal en IndexedDB (crash recovery)
      if (diagramId) {
        void saveRecoveryDraft({
          diagramId,
          baseVersionNo: versionNoRef.current,
          title,
          sceneJson: { type: 'excalidraw', version: 2, elements, appState: { viewBackgroundColor: appState.viewBackgroundColor } },
          appStateJson: { viewBackgroundColor: appState.viewBackgroundColor },
          savedAt: Date.now(),
        });
      }

      if (!autosaveEnabled) return;

      if (debounceTimerRef.current) window.clearTimeout(debounceTimerRef.current);
      debounceTimerRef.current = window.setTimeout(() => {
        if (maxFlushTimerRef.current) {
          window.clearTimeout(maxFlushTimerRef.current);
          maxFlushTimerRef.current = null;
        }
        void persistScene();
      }, autosaveIntervalMs);

      if (!maxFlushTimerRef.current) {
        maxFlushTimerRef.current = window.setTimeout(() => {
          maxFlushTimerRef.current = null;
          void persistScene();
        }, 15_000);
      }
    },
    [
      autosaveEnabled,
      autosaveIntervalMs,
      diagramId,
      elementDocs,
      isReadOnly,
      persistScene,
      selectedElementId,
      title,
      viewport.scrollX,
      viewport.scrollY,
      viewport.zoom,
    ]
  );

  // Exportaciones
  const handleExportImage = async (format: 'png' | 'jpeg') => {
    if (!excalidrawAPI) return;
    setExportMenuOpen(false);
    const blob = await exportToBlob({
      elements: excalidrawAPI.getSceneElements(),
      appState: { ...excalidrawAPI.getAppState(), exportBackground: true },
      files: excalidrawAPI.getFiles(),
      mimeType: format === 'png' ? 'image/png' : 'image/jpeg',
      quality: 0.95,
      exportPadding: 20,
    });
    downloadBlob(blob, `${title || 'diagrama'}.${format === 'png' ? 'png' : 'jpg'}`);
  };

  const handleExportSvg = async () => {
    if (!excalidrawAPI) return;
    setExportMenuOpen(false);
    const svg = await exportToSvg({
      elements: excalidrawAPI.getSceneElements(),
      appState: { ...excalidrawAPI.getAppState(), exportBackground: true },
      files: excalidrawAPI.getFiles(),
      exportPadding: 20,
    });
    const blob = new Blob([svg.outerHTML], { type: 'image/svg+xml;charset=utf-8' });
    downloadBlob(blob, `${title || 'diagrama'}.svg`);
  };

  const handleExportPdf = async () => {
    if (!excalidrawAPI) return;
    setExportMenuOpen(false);
    const elements = excalidrawAPI.getSceneElements();
    const appState = { ...excalidrawAPI.getAppState(), exportBackground: true };
    const files = excalidrawAPI.getFiles();
    try {
      const svg = await exportToSvg({ elements, appState, files, exportPadding: 20 });
      const w = Math.max(Number(svg.getAttribute('width')) || 800, 100);
      const h = Math.max(Number(svg.getAttribute('height')) || 600, 100);
      const pdf = new jsPDF({ orientation: w >= h ? 'landscape' : 'portrait', unit: 'pt', format: [w, h] });
      await pdf.svg(svg, { x: 0, y: 0, width: w, height: h });
      pdf.save(`${title || 'diagrama'}.pdf`);
    } catch {
      // Fallback rasterizado PNG en PDF si el SVG contiene filtros complejos
      const blob = await exportToBlob({ elements, appState, files, mimeType: 'image/png', exportPadding: 20 });
      const dataUrl = await new Promise<string>((resolve) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result));
        reader.readAsDataURL(blob);
      });
      const pdf = new jsPDF({ orientation: 'landscape' });
      pdf.addImage(dataUrl, 'PNG', 10, 10, 277, 190, undefined, 'FAST');
      pdf.save(`${title || 'diagrama'}.pdf`);
    }
  };

  const handleExportJson = () => {
    if (!excalidrawAPI) return;
    setExportMenuOpen(false);
    const payload = {
      type: 'excalidraw',
      version: 2,
      source: 'teddy-workspace',
      elements: excalidrawAPI.getSceneElements(),
      appState: { viewBackgroundColor: excalidrawAPI.getAppState().viewBackgroundColor },
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    downloadBlob(blob, `${title || 'diagrama'}.excalidraw`);
  };

  const handleImportFile = async (file: File) => {
    if (!excalidrawAPI) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      if (file.name.endsWith('.excalidrawlib') || Array.isArray(parsed)) {
        const rawItems = Array.isArray(parsed)
          ? parsed
          : ((parsed.libraryItems as unknown[]) ?? []);
        const items = restoreLibraryItems(
          rawItems as Parameters<typeof restoreLibraryItems>[0],
          'unpublished'
        );
        await excalidrawAPI.updateLibrary({ libraryItems: items, merge: true });
      } else {
        excalidrawAPI.updateScene({
          elements: (parsed.elements as never[]) ?? [],
        });
      }
    } catch {
      setSaveMessage('El archivo importado no tiene un formato válido de Excalidraw.');
      setSaveStatus('error');
    }
  };

  const handleSaveElementDoc = async () => {
    if (!diagramId || !selectedElementId) return;
    const saved = await apiRequest<DiagramElementDocDTO>(`/diagrams/${diagramId}/element-docs`, {
      method: 'PUT',
      body: JSON.stringify({ elementId: selectedElementId, title: docTitle, docMarkdown }),
    });
    setElementDocs((prev) => {
      const filtered = prev.filter((d) => d.elementId !== saved.elementId);
      return [saved, ...filtered];
    });
  };

  if (loading) {
    return (
      <div className="editor-shell" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <Loader2 size={18} /> Cargando diagrama desde Supabase...
        </div>
      </div>
    );
  }

  if (loadError || !diagram) {
    return (
      <div className="editor-shell" style={{ alignItems: 'center', justifyContent: 'center', padding: 24 }}>
        <div className="card" style={{ maxWidth: 460 }}>
          <h3 style={{ marginTop: 0 }}>No se pudo abrir el diagrama</h3>
          <p style={{ color: 'var(--text-secondary)' }}>{loadError ?? 'Diagrama no encontrado.'}</p>
          <button type="button" className="btn btn-primary" onClick={() => navigate('/workspaces')}>
            Volver a espacios
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="editor-shell">
      <header className="editor-topbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => navigate(-1)} title="Volver">
            <ArrowLeft size={16} />
          </button>
          <div className="brand-mark" style={{ width: 26, height: 26, fontSize: 11 }}>TW</div>
          <input
            className="input"
            style={{ width: 240, padding: '4px 8px', fontSize: 13.5, fontWeight: 600 }}
            value={title}
            disabled={isReadOnly}
            onChange={(e) => {
              setTitle(e.target.value);
              dirtyRef.current = true;
              setSaveStatus('dirty');
            }}
          />
          <span className="badge badge-accent">v{versionNo}</span>
          {saveStatus === 'saved' && (
            <span className="badge badge-success">
              <CheckCircle2 size={12} /> Guardado
            </span>
          )}
          {saveStatus === 'dirty' && <span className="badge badge-warning">Cambios pendientes</span>}
          {saveStatus === 'saving' && (
            <span className="badge">
              <Loader2 size={12} /> Guardando...
            </span>
          )}
          {saveStatus === 'error' && <span className="badge badge-danger">Error al guardar</span>}
          {saveStatus === 'conflict' && (
            <span className="badge badge-danger">
              <AlertTriangle size={12} /> Conflicto de versión
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6, position: 'relative' }}>
          <button
            type="button"
            className={`btn btn-sm ${showRulers ? 'btn-primary' : 'btn-secondary'}`}
            title="Mostrar/ocultar reglas"
            onClick={() => void updateSettings({ showRulers: !showRulers })}
          >
            <Ruler size={14} />
          </button>
          <button
            type="button"
            className={`btn btn-sm ${sidePanel === 'docs' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setSidePanel(sidePanel === 'docs' ? null : 'docs')}
          >
            <BookOpen size={14} /> Notas
          </button>
          <button
            type="button"
            className={`btn btn-sm ${sidePanel === 'versions' ? 'btn-primary' : 'btn-secondary'}`}
            onClick={async () => {
              const next = sidePanel === 'versions' ? null : 'versions';
              setSidePanel(next);
              if (next === 'versions') await loadVersions();
            }}
          >
            <History size={14} /> Versiones
          </button>

          <label className="btn btn-secondary btn-sm" style={{ cursor: 'pointer' }} title="Importar .excalidraw o .excalidrawlib">
            <Upload size={14} /> Importar
            <input
              type="file"
              accept=".excalidraw,.excalidrawlib,.json"
              hidden
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file) void handleImportFile(file);
                e.target.value = '';
              }}
            />
          </label>

          <div style={{ position: 'relative' }}>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => setExportMenuOpen((v) => !v)}
            >
              <Download size={14} /> Exportar
            </button>
            {exportMenuOpen && (
              <div
                className="card"
                style={{
                  position: 'absolute',
                  right: 0,
                  top: 34,
                  width: 190,
                  padding: 6,
                  zIndex: 60,
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 2,
                }}
              >
                <button type="button" className="nav-item" onClick={() => void handleExportImage('png')}>Imagen PNG</button>
                <button type="button" className="nav-item" onClick={() => void handleExportImage('jpeg')}>Imagen JPG</button>
                <button type="button" className="nav-item" onClick={() => void handleExportSvg()}>Vector SVG</button>
                <button type="button" className="nav-item" onClick={() => void handleExportPdf()}>Documento PDF</button>
                <button type="button" className="nav-item" onClick={handleExportJson}>JSON (.excalidraw)</button>
              </div>
            )}
          </div>

          {!isReadOnly && (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              onClick={() =>
                void persistScene({ createSnapshot: true, snapshotNote: 'Guardado manual' })
              }
            >
              <Save size={14} /> Guardar versión
            </button>
          )}
        </div>
      </header>

      {(saveMessage || recoveryOffer) && (
        <div
          className="alert alert-warning"
          style={{ borderRadius: 0, borderLeft: 'none', borderRight: 'none', padding: '8px 14px' }}
        >
          <AlertTriangle size={15} />
          <span style={{ fontSize: 12.5 }}>
            {recoveryOffer
              ? 'Se encontró un borrador local más reciente tras un cierre inesperado.'
              : saveMessage}
          </span>
          {recoveryOffer && (
            <div style={{ marginLeft: 'auto', display: 'flex', gap: 6 }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => {
                  excalidrawAPI?.updateScene({
                    elements: ((recoveryOffer.sceneJson.elements as never[]) ?? []),
                  });
                  setRecoveryOffer(null);
                  dirtyRef.current = true;
                  setSaveStatus('dirty');
                }}
              >
                Restaurar borrador
              </button>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={async () => {
                  if (diagramId) await clearRecoveryDraft(diagramId);
                  setRecoveryOffer(null);
                }}
              >
                Descartar
              </button>
            </div>
          )}
          {saveStatus === 'conflict' && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              style={{ marginLeft: 'auto' }}
              onClick={() => void loadDiagram()}
            >
              <RotateCcw size={13} /> Recargar versión actual
            </button>
          )}
        </div>
      )}

      <div style={{ display: 'flex', flex: 1, minHeight: 0 }}>
        <div className="editor-canvas-wrap">
          {showRulers && (
            <>
              <div className="ruler-corner" />
              <div className="ruler-top">
                <svg width="100%" height="18">
                  {Array.from({ length: 40 }).map((_, i) => {
                    const world = Math.round(((i * 100 - viewport.scrollX) / viewport.zoom));
                    return (
                      <g key={i} transform={`translate(${i * 100}, 0)`}>
                        <line x1={0} y1={10} x2={0} y2={18} stroke="var(--text-muted)" strokeWidth={1} />
                        <text x={3} y={11} fontSize={9} fill="var(--text-muted)">
                          {world}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
              <div className="ruler-left">
                <svg width="20" height="100%">
                  {Array.from({ length: 30 }).map((_, i) => {
                    const world = Math.round(((i * 100 - viewport.scrollY) / viewport.zoom));
                    return (
                      <g key={i} transform={`translate(0, ${i * 100})`}>
                        <line x1={12} y1={0} x2={20} y2={0} stroke="var(--text-muted)" strokeWidth={1} />
                        <text
                          x={2}
                          y={11}
                          fontSize={8}
                          fill="var(--text-muted)"
                          transform={`rotate(-90 9 11)`}
                        >
                          {world}
                        </text>
                      </g>
                    );
                  })}
                </svg>
              </div>
            </>
          )}

          <div
            style={{
              position: 'absolute',
              inset: showRulers ? '18px 0 0 20px' : 0,
            }}
          >
            <Excalidraw
              excalidrawAPI={(api) => setExcalidrawAPI(api)}
              langCode="es-ES"
              theme={themeMode}
              viewModeEnabled={isReadOnly}
              gridModeEnabled={gridEnabled}
              initialData={{
                elements: ((diagram.sceneJson?.elements as never[]) ?? []),
                appState: {
                  viewBackgroundColor:
                    (diagram.appStateJson?.viewBackgroundColor as string | undefined) ??
                    (themeMode === 'dark' ? '#0f172a' : '#ffffff'),
                },
              }}
              onChange={handleCanvasChange}
              UIOptions={{
                canvasActions: {
                  saveToActiveFile: false,
                  loadScene: true,
                  export: { saveFileToDisk: true },
                  toggleTheme: false,
                },
              }}
            >
              <MainMenu>
                <MainMenu.DefaultItems.LoadScene />
                <MainMenu.DefaultItems.SaveAsImage />
                <MainMenu.DefaultItems.ClearCanvas />
                <MainMenu.Separator />
                <MainMenu.Item onSelect={() => void persistScene({ createSnapshot: true, snapshotNote: 'Desde menú' })}>
                  Guardar versión en Supabase
                </MainMenu.Item>
                <MainMenu.Item onSelect={() => navigate('/')}>
                  Volver al Panel principal
                </MainMenu.Item>
                <MainMenu.Separator />
                <MainMenu.DefaultItems.ChangeCanvasBackground />
              </MainMenu>

              <WelcomeScreen>
                <WelcomeScreen.Center>
                  <WelcomeScreen.Center.Heading>
                    Teddy Workspace · Lienzo listo para diseñar
                  </WelcomeScreen.Center.Heading>
                  <WelcomeScreen.Center.Menu>
                    <WelcomeScreen.Center.MenuItemLoadScene />
                  </WelcomeScreen.Center.Menu>
                </WelcomeScreen.Center>
              </WelcomeScreen>

              <Footer>
                <span style={{ fontSize: 11.5, color: 'var(--text-muted)', padding: '0 8px' }}>
                  Zoom: {Math.round(viewport.zoom * 100)}% · v{versionNo}
                </span>
              </Footer>
            </Excalidraw>
          </div>
        </div>

        {/* Panel lateral derecho (versiones / documentación por elemento) */}
        {sidePanel && (
          <aside
            style={{
              width: 310,
              borderLeft: '1px solid var(--border-subtle)',
              background: 'var(--bg-surface)',
              padding: 14,
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            {sidePanel === 'versions' && (
              <>
                <div style={{ fontWeight: 700, fontSize: 14 }}>Historial de versiones</div>
                {versions.length === 0 ? (
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                    No hay instantáneas guardadas aún.
                  </div>
                ) : (
                  versions.map((v) => (
                    <div key={v.id} className="card" style={{ padding: 10 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span className="badge badge-accent">v{v.versionNo}</span>
                        {!isReadOnly && (
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={async () => {
                              await apiRequest(`/diagrams/${diagramId}/versions/${v.id}/restore`, {
                                method: 'POST',
                              });
                              await loadDiagram();
                              await loadVersions();
                            }}
                          >
                            Restaurar
                          </button>
                        )}
                      </div>
                      <div style={{ fontSize: 12.5, marginTop: 6 }}>{v.snapshotNote ?? 'Instantánea'}</div>
                      <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 4 }}>
                        {new Date(v.createdAt).toLocaleString('es-ES')}
                      </div>
                    </div>
                  ))
                )}
              </>
            )}

            {sidePanel === 'docs' && (
              <>
                <div style={{ fontWeight: 700, fontSize: 14 }}>Documentación por elemento</div>
                {!selectedElementId ? (
                  <div style={{ fontSize: 12.5, color: 'var(--text-muted)' }}>
                    Selecciona un elemento en el lienzo para asociarle documentación técnica.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                    <div className="badge">ID: {selectedElementId.slice(0, 12)}</div>
                    <div className="field">
                      <label className="field-label">Título</label>
                      <input
                        className="input"
                        value={docTitle}
                        disabled={isReadOnly}
                        onChange={(e) => setDocTitle(e.target.value)}
                      />
                    </div>
                    <div className="field">
                      <label className="field-label">Descripción / Notas</label>
                      <textarea
                        className="textarea"
                        rows={7}
                        value={docMarkdown}
                        disabled={isReadOnly}
                        onChange={(e) => setDocMarkdown(e.target.value)}
                      />
                    </div>
                    {!isReadOnly && (
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => void handleSaveElementDoc()}
                      >
                        Guardar nota
                      </button>
                    )}
                  </div>
                )}

                {elementDocs.length > 0 && (
                  <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 10 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, marginBottom: 6 }}>
                      Elementos documentados ({elementDocs.length})
                    </div>
                    {elementDocs.map((d) => (
                      <button
                        key={d.id}
                        type="button"
                        className="nav-item"
                        onClick={() => {
                          setSelectedElementId(d.elementId);
                          setDocTitle(d.title);
                          setDocMarkdown(d.docMarkdown);
                        }}
                      >
                        <BookOpen size={13} /> {d.title}
                      </button>
                    ))}
                  </div>
                )}
              </>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
