import { flushSync } from "react-dom";
import { type FormEvent, Suspense, lazy, useEffect, useRef, useState } from "react";
import { PASSWORD_RULES, checkPassword, displayNameProblem, passwordProblem, usernameProblem } from "../../domain/accountRules";
import type { AuthApi, Role } from "../../storage/types";
import { ErrorBoundary } from "../../ui/ErrorBoundary";
import { Field } from "../../ui/Field";
import { useMagnet } from "../../ui/useMagnet";

/** The 3D part, after the form: signing in never waits for it. */
const WatchStory = lazy(() => import("../story/WatchStory"));

type Mode = "signIn" | "signUp";

/** Signed out: log in, or open an account as a trainee or a coach. */
export function AuthScreen({ auth }: { auth: AuthApi }) {
  const [mode, setMode] = useState<Mode>("signIn");
  const [role, setRole] = useState<Role>("athlete");
  const [displayName, setDisplayName] = useState("");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const form = useRef<HTMLFormElement>(null);
  // Ask for the 3D part only once the form is on screen.
  const [story, setStory] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setStory(true), 300);
    return () => clearTimeout(t);
  }, []);
  const magnet = useMagnet<HTMLButtonElement>();

  const check = checkPassword(password);
  const ok = [check.length, check.letter, check.digit];

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const problem =
      mode === "signUp"
        ? displayNameProblem(displayName) ?? usernameProblem(username) ?? passwordProblem(password)
        : !username.trim() || !password ? "ממלאים שם משתמש וסיסמה" : null;
    if (problem) return setError(problem);
    setBusy(true);
    setError(null);
    try {
      if (mode === "signIn") await auth.signIn(username, password);
      else await auth.signUp({ username, password, displayName, role });
    } catch (err) {
      setError(err instanceof Error ? err.message : "הפעולה נכשלה");
      setBusy(false);
    }
  };

  const switchTo = (m: Mode) => {
    setMode(m);
    setError(null);
  };

  const start = () => {
    flushSync(() => switchTo("signUp"));
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    form.current?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "center" });
    form.current?.querySelector<HTMLElement>(".segmented button.active")?.focus({ preventScroll: true });
  };

  return (
    <main className="landing">
      <div className="landing-hero">
        <header className="landing-head">
          <p className="landing-brand">צעד</p>
          <h1>יודעים מה לרוץ היום</h1>
          <p>תוכנית ריצה אישית, מ-5 ק"מ ועד מרתון, עם קצב לכל אימון. אפשר גם לבחור מאמן שרואה את התוכנית ומעדכן אותה.</p>
        </header>
        <form ref={form} className="glass stack auth-form" onSubmit={submit} noValidate aria-label={mode === "signIn" ? "כניסה" : "הרשמה"}>
          <div className="segmented" role="group" aria-label="כניסה או הרשמה">
            <button type="button" aria-pressed={mode === "signIn"} className={mode === "signIn" ? "active" : ""} onClick={() => switchTo("signIn")}>יש לי חשבון</button>
            <button type="button" aria-pressed={mode === "signUp"} className={mode === "signUp" ? "active" : ""} onClick={() => switchTo("signUp")}>הרשמה</button>
          </div>

          {mode === "signUp" && (
            <>
              <Field label="אני…" group>
                <div className="segmented role-pick">
                  <button type="button" aria-pressed={role === "athlete"} className={role === "athlete" ? "active" : ""} onClick={() => setRole("athlete")}>🏃 מתאמן</button>
                  <button type="button" aria-pressed={role === "coach"} className={role === "coach" ? "active" : ""} onClick={() => setRole("coach")}>📋 מאמן</button>
                </div>
              </Field>
              <Field label="שם להצגה" hint={role === "coach" ? "כך המתאמנים יראו אותך ברשימת המאמנים" : "כך המאמן יראה אותך"}>
                <input id="auth-name" value={displayName} onChange={(e) => setDisplayName(e.target.value)} maxLength={40} autoComplete="name" placeholder="למשל: דנה כהן" />
              </Field>
            </>
          )}

          <Field label="שם משתמש" hint={mode === "signUp" ? "באנגלית, 3–20 תווים: אותיות, ספרות, . - _" : undefined}>
            <input
              id="auth-user"
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              dir="ltr"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="username"
              maxLength={20}
            />
          </Field>

          <Field label="סיסמה">
            <div className="password-row">
              <input
                id="auth-pass"
                type={show ? "text" : "password"}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                dir="ltr"
                autoComplete={mode === "signUp" ? "new-password" : "current-password"}
                maxLength={64}
              />
              <button type="button" onClick={() => setShow(!show)} aria-pressed={show}>{show ? "הסתרה" : "הצגה"}</button>
            </div>
          </Field>
          {mode === "signUp" && (
            <ul className="rules" aria-label="כללי סיסמה">
              {PASSWORD_RULES.map((r, i) => (
                <li key={r} className={ok[i] ? "ok" : ""}>{ok[i] ? "✓" : "○"} {r}</li>
              ))}
            </ul>
          )}

          {error && <p className="error" role="alert">{error}</p>}
          <button ref={magnet} type="submit" className="bib" disabled={busy}>
            {busy ? "רגע…" : mode === "signIn" ? "כניסה" : role === "coach" ? "הרשמה כמאמן" : "הרשמה כמתאמן"}
          </button>
          {mode === "signIn" ? (
            <p className="muted small">אין חשבון? <button type="button" className="link inline" onClick={() => switchTo("signUp")}>הרשמה</button></p>
          ) : (
            <p className="muted small">כדאי לשמור את שם המשתמש והסיסמה: אין שחזור סיסמה במייל.</p>
          )}
        </form>
      </div>
      <ErrorBoundary fallback={null}>
        <Suspense fallback={<div className="story-wait" />}>
          {story ? <WatchStory onStart={start} /> : <div className="story-wait" />}
        </Suspense>
      </ErrorBoundary>
    </main>
  );
}
