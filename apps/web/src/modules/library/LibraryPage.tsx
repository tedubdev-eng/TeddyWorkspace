import { useCallback, useEffect, useState } from 'react';
import { Download, Layers, Trash2, Upload } from 'lucide-react';
import type { LibraryCategoryDTO, LibraryItemDTO } from '@teddy/shared';
import { apiRequest } from '../../core/apiClient';

export function LibraryPage() {
  const [categories, setCategories] = useState<LibraryCategoryDTO[]>([]);
  const [items, setItems] = useState<LibraryItemDTO[]>([]);
  const [activeCategory, setActiveCategory] = useState<string>('');
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [cats, its] = await Promise.all([
        apiRequest<LibraryCategoryDTO[]>('/library/categories'),
        apiRequest<LibraryItemDTO[]>(
          activeCategory ? `/library/items?categoryId=${activeCategory}` : '/library/items'
        ),
      ]);
      setCategories(cats);
      setItems(its);
    } catch (err) {
      setError((err as Error).message);
    }
  }, [activeCategory]);

  useEffect(() => {
    void load();
  }, [load]);

  const handleImportLib = async (file: File) => {
    if (!categories[0]) {
      setError('No hay categorías disponibles en la biblioteca.');
      return;
    }
    try {
      const parsed = JSON.parse(await file.text()) as unknown;
      const arr = Array.isArray(parsed)
        ? parsed
        : ((parsed as { libraryItems?: unknown[] }).libraryItems ?? []);
      if (!Array.isArray(arr) || arr.length === 0) {
        setError('El archivo .excalidrawlib no contiene elementos válidos.');
        return;
      }
      await apiRequest('/library/items', {
        method: 'POST',
        body: JSON.stringify({
          categoryId: activeCategory || categories[0].id,
          name: file.name.replace(/\.excalidrawlib$/i, ''),
          description: 'Importado desde archivo .excalidrawlib',
          scope: 'PRIVATE',
          itemsJson: arr,
        }),
      });
      await load();
    } catch (err) {
      setError((err as Error).message);
    }
  };

  return (
    <div>
      <div className="page-header">
        <div>
          <h1 className="page-title">Biblioteca de componentes</h1>
          <p className="page-subtitle">
            Reutiliza figuras, bloques de red, servidores, bases de datos y símbolos UML entre proyectos.
          </p>
        </div>
        <label className="btn btn-primary" style={{ cursor: 'pointer' }}>
          <Upload size={15} /> Importar .excalidrawlib
          <input
            type="file"
            accept=".excalidrawlib,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) void handleImportLib(f);
              e.target.value = '';
            }}
          />
        </label>
      </div>

      {error && <div className="alert alert-danger" style={{ marginBottom: 14 }}>{error}</div>}

      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 16 }}>
        <button
          type="button"
          className={`btn btn-sm ${activeCategory === '' ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setActiveCategory('')}
        >
          Todas
        </button>
        {categories.map((c) => (
          <button
            key={c.id}
            type="button"
            className={`btn btn-sm ${activeCategory === c.id ? 'btn-primary' : 'btn-secondary'}`}
            onClick={() => setActiveCategory(c.id)}
          >
            {c.name}
          </button>
        ))}
      </div>

      {items.length === 0 ? (
        <div className="card empty-state">
          Aún no hay componentes personalizados en esta categoría. Importa un archivo{' '}
          <code>.excalidrawlib</code> para comenzar.
        </div>
      ) : (
        <div className="grid-cards">
          {items.map((item) => (
            <div key={item.id} className="card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
                <Layers size={16} color="var(--accent)" /> {item.name}
              </div>
              {item.description && (
                <div style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{item.description}</div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 4 }}>
                <span className="badge">{item.scope}</span>
                <div style={{ display: 'flex', gap: 4 }}>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => {
                      const blob = new Blob([JSON.stringify({ type: 'excalidrawlib', version: 2, libraryItems: item.itemsJson }, null, 2)], {
                        type: 'application/json',
                      });
                      const a = document.createElement('a');
                      a.href = URL.createObjectURL(blob);
                      a.download = `${item.name}.excalidrawlib`;
                      a.click();
                      URL.revokeObjectURL(a.href);
                    }}
                  >
                    <Download size={13} />
                  </button>
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={async () => {
                      await apiRequest(`/library/items/${item.id}`, { method: 'DELETE' });
                      await load();
                    }}
                  >
                    <Trash2 size={13} />
                  </button>
                </div>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
