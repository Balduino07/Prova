import type {
  CustomTopicGroupsStore,
  QuizDocument,
  SavedPresetEntry,
} from '../types.ts';

const DB_NAME = 'vg_moduli_durable_db';
const DB_VERSION = 1;
const STORE_NAME = 'teacher_backups';

export interface IdbTeacherBucket {
  emailKey: string;
  updatedAt: string;
  savedPresets: Record<string, SavedPresetEntry>;
  history: QuizDocument[];
  groupsStore?: CustomTopicGroupsStore;
}

function normalizeEmailKey(email: string): string {
  const safe = email.trim().toLowerCase().replace(/[^a-z0-9@._-]/g, '_');
  return safe || 'ospite';
}

function openDb(): Promise<IDBDatabase | null> {
  return new Promise((resolve) => {
    if (typeof window === 'undefined' || !('indexedDB' in window)) {
      resolve(null);
      return;
    }
    try {
      const req = window.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(STORE_NAME)) {
          db.createObjectStore(STORE_NAME, { keyPath: 'emailKey' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => resolve(null);
    } catch {
      resolve(null);
    }
  });
}

export async function saveIdbTeacherBucket(
  email: string,
  data: {
    savedPresets: Record<string, SavedPresetEntry>;
    history: QuizDocument[];
    groupsStore?: CustomTopicGroupsStore;
  }
): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const bucket: IdbTeacherBucket = {
        emailKey: normalizeEmailKey(email),
        updatedAt: new Date().toISOString(),
        savedPresets: data.savedPresets,
        history: data.history,
        ...(data.groupsStore ? { groupsStore: data.groupsStore } : {}),
      };
      store.put(bucket);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore idb errors
  } finally {
    db.close();
  }
}

export async function loadAllIdbQuizzes(): Promise<{
  savedPresets: Record<string, SavedPresetEntry>;
  history: QuizDocument[];
}> {
  const db = await openDb();
  if (!db) return { savedPresets: {}, history: [] };
  try {
    const buckets = await new Promise<IdbTeacherBucket[]>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readonly');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () =>
        resolve(Array.isArray(req.result) ? (req.result as IdbTeacherBucket[]) : []);
      req.onerror = () => resolve([]);
    });

    const mergedSavedPresets: Record<string, SavedPresetEntry> = {};
    const historyMap = new Map<string, QuizDocument>();
    for (const bucket of buckets) {
      if (!bucket) continue;
      for (const [pid, entry] of Object.entries(bucket.savedPresets || {})) {
        if (entry?.presetId && entry.preset && entry.quiz && !mergedSavedPresets[pid]) {
          mergedSavedPresets[pid] = entry;
        }
      }
      for (const q of bucket.history || []) {
        if (q?.id && Array.isArray(q.questions) && !historyMap.has(q.id)) {
          historyMap.set(q.id, q);
        }
      }
    }
    return {
      savedPresets: mergedSavedPresets,
      history: Array.from(historyMap.values()),
    };
  } catch {
    return { savedPresets: {}, history: [] };
  } finally {
    db.close();
  }
}

export async function deleteQuizFromAllIdbBuckets(
  presetIds: string[],
  quizIds: string[]
): Promise<void> {
  const db = await openDb();
  if (!db) return;
  const presetSet = new Set(presetIds.filter(Boolean));
  const quizSet = new Set(quizIds.filter(Boolean));
  if (presetSet.size === 0 && quizSet.size === 0) {
    db.close();
    return;
  }

  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      const req = store.getAll();
      req.onsuccess = () => {
        const buckets = Array.isArray(req.result)
          ? (req.result as IdbTeacherBucket[])
          : [];
        for (const bucket of buckets) {
          if (!bucket) continue;
          let changed = false;
          const nextSaved: Record<string, SavedPresetEntry> = {};
          for (const [pid, entry] of Object.entries(bucket.savedPresets || {})) {
            if (
              presetSet.has(pid) ||
              (entry?.presetId && presetSet.has(entry.presetId)) ||
              (entry?.quiz?.id && quizSet.has(entry.quiz.id))
            ) {
              changed = true;
              continue;
            }
            nextSaved[pid] = entry;
          }
          const origHistory = Array.isArray(bucket.history) ? bucket.history : [];
          const nextHistory = origHistory.filter(
            (q) =>
              q &&
              !quizSet.has(q.id) &&
              !(q.presetId && presetSet.has(q.presetId))
          );
          if (nextHistory.length !== origHistory.length) {
            changed = true;
          }
          let nextGroupsStore = bucket.groupsStore;
          if (nextGroupsStore && presetSet.size > 0) {
            const existingPerm = nextGroupsStore.permanentlyDeletedPresetIds || [];
            const mergedPerm = Array.from(
              new Set([...existingPerm, ...Array.from(presetSet)])
            );
            if (mergedPerm.length !== existingPerm.length) {
              nextGroupsStore = {
                ...nextGroupsStore,
                permanentlyDeletedPresetIds: mergedPerm,
              };
              changed = true;
            }
          }
          if (changed) {
            store.put({
              ...bucket,
              updatedAt: new Date().toISOString(),
              savedPresets: nextSaved,
              history: nextHistory,
              ...(nextGroupsStore ? { groupsStore: nextGroupsStore } : {}),
            });
          }
        }
      };
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore idb delete errors
  } finally {
    db.close();
  }
}

export async function wipeAllIdbQuizzes(): Promise<void> {
  const db = await openDb();
  if (!db) return;
  try {
    await new Promise<void>((resolve) => {
      const tx = db.transaction(STORE_NAME, 'readwrite');
      const store = tx.objectStore(STORE_NAME);
      store.clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
    });
  } catch {
    // ignore idb clear errors
  } finally {
    db.close();
  }
}
