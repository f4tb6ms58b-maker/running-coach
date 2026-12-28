import { type FormEvent, useState } from "react";
import type { RunChanges } from "../../domain/planEdits";
import { LONG_INFO, LONG_STYLES, QUALITY_SESSIONS, SESSION_INFO } from "../../domain/qualitySessions";
import type { LongStyle, PlannedRun, QualitySession, RunType } from "../../domain/types";
import { Field } from "../../ui/Field";
import { useUnsaved } from "../../ui/unsaved";
import { RUN_TYPES, RUN_TYPE_LABEL } from "../../ui/labels";

interface Props {
  /** The workout to change; omit to add a new one. */
  run?: PlannedRun;
  date: string;
  submitLabel: string;
  onSave: (changes: Required<Pick<RunChanges, "date" | "type" | "distanceKm">> & RunChanges) => Promise<void> | void;
  onDelete?: () => void;
}

/** Type, distance, day, time of day and a note for one planned workout. */
export function EditRunForm({ run, date, submitLabel, onSave, onDelete }: Props) {
  const [type, setType] = useState<RunType>(run?.type ?? "recovery");
  const [session, setSession] = useState<QualitySession>(run?.session ?? "tempo");
  const [longStyle, setLongStyle] = useState<LongStyle>(run?.longStyle ?? "easy");
  const [distance, setDistance] = useState(String(run?.distanceKm ?? 5));
  const [day, setDay] = useState(run?.date ?? date);
  const [time, setTime] = useState(run?.time ?? "");
  const [note, setNote] = useState(run?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const values = JSON.stringify([type, session, longStyle, distance, day, time, note]);
  const [saved, setSaved] = useState(values);
  useUnsaved(values !== saved);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await onSave({ type, session: type === "quality" ? session : undefined, longStyle: type === "long" ? longStyle : undefined, distanceKm: Number(distance), date: day, time, note });
      setSaved(values);
    } catch (err) {
      setError(err instanceof Error ? err.message : "השמירה נכשלה");
    }
  };

  return (
    <form className="stack" onSubmit={submit}>
      <Field label="סוג אימון">
        <select id="edit-type" value={type} onChange={(e) => setType(e.target.value as RunType)}>
          {RUN_TYPES.map((t) => <option key={t} value={t}>{RUN_TYPE_LABEL[t]}</option>)}
        </select>
      </Field>
      {type === "quality" && (
        <Field label="אימון האיכות" hint={SESSION_INFO[session].about}>
          <select id="edit-session" value={session} onChange={(e) => setSession(e.target.value as QualitySession)}>
            {QUALITY_SESSIONS.map((q) => <option key={q} value={q}>{SESSION_INFO[q].label}</option>)}
          </select>
        </Field>
      )}
      {type === "long" && !run?.race && (
        <Field label="סגנון הריצה הארוכה" hint={LONG_INFO[longStyle].about}>
          <select id="edit-long" value={longStyle} onChange={(e) => setLongStyle(e.target.value as LongStyle)}>
            {LONG_STYLES.map((l) => <option key={l} value={l}>{LONG_INFO[l].label}</option>)}
          </select>
        </Field>
      )}
      <div className="grid-2">
        <Field label='מרחק (ק"מ)'>
          <input id="edit-km" type="number" inputMode="decimal" min="0.5" max="100" step="0.1" value={distance} onChange={(e) => setDistance(e.target.value)} required />
        </Field>
        <Field label="תאריך">
          <input id="edit-date" type="date" value={day} onChange={(e) => setDay(e.target.value)} required />
        </Field>
        <Field label="שעה" hint="אופציונלי">
          <input id="edit-time" type="time" value={time} onChange={(e) => setTime(e.target.value)} />
        </Field>
      </div>
      <Field label="הערה" hint="אופציונלי">
        <input id="edit-note" type="text" maxLength={500} value={note} onChange={(e) => setNote(e.target.value)} placeholder="למשל: בפארק, עם חבר" />
      </Field>
      {error && <p className="error" role="alert">{error}</p>}
      <button type="submit" className="primary">{submitLabel}</button>
      {onDelete && (
        confirmDelete ? (
          <div className="row">
            <button type="button" className="danger" onClick={onDelete}>כן, למחוק את האימון</button>
            <button type="button" onClick={() => setConfirmDelete(false)}>ביטול</button>
          </div>
        ) : (
          <button type="button" className="danger-link" onClick={() => setConfirmDelete(true)}>מחיקת האימון מהתוכנית</button>
        )
      )}
    </form>
  );
}
