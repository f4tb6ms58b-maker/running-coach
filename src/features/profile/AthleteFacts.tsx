import type { Athlete } from "../../domain/types";
import { EXPERIENCE_LABEL } from "../../ui/labels";

export function AthleteFacts({ athlete, onEdit }: { athlete: Athlete; onEdit?: () => void }) {
  const rows: [string, string][] = [
    ["שם", athlete.name],
    ["גיל", athlete.age ? String(athlete.age) : "–"],
    ["משקל", athlete.weightKg ? `${athlete.weightKg} ק"ג` : "–"],
    ["גובה", athlete.heightCm ? `${athlete.heightCm} ס"מ` : "–"],
    ["ניסיון", EXPERIENCE_LABEL[athlete.experience]],
    ['ק"מ בשבוע', String(athlete.currentWeeklyKm)],
    ['5 ק"מ אחרון', athlete.best5kMin ? `${athlete.best5kMin} דק'` : "–"],
  ];
  return (
    <section className="card stack">
      <h2>פרטים כלליים</h2>
      <dl className="facts">
        {rows.map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}
      </dl>
      {athlete.notes && <p className="notice">{athlete.notes}</p>}
      {onEdit && <button type="button" onClick={onEdit}>עריכת הפרטים</button>}
    </section>
  );
}
