import { useState } from "react";
import type { AccountApi } from "../../storage/types";

/**
 * Plans made before accounts lived behind a shared link. If this device opened one, offer to
 * move it into the account; any link can also be pasted.
 */
export function LegacyImportCard({ api, hasPlan, onDone }: { api: AccountApi; hasPlan: boolean; onDone?: () => void }) {
  const [found] = useState(() => api.legacyLinkId());
  const [manual, setManual] = useState(false);
  const [link, setLink] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [done, setDone] = useState(false);
  const [hidden, setHidden] = useState(false);

  const run = async (linkOrId: string) => {
    setBusy(true);
    setError(null);
    try {
      await api.importLegacy(linkOrId);
      setDone(true);
      onDone?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : "ההעברה נכשלה");
    } finally {
      setBusy(false);
    }
  };

  if (hidden) return null;
  if (done) return <p className="notice">התוכנית הועברה לחשבון שלך ✓</p>;

  if (found && !manual) {
    return (
      <section className="card stack">
        <h2>יש לך תוכנית מהקישור הקודם</h2>
        <p>בטלפון הזה נפתח בעבר קישור לתוכנית משותפת. אפשר להעביר אותה לחשבון: הפרטים, התוכנית והריצות שתיעדת.</p>
        {hasPlan && <p className="notice">שימו לב: זה יחליף את התוכנית שכבר יש בחשבון.</p>}
        {error && <p className="error" role="alert">{error}</p>}
        <div className="row">
          <button type="button" className="primary" disabled={busy} onClick={() => run(found)}>{busy ? "מעביר…" : "העברה לחשבון"}</button>
          <button type="button" className="link" onClick={() => { api.dismissLegacy(); setHidden(true); }}>לא, תודה</button>
        </div>
      </section>
    );
  }

  if (!manual) {
    return <button type="button" className="link" onClick={() => setManual(true)}>יש לי קישור לתוכנית מהגרסה הקודמת</button>;
  }
  return (
    <section className="card stack">
      <h2>העברת תוכנית מקישור</h2>
      <p className="muted small">מדביקים את הקישור הישן (עם ‎?p=…‎). הפרטים, התוכנית והריצות יועברו לחשבון הזה.</p>
      {hasPlan && <p className="notice">זה יחליף את התוכנית שכבר יש בחשבון.</p>}
      <input value={link} onChange={(e) => setLink(e.target.value)} dir="ltr" placeholder="https://…/running-coach/?p=…" aria-label="קישור ישן" />
      {error && <p className="error" role="alert">{error}</p>}
      <div className="row">
        <button type="button" className="primary" disabled={busy || !link.trim()} onClick={() => run(link)}>{busy ? "מעביר…" : "העברה"}</button>
        <button type="button" className="link" onClick={() => setManual(false)}>ביטול</button>
      </div>
    </section>
  );
}
