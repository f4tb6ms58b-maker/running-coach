import { useState } from "react";
import { copyText } from "../../ui/clipboard";

/** The shared page's link: runner and coach use the same one. */
export function ShareCard({ link, leave }: { link: string; leave: () => void }) {
  const [copied, setCopied] = useState<boolean | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const message = `תוכנית הריצה שלנו, מתעדכנת אצל שנינו:\n${link}`;
  return (
    <section className="card stack">
      <h2>שיתוף</h2>
      <p className="muted small">הרץ והמאמן פותחים את אותו קישור ורואים בדיוק אותו דבר. כל שינוי מופיע אצל השני מיד. מי שיש לו את הקישור יכול לראות ולשנות הכול, לכן שולחים אותו רק למי שצריך.</p>
      <input readOnly dir="ltr" value={link} onFocus={(e) => e.currentTarget.select()} aria-label="קישור משותף" />
      <div className="row">
        <button type="button" onClick={async () => setCopied(await copyText(link))}>{copied ? "הועתק ✓" : "העתקת קישור"}</button>
        <a className="button" href={`https://wa.me/?text=${encodeURIComponent(message)}`} target="_blank" rel="noopener noreferrer">שליחה בוואטסאפ</a>
      </div>
      {copied === false && <p className="small">ההעתקה נחסמה. סמנו את הקישור והעתיקו ידנית.</p>}
      {confirmLeave ? (
        <div className="row">
          <button type="button" onClick={leave}>כן, לצאת</button>
          <button type="button" onClick={() => setConfirmLeave(false)}>ביטול</button>
        </div>
      ) : (
        <button type="button" className="danger-link" onClick={() => setConfirmLeave(true)}>יציאה מהתוכנית במכשיר הזה (הנתונים נשארים, אפשר לחזור דרך הקישור)</button>
      )}
    </section>
  );
}
