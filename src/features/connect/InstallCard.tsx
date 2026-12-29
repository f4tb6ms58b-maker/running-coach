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
        <>
          <p className="muted small">נפתחת כמו אפליקציה רגילה, במסך מלא, ועובדת גם בלי אינטרנט.</p>
          <ol className="numbered">
            <li>פותחים את האתר ב-Safari ולוחצים על כפתור השיתוף (ריבוע עם חץ למעלה). אם לא רואים אותו, הוא בתוך כפתור שלוש הנקודות.</li>
            <li>בוחרים "הוספה למסך הבית", ואז "הוספה".</li>
            <li>פותחים מהאייקון "צעד" במסך הבית. בפעם הראשונה צריך להיכנס שוב לחשבון.</li>
          </ol>
        </>
      )}
      {state === "unavailable" && (
        <p className="muted small">בטלפון: בתפריט הדפדפן בוחרים "הוספה למסך הבית" או "התקנת אפליקציה".</p>
      )}
    </section>
  );
}
