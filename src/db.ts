import { openDB, IDBPDatabase } from 'idb';

export interface Group {
  id?: number;
  name: string;
  icon: string; // Lucide icon name
  createdAt: number;
}

export interface Note {
  id?: number;
  title: string;
  content: string;
  plainText: string;
  groupId?: number; // Reference to Group
  type?: 'note' | 'song';
  copyCount?: number;
  pinned?: boolean;
  createdAt: number;
  updatedAt: number;
}

const DB_NAME = 'b-note-db';
const STORE_NAME = 'notes';
const GROUP_STORE = 'groups';
const STRESS_CACHE_STORE = 'stress_cache';
const SETTINGS_KEY = 'b-note-song-settings';

export interface ExtendedStressDB {
  version: number;
  source: string;
  stats?: {
    sourceWordforms: number;
    uniqueWords: number;
    stems: number;
    exact: number;
    multi: number;
    suffixRules: number;
  };
  s4: Record<string, number>;
  s3: Record<string, number>;
  stems: Record<string, number>;
  exact: Record<string, number>;
  multi: Record<string, number[]>;
}

export async function initDB(): Promise<IDBPDatabase> {
  return openDB(DB_NAME, 3, {
    upgrade(db, oldVersion) {
      if (oldVersion < 1) {
        const store = db.createObjectStore(STORE_NAME, {
          keyPath: 'id',
          autoIncrement: true,
        });
        store.createIndex('updatedAt', 'updatedAt');
      }
      if (oldVersion < 2) {
        if (!db.objectStoreNames.contains(GROUP_STORE)) {
          db.createObjectStore(GROUP_STORE, {
            keyPath: 'id',
            autoIncrement: true,
          });
        }
      }
      if (oldVersion < 3) {
        if (!db.objectStoreNames.contains(STRESS_CACHE_STORE)) {
          db.createObjectStore(STRESS_CACHE_STORE);
        }
      }
    },
  });
}

export async function getCachedStressDB(): Promise<ExtendedStressDB | undefined> {
  try {
    const db = await initDB();
    return await db.get(STRESS_CACHE_STORE, 'nasu_v2');
  } catch (e) {
    console.warn('Failed to read stress DB from IndexedDB:', e);
    return undefined;
  }
}

export async function saveCachedStressDB(data: ExtendedStressDB): Promise<void> {
  try {
    const db = await initDB();
    await db.put(STRESS_CACHE_STORE, data, 'nasu_v2');
  } catch (e) {
    console.warn('Failed to cache stress DB in IndexedDB:', e);
  }
}

export function getSavedCustomDictionary(): Record<string, number> {
  try {
    const raw = localStorage.getItem(SETTINGS_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed.customDictionary === 'object' && parsed.customDictionary !== null) {
        return parsed.customDictionary;
      }
    }
  } catch (e) {
    console.error('Failed to read customDictionary from localStorage', e);
  }
  return {};
}

export async function saveNote(note: Note): Promise<number> {
  const db = await initDB();
  const id = await db.put(STORE_NAME, {
    ...note,
    type: note.type || 'note',
    copyCount: note.copyCount ?? 0,
    pinned: Boolean(note.pinned),
  });
  return id as number;
}

export async function toggleNotePin(id: number): Promise<boolean> {
  const db = await initDB();
  const existing = await db.get(STORE_NAME, id);
  if (!existing) return false;
  const nextPinned = !existing.pinned;
  await db.put(STORE_NAME, {
    ...existing,
    pinned: nextPinned,
  });
  return nextPinned;
}

export async function incrementNoteCopyCount(id: number): Promise<number> {
  const db = await initDB();
  const existing = await db.get(STORE_NAME, id);
  if (!existing) return 0;
  const nextCount = (existing.copyCount || 0) + 1;
  await db.put(STORE_NAME, {
    ...existing,
    copyCount: nextCount,
  });
  return nextCount;
}

export async function deleteNote(id: number): Promise<void> {
  const db = await initDB();
  await db.delete(STORE_NAME, id);
}

export async function getAllNotes(): Promise<Note[]> {
  const db = await initDB();
  const notes = await db.getAllFromIndex(STORE_NAME, 'updatedAt');
  return notes.map(note => ({
    ...note,
    type: note.type || 'note',
    copyCount: note.copyCount ?? 0,
    pinned: Boolean(note.pinned),
  }));
}

export async function getNote(id: number): Promise<Note | undefined> {
  const db = await initDB();
  return db.get(STORE_NAME, id);
}

export async function saveGroup(group: Group): Promise<number> {
  const db = await initDB();
  const id = await db.put(GROUP_STORE, group);
  return id as number;
}

export async function getAllGroups(): Promise<Group[]> {
  const db = await initDB();
  return db.getAll(GROUP_STORE);
}

export async function deleteGroup(id: number): Promise<void> {
  const db = await initDB();
  const tx = db.transaction([GROUP_STORE, STORE_NAME], 'readwrite');
  const groupStore = tx.objectStore(GROUP_STORE);
  const noteStore = tx.objectStore(STORE_NAME);

  await groupStore.delete(id);
  const allNotes = await noteStore.getAll();
  for (const note of allNotes) {
    if (note.groupId === id) {
      const updated = { ...note };
      delete updated.groupId;
      await noteStore.put(updated);
    }
  }
  await tx.done;
}

export function getSavedCustomMetatags(): Record<string, any> | undefined {
  try {
    const raw = localStorage.getItem('b-note-suno-metatags-v1');
    if (raw) {
      return JSON.parse(raw);
    }
  } catch (e) {
    console.error('Failed to read customSunoMetatags from localStorage', e);
  }
  return undefined;
}

const DANGEROUS_HTML_TAGS = new Set([
  'script',
  'iframe',
  'object',
  'embed',
  'svg',
  'link',
  'meta',
  'style',
  'base',
  'form',
]);

const DANGEROUS_STYLE_RE = /url\s*\(|expression\s*\(|javascript\s*:|-moz-binding|behavior\s*:/i;

export function sanitizeImportedHtml(html: string): string {
  if (!html || typeof html !== 'string') return '';
  if (typeof DOMParser === 'undefined') {
    return html
      .replace(/<\s*(script|iframe|object|embed|svg|link|meta|style)[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi, '')
      .replace(/<\s*(script|iframe|object|embed|svg|link|meta|style)[^>]*\/?>/gi, '');
  }

  const parser = new DOMParser();
  const doc = parser.parseFromString(html, 'text/html');

  const removeNodes = (root: ParentNode) => {
    const elements = Array.from(root.querySelectorAll('*'));
    for (const el of elements) {
      const tag = el.tagName.toLowerCase();
      if (DANGEROUS_HTML_TAGS.has(tag)) {
        el.remove();
        continue;
      }

      const attrs = Array.from(el.attributes);
      for (const attr of attrs) {
        const name = attr.name.toLowerCase();
        const value = attr.value.trim();

        if (name.startsWith('on') || name === 'srcdoc') {
          el.removeAttribute(attr.name);
          continue;
        }

        if (name === 'href' || name === 'src' || name === 'xlink:href' || name === 'action' || name === 'formaction') {
          const compact = value.replace(/[\u0000-\u001F\s]+/g, '').toLowerCase();
          if (
            compact.startsWith('javascript:') ||
            compact.startsWith('vbscript:') ||
            compact.startsWith('data:text/html')
          ) {
            el.removeAttribute(attr.name);
            continue;
          }
        }

        if (name === 'style' && DANGEROUS_STYLE_RE.test(value)) {
          el.removeAttribute(attr.name);
        }
      }
    }
  };

  removeNodes(doc.body);
  return doc.body.innerHTML;
}

function isValidSongContentJson(raw: unknown): boolean {
  if (typeof raw !== 'string') return false;
  try {
    const parsed = JSON.parse(raw);
    return Boolean(parsed && typeof parsed === 'object' && Array.isArray(parsed.rows));
  } catch {
    return false;
  }
}

export async function importDatabase(data: {
  notes?: Note[];
  groups?: Group[];
  customDictionary?: Record<string, number>;
  customSunoMetatags?: Record<string, any>;
}): Promise<{ importedNotes: number; importedGroups: number; importedWords: number }> {
  const db = await initDB();
  let importedGroups = 0;
  let importedNotes = 0;
  let importedWords = 0;

  if (Array.isArray(data.groups)) {
    const txGroups = db.transaction(GROUP_STORE, 'readwrite');
    for (const group of data.groups) {
      if (group && typeof group.name === 'string') {
        await txGroups.store.put({
          ...group,
          createdAt: group.createdAt || Date.now(),
        });
        importedGroups++;
      }
    }
    await txGroups.done;
  }

  if (Array.isArray(data.notes)) {
    const txNotes = db.transaction(STORE_NAME, 'readwrite');
    for (const note of data.notes) {
      if (!note || typeof note.title !== 'string') continue;

      const noteType = note.type === 'song' ? 'song' : 'note';
      let safeContent = typeof note.content === 'string' ? note.content : '';

      if (noteType === 'song') {
        if (!isValidSongContentJson(safeContent)) {
          console.warn('Skipping malformed imported song:', note.title);
          continue;
        }
      } else {
        safeContent = sanitizeImportedHtml(safeContent);
      }

      await txNotes.store.put({
        ...note,
        content: safeContent,
        plainText: typeof note.plainText === 'string' ? note.plainText : '',
        type: noteType,
        createdAt: note.createdAt || Date.now(),
        updatedAt: note.updatedAt || Date.now(),
      });
      importedNotes++;
    }
    await txNotes.done;
  }

  if (data.customDictionary && typeof data.customDictionary === 'object') {
    try {
      const raw = localStorage.getItem(SETTINGS_KEY);
      const currentSettings = raw ? JSON.parse(raw) : {};
      const existingDict = currentSettings.customDictionary || {};
      const mergedDict = { ...existingDict, ...data.customDictionary };
      importedWords = Object.keys(data.customDictionary).length;
      localStorage.setItem(
        SETTINGS_KEY,
        JSON.stringify({
          ...currentSettings,
          customDictionary: mergedDict,
        })
      );
    } catch (e) {
      console.error('Failed to import customDictionary:', e);
    }
  }

  if (data.customSunoMetatags && typeof data.customSunoMetatags === 'object') {
    try {
      localStorage.setItem('b-note-suno-metatags-v1', JSON.stringify(data.customSunoMetatags));
    } catch (e) {
      console.error('Failed to import customSunoMetatags:', e);
    }
  }

  return { importedNotes, importedGroups, importedWords };
}

