import { useEffect, useMemo, useRef, useState } from "react";
import { buildCoachModel } from "../domain/coachModel";
import { generatePlan, rebuildPlan, upgradePlan } from "../domain/planGenerator";
import { type RunChanges, addRun, removeRun, updateRun } from "../domain/planEdits";
import type { Athlete, CompletedRun, PlanSettings, PlannedRun } from "../domain/types";
import { normalizePlan } from "../domain/qualitySessions";
import { describeRunAdded, describeRunChange, describeRunRemoved } from "../domain/changeLog";
import { garminWorkoutHash, toGarminWorkout } from "../domain/garminWorkout";
import { type LoggedValues, correctRun } from "../domain/runEdit";
import { planImport } from "../domain/runImport";
import { fitWorkoutName } from "../domain/workoutText";
import { buildWorkout } from "../domain/workouts";
import { newId, prefs } from "../storage/storage";
import type { AthleteData, AthleteStore } from "../storage/types";
import { todayIso } from "../ui/labels";

/** Live data for one athlete, the model derived from it, and the actions that change it. */
export function useAthleteData(store: AthleteStore) {
  // Kept with the store it came from, so switching stores shows nothing stale.
  const [state, setState] = useState<{ store: AthleteStore; data: AthleteData | null; error: string | null }>({ store, data: null, error: null });
  const fresh = state.store === store;
  const data = fresh ? state.data : null;
  const error = fresh ? state.error : null;
  const today = todayIso();

  useEffect(
    () =>
      store.subscribe(
        // Plans saved with the old run types (easy/tempo/intervals) are read as the new ones.
        (d) => setState({ store, data: d.plan ? { ...d, plan: normalizePlan(d.plan) } : d, error: null }),
        (e) => setState((s) => ({ store, data: s.store === store ? s.data : null, error: e.message })),
      ),
    [store],
  );

  // A plan built under older rules is rebuilt once under the current ones (from today on). One
  // try per store and plan: a read-only page, or a failed save, is left as it is.
  const tried = useRef<{ store: AthleteStore; plan: unknown } | null>(null);
  useEffect(() => {
    if (!data?.athlete || !data.plan) return;
    if (tried.current?.store === store && tried.current.plan === data.plan) return;
    tried.current = { store, plan: data.plan };
    const upgraded = upgradePlan(data.athlete, data.plan, data.completed, today, `${newId()}-`);
    if (!upgraded) return;
    void store.savePlan(upgraded).then(
      () => void store.activity?.add(prefs.get("who") || "מישהו", "עדכן את התוכנית לכללי האימון החדשים").catch(() => undefined),
      () => undefined,
    );
  }, [data, store, today]);

  const model = useMemo(
    () => (data?.athlete && data.plan ? buildCoachModel(data.athlete, data.plan, data.completed, today) : null),
    [data, today],
  );

  const actions = useMemo(() => {
    const guard = (p: Promise<void>) => p.catch((e: Error) => setState((s) => ({ ...s, error: `הפעולה נכשלה: ${e.message}` })));
    /** On the shared page, record who changed what (best effort; never blocks the change). */
    const note = (text: string) => void store.activity?.add(prefs.get("who") || "מישהו", text);
    const plan = data?.plan;
    const completed = data?.completed;
    const paces = model?.paces;
    return {
      saveProfile: async (a: Athlete) => {
        await store.saveProfile(a);
        note("עדכן את הפרטים הכלליים");
      },
      buildPlan: async (a: Athlete, settings: PlanSettings) => {
        await store.savePlan(rebuildPlan(plan ?? null, generatePlan(a, settings, `${newId()}-`), today));
        // The plan's weekly range is now the athlete's weekly km.
        if (settings.weeklyKmMin !== undefined && a.currentWeeklyKm !== settings.weeklyKmMin) {
          await store.saveProfile({ ...a, currentWeeklyKm: settings.weeklyKmMin });
        }
        const range = settings.weeklyKmMin !== undefined ? `, ${settings.weeklyKmMin}–${settings.weeklyKmMax} ק"מ בשבוע` : "";
        const race = settings.raceName ? `, ${settings.raceName}` : "";
        note(`בנה תוכנית ${plan ? "מחדש" : "חדשה"}: ${settings.goalDistanceKm} ק"מ, ${settings.weeks} שבועות${range}${race}`);
      },
      logRun: (run: Omit<CompletedRun, "id">) =>
        guard(store.addRun(run).then(() => note(`תיעד ריצה של ${run.distanceKm} ק"מ`))),
      /** Imported runs from the watch, logged one by one, with one line in the change log. */
      importRuns: async (runs: Omit<CompletedRun, "id">[], from: string) => {
        for (const r of runs) await store.addRun(r);
        if (runs.length) note(`ייבא ${runs.length === 1 ? "ריצה אחת" : `${runs.length} ריצות`} מ${from}`);
      },
      editRun: (run: CompletedRun, values: LoggedValues) =>
        guard(store.replaceRun(correctRun(run, values)).then(() => note(`תיקן תיעוד של ריצה: ${values.distanceKm} ק"מ`))),
      deleteRun: (id: string) => guard(store.deleteRun(id).then(() => note("מחק תיעוד של ריצה"))),
      /** These throw on invalid input (shown in the form) and reject if saving fails. */
      editPlannedRun: async (runId: string, changes: RunChanges) => {
        if (!plan) return;
        const next = updateRun(plan, runId, changes);
        const before = plan.runs.find((r) => r.id === runId)!;
        const after = next.runs.find((r) => r.id === runId)!;
        await store.savePlan(next);
        note(describeRunChange(before, after));
      },
      /** Drag to another day: a failure shows in the error bar instead of throwing. */
      movePlannedRun: (runId: string, date: string) => {
        if (!plan) return;
        const before = plan.runs.find((r) => r.id === runId);
        if (!before) return;
        const next = updateRun(plan, runId, { date });
        guard(store.savePlan(next).then(() => note(describeRunChange(before, next.runs.find((r) => r.id === runId)!))));
      },
      addPlannedRun: async (run: Omit<PlannedRun, "id">) => {
        if (!plan) return;
        const next = addRun(plan, run, `own-${newId()}`);
        await store.savePlan(next);
        note(describeRunAdded(next.runs.find((r) => r.id.startsWith("own-") && !plan.runs.some((p) => p.id === r.id))!));
      },
      removePlannedRun: (runId: string) => {
        if (!plan) return;
        const gone = plan.runs.find((r) => r.id === runId);
        guard(store.savePlan(removeRun(plan, runId)).then(() => gone && note(describeRunRemoved(gone))));
        // Sent to Garmin before? Take it off the watch's calendar too (best effort).
        store.garmin?.removeWorkout(runId).catch(() => {});
      },
      /** Link a logged run to a planned workout, or unlink it (null). */
      linkRun: (runId: string, plannedRunId: string | null) =>
        guard(store.linkRun(runId, plannedRunId).then(() => note(plannedRunId ? "שייך ריצה לאימון מתוכנן" : "ניתק ריצה מהאימון המתוכנן"))),
      /** The workout as Garmin gets it, with its fingerprint (to tell "sent" from "edited since"). */
      garminRequest: (run: PlannedRun) => {
        if (!paces) return null;
        const workout = toGarminWorkout(run, buildWorkout(run, paces), fitWorkoutName(run));
        return { runId: run.id, date: run.date, workout, hash: garminWorkoutHash(workout, run.date) };
      },
      /** Mock Garmin: fetch the "watch's" runs and log the new ones. Returns how many were added. */
      syncGarmin: async () => {
        if (!store.garmin?.syncNow || !plan || !completed) return 0;
        const found = await store.garmin.syncNow({ plan, completed, today });
        const { add } = planImport(found, completed, plan.runs);
        for (const r of add) await store.addRun(r);
        if (add.length) note(`ייבא ${add.length === 1 ? "ריצה אחת" : `${add.length} ריצות`} מ-Garmin`);
        return add.length;
      },
    };
  }, [store, data?.plan, data?.completed, model?.paces, today]);

  return { data, model, error, actions };
}

export type AthleteActions = ReturnType<typeof useAthleteData>["actions"];
