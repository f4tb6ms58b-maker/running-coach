import type { Athlete, CompletedRun, TrainingPlan } from "../domain/types";
import type { GarminProvider } from "../integrations/garmin/types";

export interface AthleteData {
  athlete: Athlete | null;
  plan: TrainingPlan | null;
  completed: CompletedRun[];
}

export interface ActivityItem {
  id: string;
  /** Who did it: the account's display name (or, on old link pages, the name typed on the device). */
  who: string;
  /** What happened, one sentence. */
  text: string;
  /** Milliseconds since epoch; null while the server has not stamped it yet. */
  at: number | null;
}

/** The shared page's change log (only where more than one person uses the data). */
export interface ActivityLog {
  subscribe(listener: (items: ActivityItem[]) => void): () => void;
  /** With accounts the author is the signed-in user, and `who` is ignored. */
  add(who: string, text: string): Promise<void>;
  /** Set when the log knows who is writing (signed-in account): no need to ask. */
  readonly author?: string;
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
  /** Saves a corrected version of a logged run in place of the old one (its id may change). */
  replaceRun(run: CompletedRun): Promise<void>;
  /** Link a logged run to a planned workout, or unlink it (null). */
  linkRun(id: string, plannedRunId: string | null): Promise<void>;
  /** Garmin for this athlete, when the build has it on (VITE_GARMIN_MODE). */
  readonly garmin?: GarminProvider;
  /** Present on the shared page: who changed what. */
  readonly activity?: ActivityLog;
}

/** Local-only extras: backup and reset. */
export interface LocalExtras {
  exportData(): string;
  importData(text: string): void;
  clearAll(): void;
}

export type Role = "coach" | "athlete";

export interface Account {
  uid: string;
  username: string;
  displayName: string;
  role: Role;
}

/** One coach as trainees see them in the list. */
export interface CoachEntry {
  uid: string;
  displayName: string;
  username: string;
}

/** One trainee on the coach's list. */
export interface TraineeEntry {
  uid: string;
  /** From the trainee's profile, or their display name before they filled it in. */
  name: string;
  goalDistanceKm?: number;
  /** The next planned run from today, if any. */
  next?: { date: string; title: string; distanceKm: number };
  /** Date of the plan's last run (race week). */
  endDate?: string;
}

export interface SignUp {
  username: string;
  password: string;
  displayName: string;
  role: Role;
}

/** Signed out: log in or create an account. */
export interface AuthApi {
  signIn(username: string, password: string): Promise<void>;
  signUp(details: SignUp): Promise<void>;
}

/** Everything a signed-in user can do besides editing one trainee's data. */
export interface AccountApi {
  account: Account;
  signOut(): Promise<void>;
  /** The data of one trainee: your own (trainee), or one of yours (coach). */
  storeFor(traineeUid: string): AthleteStore;

  // Trainee
  listCoaches(): Promise<CoachEntry[]>;
  /** The coach this trainee picked (null: none), live. */
  watchMyCoach(listener: (coach: CoachEntry | null) => void): () => void;
  setCoach(coachUid: string | null): Promise<void>;
  /** A plan from the old shared link, still on this device, that could move into the account. */
  legacyLinkId(): string | null;
  importLegacy(linkOrId: string): Promise<void>;
  dismissLegacy(): void;

  // Coach
  watchTrainees(listener: (list: TraineeEntry[]) => void, onError: (e: Error) => void): () => void;
  /** Takes a trainee off your list (they can pick a coach again). */
  releaseTrainee(traineeUid: string): Promise<void>;
}

export type Session =
  | { kind: "loading" }
  | { kind: "error"; message: string }
  /** No cloud configured: data stays in this browser. */
  | { kind: "local"; store: AthleteStore; extras: LocalExtras }
  /** Cloud configured, nobody signed in. */
  | { kind: "signedOut"; auth: AuthApi }
  /** Signed in as a trainee or a coach. */
  | { kind: "account"; api: AccountApi };
