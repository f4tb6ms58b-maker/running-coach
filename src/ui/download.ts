export type SaveResult = "saved" | "declined" | "unsupported";

interface Downloads {
  save(file: { filename: string; data: Blob }): Promise<unknown>;
}
type ClaudeHost = { use?: (name: string) => Promise<unknown> };

/** File types the claude.ai preview frame may hand to the viewer. `.fit` is not one of them. */
const PREVIEW_ALLOWED = ["ics", "json", "txt", "csv"];

/**
 * Offer a generated file to the viewer. On the real site this is a plain download.
 * Inside the claude.ai preview, normal downloads are blocked, so the page's `downloads`
 * capability is used for the types it allows; anything else is "unsupported" there.
 */
export async function saveFile(filename: string, data: Uint8Array | string, mime: string): Promise<SaveResult> {
  const blob = new Blob([data as BlobPart], { type: mime });
  const host = (window as unknown as { claude?: ClaudeHost }).claude;
  if (host) {
    const ext = filename.split(".").pop()?.toLowerCase() ?? "";
    if (!host.use || !PREVIEW_ALLOWED.includes(ext)) return "unsupported";
    try {
      const downloads = (await host.use("downloads")) as Downloads | null;
      if (!downloads) return "unsupported";
      await downloads.save({ filename, data: blob });
      return "saved";
    } catch (e) {
      return (e as { code?: string })?.code === "declined" ? "declined" : "unsupported";
    }
  }
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
  return "saved";
}
