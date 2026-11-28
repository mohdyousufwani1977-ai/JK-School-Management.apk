/**
 * IndexedDB Storage for Offline Teacher's Diary Voice-to-Text Observations
 *
 * Allows teachers to dictate classroom observations (via Web Speech API and/or
 * offline MediaRecorder audio capture) even without an active internet connection,
 * persisting both transcripts and optional audio blobs in IndexedDB until synced
 * automatically upon reconnection.
 */

export interface OfflineVoiceObservation {
  id: string;
  createdAt: string;
  date: string;
  subject: string;
  topic: string;
  lessonName: string;
  transcript: string;
  language: string;
  recordedOffline: boolean;
  status: 'pending_sync' | 'synced';
  syncedAt?: string;
  audioBlob?: Blob;
  audioMimeType?: string;
  durationSec?: number;
}

const DB_NAME = 'school_master_diary_offline_voice_v1';
const DB_VERSION = 1;
const STORE_NAME = 'voice_observations';
const FALLBACK_LS_KEY = 'school_master_diary_offline_voice_fallback_v1';

function openVoiceDb(): Promise<IDBDatabase | null> {
  if (typeof window === 'undefined' || typeof window.indexedDB === 'undefined') {
    return Promise.resolve(null);
  }
  return new Promise((resolve) => {
    try {
      const request = window.indexedDB.open(DB_NAME, DB_VERSION);
      request.onupgradeneeded = () => {
        const db = request.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          const store = db.createObjectStore(STORE_NAME, { keyPath: 'id' });
          store.createIndex('status', 'status', { unique: false });
          store.createIndex('createdAt', 'createdAt', { unique: false });
        }
      };
      request.onsuccess = () => resolve(request.result);
      request.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

function readFallbackList(): OfflineVoiceObservation[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(FALLBACK_LS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as OfflineVoiceObservation[]) : [];
  } catch {
    return [];
  }
}

function writeFallbackList(list: OfflineVoiceObservation[]): void {
  if (typeof window === 'undefined') return;
  try {
    const serializable = list.map(({ audioBlob: _ignored, ...rest }) => rest);
    window.localStorage.setItem(FALLBACK_LS_KEY, JSON.stringify(serializable.slice(0, 100)));
  } catch {
    // ignore quota errors
  }
}

export async function listOfflineVoiceObservations(): Promise<OfflineVoiceObservation[]> {
  const db = await openVoiceDb();
  if (!db) {
    return readFallbackList().sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const rows = Array.isArray(req.result) ? (req.result as OfflineVoiceObservation[]) : [];
        rows.sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        resolve(rows);
      };
      req.onerror = () => resolve(readFallbackList());
    } catch {
      resolve(readFallbackList());
    }
  });
}

export async function saveOfflineVoiceObservation(
  obs: OfflineVoiceObservation
): Promise<OfflineVoiceObservation> {
  const db = await openVoiceDb();
  if (!db) {
    const current = readFallbackList().filter((item) => item.id !== obs.id);
    writeFallbackList([obs, ...current]);
    return obs;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).put(obs);
      tx.oncomplete = () => resolve(obs);
      tx.onerror = () => {
        const current = readFallbackList().filter((item) => item.id !== obs.id);
        writeFallbackList([obs, ...current]);
        resolve(obs);
      };
    } catch {
      resolve(obs);
    }
  });
}

export async function markOfflineVoiceObservationSynced(id: string): Promise<void> {
  const all = await listOfflineVoiceObservations();
  const target = all.find((item) => item.id === id);
  if (!target) return;
  await saveOfflineVoiceObservation({
    ...target,
    status: 'synced',
    syncedAt: new Date().toISOString(),
  });
}

export async function deleteOfflineVoiceObservation(id: string): Promise<void> {
  const db = await openVoiceDb();
  if (!db) {
    writeFallbackList(readFallbackList().filter((item) => item.id !== id));
    return;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      tx.objectStore(STORE_NAME).delete(id);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    } catch {
      resolve();
    }
  });
}
