import { useEffect, useState } from "react";
import type { AccountApi, CoachEntry } from "../../storage/types";

/** Trainee: who is my coach, and choosing one from everyone who signed up as a coach. */
export function CoachPickerCard({ api }: { api: AccountApi }) {
  const [coach, setCoach] = useState<CoachEntry | null | undefined>(undefined);
  const [choosing, setChoosing] = useState(false);
  const [coaches, setCoaches] = useState<CoachEntry[] | null>(null);
  const [filter, setFilter] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => api.watchMyCoach(setCoach), [api]);
  useEffect(() => {
    if (!choosing || coaches) return;
    api.listCoaches().then(setCoaches, (e: Error) => setError(e.message));
  }, [api, choosing, coaches]);

  const pick = async (uid: string | null) => {
    setBusy(true);
    setError(null);
    try {
      await api.setCoach(uid);
      setChoosing(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "השמירה נכשלה");
    } finally {
      setBusy(false);
    }
  };

  const shown = (coaches ?? []).filter((c) => !filter.trim() || `${c.displayName} ${c.username}`.toLowerCase().includes(filter.trim().toLowerCase()));

  return (
    <section className="card stack">
      <h2>המאמן שלי</h2>
      {coach === undefined ? (
        <p className="muted" role="status">טוען…</p>
      ) : coach ? (
        <p>
          <strong>{coach.displayName}</strong> <span className="muted small">(<bdi dir="ltr">{coach.username}</bdi>)</span>
          <br />
          <span className="muted small">המאמן רואה את התוכנית והריצות שלך ויכול לעדכן אותן.</span>
        </p>
      ) : (
        <p>עוד לא בחרת מאמן. בוחרים מהרשימה, והמאמן יוכל לראות את התוכנית ולעדכן אותה.</p>
      )}
      {!choosing ? (
        <div className="row">
          <button type="button" className={coach ? "" : "primary"} onClick={() => setChoosing(true)}>{coach ? "החלפת מאמן" : "בחירת מאמן"}</button>
          {coach && (
            <button type="button" className="danger-link" disabled={busy} onClick={() => pick(null)}>הסרת המאמן</button>
          )}
        </div>
      ) : (
        <div className="stack">
          {coaches && coaches.length > 5 && (
            <input value={filter} onChange={(e) => setFilter(e.target.value)} placeholder="חיפוש לפי שם" aria-label="חיפוש מאמן" />
          )}
          {coaches === null && !error && <p className="muted" role="status">טוען את רשימת המאמנים…</p>}
          {coaches?.length === 0 && <p className="muted">עוד אין מאמנים רשומים.</p>}
          <ul className="coach-list">
            {shown.map((c) => (
              <li key={c.uid}>
                <button type="button" disabled={busy || c.uid === coach?.uid} onClick={() => pick(c.uid)}>
                  <strong>{c.displayName}</strong> <span className="muted small"><bdi dir="ltr">{c.username}</bdi></span>
                  {c.uid === coach?.uid && <span className="small"> · המאמן הנוכחי</span>}
                </button>
              </li>
            ))}
          </ul>
          <button type="button" className="link" onClick={() => setChoosing(false)}>ביטול</button>
        </div>
      )}
      {error && <p className="error" role="alert">{error}</p>}
    </section>
  );
}
