// Caché temporal de recuperación ante cierres inesperados (IndexedDB).
// NUNCA se utiliza como persistencia definitiva (la fuente de verdad es Supabase).

const DB_NAME = 'teddy-workspace-recovery';
const STORE_NAME = 'drafts';
const DB_VERSION = 1;

export interface RecoveryDraft {
  diagramId: string;
  baseVersionNo: number;
  title: string;
  sceneJson: Record<string, unknown>;
  appStateJson: Record<string, unknown>;
  savedAt: number;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(DB_NAME, DB_VERSION);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        db.createObjectStore(STORE_NAME, { keyPath: 'diagramId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function saveRecoveryDraft(draft: RecoveryDraft): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(draft);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // IndexedDB puede estar deshabilitado en modo privado estricto
  }
}

export async function getRecoveryDraft(diagramId: string): Promise<RecoveryDraft | null> {
  try {
    const db = await openDb();
    return await new Promise<RecoveryDraft | null>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const req = tx.objectStore(STORE_NAME).get(diagramId);
      req.onsuccess = () => resolve((req.result as RecoveryDraft | undefined) ?? null);
      req.onerror = () => reject(req.error);
    });
  } catch {
    return null;
  }
}

export async function clearRecoveryDraft(diagramId: string): Promise<void> {
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(diagramId);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
  } catch {
    // noop
  }
}
