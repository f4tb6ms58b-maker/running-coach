import { type ReactNode, useState } from "react";
import type { Athlete, TrainingPlan } from "../../domain/types";
import type { AthleteActions } from "../../state/useAthleteData";
import type { LocalExtras } from "../../storage/types";
import type { CoachModel } from "../../domain/coachModel";
import { CalendarCard } from "../connect/CalendarCard";
import { InstallCard } from "../connect/InstallCard";
import { IntervalsCard } from "../connect/IntervalsCard";
import { GarminCard } from "../garmin/GarminCard";
import type { GarminProvider } from "../../integrations/garmin/types";
import { daysBetween } from "../../domain/dates";
import { goalLabel } from "../../ui/labels";
import { ScreenHero } from "../../ui/ScreenHero";
import { AthleteForm } from "../setup/AthleteForm";
import { PlanForm } from "../setup/PlanForm";
import { AthleteFacts } from "./AthleteFacts";
import { BackupCard } from "./BackupCard";
import { PlanFacts } from "./PlanFacts";

interface Props {
  athlete: Athlete;
  plan: TrainingPlan;
  model: CoachModel;
  actions: AthleteActions;
  extras?: LocalExtras;
  /** Account and coach cards (signed in), or the coach's tools for this trainee. */
  accountCards?: ReactNode;
  /** Garmin for this athlete, when the build has it; the coach sees it without connecting. */
  garmin?: GarminProvider;
  canConnectGarmin: boolean;
  onShowIntro: () => void;
}

export function ProfileView({ athlete, plan, model, actions, extras, accountCards, garmin, canConnectGarmin, onShowIntro }: Props) {
  const [editing, setEditing] = useState<"details" | "plan" | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);

  const goal = goalLabel(plan.settings.goalDistanceKm);
  const daysLeft = daysBetween(model.today, model.endDate);

  if (editing === "plan") {
    return (
      <div className="screen">
        <ScreenHero title="עדכון התוכנית" />
        <p className="notice">האימונים מהיום והלאה נבנים מחדש לפי מה שתבחרו (שינויים ידניים בהם יוחלפו). מה שכבר עבר וריצות שתועדו נשמרים.</p>
        <PlanForm settings={plan.settings} currentWeeklyKm={athlete.currentWeeklyKm} vdot={model.fitness.vdot} onSubmit={async (s) => { await actions.buildPlan(athlete, s); setEditing(null); }} onCancel={() => setEditing(null)} />
      </div>
    );
  }

  return (
    <div className="screen">
      <ScreenHero
        title={athlete.name}
        stats={[
          goal.endsWith(' ק"מ') ? { label: 'ק"מ, המטרה', value: goal.slice(0, -4) } : { label: "המטרה", value: goal },
          ...(daysLeft > 0 ? [{ label: "ימים ליעד", value: daysLeft }] : []),
          { label: "אימונים בשבוע", value: plan.settings.weeklyTypes.length },
        ]}
      />
      <div className="masonry">
        {editing === "details" ? (
          <AthleteForm athlete={athlete} athleteId={athlete.id} submitLabel="שמירה" onSubmit={async (a) => { await actions.saveProfile(a); setEditing(null); }} onCancel={() => setEditing(null)} />
        ) : (
          <AthleteFacts athlete={athlete} onEdit={() => setEditing("details")} />
        )}
        <PlanFacts plan={plan} onRebuild={() => setEditing("plan")} />
        {accountCards}
        {garmin && <GarminCard garmin={garmin} actions={actions} canConnect={canConnectGarmin} />}
        <CalendarCard plan={plan} model={model} />
        <IntervalsCard plan={plan} model={model} />
        <InstallCard />
        <button type="button" className="link" onClick={onShowIntro}>איך האפליקציה עובדת? (הסבר קצר)</button>
        {extras && <>
            <BackupCard exportData={extras.exportData} importData={extras.importData} />
            <section className="card stack">
              <h2>איפוס</h2>
              {confirmReset ? (
                <div className="row">
                  <button type="button" className="danger" onClick={extras.clearAll}>כן, למחוק הכול</button>
                  <button type="button" onClick={() => setConfirmReset(false)}>ביטול</button>
                </div>
              ) : (
                <button type="button" className="danger-link" onClick={() => setConfirmReset(true)}>מחיקת כל הנתונים במכשיר הזה</button>
              )}
            </section>
        </>}
      </div>
    </div>
  );
}
