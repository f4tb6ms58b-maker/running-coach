import { useEffect, useState } from "react";
import { startSession } from "../storage/session";
import type { Session } from "../storage/types";

export function useSession(): Session {
  const [session, setSession] = useState<Session>({ kind: "loading" });
  useEffect(() => startSession(setSession), []);
  return session;
}
