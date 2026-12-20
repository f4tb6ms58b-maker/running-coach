import { useCallback, useState } from "react";
import { useAthleteData } from "../../state/useAthleteData";
import type { AthleteStore, LocalExtras } from "../../storage/types";
import { PlusIcon } from "../../ui/icons";
import { NavBar } from "../../ui/NavBar";
import { useHashRoute } from "../../ui/useHashRoute";
import { CalendarView } from "../calendar/CalendarView";
import { Dashboard } from "../dashboard/Dashboard";
import { ProfileView } from "../profile/ProfileView";
import { ProgressView } from "../progress/ProgressView";
import { type SheetTarget, WorkoutSheet } from "../workout/WorkoutSheet";
import { prefs } from "../../storage/storage";
import { Intro } from "../intro/Intro";
import { Setup } from "./Setup";

interface Props {
  store: AthleteStore;
  /** Local mode: backup and reset. */
  extras?: LocalExtras;
  /** Shared mode: the link runner and coach both use. */
  share?: { link: string; leave: () => void };
}

/** Everything about the runner: first setup, then today / calendar / progress / profile. */
export function AthleteApp({ store, extras, share }: Props) {
  const { data, model, error, actions } = useAthleteData(store);
  const [route, go] = useHashRoute();
  const [sheet, setSheet] = useState<SheetTarget | null>(null);
  const close = useCallback(() => setSheet(null), []);
  const [showIntro, setShowIntro] = useState(() => !prefs.get("introSeen"));
  const doneIntro = () => {
    prefs.set("introSeen", "1");
    setShowIntro(false);
  };
  const intro = showIntro && <Intro onDone={doneIntro} />;

  const errorBar = error && <p className="error-bar" role="alert">{error}</p>;
  if (!data) return <div className="app">{errorBar ?? <p className="loading">טוען…</p>}</div>;

  const { athlete, plan, completed } = data;
  if (!athlete || !plan || !model) {
    return (
      <div className="app">
        {errorBar}
        <main>
          <Setup athlete={athlete} athleteId={store.athleteId} onSaveProfile={actions.saveProfile} onBuild={actions.buildPlan} />
        </main>
        {intro}
      </div>
    );
  }

  return (
    <div className="app">
      <NavBar route={route} go={go} />
      {errorBar}
      <main>
        {route === "today" && (
          <Dashboard athlete={athlete} plan={plan} completed={completed} model={model} open={setSheet} showProgress={() => go("progress")} activity={store.activity} />
        )}
        {route === "calendar" && (
          <CalendarView plan={plan} completed={completed} model={model} open={setSheet} moveTo={(id, date) => actions.editPlannedRun(id, { date }).catch(() => {})} />
        )}
        {route === "progress" && <ProgressView plan={plan} completed={completed} model={model} open={setSheet} />}
        {route === "profile" && <ProfileView athlete={athlete} plan={plan} model={model} actions={actions} extras={extras} share={share} onShowIntro={() => setShowIntro(true)} />}
      </main>
      <button type="button" className="fab" onClick={() => setSheet({ kind: "new", date: model.today })} aria-label="תיעוד ריצה">
        <PlusIcon />
      </button>
      {intro}
      {sheet && <WorkoutSheet target={sheet} plan={plan} completed={completed} model={model} actions={actions} onClose={close} />}
    </div>
  );
}
