import { toast } from "sonner";
import { isJudgeMode } from "@/lib/mode";
import { getSupabaseBrowser } from "@/lib/supabase/client";

const safeName = (n: string) => n.replace(/[^\w.\-]+/g, "_").slice(-80) || "file";

/** Demo files are kept in this browser's own database and recorded as `idb:<key>`. */
const IDB_PREFIX = "idb:";
const DB_NAME = "possession-evidence";
const STORE = "files";

function openDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof indexedDB === "undefined") return reject(new Error("This browser cannot keep files."));
    const req = indexedDB.open(DB_NAME, 1);
    req.onupgradeneeded = () => req.result.createObjectStore(STORE);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error ?? new Error("Could not open the file store."));
  });
}

async function idbRun<T>(mode: IDBTransactionMode, work: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await openDb();
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE, mode);
      const req = work(tx.objectStore(STORE));
      tx.oncomplete = () => resolve(req.result);
      tx.onerror = () => reject(tx.error ?? new Error("The file store failed."));
      tx.onabort = () => reject(tx.error ?? new Error("The file store failed."));
    });
  } finally {
    db.close();
  }
}

/** One live link per stored file for this page, so reopening never leaks another. */
const liveLinks = new Map<string, string>();

/**
 * Keep the original file. Judge mode has no server, so the file is kept in the browser's own storage (it survives
 * a reload, and never leaves this browser). Local mode stores it in the private `evidence` bucket under
 * `{houseId}/…`, protected by RLS.
 * Returns what to save in `Evidence.url`.
 */
export async function storeEvidenceFile(file: File, houseId: string): Promise<string | undefined> {
  if (isJudgeMode) {
    try {
      const key = `${crypto.randomUUID()}-${safeName(file.name)}`;
      await idbRun("readwrite", (s) => s.put(file, key));
      return `${IDB_PREFIX}${key}`;
    } catch {
      // Private windows can refuse to keep files. A link that lasts for this visit is better than none.
      return URL.createObjectURL(file);
    }
  }
  try {
    const path = `${houseId}/${crypto.randomUUID().slice(0, 8)}-${safeName(file.name)}`;
    const { error } = await getSupabaseBrowser().storage.from("evidence").upload(path, file, { contentType: file.type, upsert: false });
    if (error) {
      uploadFailed(error.message);
      return undefined;
    }
    return path;
  } catch (e) {
    uploadFailed(e instanceof Error ? e.message : "");
    return undefined;
  }
}

/** The record is kept without its file, so say so instead of leaving an Open button that can never work. */
function uploadFailed(reason: string) {
  toast.error("The file could not be saved.", {
    description: `The details were kept, but there is no file to open for this one.${reason ? ` (${reason})` : ""}`,
  });
}

/** A link the browser can open, or undefined when the file is gone. Stored paths become short-lived signed URLs. */
export async function evidenceUrl(url: string | undefined): Promise<string | undefined> {
  if (!url) return undefined;
  if (url.startsWith(IDB_PREFIX)) {
    const key = url.slice(IDB_PREFIX.length);
    const known = liveLinks.get(key);
    if (known) return known;
    try {
      const blob = await idbRun<Blob | undefined>("readonly", (s) => s.get(key));
      if (!blob) return undefined;
      const link = URL.createObjectURL(blob);
      liveLinks.set(key, link);
      return link;
    } catch {
      return undefined;
    }
  }
  if (url.startsWith("blob:")) {
    // Records from before files were kept: the link died when the page that made it closed. Say so, do not offer it.
    try {
      await fetch(url);
      return url;
    } catch {
      return undefined;
    }
  }
  if (url.startsWith("http")) return url;
  try {
    const { data } = await getSupabaseBrowser().storage.from("evidence").createSignedUrl(url, 3600);
    return data?.signedUrl;
  } catch {
    return undefined;
  }
}

/** Remove stored files. Best effort: the record is gone either way, and an orphaned file is not user-visible. */
export async function removeEvidenceFiles(urls: (string | undefined)[]): Promise<void> {
  const mine = urls.filter((u): u is string => !!u);
  const local = mine.filter((u) => u.startsWith(IDB_PREFIX));
  for (const u of local) {
    const key = u.slice(IDB_PREFIX.length);
    const link = liveLinks.get(key);
    if (link) URL.revokeObjectURL(link);
    liveLinks.delete(key);
    try {
      await idbRun("readwrite", (s) => s.delete(key));
    } catch {
      // see above
    }
  }
  if (isJudgeMode) return;
  const paths = mine.filter((u) => !u.startsWith(IDB_PREFIX) && !u.startsWith("blob:") && !u.startsWith("http"));
  if (!paths.length) return;
  try {
    await getSupabaseBrowser().storage.from("evidence").remove(paths);
  } catch {
    // see above
  }
}
