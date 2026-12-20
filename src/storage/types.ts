import type { Athlete, CompletedRun, TrainingPlan } from "../domain/types";

export interface AthleteData {
  athlete: Athlete | null;
  plan: TrainingPlan | null;
  completed: CompletedRun[];
}

export interface ActivityItem {
  id: string;
  /** Who did it, as they named themselves on their device ("הרץ", "המאמן", a name). */
  who: string;
  /** What happened, one sentence. */
  text: string;
  /** Milliseconds since epoch; null while the server has not stamped it yet. */
  at: number | null;
}

/** The shared page's change log (only where more than one person uses the data). */
export interface ActivityLog {
  subscribe(listener: (items: ActivityItem[]) => void): () => void;
  add(who: string, text: string): Promise<void>;
}

/** The athlete's data, live. A backend (today localStorage; a server later) implements this. */
export interface AthleteStore {
  readonly athleteId: string;
  /** Calls `listener` with the current data, then again on every change (e.g. from another tab). */
  subscribe(listener: (data: AthleteData) => void, onError: (e: Error) => void): () => void;
  saveProfile(athlete: Athlete): Promise<void>;
  savePlan(plan: TrainingPlan): Promise<void>;
  addRun(run: Omit<CompletedRun, "id">): Promise<void>;
  deleteRun(id: string): Promise<void>;
  /** Present on the shared page: who changed what. */
  readonly activity?: ActivityLog;
}

/** Local-only extras: backup and reset. */
export interface LocalExtras {
  exportData(): string;
  importData(text: string): void;
  clearAll(): void;
}

export type Session =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  /** No cloud configured: data stays in this browser. */
  | { kind: "local"; store: AthleteStore; extras: LocalExtras }
  /** Cloud configured, but no shared link opened yet. */
  | { kind: "start"; create: () => Promise<void> }
  /** One shared page: everyone with the link sees and edits the same data, live. */
  | { kind: "shared"; store: AthleteStore; shareLink: string; leave: () => void };
