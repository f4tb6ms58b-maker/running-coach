import { useEffect, useState } from "react";
import type { GarminProvider } from "../../integrations/garmin/types";
import type { AthleteActions } from "../../state/useAthleteData";
import { useGarmin } from "../../state/useGarmin";
import { mockGarminFailing } from "../../storage/storage";
import { CONNECT_OUTCOME, ago, connectionLine, missingPermissions } from "./labels";

interface Props {
  garmin: GarminProvider;
  actions: AthleteActions;
  /** Only the trainee connects their own Garmin; their coach sees where it stands. */
  canConnect: boolean;
}

/** Reads ?garmin=<outcome> left by the way back from Garmin's consent page, once, and clears it. */
function takeOutcome(): string | null {
  const url = new URL(location.href);
  const outcome = url.searchParams.get("garmin");
  if (!outcome) return null;
  url.searchParams.delete("garmin");
  history.replaceState(history.state, "", url);
  return outcome;
}

/** Connect Garmin Connect: workouts go to the watch's calendar, runs come back to the log. */
export function GarminCard({ garmin, actions, canConnect }: Props) {
  const { connection } = useGarmin(garmin);
  const [outcome] = useState(takeOutcome);
  const [busy, setBusy] = useState<"connect" | "disconnect" | "sync" | null>(null);
  const [message, setMessage] = useState<{ ok: boolean; text: string } | null>(() => (outcome ? CONNECT_OUTCOME[outcome] ?? CONNECT_OUTCOME.failed : null));
  const [confirmOff, setConfirmOff] = useState(false);
  const [failing, setFailing] = useState(mockGarminFailing.get);
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(t);
  }, []);

  const run = async (kind: NonNullable<typeof busy>, work: () => Promise<string | null>) => {
    setBusy(kind);
    setMessage(null);
    try {
      const text = await work();
      if (text) setMessage({ ok: true, text });
    } catch (e) {
      setMessage({ ok: false, text: (e as Error).message });
    } finally {
      setBusy(null);
    }
  };
  // Live leaves the page for Garmin's consent screen; the message comes on the way back.
  const connect = () =>
    run("connect", async () => {
      await garmin.connect();
      return garmin.mode === "mock" ? CONNECT_OUTCOME.connected.text : null;
    });
  const disconnect = () => {
    setConfirmOff(false);
    void run("disconnect", async () => {
      await garmin.disconnect();
      return "Garmin נותק. הריצות שכבר נכנסו נשארות ביומן.";
    });
  };
  const sync = () => run("sync", async () => {
    const added = await actions.syncGarmin();
    return added ? `נוספו ${added === 1 ? "ריצה אחת" : `${added} ריצות`} ליומן.` : "אין ריצות חדשות.";
  });

  const connected = connection?.status === "connected";
  const warnings = connection ? missingPermissions(connection) : [];
  return (
    <section className="card stack" aria-busy={!connection || !!busy}>
      <div className="row-between">
        <h2>Garmin Connect</h2>
        {garmin.mode === "mock" && <span className="badge badge-mock">מצב הדגמה</span>}
      </div>
      {!connection ? (
        <p className="muted small">בודק חיבור…</p>
      ) : (
        <>
          <p className={connected ? "ok small" : "small"}>
            {connectionLine(connection)}
            {connected && connection.lastSyncAt && <span className="muted"> · ריצה אחרונה התקבלה {ago(connection.lastSyncAt, now)}</span>}
          </p>
          {warnings.map((w) => <p key={w} className="notice small">{w}</p>)}
          {!connected && (
            <p className="muted small">
              {canConnect
                ? "מחברים פעם אחת: אימונים שתשלחו יופיעו בלוח השעון, וריצות מהשעון ייכנסו ליומן לבד, משויכות לאימון של אותו יום."
                : "רק המתאמן יכול לחבר את ה-Garmin שלו. אחרי שיחבר, תוכלו לשלוח אימונים לשעון שלו."}
            </p>
          )}
          {canConnect && !connected && (
            <button type="button" className="primary" onClick={connect} disabled={!!busy}>
              {busy === "connect" ? "מתחבר…" : connection.status === "token_expired" ? "התחברות מחדש ל-Garmin" : "חיבור ל-Garmin"}
            </button>
          )}
          {connected && garmin.syncNow && (
            <button type="button" onClick={sync} disabled={!!busy}>{busy === "sync" ? "בודק…" : "בדיקת ריצות חדשות מהשעון"}</button>
          )}
          {connected && garmin.mode === "live" && <p className="muted small">ריצות חדשות מגיעות לבד, כמה דקות אחרי שהשעון מסתנכרן.</p>}
          {canConnect && connected && (confirmOff ? (
            <div className="row">
              <button type="button" className="danger" onClick={disconnect} disabled={!!busy}>כן, לנתק</button>
              <button type="button" onClick={() => setConfirmOff(false)}>ביטול</button>
            </div>
          ) : (
            <button type="button" className="danger-link" onClick={() => setConfirmOff(true)} disabled={!!busy}>
              {busy === "disconnect" ? "מנתק…" : "ניתוק מ-Garmin"}
            </button>
          ))}
        </>
      )}
      {message && <p className={`small ${message.ok ? "ok" : "error"}`} role={message.ok ? "status" : "alert"}>{message.text}</p>}
      {garmin.mode === "mock" && (
        <label className="check small">
          <input type="checkbox" checked={failing} onChange={(e) => { mockGarminFailing.set(e.target.checked); setFailing(e.target.checked); }} />
          לדמות תקלה ב-Garmin (לבדיקת הודעות השגיאה)
        </label>
      )}
    </section>
  );
}
