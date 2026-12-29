import type { CoachModel } from "../../domain/coachModel";
import { formZone } from "../../domain/performance";
import { FORM_ZONE } from "../../ui/labels";
import { InfoTip } from "../../ui/InfoTip";
import { StatTile } from "../../ui/StatTile";

export function FormCard({ model, onMore }: { model: CoachModel; onMore: () => void }) {
  const load = model.load;
  if (!load) return null;
  const zone = formZone(load.form);
  const signed = (n: number) => (n > 0 ? `+${Math.round(n)}` : String(Math.round(n)));
  return (
    <section className="card stack form-card">
      <div className="row-between">
        <h2>מצב גופני</h2>
        <button type="button" className="link" onClick={onMore}>לגרף ←</button>
      </div>
      <div className="stats">
        <StatTile label={<>כושר <InfoTip term="fitness" /></>} value={Math.round(load.fitness)} sub="עומס 6 שבועות" />
        <StatTile label={<>עייפות <InfoTip term="fatigue" /></>} value={Math.round(load.fatigue)} sub="עומס שבוע" />
        <StatTile label={<>רעננות <InfoTip term="form" /></>} value={<bdi dir="ltr">{signed(load.form)}</bdi>} sub={FORM_ZONE[zone].title} />
      </div>
      <p className={`zone zone-${zone}`}><strong>{FORM_ZONE[zone].title}:</strong> {FORM_ZONE[zone].hint}</p>
    </section>
  );
}
