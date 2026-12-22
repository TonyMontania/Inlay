// Saves bytes through a native dialog in Tauri, or as a download in a plain browser.
import { inTauri } from "./albums";

export function savePng(bytes: Uint8Array, suggested: string): Promise<string | null> {
  return saveBytes(bytes, suggested, "PNG", "image/png");
}

export async function saveBytes(bytes: Uint8Array, suggested: string, kind: string, mime: string): Promise<string | null> {
  const ext = suggested.split(".").pop() ?? "";
  if (inTauri) {
    const { save } = await import("@tauri-apps/plugin-dialog");
    const { invoke } = await import("@tauri-apps/api/core");
    const path = await save({ defaultPath: suggested, filters: [{ name: kind, extensions: [ext] }] });
    if (!path) return null;
    await invoke("save_bytes", bytes, { headers: { "x-path": encodeURIComponent(path) } });
    return path;
  }
  const blob = new Blob([bytes as BlobPart], { type: mime });
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = suggested;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  return suggested;
}
