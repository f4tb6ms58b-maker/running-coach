/**
 * Garmin through our server (Cloud Functions): the browser never sees a Garmin token. Status and
 * export states are read from trainees/{uid}/garmin, which only the server writes.
 */
import { type Functions, httpsCallable } from "firebase/functions";
import { collection, doc, type Firestore, onSnapshot } from "firebase/firestore";
import type { ExportState, GarminConnection, GarminProvider } from "../../integrations/garmin/types";

/** Callable errors in plain Hebrew. */
function friendly(e: unknown): Error {
  const code = (e as { code?: string })?.code ?? "";
  if (code.includes("resource-exhausted")) return new Error("יותר מדי בקשות ל-Garmin בשעה האחרונה. נסו שוב מאוחר יותר.");
  if (code.includes("permission-denied")) return new Error("אין הרשאה לפעולה הזו ב-Garmin.");
  if (code.includes("unauthenticated")) return new Error("צריך להתחבר מחדש לחשבון.");
  if (code.includes("invalid-argument")) return new Error("האימון לא תקין לשליחה ל-Garmin.");
  if (code.includes("unavailable") || code.includes("deadline")) return new Error("אין חיבור לשרת. בודקים את האינטרנט ומנסים שוב.");
  return new Error("משהו השתבש בשרת. נסו שוב בעוד רגע.");
}

const STATUSES = ["connected", "disconnected", "token_expired", "error"] as const;

function toConnection(v: Record<string, unknown> | undefined): GarminConnection {
  if (!v || !STATUSES.includes(v.status as (typeof STATUSES)[number])) return { status: "disconnected" };
  return {
    status: v.status as GarminConnection["status"],
    ...(typeof v.lastSyncAt === "number" ? { lastSyncAt: v.lastSyncAt } : {}),
    ...(typeof v.message === "string" ? { message: v.message } : {}),
    ...(Array.isArray(v.permissions) ? { permissions: v.permissions.filter((p): p is string => typeof p === "string") } : {}),
  };
}

export function liveGarmin(db: Firestore, functions: Functions, uid: string): GarminProvider {
  const call = <T>(name: string, data: unknown) =>
    httpsCallable<unknown, T>(functions, name)(data).then(
      (r) => r.data,
      (e) => Promise.reject(friendly(e)),
    );
  const folder = collection(db, "trainees", uid, "garmin");
  return {
    mode: "live",
    watchConnection(listener) {
      return onSnapshot(
        doc(folder, "connection"),
        (snap) => listener(toConnection(snap.data())),
        () => listener({ status: "error", message: "read_failed" }),
      );
    },
    async connect() {
      const { url } = await call<{ url: string }>("garminConnectStart", {});
      // Garmin's consent page; Garmin sends the browser back to the app afterwards.
      location.assign(url);
    },
    async disconnect() {
      await call("garminDisconnect", {});
    },
    watchExports(listener) {
      return onSnapshot(
        folder,
        (snap) => {
          const states = new Map<string, ExportState>();
          snap.docs.forEach((d) => d.id.startsWith("export_") && states.set(d.id.slice("export_".length), d.data() as ExportState));
          listener(states);
        },
        () => listener(new Map()),
      );
    },
    async exportWorkout({ runId, date, workout }) {
      await call("garminExportWorkout", { traineeUid: uid, runId, date, workout });
    },
    async removeWorkout(runId) {
      await call("garminRemoveWorkout", { traineeUid: uid, runId });
    },
  };
}
