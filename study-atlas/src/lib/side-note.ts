export type ClipBlock = {
  id: string;
  kind: "clip";
  src: string;
  page: number;
  rect: [number, number, number, number];
  width: number;
  height: number;
};
export type TextBlock = { id: string; kind: "text"; text: string };
export type SideBlock = TextBlock | ClipBlock;

const DB_NAME = "study-atlas-side-notes";
const STORE = "notes";
const memory = new Map<string, SideBlock[]>();

function key(owner: string, docId: string) {
  return `${owner}:${docId}`;
}

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") {
      reject(new Error("no indexedDB"));
      return;
    }
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => {
      if (!req.result.objectStoreNames.contains(STORE)) req.result.createObjectStore(STORE);
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

export async function loadSideNote(owner: string, docId: string): Promise<SideBlock[]> {
  const k = key(owner, docId);
  // This tab's latest save wins over a database read that may race it.
  const recent = memory.get(k);
  if (recent) return recent;
  try {
    const db = await openDb();
    const value = await new Promise<SideBlock[] | undefined>((resolve, reject) => {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).get(k);
      req.onsuccess = () => resolve(req.result as SideBlock[] | undefined);
      req.onerror = () => reject(req.error);
    });
    db.close();
    if (Array.isArray(value)) return value;
  } catch {
    // fall through to memory
  }
  return memory.get(k) ?? [];
}

export async function saveSideNote(owner: string, docId: string, blocks: SideBlock[]): Promise<void> {
  const k = key(owner, docId);
  memory.set(k, blocks);
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(blocks, k);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    db.close();
  } catch {
    // memory fallback already holds it
  }
}

const ADD = "study-atlas:clip-add";
const CHANGED = "study-atlas:clips-changed";
const REVEAL = "study-atlas:clip-reveal";

export type ClipRef = { id: string; page: number; rect: [number, number, number, number] };
export type NewClip = Omit<ClipBlock, "id" | "kind">;

function listen<T extends { docId: string }>(name: string, docId: string, cb: (d: T) => void) {
  const handler = (e: Event) => {
    const d = (e as CustomEvent<T>).detail;
    if (d && d.docId === docId) cb(d);
  };
  window.addEventListener(name, handler);
  return () => window.removeEventListener(name, handler);
}

function emit<T>(name: string, detail: T) {
  window.dispatchEvent(new CustomEvent(name, { detail }));
}

export function addClip(docId: string, clip: NewClip, dropY?: number) {
  emit(ADD, { docId, clip, dropY });
}
export function onClipAdd(docId: string, cb: (d: { docId: string; clip: NewClip; dropY?: number }) => void) {
  return listen(ADD, docId, cb);
}

export function emitClipsChanged(docId: string, clips: ClipRef[]) {
  emit(CHANGED, { docId, clips });
}
export function onClipsChanged(docId: string, cb: (d: { docId: string; clips: ClipRef[] }) => void) {
  return listen(CHANGED, docId, cb);
}

export function revealClip(docId: string, id: string) {
  emit(REVEAL, { docId, id });
}
export function onClipReveal(docId: string, cb: (d: { docId: string; id: string }) => void) {
  return listen(REVEAL, docId, cb);
}
