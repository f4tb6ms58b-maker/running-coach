import { useState } from "react";
import { maskDuration } from "../../domain/pace";
import type { Athlete, Experience } from "../../domain/types";
import { Field } from "../../ui/Field";
import { EXPERIENCE_LABEL } from "../../ui/labels";
import { type AthleteFormState, athleteInitial, toAthlete, validateAthlete } from "./athleteFormState";

interface Props {
  athlete?: Athlete | null;
  athleteId: string;
  submitLabel: string;
  onSubmit: (athlete: Athlete) => Promise<void> | void;
  onCancel?: () => void;
}

/** General details about the runner. */
export function AthleteForm({ athlete, athleteId, submitLabel, onSubmit, onCancel }: Props) {
  const [s, setS] = useState<AthleteFormState>(() => athleteInitial(athlete));
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const set = <K extends keyof AthleteFormState>(key: K, value: AthleteFormState[K]) => setS((p) => ({ ...p, [key]: value }));

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    const err = validateAthlete(s);
    setError(err);
    if (err) return;
    setBusy(true);
    try {
      await onSubmit(toAthlete(s, athlete?.id ?? athleteId));
    } catch (e) {
      setError(e instanceof Error ? e.message : "השמירה נכשלה");
    } finally {
      setBusy(false);
    }
  };

  return (
    <form className="card stack setup-form" onSubmit={submit} noValidate>
      <h2>פרטים כלליים</h2>
      <Field label="שם">
        <input id="ath-name" value={s.name} onChange={(e) => set("name", e.target.value)} required maxLength={60} autoComplete="name" />
      </Field>
      <div className="grid-3">
        <Field label="גיל">
          <input id="ath-age" type="number" inputMode="numeric" min={8} max={99} value={s.age} onChange={(e) => set("age", e.target.value)} />
        </Field>
        <Field label='משקל (ק"ג)'>
          <input id="ath-weight" type="number" inputMode="decimal" value={s.weightKg} onChange={(e) => set("weightKg", e.target.value)} />
        </Field>
        <Field label='גובה (ס"מ)'>
          <input id="ath-height" type="number" inputMode="numeric" value={s.heightCm} onChange={(e) => set("heightCm", e.target.value)} />
        </Field>
      </div>
      <Field label="רמת ניסיון" group>
        <div className="segmented">
          {(Object.keys(EXPERIENCE_LABEL) as Experience[]).map((exp) => (
            <button type="button" key={exp} className={s.experience === exp ? "active" : ""} aria-pressed={s.experience === exp} onClick={() => set("experience", exp)}>
              {EXPERIENCE_LABEL[exp]}
            </button>
          ))}
        </div>
      </Field>
      <fieldset className="stack base-run">
        <legend>ריצה או מרוץ אחרון במאמץ מלא <span className="muted small">(לא חובה)</span></legend>
        <p className="muted small">כל מרחק: מבחן 3 ק"מ, מרוץ 10 ק"מ, חצי מרתון… ממנו מחושבים הכושר והקצבים. בלי זה הם מוערכים מניסיון, גיל ומשקל.</p>
        <div className="grid-2">
          <Field label='מרחק (ק"מ)'>
            <input id="ath-base-km" type="number" inputMode="decimal" min={1} max={100} step="0.1" value={s.baseKm} onChange={(e) => set("baseKm", e.target.value)} placeholder="5" />
          </Field>
          <Field label="זמן" hint="25:30 או 1:52:10">
            <input id="ath-base-time" inputMode="numeric" dir="ltr" value={s.baseTime} onChange={(e) => set("baseTime", maskDuration(e.target.value))} placeholder="25:30" />
          </Field>
        </div>
      </fieldset>
      <Field label="הערות">
        <textarea id="ath-notes" rows={2} maxLength={2000} value={s.notes} onChange={(e) => set("notes", e.target.value)} placeholder="פציעות, ימים פנויים, מטרות…" />
      </Field>
      {error && <p className="error" role="alert">{error}</p>}
      <div className="actions">
        <button type="submit" className="primary" disabled={busy}>{busy ? "שומר…" : submitLabel}</button>
        {onCancel && <button type="button" onClick={onCancel}>ביטול</button>}
      </div>
    </form>
  );
}
