/**
 * Security rules for accounts (trainees and coaches), checked against the Firestore emulator:
 *   npm run test:rules
 */
import { readFileSync } from "node:fs";
import { type RulesTestEnvironment, assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import {
  addDoc, collection, deleteDoc, deleteField, doc, getDoc, getDocs, query, serverTimestamp, setDoc, updateDoc, where, writeBatch,
} from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

let env: RulesTestEnvironment;
const as = (uid: string) => env.authenticatedContext(uid).firestore();
const dana = () => as("dana"); // trainee
const coachA = () => as("coachA"); // Dana's coach
const coachB = () => as("coachB"); // another coach
const rami = () => as("rami"); // another trainee
const stranger = () => env.unauthenticatedContext().firestore();

const profile = { id: "dana", name: "דנה", experience: "beginner", currentWeeklyKm: 10 };
const plan = { athleteId: "dana", settings: { goalDistanceKm: 10 }, runs: [{ id: "r1", date: "2026-12-20", type: "recovery", distanceKm: 5 }] };
const run = { date: "2026-12-20", distanceKm: 5, durationSec: 1800, feel: 3 };
const user = (username: string, role: string) => ({ username, displayName: username, role, createdAt: 1 });

beforeAll(async () => {
  env = await initializeTestEnvironment({
    projectId: "demo-running-coach",
    firestore: { rules: readFileSync("firestore.rules", "utf8"), host: "127.0.0.1", port: 8080 },
  });
});
afterAll(() => env?.cleanup());
beforeEach(async () => {
  await env.clearFirestore();
  await env.withSecurityRulesDisabled(async (ctx) => {
    const db = ctx.firestore();
    await setDoc(doc(db, "users/dana"), user("dana", "athlete"));
    await setDoc(doc(db, "users/rami"), user("rami", "athlete"));
    await setDoc(doc(db, "users/coachA"), user("coacha", "coach"));
    await setDoc(doc(db, "users/coachB"), user("coachb", "coach"));
    await setDoc(doc(db, "trainees/dana"), { profile, plan, coachUid: "coachA", displayName: "דנה", createdAt: 1 });
    await setDoc(doc(db, "trainees/rami"), { profile: null, plan: null, coachUid: null, displayName: "רמי", createdAt: 1 });
    await setDoc(doc(db, "athletes/old1"), { profile: { ...profile, id: "old1" }, plan: null, createdAt: 1 });
    await setDoc(doc(db, "athletes/old1/runs/x"), run);
  });
});

describe("sign-up", () => {
  it("a trainee creates their user and trainee documents together", async () => {
    const db = as("newbie");
    const b = writeBatch(db);
    b.set(doc(db, "users/newbie"), { username: "new.bie", displayName: "חדש", role: "athlete", createdAt: serverTimestamp() });
    b.set(doc(db, "trainees/newbie"), { profile: null, plan: null, coachUid: null, displayName: "חדש", createdAt: serverTimestamp() });
    await assertSucceeds(b.commit());
  });
  it("a coach creates only a user document", async () => {
    await assertSucceeds(setDoc(doc(as("c2"), "users/c2"), { username: "coach2", displayName: "מאמן", role: "coach", createdAt: serverTimestamp() }));
    await assertFails(setDoc(doc(as("c3"), "trainees/c3"), { profile: null, plan: null, coachUid: null, displayName: "x", createdAt: serverTimestamp() }));
  });
  it("rejects someone else's uid, bad usernames, odd roles and extra fields", async () => {
    const ok = { username: "abc", displayName: "x", role: "athlete", createdAt: serverTimestamp() };
    await assertFails(setDoc(doc(as("u1"), "users/u2"), ok));
    await assertFails(setDoc(doc(as("u1"), "users/u1"), { ...ok, username: "AB" }));
    await assertFails(setDoc(doc(as("u1"), "users/u1"), { ...ok, username: "a b c" }));
    await assertFails(setDoc(doc(as("u1"), "users/u1"), { ...ok, role: "admin" }));
    await assertFails(setDoc(doc(as("u1"), "users/u1"), { ...ok, admin: true }));
    await assertFails(setDoc(doc(as("u1"), "users/u1"), { ...ok, createdAt: 1 }));
  });
  it("a new trainee cannot start with a coach already set", async () => {
    const db = as("sneaky");
    const b = writeBatch(db);
    b.set(doc(db, "users/sneaky"), { username: "sneaky", displayName: "x", role: "athlete", createdAt: serverTimestamp() });
    b.set(doc(db, "trainees/sneaky"), { profile: null, plan: null, coachUid: "coachA", displayName: "x", createdAt: serverTimestamp() });
    await assertFails(b.commit());
  });
  it("the role cannot change later; the display name can", async () => {
    await assertFails(updateDoc(doc(dana(), "users/dana"), { role: "coach" }));
    await assertSucceeds(updateDoc(doc(dana(), "users/dana"), { displayName: "דנה כ." }));
  });
});

describe("the coach list", () => {
  it("anyone signed in lists the coaches, and only the coaches", async () => {
    await assertSucceeds(getDocs(query(collection(rami(), "users"), where("role", "==", "coach"))));
    await assertFails(getDocs(collection(rami(), "users")));
    await assertSucceeds(getDoc(doc(rami(), "users/coachA")));
    await assertFails(getDoc(doc(rami(), "users/dana")));
  });
  it("not signed in: no list", async () => {
    await assertFails(getDocs(query(collection(stranger(), "users"), where("role", "==", "coach"))));
  });
});

describe("a trainee", () => {
  it("reads and changes their own details, plan and runs", async () => {
    await assertSucceeds(getDoc(doc(dana(), "trainees/dana")));
    await assertSucceeds(updateDoc(doc(dana(), "trainees/dana"), { plan: { ...plan, runs: [] } }));
    const ref = await assertSucceeds(addDoc(collection(dana(), "trainees/dana/runs"), run));
    await assertSucceeds(deleteDoc(doc(dana(), `trainees/dana/runs/${ref.id}`)));
  });
  it("picks a coach, switches, and drops them", async () => {
    await assertSucceeds(updateDoc(doc(rami(), "trainees/rami"), { coachUid: "coachB" }));
    await assertSucceeds(updateDoc(doc(rami(), "trainees/rami"), { coachUid: "coachA" }));
    await assertSucceeds(updateDoc(doc(rami(), "trainees/rami"), { coachUid: null }));
  });
  it("cannot pick someone who is not a coach", async () => {
    await assertFails(updateDoc(doc(rami(), "trainees/rami"), { coachUid: "dana" }));
    await assertFails(updateDoc(doc(rami(), "trainees/rami"), { coachUid: "ghost" }));
  });
  it("cannot see another trainee", async () => {
    await assertFails(getDoc(doc(rami(), "trainees/dana")));
    await assertFails(getDocs(collection(rami(), "trainees/dana/runs")));
    await assertFails(updateDoc(doc(rami(), "trainees/dana"), { plan: null }));
    await assertFails(getDocs(collection(rami(), "trainees")));
  });
  it("moves an old linked plan into their account in one batch", async () => {
    const db = dana();
    const old = await assertSucceeds(getDoc(doc(db, "athletes/old1")));
    await assertSucceeds(getDocs(collection(db, "athletes/old1/runs")));
    const b = writeBatch(db);
    b.update(doc(db, "trainees/dana"), { profile: { ...old.data()!.profile, id: "dana" } });
    b.set(doc(collection(db, "trainees/dana/runs")), run);
    await assertSucceeds(b.commit());
  });
});

describe("a coach", () => {
  it("lists only their own trainees", async () => {
    await assertSucceeds(getDocs(query(collection(coachA(), "trainees"), where("coachUid", "==", "coachA"))));
    await assertFails(getDocs(query(collection(coachA(), "trainees"), where("coachUid", "==", "coachB"))));
    await assertFails(getDocs(collection(coachA(), "trainees")));
  });
  it("reads and changes their trainee's plan and runs", async () => {
    await assertSucceeds(getDoc(doc(coachA(), "trainees/dana")));
    await assertSucceeds(updateDoc(doc(coachA(), "trainees/dana"), { plan: { ...plan, runs: [] } }));
    await assertSucceeds(updateDoc(doc(coachA(), "trainees/dana"), { profile: { ...profile, currentWeeklyKm: 20 } }));
    await assertSucceeds(getDocs(collection(coachA(), "trainees/dana/runs")));
    await assertSucceeds(addDoc(collection(coachA(), "trainees/dana/runs"), run));
  });
  it("cannot touch anyone else's trainee", async () => {
    await assertFails(getDoc(doc(coachB(), "trainees/dana")));
    await assertFails(updateDoc(doc(coachB(), "trainees/dana"), { plan: null }));
    await assertFails(getDocs(collection(coachB(), "trainees/dana/runs")));
    await assertFails(getDocs(collection(coachB(), "trainees/dana/activity")));
  });
  it("cannot claim a trainee, nor hand them to another coach, but can let them go", async () => {
    await assertFails(updateDoc(doc(coachB(), "trainees/rami"), { coachUid: "coachB" }));
    await assertFails(updateDoc(doc(coachA(), "trainees/dana"), { coachUid: "coachB" }));
    await assertSucceeds(updateDoc(doc(coachA(), "trainees/dana"), { coachUid: null }));
    await assertFails(getDoc(doc(coachA(), "trainees/dana")));
  });
});

describe("change log", () => {
  it("trainee and coach add signed, server-stamped entries and read them", async () => {
    await assertSucceeds(addDoc(collection(coachA(), "trainees/dana/activity"), { who: "המאמן", text: "שינה את הטמפו", at: serverTimestamp(), by: "coachA" }));
    await assertSucceeds(addDoc(collection(dana(), "trainees/dana/activity"), { who: "דנה", text: "הזיזה ריצה", at: serverTimestamp(), by: "dana" }));
    await assertSucceeds(getDocs(collection(dana(), "trainees/dana/activity")));
  });
  it("cannot sign as someone else, backdate, edit or delete", async () => {
    await assertFails(addDoc(collection(coachA(), "trainees/dana/activity"), { who: "x", text: "y", at: serverTimestamp(), by: "dana" }));
    await assertFails(addDoc(collection(coachA(), "trainees/dana/activity"), { who: "x", text: "y", at: new Date(2020, 1, 1), by: "coachA" }));
    const ref = await addDoc(collection(coachA(), "trainees/dana/activity"), { who: "x", text: "y", at: serverTimestamp(), by: "coachA" });
    await assertFails(updateDoc(doc(dana(), `trainees/dana/activity/${ref.id}`), { text: "z" }));
    await assertFails(deleteDoc(doc(dana(), `trainees/dana/activity/${ref.id}`)));
  });
});

describe("watch imports and recent runs", () => {
  it("corrects a logged run by adding the new version and deleting the old one together", async () => {
    for (const db of [dana(), coachA()]) {
      const runs = collection(db, "trainees/dana/runs");
      const ref = await assertSucceeds(addDoc(runs, run));
      await assertFails(updateDoc(ref, { distanceKm: 6 }));
      await assertSucceeds(writeBatch(db).set(doc(runs), { ...run, distanceKm: 6 }).delete(ref).commit());
    }
    const ref = await assertSucceeds(addDoc(collection(dana(), "trainees/dana/runs"), run));
    const other = rami();
    await assertFails(writeBatch(other).set(doc(collection(other, "trainees/dana/runs")), run).delete(doc(other, ref.path)).commit());
  });
  it("a run may carry where it came from and its fastest stretch", async () => {
    await assertSucceeds(addDoc(collection(dana(), "trainees/dana/runs"), { ...run, source: "fit:1103828340", best: { distanceKm: 5, durationSec: 1320 } }));
    await assertFails(addDoc(collection(dana(), "trainees/dana/runs"), { ...run, best: { distanceKm: -5, durationSec: 1320 } }));
    await assertFails(addDoc(collection(dana(), "trainees/dana/runs"), { ...run, source: "x".repeat(81) }));
  });
  it("a run may be marked done without being measured", async () => {
    await assertSucceeds(addDoc(collection(dana(), "trainees/dana/runs"), { ...run, unmeasured: true }));
    await assertFails(addDoc(collection(dana(), "trainees/dana/runs"), { ...run, unmeasured: "yes" }));
  });
  it("the profile may hold a recent run of any distance", async () => {
    await assertSucceeds(updateDoc(doc(dana(), "trainees/dana"), { profile: { ...profile, baseRun: { distanceKm: 10, timeSec: 3150 } } }));
    await assertFails(updateDoc(doc(dana(), "trainees/dana"), { profile: { ...profile, baseRun: { distanceKm: 10, timeSec: "fast" } } }));
  });
});

describe("Garmin", () => {
  it("a run may carry watch metrics; any part may be missing, nonsense is refused", async () => {
    const runs = collection(dana(), "trainees/dana/runs");
    await assertSucceeds(addDoc(runs, { ...run, source: "garmin:123", metrics: { avgHr: 150, maxHr: 172, elevationGainM: 40, calories: 380, laps: [{ distanceKm: 1, durationSec: 330 }] } }));
    await assertSucceeds(addDoc(runs, { ...run, metrics: {} }));
    await assertFails(addDoc(runs, { ...run, metrics: { avgHr: 400 } }));
    await assertFails(addDoc(runs, { ...run, metrics: { power: 250 } }));
  });
  it("trainee and coach link and unlink a logged run, and change nothing else that way", async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "trainees/dana/runs/x"), run));
    await assertSucceeds(updateDoc(doc(dana(), "trainees/dana/runs/x"), { plannedRunId: "r1" }));
    await assertSucceeds(updateDoc(doc(coachA(), "trainees/dana/runs/x"), { plannedRunId: deleteField() }));
    await assertFails(updateDoc(doc(dana(), "trainees/dana/runs/x"), { distanceKm: 42 }));
    await assertFails(updateDoc(doc(rami(), "trainees/dana/runs/x"), { plannedRunId: "r1" }));
  });
  it("connection status and export states: trainee and coach read, nobody writes", async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "trainees/dana/garmin/connection"), { status: "connected" }));
    await assertSucceeds(getDoc(doc(dana(), "trainees/dana/garmin/connection")));
    await assertSucceeds(getDoc(doc(coachA(), "trainees/dana/garmin/connection")));
    await assertFails(getDoc(doc(rami(), "trainees/dana/garmin/connection")));
    await assertFails(setDoc(doc(dana(), "trainees/dana/garmin/connection"), { status: "connected" }));
  });
  it("tokens, handshakes and the user index are out of reach", async () => {
    await env.withSecurityRulesDisabled((ctx) => setDoc(doc(ctx.firestore(), "garminConnections/dana"), { token: "secret" }));
    await assertFails(getDoc(doc(dana(), "garminConnections/dana")));
    await assertFails(setDoc(doc(dana(), "garminUsers/g1"), { uid: "dana" }));
    await assertFails(setDoc(doc(dana(), "garminOauthStates/s1"), { uid: "dana" }));
    await assertFails(setDoc(doc(dana(), "garminQuota/dana"), { windowStart: 0, count: 0 }));
  });
});

describe("guards", () => {
  it("rejects malformed data", async () => {
    await assertFails(updateDoc(doc(dana(), "trainees/dana"), { profile: { ...profile, id: "other" } }));
    await assertFails(updateDoc(doc(dana(), "trainees/dana"), { profile: { ...profile, isAdmin: true } }));
    await assertFails(updateDoc(doc(dana(), "trainees/dana"), { plan: { ...plan, athleteId: "other" } }));
    await assertFails(updateDoc(doc(dana(), "trainees/dana"), { displayName: "x" }));
    await assertFails(addDoc(collection(dana(), "trainees/dana/runs"), { ...run, distanceKm: -1 }));
  });
  it("nobody deletes accounts or plans", async () => {
    await assertFails(deleteDoc(doc(dana(), "trainees/dana")));
    await assertFails(deleteDoc(doc(dana(), "users/dana")));
  });
  it("old links are read-only and cannot be listed", async () => {
    await assertFails(getDocs(collection(dana(), "athletes")));
    await assertFails(updateDoc(doc(dana(), "athletes/old1"), { plan: null }));
    await assertFails(setDoc(doc(dana(), "athletes/new"), { profile: null, plan: null, createdAt: 1 }));
    await assertFails(addDoc(collection(dana(), "athletes/old1/runs"), run));
  });
  it("not signed in: nothing", async () => {
    await assertFails(getDoc(doc(stranger(), "trainees/dana")));
    await assertFails(getDoc(doc(stranger(), "athletes/old1")));
    await assertFails(addDoc(collection(stranger(), "trainees/dana/runs"), run));
  });
});
