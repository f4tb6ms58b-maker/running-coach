import { useInstallPrompt } from "../../ui/useInstallPrompt";

/** Add to home screen: opens like an app, fast, and works without internet. */
export function InstallCard() {
  const { state, install } = useInstallPrompt();
  if ((window as { claude?: unknown }).claude) return null; // not installable from the claude.ai preview
  return (
    <section className="card stack">
      <h2>אפליקציה במסך הבית</h2>
      {state === "installed" && <p className="muted">מותקן ✓ האפליקציה נפתחת ממסך הבית ועובדת גם בלי אינטרנט.</p>}
      {state === "promptable" && (
        <>
          <p className="muted small">נפתחת כמו אפליקציה רגילה, מהר יותר, ועובדת גם בלי אינטרנט.</p>
          <button type="button" className="primary" onClick={install}>התקנה למסך הבית</button>
        </>
      )}
      {state === "ios" && (
        <p className="muted small">ב-Safari: לוחצים על כפתור השיתוף <span aria-hidden="true">⬆︎</span> ← "הוספה למסך הבית". מאז האפליקציה נפתחת כמו אפליקציה רגילה ועובדת גם בלי אינטרנט.</p>
      )}
      {state === "unavailable" && (
        <p className="muted small">בטלפון: בתפריט הדפדפן בוחרים "הוספה למסך הבית" או "התקנת אפליקציה".</p>
      )}
    </section>
  );
}
