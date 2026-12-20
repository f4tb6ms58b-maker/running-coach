import { useState } from "react";

/** First visit with the cloud on: start a new shared page, or open the link you were sent. */
export function StartShared({ create }: { create: () => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const start = async () => {
    setBusy(true);
    setError(null);
    try {
      await create();
    } catch (e) {
      setError(e instanceof Error ? e.message : "היצירה נכשלה");
      setBusy(false);
    }
  };
  return (
    <div className="setup-screen">
      <header className="hero">
        <p className="hero-kicker">צעד · מאמן ריצה אישי</p>
        <h1>תוכנית אימונים משותפת</h1>
        <p>דף אחד לרץ ולמאמן: כל אחד פותח את אותו קישור, רואה את אותם נתונים ויכול לשנות. כל שינוי מופיע אצל השני מיד.</p>
      </header>
      <section className="card stack">
        <button type="button" className="primary" onClick={start} disabled={busy}>{busy ? "יוצר…" : "התחלת תוכנית חדשה"}</button>
        {error && <p className="error" role="alert">{error}</p>}
        <p className="muted small">קיבלתם קישור? פתחו אותו ישירות, הוא מוביל לתוכנית הקיימת.</p>
      </section>
    </div>
  );
}
