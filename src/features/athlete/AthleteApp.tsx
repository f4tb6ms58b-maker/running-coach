import { type ReactNode, useCallback, useState } from "react";
import { useAthleteData } from "../../state/useAthleteData";
import type { AccountApi, AthleteStore, LocalExtras } from "../../storage/types";
import { AccountCard } from "../account/AccountCard";
import { CoachPickerCard } from "../account/CoachPickerCard";
import { LegacyImportCard } from "../account/LegacyImportCard";
import { PlusIcon } from "../../ui/icons";
import { NavBar } from "../../ui/NavBar";
import { useHashRoute } from "../../ui/useHashRoute";
import { CalendarView } from "../calendar/CalendarView";
import { Dashboard } from "../dashboard/Dashboard";
import { ProfileView } from "../profile/ProfileView";
import { AutoImportNotice, ImportRunsCard } from "../import/ImportRunsCard";
import { ProgressView } from "../progress/ProgressView";
import { type SheetTarget, WorkoutSheet } from "../workout/WorkoutSheet";
import { prefs } from "../../storage/storage";
import { Intro } from "../intro/Intro";
import { Loading } from "../../ui/Loading";
import { Setup } from "./Setup";

interface Props {
  store: AthleteStore;
  /** Local mode: backup and reset. */
  extras?: LocalExtras;
  /** A signed-in trainee looking at their own data. */
  account?: AccountApi;
  /** A coach looking at one of their trainees. */
  coachView?: { traineeName: string; back: () => void; release?: () => Promise<void> };
}

/** Everything about the runner: first setup, then today / calendar / progress / profile. */
export function AthleteApp({ store, extras, account, coachView }: Props) {
  const { data, model, error, actions } = useAthleteData(store);
  const [route, go] = useHashRoute();
  const [sheet, setSheet] = useState<SheetTarget | null>(null);
  const close = useCallback(() => setSheet(null), []);
  const [showIntro, setShowIntro] = useState(() => !coachView && !prefs.get("introSeen"));
  const doneIntro = () => {
    prefs.set("introSeen", "1");
    setShowIntro(false);
  };
  const intro = showIntro && <Intro onDone={doneIntro} />;

  const errorBar = error && <p className="error-bar" role="alert">{error}</p>;
  const coachBar = coachView && (
    <div className="coach-bar">
      <button type="button" onClick={coachView.back}>→ כל המתאמנים</button>
      <span>
        מאמן/ת את <strong>{coachView.traineeName}</strong>
      </span>
    </div>
  );
  if (!data) return <div className="app">{coachBar}{errorBar ?? <main><Loading /></main>}</div>;

  const { athlete, plan, completed } = data;
  if (!athlete || !plan || !model) {
    return (
      <div className="app">
        {coachBar}
        {errorBar}
        <main>
          {account && (
            <div className="screen stack setup-extras">
              <LegacyImportCard api={account} hasPlan={false} />
            </div>
          )}
          {coachView && !athlete && <p className="notice">{coachView.traineeName} עוד לא מילא/ה פרטים. אפשר למלא כאן בשבילו/ה ולבנות תוכנית.</p>}
          <Setup athlete={athlete} athleteId={store.athleteId} onSaveProfile={actions.saveProfile} onBuild={actions.buildPlan} />
        </main>
        {intro}
      </div>
    );
  }

  const accountCards: ReactNode = account ? (
    <>
      <CoachPickerCard api={account} />
      <AccountCard api={account} />
      <LegacyImportCard api={account} hasPlan />
    </>
  ) : coachView?.release ? (
    <ReleaseCard name={coachView.traineeName} release={coachView.release} />
  ) : null;

  return (
    <div className="app">
      {coachBar}
      <NavBar route={route} go={go} />
      {errorBar}
      <main>
        {!coachView && <AutoImportNotice plan={plan} completed={completed} model={model} actions={actions} />}
        {route === "today" && (
          <Dashboard athlete={athlete} plan={plan} completed={completed} model={model} open={setSheet} showProgress={() => go("progress")} activity={store.activity} />
        )}
        {route === "calendar" && (
          <CalendarView plan={plan} completed={completed} model={model} open={setSheet} moveTo={actions.movePlannedRun} />
        )}
        {route === "progress" && <ProgressView plan={plan} completed={completed} model={model} open={setSheet} importCard={<ImportRunsCard plan={plan} completed={completed} model={model} actions={actions} />} />}
        {route === "profile" && <ProfileView athlete={athlete} plan={plan} model={model} actions={actions} extras={extras} accountCards={accountCards} garmin={store.garmin} canConnectGarmin={!coachView} onShowIntro={() => setShowIntro(true)} />}
      </main>
      <button type="button" className="fab" onClick={() => setSheet({ kind: "new", date: model.today })} aria-label="תיעוד ריצה">
        <PlusIcon />
      </button>
      {intro}
      {sheet && <WorkoutSheet target={sheet} plan={plan} completed={completed} model={model} actions={actions} garmin={store.garmin} onClose={close} />}
    </div>
  );
}

/** Coach: stop coaching this trainee (they can pick a coach again). */
function ReleaseCard({ name, release }: { name: string; release: () => Promise<void> }) {
  const [confirm, setConfirm] = useState(false);
  return (
    <section className="card stack">
      <h2>הפסקת אימון</h2>
      {confirm ? (
        <div className="row">
          <button type="button" className="danger" onClick={() => release().catch(() => setConfirm(false))}>כן, להסיר את {name} מהרשימה</button>
          <button type="button" onClick={() => setConfirm(false)}>ביטול</button>
        </div>
      ) : (
        <button type="button" className="danger-link" onClick={() => setConfirm(true)}>הסרת {name} מרשימת המתאמנים שלי</button>
      )}
      <p className="muted small">הנתונים של המתאמן נשארים אצלו, והוא יוכל לבחור מאמן שוב.</p>
    </section>
  );
}
