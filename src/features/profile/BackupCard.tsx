import { useState } from "react";

interface Props {
  exportData: () => string;
  importData: (text: string) => void;
}

/** Data lives only in this browser, so this is how it moves to another device or survives a wipe. */
export function BackupCard({ exportData, importData }: Props) {
  const [exported, setExported] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [text, setText] = useState("");
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(null);

  const copy = async () => {
    const data = exportData();
    setExported(data);
    try {
      await navigator.clipboard.writeText(data);
      setCopied(true);
    } catch {
      setCopied(false); // the text is shown below to copy by hand
    }
  };

  const restore = () => {
    try {
      importData(text);
      setText("");
      setMessage({ ok: true, text: "הנתונים שוחזרו" });
    } catch (e) {
      setMessage({ ok: false, text: e instanceof Error ? e.message : "שחזור נכשל" });
    }
  };

  return (
    <section className="card stack">
      <h2>גיבוי ושחזור</h2>
      <p className="muted small">הנתונים נשמרים רק בדפדפן הזה. כדי לעבור למכשיר אחר, מעתיקים גיבוי ומדביקים אותו שם.</p>
      <button type="button" onClick={copy}>העתקת גיבוי</button>
      {exported && (
        <>
          <p className="small">{copied ? "הגיבוי הועתק. אפשר להדביק אותו בהודעה לעצמך." : "סמנו והעתיקו את הטקסט:"}</p>
          <textarea readOnly rows={3} value={exported} dir="ltr" onFocus={(e) => e.currentTarget.select()} aria-label="טקסט הגיבוי" />
        </>
      )}
      <label className="field">
        <span className="field-label">שחזור מגיבוי</span>
        <textarea id="restore-text" rows={3} dir="ltr" value={text} onChange={(e) => setText(e.target.value)} placeholder='{"version":1,...}' />
      </label>
      <button type="button" disabled={!text.trim()} onClick={restore}>שחזור (מחליף את הנתונים הקיימים)</button>
      {message && <p className={message.ok ? "ok" : "error"} role="status">{message.text}</p>}
    </section>
  );
}
