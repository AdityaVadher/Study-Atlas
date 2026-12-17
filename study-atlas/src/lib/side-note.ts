export type ClipBlock = {
  id: string;
  kind: "clip";
  /** A signed storage URL, or a data URL until the clip is uploaded. */
  src: string;
  /** Storage key once uploaded; synced notes only reference clips by this. */
  path?: string;
  page: number;
  rect: [number, number, number, number];
  width: number;
  height: number;
};
export type TextBlock = { id: string; kind: "text"; text: string };
export type SideBlock = TextBlock | ClipBlock;

const DB_NAME = "study-atlas-side-notes";
const STORE = "notes";
const memory = new Map<string, Cached>();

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

type Cached = { blocks: SideBlock[]; dirty: boolean };

async function readLocal(k: string): Promise<Cached | undefined> {
  const recent = memory.get(k);
  if (recent) return recent;
  try {
    const db = await openDb();
    const value = await new Promise<unknown>((resolve, reject) => {
      const req = db.transaction(STORE, "readonly").objectStore(STORE).get(k);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    db.close();
    // Earlier builds stored a bare block array that never reached the server.
    if (Array.isArray(value)) return { blocks: value as SideBlock[], dirty: true };
    if (value && typeof value === "object" && Array.isArray((value as Cached).blocks)) return value as Cached;
  } catch {
    /* No device copy. */
  }
}

async function writeLocal(k: string, value: Cached) {
  memory.set(k, value);
  try {
    const db = await openDb();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(STORE, "readwrite");
      tx.objectStore(STORE).put(value, k);
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
      tx.onabort = () => reject(tx.error);
    });
    db.close();
  } catch {
    /* The in-memory copy still holds it for this tab. */
  }
}

async function post(owner: string, body: object) {
  const { requestReader } = await import("@/components/reader-controls");
  return requestReader(body, owner);
}

/**
 * The account copy wins unless this device holds edits that never reached it;
 * those are shown and synced again. Offline, the device copy is used.
 */
export async function loadSideNote(owner: string, docId: string): Promise<{ blocks: SideBlock[]; unsynced: boolean }> {
  const k = key(owner, docId);
  const local = await readLocal(k);
  try {
    const { blocks } = (await post(owner, { action: "side-load", id: docId })) as { blocks: SideBlock[] };
    if (local?.dirty) {
      // Keep this device's edits but refresh expiring image links from the account copy.
      const fresh = new Map(blocks.flatMap((block) => block.kind === "clip" && block.path ? [[block.path, block.src]] : []));
      const merged = local.blocks.map((block) =>
        block.kind === "clip" && block.path && fresh.has(block.path) ? { ...block, src: fresh.get(block.path)! } : block);
      return { blocks: merged, unsynced: true };
    }
    await writeLocal(k, { blocks, dirty: false });
    return { blocks, unsynced: false };
  } catch {
    return { blocks: local?.blocks ?? [], unsynced: Boolean(local?.dirty) };
  }
}

const queues = new Map<string, Promise<unknown>>();
/** Keeps a device copy, uploads new clips, then saves the note to the account. Resolves with uploaded clip paths. */
export function saveSideNote(owner: string, docId: string, blocks: SideBlock[]): Promise<Map<string, string>> {
  const k = key(owner, docId);
  const run = async () => {
    await writeLocal(k, { blocks, dirty: true });
    const paths = new Map<string, string>();
    const synced: SideBlock[] = [];
    for (const block of blocks) {
      if (block.kind !== "clip") { synced.push(block); continue; }
      let path = block.path;
      if (!path) {
        if (!block.src.startsWith("data:")) continue;
        ({ path } = (await post(owner, { action: "side-clip", id: docId, clip: block.id, data: block.src })) as { path: string });
        paths.set(block.id, path!);
      }
      synced.push({ ...block, path, src: "" });
    }
    await post(owner, {
      action: "side-save", id: docId,
      blocks: synced.map((block) => block.kind === "clip"
        ? { id: block.id, kind: "clip", path: block.path, page: block.page, rect: block.rect, width: block.width, height: block.height }
        : block),
    });
    const withPaths = blocks.map((block) => block.kind === "clip" && paths.has(block.id) ? { ...block, path: paths.get(block.id) } : block);
    if (memory.get(k)?.blocks === blocks) await writeLocal(k, { blocks: withPaths, dirty: false });
    return paths;
  };
  const next = (queues.get(k) ?? Promise.resolve()).catch(() => undefined).then(run);
  queues.set(k, next);
  return next;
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
