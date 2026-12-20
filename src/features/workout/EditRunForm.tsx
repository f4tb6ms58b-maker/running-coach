import { type FormEvent, useState } from "react";
import type { RunChanges } from "../../domain/planEdits";
import type { PlannedRun, RunType } from "../../domain/types";
import { Field } from "../../ui/Field";
import { RUN_TYPE_LABEL } from "../../ui/labels";

const TYPES = Object.keys(RUN_TYPE_LABEL) as RunType[];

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
  const [type, setType] = useState<RunType>(run?.type ?? "easy");
  const [distance, setDistance] = useState(String(run?.distanceKm ?? 5));
  const [day, setDay] = useState(run?.date ?? date);
  const [time, setTime] = useState(run?.time ?? "");
  const [note, setNote] = useState(run?.note ?? "");
  const [error, setError] = useState<string | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await onSave({ type, distanceKm: Number(distance), date: day, time, note });
    } catch (err) {
      setError(err instanceof Error ? err.message : "השמירה נכשלה");
    }
  };

  return (
    <form className="stack" onSubmit={submit}>
      <Field label="סוג אימון">
        <select id="edit-type" value={type} onChange={(e) => setType(e.target.value as RunType)}>
          {TYPES.map((t) => <option key={t} value={t}>{RUN_TYPE_LABEL[t]}</option>)}
        </select>
      </Field>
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
