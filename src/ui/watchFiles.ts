import { type ImportedRun, parseFit, parseGpx, parseTcx } from "../domain/activityFiles";

/**
 * Files in a ZIP (Garmin Connect's "Export Original" gives one). Reads the central directory,
 * inflates with the browser's DecompressionStream.
 */
async function unzip(bytes: Uint8Array): Promise<{ name: string; data: Uint8Array }[]> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let eocd = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 65557); i--) {
    if (view.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new Error("קובץ ZIP פגום");
  const count = view.getUint16(eocd + 10, true);
  let p = view.getUint32(eocd + 16, true);
  const out: { name: string; data: Uint8Array }[] = [];
  for (let n = 0; n < count; n++) {
    if (view.getUint32(p, true) !== 0x02014b50) break;
    const method = view.getUint16(p + 10, true);
    const size = view.getUint32(p + 20, true);
    const nameLen = view.getUint16(p + 28, true);
    const extraLen = view.getUint16(p + 30, true);
    const commentLen = view.getUint16(p + 32, true);
    const local = view.getUint32(p + 42, true);
    const name = new TextDecoder().decode(bytes.subarray(p + 46, p + 46 + nameLen));
    p += 46 + nameLen + extraLen + commentLen;
    const start = local + 30 + view.getUint16(local + 26, true) + view.getUint16(local + 28, true);
    const raw = bytes.subarray(start, start + size);
    if (method === 0) out.push({ name, data: raw });
    else if (method === 8) {
      const stream = new Blob([raw.slice()]).stream().pipeThrough(new DecompressionStream("deflate-raw"));
      out.push({ name, data: new Uint8Array(await new Response(stream).arrayBuffer()) });
    }
  }
  return out;
}

/** Runs in one file from the watch: .fit, .tcx, .gpx, or a .zip of those. */
export async function readWatchFile(name: string, bytes: Uint8Array): Promise<ImportedRun[]> {
  const lower = name.toLowerCase();
  if (lower.endsWith(".zip")) {
    const files = await unzip(bytes);
    const runs = await Promise.all(files.filter((f) => /\.(fit|tcx|gpx)$/i.test(f.name)).map((f) => readWatchFile(f.name, f.data)));
    return runs.flat();
  }
  if (lower.endsWith(".fit")) return parseFit(bytes);
  const text = new TextDecoder().decode(bytes);
  if (lower.endsWith(".tcx")) return parseTcx(text);
  if (lower.endsWith(".gpx")) return parseGpx(text);
  throw new Error(`${name}: סוג קובץ לא מוכר (אפשר ‎.fit ‎.zip ‎.tcx ‎.gpx)`);
}
