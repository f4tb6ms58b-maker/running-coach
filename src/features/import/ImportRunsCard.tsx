import { useEffect, useRef, useState } from "react";
import type { ImportedRun } from "../../domain/activityFiles";
import type { CoachModel } from "../../domain/coachModel";
import { formatPaceRange } from "../../domain/pace";
import { planImport } from "../../domain/runImport";
import type { CompletedRun, TrainingPlan } from "../../domain/types";
import type { AthleteActions } from "../../state/useAthleteData";
import { prefs } from "../../storage/storage";
import { fetchIntervalsRuns, intervalsKey } from "../../ui/intervals";
import { readWatchFile } from "../../ui/watchFiles";

interface Props {
  plan: TrainingPlan;
  completed: CompletedRun[];
  model: CoachModel;
  actions: AthleteActions;
  /** Sync from intervals.icu on its own when the screen opens (the trainee's own device). */
  autoSync?: boolean;
}

const LAST_SYNC = "icuLastSync";
const AUTO_EVERY_MS = 30 * 60 * 1000;

/**
 * Runs from the Garmin watch into the log: automatically through intervals.icu, or from a
 * file exported from Garmin Connect. Logged runs update fitness, and with it the paces.
 */
export function useWatchImport({ plan, completed, model, actions, autoSync }: Props) {
  const [busy, setBusy] = useState(false);
  const [status, setStatus] = useState<string | null>(null);
  /** Fitness and threshold pace before the last import, to say whether the paces changed. */
  const [before, setBefore] = useState<{ vdot: number; threshold: string } | null>(null);
  const file = useRef<HTMLInputElement>(null);
  const connected = !!intervalsKey.get();
  const latest = useRef({ completed, plan });
  useEffect(() => {
    latest.current = { completed, plan };
  }, [completed, plan]);

  const save = async (runs: ImportedRun[], from: string) => {
    const { add, duplicates } = planImport(runs, latest.current.completed, latest.current.plan.runs);
    setBefore(add.length ? { vdot: model.fitness.vdot, threshold: formatPaceRange(model.paces.zones.threshold) } : null);
    if (add.length) await actions.importRuns(add, from);
    const skipped = duplicates === 1 ? " (אחת כבר הייתה ביומן)" : duplicates ? ` (${duplicates} כבר היו ביומן)` : "";
    setStatus(add.length ? `${add.length === 1 ? "יובאה ריצה אחת" : `יובאו ${add.length} ריצות`}${skipped}.` : runs.length ? `אין ריצות חדשות${skipped}.` : "לא נמצאו ריצות.");
  };

  const sync = async (quiet = false) => {
    setBusy(true);
    const res = await fetchIntervalsRuns(model.today);
    if (res.ok) {
      prefs.set(LAST_SYNC, String(Date.now()));
      await save(res.runs, "Garmin (intervals.icu)").catch((e: Error) => setStatus(`השמירה נכשלה: ${e.message}`));
    } else if (!quiet) setStatus(res.message);
    setBusy(false);
  };

  const onFiles = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    setStatus(null);
    try {
      const runs: ImportedRun[] = [];
      for (const f of Array.from(files)) runs.push(...(await readWatchFile(f.name, new Uint8Array(await f.arrayBuffer()))));
      await save(runs, "קובץ מהשעון");
    } catch (e) {
      setStatus(e instanceof Error ? e.message : "הקריאה נכשלה");
    }
    setBusy(false);
    if (file.current) file.current.value = "";
  };

  useEffect(() => {
    if (!autoSync || !connected) return;
    const last = Number(prefs.get(LAST_SYNC) ?? 0);
    if (Date.now() - last < AUTO_EVERY_MS) return;
    // After this render, and only once even when React runs the effect twice in development.
    const timer = setTimeout(() => {
      prefs.set(LAST_SYNC, String(Date.now()));
      void sync(true);
    }, 0);
    return () => clearTimeout(timer);
    // Once per screen visit.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const paceNote = before
    ? model.fitness.vdot > before.vdot + 0.05
      ? `הכושר עלה, והקצבים עודכנו: קצב סף ${before.threshold} ← ${formatPaceRange(model.paces.zones.threshold)}.`
      : "הקצבים לא השתנו: הריצות האלה לא הראו כושר גבוה מהקודם."
    : null;

  return { busy, status, paceNote, connected, sync, onFiles, file, imported: before !== null, clear: () => { setStatus(null); setBefore(null); } };
}

/** Quietly syncs from intervals.icu when the app opens, and says what came in. */
export function AutoImportNotice(props: Omit<Props, "autoSync">) {
  const w = useWatchImport({ ...props, autoSync: true });
  if (!w.imported || !w.status) return null;
  return (
    <p className="notice import-notice" role="status">
      ⌚ {w.status} {w.paceNote} <button type="button" className="link inline" onClick={w.clear}>סגירה</button>
    </p>
  );
}

export function ImportRunsCard(props: Props) {
  const { busy, status, paceNote, connected, sync, onFiles, file } = useWatchImport(props);
  return (
    <section className="card stack" id="import-runs">
      <h2>ייבוא ריצות מהשעון</h2>
      <p className="muted small">
        ריצות שמגיעות מהגרמין נרשמות ביומן ומשויכות לאימון של אותו יום. כל ריצה, וגם הקטע המהיר בתוכה, מעדכנת אוטומטית את הכושר ואת הקצבים המומלצים.
      </p>
      {connected ? (
        <>
          <button type="button" className="primary" disabled={busy} onClick={() => sync()}>{busy ? "מייבא…" : "סנכרון מ-Garmin (דרך intervals.icu)"}</button>
          <p className="muted small">מחובר. הסנכרון רץ גם לבד כשפותחים את האפליקציה במכשיר הזה (30 הימים האחרונים).</p>
        </>
      ) : (
        <p className="muted small">לסנכרון אוטומטי: מחברים את intervals.icu בפרופיל (בכרטיס "שליחה ישירה ל-Garmin").</p>
      )}
      <label className="file-pick">
        <input ref={file} type="file" multiple accept=".fit,.zip,.tcx,.gpx" disabled={busy} onChange={(e) => onFiles(e.target.files)} />
        <span>{busy ? "קורא…" : "בחירת קובץ מהשעון"}</span>
      </label>
      <details className="howto">
        <summary>איך מורידים קובץ מ-Garmin Connect?</summary>
        <ol>
          <li>באתר Garmin Connect פותחים את הריצה.</li>
          <li>בתפריט ⚙️ (למעלה מימין): <bdi dir="ltr">Export Original</bdi> (קובץ ZIP), או <bdi dir="ltr">Export to TCX / GPX</bdi>.</li>
          <li>בוחרים כאן את הקובץ שירד. אפשר כמה קבצים בבת אחת.</li>
        </ol>
      </details>
      {status && <p className="small" role="status">{status} {paceNote}</p>}
    </section>
  );
}
