import { isJudgeMode } from "@/lib/mode";
import { getSupabaseBrowser } from "@/lib/supabase/client";

const safeName = (n: string) => n.replace(/[^\w.\-]+/g, "_").slice(-80) || "file";

/**
 * Keep the original file. Judge mode has no server, so the file lives only as a browser URL for this
 * session. Local mode stores it in the private `evidence` bucket under `{houseId}/…`, protected by RLS.
 * Returns what to save in `Evidence.url`.
 */
export async function storeEvidenceFile(file: File, houseId: string): Promise<string | undefined> {
  if (isJudgeMode) return URL.createObjectURL(file);
  try {
    const path = `${houseId}/${crypto.randomUUID().slice(0, 8)}-${safeName(file.name)}`;
    const { error } = await getSupabaseBrowser().storage.from("evidence").upload(path, file, { contentType: file.type, upsert: false });
    return error ? undefined : path;
  } catch {
    return undefined;
  }
}

/** A link the browser can open. Stored paths become short-lived signed URLs. */
export async function evidenceUrl(url: string | undefined): Promise<string | undefined> {
  if (!url) return undefined;
  if (url.startsWith("blob:") || url.startsWith("http")) return url;
  try {
    const { data } = await getSupabaseBrowser().storage.from("evidence").createSignedUrl(url, 3600);
    return data?.signedUrl;
  } catch {
    return undefined;
  }
}

/** Remove stored files (local mode). Browser-only URLs in the demo are simply forgotten. Best effort. */
export async function removeEvidenceFiles(urls: (string | undefined)[]): Promise<void> {
  if (isJudgeMode) return;
  const paths = urls.filter((u): u is string => !!u && !u.startsWith("blob:") && !u.startsWith("http"));
  if (!paths.length) return;
  try {
    await getSupabaseBrowser().storage.from("evidence").remove(paths);
  } catch {
    // The record is gone either way; an orphaned file is not user-visible.
  }
}
