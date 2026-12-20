import { useEffect, useMemo, useState } from "react";
import { buildCoachModel } from "../domain/coachModel";
import { generatePlan, rebuildPlan } from "../domain/planGenerator";
import { type RunChanges, addRun, removeRun, updateRun } from "../domain/planEdits";
import type { Athlete, CompletedRun, PlanSettings, PlannedRun } from "../domain/types";
import { normalizePlan } from "../domain/qualitySessions";
import { describeRunAdded, describeRunChange, describeRunRemoved } from "../domain/changeLog";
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

  const model = useMemo(
    () => (data?.athlete && data.plan ? buildCoachModel(data.athlete, data.plan, data.completed, today) : null),
    [data, today],
  );

  const actions = useMemo(() => {
    const guard = (p: Promise<void>) => p.catch((e: Error) => setState((s) => ({ ...s, error: `הפעולה נכשלה: ${e.message}` })));
    /** On the shared page, record who changed what (best effort; never blocks the change). */
    const note = (text: string) => void store.activity?.add(prefs.get("who") || "מישהו", text);
    const plan = data?.plan;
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
      },
    };
  }, [store, data?.plan, today]);

  return { data, model, error, actions };
}

export type AthleteActions = ReturnType<typeof useAthleteData>["actions"];
