/**
 * Security rules, checked against the Firestore emulator:
 *   npm run test:rules
 */
import { readFileSync } from "node:fs";
import { type RulesTestEnvironment, assertFails, assertSucceeds, initializeTestEnvironment } from "@firebase/rules-unit-testing";
import { addDoc, collection, deleteDoc, doc, getDoc, getDocs, serverTimestamp, setDoc, updateDoc, writeBatch } from "firebase/firestore";
import { afterAll, beforeAll, beforeEach, describe, it } from "vitest";

let env: RulesTestEnvironment;
const anon = (uid: string) => env.authenticatedContext(uid, { firebase: { sign_in_provider: "anonymous" } }).firestore();
const runner = () => anon("runner");
const coach = () => anon("coach");
const stranger = () => env.unauthenticatedContext().firestore();

const profile = { id: "p1", name: "דנה", experience: "beginner", currentWeeklyKm: 10 };
const plan = { athleteId: "p1", settings: { goalDistanceKm: 10 }, runs: [{ id: "r1", date: "2026-12-20", type: "easy", distanceKm: 5, time: "06:30" }] };
const run = { date: "2026-12-20", distanceKm: 5, durationSec: 1800, feel: 3 };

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
    await setDoc(doc(ctx.firestore(), "athletes/p1"), { profile: null, plan: null, createdAt: 1 });
  });
});

describe("anyone with the link (runner and coach alike)", () => {
  it("creates a new shared page", async () => {
    await assertSucceeds(setDoc(doc(runner(), "athletes/new1"), { profile: null, plan: null, createdAt: 1 }));
    await assertSucceeds(setDoc(doc(coach(), "athletes/new2"), { profile: { ...profile, id: "new2" }, plan: { ...plan, athleteId: "new2" }, createdAt: 1 }));
  });
  it("creates a page together with runs copied from this device, in one batch", async () => {
    const db = runner();
    const batch = writeBatch(db);
    batch.set(doc(db, "athletes/seeded"), { profile: { ...profile, id: "seeded" }, plan: null, createdAt: 1 });
    batch.set(doc(collection(db, "athletes/seeded/runs")), run);
    await assertSucceeds(batch.commit());
  });
  it("reads it, and both can change details and the plan", async () => {
    await assertSucceeds(getDoc(doc(coach(), "athletes/p1")));
    await assertSucceeds(updateDoc(doc(runner(), "athletes/p1"), { profile }));
    await assertSucceeds(updateDoc(doc(coach(), "athletes/p1"), { plan }));
    await assertSucceeds(updateDoc(doc(runner(), "athletes/p1"), { plan: { ...plan, runs: [] } }));
  });
  it("logs and deletes runs", async () => {
    const ref = await assertSucceeds(addDoc(collection(runner(), "athletes/p1/runs"), run));
    await assertSucceeds(getDocs(collection(coach(), "athletes/p1/runs")));
    await assertSucceeds(deleteDoc(doc(coach(), `athletes/p1/runs/${ref.id}`)));
  });
});

describe("change log", () => {
  it("anyone with the link adds and reads short, server-stamped entries", async () => {
    await assertSucceeds(addDoc(collection(coach(), "athletes/p1/activity"), { who: "המאמן", text: "שינה את הטמפו", at: serverTimestamp() }));
    await assertSucceeds(getDocs(collection(runner(), "athletes/p1/activity")));
  });
  it("entries cannot be backdated, edited, deleted or oversized", async () => {
    await assertFails(addDoc(collection(coach(), "athletes/p1/activity"), { who: "x", text: "y", at: new Date(2020, 1, 1) }));
    await assertFails(addDoc(collection(coach(), "athletes/p1/activity"), { who: "x", text: "y".repeat(301), at: serverTimestamp() }));
    const ref = await addDoc(collection(coach(), "athletes/p1/activity"), { who: "x", text: "y", at: serverTimestamp() });
    await assertFails(updateDoc(doc(runner(), `athletes/p1/activity/${ref.id}`), { text: "z" }));
    await assertFails(deleteDoc(doc(runner(), `athletes/p1/activity/${ref.id}`)));
  });
});

describe("guards", () => {
  it("nobody can list or search other plans", async () => {
    await assertFails(getDocs(collection(runner(), "athletes")));
  });
  it("nobody can delete a whole plan", async () => {
    await assertFails(deleteDoc(doc(coach(), "athletes/p1")));
  });
  it("rejects malformed data", async () => {
    await assertFails(updateDoc(doc(runner(), "athletes/p1"), { profile: { ...profile, id: "other" } }));
    await assertFails(updateDoc(doc(runner(), "athletes/p1"), { profile: { ...profile, isAdmin: true } }));
    await assertFails(updateDoc(doc(runner(), "athletes/p1"), { plan: { ...plan, athleteId: "other" } }));
    await assertFails(updateDoc(doc(runner(), "athletes/p1"), { extra: 1 }));
    await assertFails(setDoc(doc(runner(), "athletes/x"), { profile: null, plan: null, createdAt: 1, extra: true }));
    await assertFails(addDoc(collection(runner(), "athletes/p1/runs"), { ...run, distanceKm: -1 }));
    await assertFails(addDoc(collection(runner(), "athletes/nope/runs"), run));
  });
  it("not signed in: nothing", async () => {
    await assertFails(getDoc(doc(stranger(), "athletes/p1")));
    await assertFails(addDoc(collection(stranger(), "athletes/p1/runs"), run));
  });
});
