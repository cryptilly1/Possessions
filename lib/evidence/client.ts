import type { ExtractedFields } from "@/lib/domain/types";
import { ACCEPTED_MIME, MAX_UPLOAD_BYTES } from "./extract";

export type ExtractResult =
  | { ok: true; fields: ExtractedFields; source: "vision" | "text" | "mock" }
  | { ok: false; error: string };

const MAX_EDGE = 1800;

/** Large photos are shrunk in the browser so uploads stay small and fast. Documents are untouched. */
export async function prepareUpload(file: File): Promise<File> {
  if (!(ACCEPTED_MIME as readonly string[]).includes(file.type)) {
    throw new Error("Upload an image (PNG, JPG, WebP) or a PDF.");
  }
  if (file.type.startsWith("image/") && file.type !== "image/gif" && file.size > 1_200_000 && typeof createImageBitmap === "function") {
    try {
      const bmp = await createImageBitmap(file);
      const scale = Math.min(1, MAX_EDGE / Math.max(bmp.width, bmp.height));
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(bmp.width * scale);
      canvas.height = Math.round(bmp.height * scale);
      canvas.getContext("2d")!.drawImage(bmp, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, "image/jpeg", 0.85));
      if (blob && blob.size < file.size) file = new File([blob], file.name.replace(/\.\w+$/, "") + ".jpg", { type: "image/jpeg" });
    } catch {
      // Keep the original if the browser cannot decode it; the size check below still applies.
    }
  }
  if (file.size > MAX_UPLOAD_BYTES) throw new Error("That file is too large. Keep it under 3.5 MB.");
  return file;
}

/** Send a document to the reader. Never throws: a failure is a normal outcome the ritual shows. */
export async function requestExtraction(file: File, signal?: AbortSignal): Promise<ExtractResult> {
  try {
    const prepared = await prepareUpload(file);
    const fd = new FormData();
    fd.set("file", prepared);
    const res = await fetch("/api/evidence/extract", { method: "POST", body: fd, signal });
    const json = (await res.json().catch(() => ({}))) as { fields?: ExtractedFields; source?: "vision" | "text" | "mock"; error?: string };
    if (!res.ok || !json.fields) return { ok: false, error: json.error ?? "The cauldron could not read that." };
    return { ok: true, fields: json.fields, source: json.source ?? "vision" };
  } catch (e) {
    if (e instanceof DOMException && e.name === "AbortError") return { ok: false, error: "Cancelled." };
    return { ok: false, error: e instanceof Error ? e.message : "The cauldron could not read that." };
  }
}
