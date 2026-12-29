import { useEffect, useState } from "react";
import type { AccountApi, TraineeEntry } from "../../storage/types";
import { formatDate, goalLabel } from "../../ui/labels";
import { ScreenHero } from "../../ui/ScreenHero";
import { AccountCard } from "../account/AccountCard";
import { AthleteApp } from "../athlete/AthleteApp";

const OPEN_KEY = "coachOpen";

/** The coach's home: all their trainees; open one to see and change everything, as they would. */
export function CoachApp({ api }: { api: AccountApi }) {
  const [list, setList] = useState<TraineeEntry[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  // Which trainee is open survives a reload (kept in the address, like the screens are).
  const [open, setOpen] = useState<string | null>(() => new URLSearchParams(location.search).get(OPEN_KEY));

  useEffect(() => api.watchTrainees(setList, (e) => setError(e.message)), [api]);

  const openTrainee = (uid: string | null) => {
    const url = new URL(location.href);
    if (uid) url.searchParams.set(OPEN_KEY, uid);
    else url.searchParams.delete(OPEN_KEY);
    url.hash = uid ? "#today" : "";
    history.pushState(null, "", url);
    setOpen(uid);
  };
  useEffect(() => {
    const onPop = () => setOpen(new URLSearchParams(location.search).get(OPEN_KEY));
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  const current = open && list?.find((t) => t.uid === open);
  // No longer on the list (released, or picked another coach): back to the list.
  if (open && list && !current) setOpen(null);
  useEffect(() => {
    if (open || !new URLSearchParams(location.search).has(OPEN_KEY)) return;
    const url = new URL(location.href);
    url.searchParams.delete(OPEN_KEY);
    url.hash = "";
    history.replaceState(null, "", url);
  }, [open]);
  if (open && current) {
    return (
      <AthleteApp
        key={open}
        store={api.storeFor(open)}
        coachView={{ traineeName: current.name, back: () => openTrainee(null), release: () => api.releaseTrainee(open).then(() => openTrainee(null)) }}
      />
    );
  }

  return (
    <div className="app">
      <main>
        <div className="screen">
          <ScreenHero title="המתאמנים שלי" stats={list?.length ? [{ label: "מתאמנים", value: list.length }] : undefined} />
          {error && <p className="error-bar" role="alert">{error}</p>}
          {list === null && !error && <p className="loading" role="status">טוען…</p>}
          {list?.length === 0 && (
            <section className="card stack">
              <h2>עוד אין מתאמנים</h2>
              <p>
                מתאמנים נרשמים לאתר, ובפרופיל שלהם בוחרים אותך מרשימת המאמנים
                (את/ה מופיע/ה שם בתור <strong>{api.account.displayName}</strong>). מיד אחרי זה הם יופיעו כאן.
              </p>
              <p className="muted small">אפשר לשלוח להם את כתובת האתר: {location.origin + location.pathname}</p>
            </section>
          )}
          {list && list.length > 0 && (
            <ul className="trainees">
              {list.map((t) => (
                <li key={t.uid}>
                  <button type="button" className="trainee" onClick={() => openTrainee(t.uid)}>
                    <span className="trainee-name">{t.name}</span>
                    <span className="muted small">
                      {t.goalDistanceKm ? `מטרה: ${goalLabel(t.goalDistanceKm)}` : "עוד אין תוכנית"}
                      {t.endDate && ` · עד ${formatDate(t.endDate)}`}
                    </span>
                    {t.next && (
                      <span className="small">
                        הבא: {t.next.title} · {t.next.distanceKm} ק"מ · {formatDate(t.next.date)}
                      </span>
                    )}
                    <span className="trainee-go" aria-hidden="true">‹</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
          <AccountCard api={api} />
        </div>
      </main>
    </div>
  );
}
