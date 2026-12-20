import { useState } from "react";
import { baselineFitness } from "../../domain/fitnessEstimate";
import type { Athlete, PlanSettings } from "../../domain/types";
import { AthleteFacts } from "../profile/AthleteFacts";
import { AthleteForm } from "../setup/AthleteForm";
import { PlanForm } from "../setup/PlanForm";

interface Props {
  athlete: Athlete | null;
  athleteId: string;
  onSaveProfile: (a: Athlete) => Promise<void>;
  onBuild: (a: Athlete, s: PlanSettings) => Promise<void>;
}

/** First run: a few details about you, then the goal and the plan. */
export function Setup({ athlete, athleteId, onSaveProfile, onBuild }: Props) {
  const [editing, setEditing] = useState(false);
  const thenTop = (p: Promise<void>) => p.then(() => scrollTo(0, 0));

  if (!athlete) {
    return (
      <div className="screen">
        <header className="hero">
          <p className="hero-kicker">צעד · מאמן ריצה אישי</p>
          <h1>נעים להכיר!</h1>
          <p>כמה פרטים כלליים עליך, ואחר כך בוחרים מטרה ובונים תוכנית.</p>
        </header>
        <AthleteForm athleteId={athleteId} submitLabel="המשך" onSubmit={(a) => thenTop(onSaveProfile(a))} />
      </div>
    );
  }

  return (
    <div className="screen">
      <header className="hero">
        <p className="hero-kicker">היי {athlete.name}</p>
        <h1>בונים את התוכנית</h1>
        <p>בוחרים מטרה (ואם יש, מרוץ ותאריך), טווח ק"מ שבועי וכמה אימונים בשבוע. אפשר לשנות הכול גם אחר כך.</p>
      </header>
      <div className="cols">
        <div className="col">
          {editing ? (
            <AthleteForm athlete={athlete} athleteId={athlete.id} submitLabel="שמירה" onSubmit={async (a) => { await onSaveProfile(a); setEditing(false); }} onCancel={() => setEditing(false)} />
          ) : (
            <AthleteFacts athlete={athlete} onEdit={() => setEditing(true)} />
          )}
        </div>
        <div className="col"><PlanForm currentWeeklyKm={athlete.currentWeeklyKm} vdot={baselineFitness(athlete).vdot} onSubmit={(s) => thenTop(onBuild(athlete, s))} /></div>
      </div>
    </div>
  );
}
