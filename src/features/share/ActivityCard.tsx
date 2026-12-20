import { useEffect, useState } from "react";
import { prefs } from "../../storage/storage";
import type { ActivityItem, ActivityLog } from "../../storage/types";

const WHO_PRESETS = ["הרץ", "המאמן"];

function ago(at: number | null, now: number): string {
  if (at === null) return "עכשיו";
  const min = Math.round((now - at) / 60000);
  if (min < 1) return "עכשיו";
  if (min < 60) return `לפני ${min} דק'`;
  const h = Math.round(min / 60);
  if (h < 24) return `לפני ${h === 1 ? "שעה" : `${h} שעות`}`;
  const d = Math.round(h / 24);
  return d === 1 ? "אתמול" : `לפני ${d} ימים`;
}

/** Shared page: who changed what, with what is new since you last looked. */
export function ActivityCard({ log, athleteId }: { log: ActivityLog; athleteId: string }) {
  const [items, setItems] = useState<ActivityItem[] | null>(null);
  const [who, setWho] = useState(() => log.author ?? prefs.get("who"));
  const [custom, setCustom] = useState("");
  const seenKey = `activitySeen.${athleteId}`;
  const [seen, setSeen] = useState(() => Number(prefs.get(seenKey) ?? 0));
  const [all, setAll] = useState(false);

  // "5 minutes ago" moves on by itself.
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => log.subscribe(setItems), [log]);

  const choose = (name: string) => {
    const n = name.trim().slice(0, 30);
    if (!n) return;
    prefs.set("who", n);
    setWho(n);
  };

  if (!who) {
    return (
      <section className="card stack">
        <h2>מי משתמש בטלפון הזה?</h2>
        <p className="muted small">כך השני יראה מי שינה מה בתוכנית המשותפת.</p>
        <div className="row">
          {WHO_PRESETS.map((p) => <button key={p} type="button" onClick={() => choose(p)}>{p}</button>)}
        </div>
        <div className="row">
          <input value={custom} onChange={(e) => setCustom(e.target.value)} maxLength={30} placeholder="או שם אחר" aria-label="שם" />
          <button type="button" disabled={!custom.trim()} onClick={() => choose(custom)}>שמירה</button>
        </div>
      </section>
    );
  }

  // An entry without a server time yet was written a moment ago: newer than anything seen.
  const isNew = (i: ActivityItem) => i.who !== who && (i.at ?? Infinity) > seen;
  const fresh = items?.filter(isNew).length ?? 0;
  const shown = (items ?? []).slice(0, all ? 30 : 5);

  return (
    <section className="card stack">
      <div className="row-between">
        <h2>עדכונים {fresh > 0 && <span className="badge badge-fast">{fresh} חדשים</span>}</h2>
        {fresh > 0 && (
          <button type="button" className="link" onClick={() => { const t = Date.now(); prefs.set(seenKey, String(t)); setSeen(t); }}>סימון כנקרא</button>
        )}
      </div>
      {items === null && <p className="muted small" role="status">טוען…</p>}
      {items?.length === 0 && <p className="muted small">כאן יופיעו שינויים שהמתאמן והמאמן עושים בתוכנית.</p>}
      <ul className="activity">
        {shown.map((i) => (
          <li key={i.id} className={isNew(i) ? "is-new" : ""}>
            <strong>{i.who === who ? "אתה" : i.who}</strong> {i.text}
            <span className="muted small"> · {ago(i.at, now)}</span>
          </li>
        ))}
      </ul>
      {(items?.length ?? 0) > 5 && <button type="button" className="link" onClick={() => setAll(!all)}>{all ? "פחות" : "עוד עדכונים"}</button>}
      {!log.author && <p className="muted small">אתה מופיע כ"{who}". <button type="button" className="link inline" onClick={() => { prefs.set("who", null); setWho(null); }}>שינוי</button></p>}
    </section>
  );
}
