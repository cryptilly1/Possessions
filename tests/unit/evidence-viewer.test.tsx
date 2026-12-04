// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { OpenEvidence } from "@/components/evidence/open-evidence";
import { kindOf } from "@/components/evidence/evidence-viewer";
import type { Evidence } from "@/lib/domain/types";

const store = vi.hoisted(() => ({ blob: undefined as Blob | undefined }));
vi.mock("@/lib/evidence/storage", () => ({ evidenceBlob: vi.fn(async () => store.blob) }));

// jsdom may not have Blob.text(); the viewer needs it for plain-text files.
if (!("text" in Blob.prototype)) {
  Object.defineProperty(Blob.prototype, "text", {
    value(this: Blob) {
      return new Promise<string>((resolve, reject) => {
        const r = new FileReader();
        r.onload = () => resolve(String(r.result));
        r.onerror = () => reject(r.error);
        r.readAsText(this);
      });
    },
  });
}

const revoked: string[] = [];
let n = 0;
beforeEach(() => {
  revoked.length = 0;
  n = 0;
  vi.stubGlobal("URL", Object.assign(URL, { createObjectURL: vi.fn(() => `blob:test/${++n}`), revokeObjectURL: vi.fn((u: string) => void revoked.push(u)) }));
});
afterEach(() => {
  cleanup();
  store.blob = undefined;
  vi.unstubAllGlobals();
});

const ev = (over: Partial<Evidence>): Evidence => ({
  id: "ev1",
  houseId: "h",
  title: "Adobe receipt",
  fileName: "adobe.pdf",
  mime: "application/pdf",
  uploadedAt: "2026-11-01T00:00:00.000Z",
  url: "idb:one",
  ...over,
});

async function openIt(e: Evidence) {
  render(<OpenEvidence evidence={e} />);
  fireEvent.click(screen.getByRole("button", { name: `Open ${e.fileName}` }));
  return screen.findByTestId("evidence-viewer");
}

describe("kindOf", () => {
  it("shows PDFs, safe images and text; everything else is download only", () => {
    expect(kindOf("application/pdf", "a")).toBe("pdf");
    expect(kindOf("", "Receipt.PDF")).toBe("pdf");
    expect(kindOf("image/png", "a.png")).toBe("image");
    expect(kindOf("image/jpeg", "a.jpg")).toBe("image");
    expect(kindOf("image/svg+xml", "a.svg")).toBe("other"); // SVG can carry scripts
    expect(kindOf("text/plain", "a.txt")).toBe("text");
    expect(kindOf("message/rfc822", "a.eml")).toBe("text");
    expect(kindOf("text/html", "a.html")).toBe("text"); // shown as text, never rendered
    expect(kindOf("application/zip", "a.zip")).toBe("other");
  });
});

describe("opening evidence inside the app", () => {
  it("a record with no file says so, and offers no button", () => {
    render(<OpenEvidence evidence={ev({ url: undefined })} />);
    expect(screen.getByText("No file kept")).toBeInTheDocument();
    expect(screen.queryByRole("button")).toBeNull();
  });

  it("opens a PDF in a modal, with download and open in a new tab", async () => {
    store.blob = new Blob(["%PDF-1.4"], { type: "application/pdf" });
    const viewer = await openIt(ev({}));
    expect(viewer).toHaveTextContent("Adobe receipt");
    expect(viewer).toHaveTextContent("adobe.pdf");
    const frame = await screen.findByTestId("evidence-pdf");
    expect(frame).toHaveAttribute("src", "blob:test/1");
    const download = screen.getByTestId("evidence-download");
    expect(download).toHaveAttribute("href", "blob:test/1");
    expect(download).toHaveAttribute("download", "adobe.pdf");
    expect(screen.getByRole("link", { name: /Open in a new tab/ })).toHaveAttribute("target", "_blank");
  });

  it("shows an image in place", async () => {
    store.blob = new Blob([new Uint8Array([1, 2, 3])], { type: "image/png" });
    await openIt(ev({ fileName: "scan.png", mime: "image/png" }));
    expect(await screen.findByTestId("evidence-image")).toHaveAttribute("src", "blob:test/1");
  });

  it("shows text as plain text, and offers only a download, never a new tab", async () => {
    store.blob = new Blob(["<script>alert(1)</script> Receipt total $9"], { type: "text/html" });
    await openIt(ev({ fileName: "mail.html", mime: "text/html" }));
    const text = await screen.findByTestId("evidence-text");
    expect(text).toHaveTextContent("<script>alert(1)</script> Receipt total $9"); // shown, not run
    expect(text.querySelector("script")).toBeNull();
    expect(screen.queryByRole("link", { name: /new tab/ })).toBeNull();
    expect(screen.getByTestId("evidence-download")).toBeInTheDocument();
  });

  it("a file with no preview can still be downloaded", async () => {
    store.blob = new Blob(["PK"], { type: "application/zip" });
    await openIt(ev({ fileName: "bundle.zip", mime: "application/zip" }));
    expect(await screen.findByText(/no preview for this kind of file/)).toBeInTheDocument();
    expect(screen.getByTestId("evidence-download")).toHaveAttribute("download", "bundle.zip");
    expect(screen.queryByRole("link", { name: /new tab/ })).toBeNull();
  });

  it("says plainly when the file cannot be found", async () => {
    store.blob = undefined;
    await openIt(ev({}));
    expect(await screen.findByRole("alert")).toHaveTextContent("could not be opened");
    expect(screen.queryByTestId("evidence-download")).toBeNull();
  });

  it("lets go of the file when it is closed", async () => {
    store.blob = new Blob(["%PDF-1.4"], { type: "application/pdf" });
    await openIt(ev({}));
    await screen.findByTestId("evidence-pdf");
    fireEvent.click(screen.getByRole("button", { name: "Close" }));
    await waitFor(() => expect(screen.queryByTestId("evidence-viewer")).toBeNull());
    expect(revoked).toContain("blob:test/1");
  });
});
