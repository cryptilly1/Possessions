import { afterEach, describe, expect, it, vi } from "vitest";
import { evidenceUrl, removeEvidenceFiles, storeEvidenceFile } from "@/lib/evidence/storage";

/** A tiny in-memory stand-in for IndexedDB: just the calls the file store makes. */
function fakeIndexedDb() {
  const data = new Map<string, unknown>();
  const run = (tx: { oncomplete?: () => void }, f: () => unknown) => {
    const req: { result?: unknown } = {};
    queueMicrotask(() => {
      req.result = f();
      tx.oncomplete?.();
    });
    return req;
  };
  const db = {
    createObjectStore() {},
    close() {},
    transaction() {
      const tx: { oncomplete?: () => void; objectStore?: () => unknown } = {};
      tx.objectStore = () => ({
        put: (v: unknown, k: string) => run(tx, () => void data.set(k, v)),
        get: (k: string) => run(tx, () => data.get(k)),
        delete: (k: string) => run(tx, () => void data.delete(k)),
      });
      return tx;
    },
  };
  const indexedDB = {
    open() {
      const req: { result: unknown; onupgradeneeded?: () => void; onsuccess?: () => void } = { result: db };
      queueMicrotask(() => {
        req.onupgradeneeded?.();
        req.onsuccess?.();
      });
      return req;
    },
  };
  return { data, indexedDB };
}

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("demo evidence files survive a reload", () => {
  it("keeps the file in the browser and gives a fresh link for it every time", async () => {
    const idb = fakeIndexedDb();
    vi.stubGlobal("indexedDB", idb.indexedDB);
    const made: string[] = [];
    vi.spyOn(URL, "createObjectURL").mockImplementation(() => (made.push(`blob:fresh-${made.length}`), made[made.length - 1]));

    const ref = await storeEvidenceFile(new File(["hello"], "Receipt 1.pdf", { type: "application/pdf" }), "house");
    expect(ref).toMatch(/^idb:/);
    expect(ref).not.toContain(" "); // the name is made safe
    expect(idb.data.size).toBe(1);

    expect(await evidenceUrl(ref)).toBe("blob:fresh-0");
    expect(await evidenceUrl(ref)).toBe("blob:fresh-0"); // the same link is reused, not leaked again
  });

  it("says the file is gone when it is no longer in the browser", async () => {
    vi.stubGlobal("indexedDB", fakeIndexedDb().indexedDB);
    expect(await evidenceUrl("idb:never-stored")).toBeUndefined();
  });

  it("does not offer an old blob link that died with its page", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    expect(await evidenceUrl("blob:http://localhost/dead")).toBeUndefined();
    vi.stubGlobal("fetch", vi.fn(async () => new Response("ok")));
    expect(await evidenceUrl("blob:http://localhost/alive")).toBe("blob:http://localhost/alive");
  });

  it("falls back to a link for this visit when the browser will not keep files", async () => {
    vi.stubGlobal("indexedDB", undefined);
    vi.spyOn(URL, "createObjectURL").mockReturnValue("blob:visit-only");
    expect(await storeEvidenceFile(new File(["x"], "a.txt"), "house")).toBe("blob:visit-only");
  });

  it("removes the stored file with its record", async () => {
    const idb = fakeIndexedDb();
    vi.stubGlobal("indexedDB", idb.indexedDB);
    const ref = await storeEvidenceFile(new File(["x"], "a.txt"), "house");
    expect(idb.data.size).toBe(1);
    await removeEvidenceFiles([ref]);
    expect(idb.data.size).toBe(0);
  });

  it("has nothing to open for a record with no file", async () => {
    expect(await evidenceUrl(undefined)).toBeUndefined();
  });
});
