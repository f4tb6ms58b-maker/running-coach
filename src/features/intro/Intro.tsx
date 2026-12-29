import { Suspense, lazy, useState } from "react";
import { ErrorBoundary } from "../../ui/ErrorBoundary";

const WatchFigure = lazy(() => import("../story/WatchFigure"));

const SLIDES = [
  {
    icon: "🗓️",
    layer: 1,
    title: "תוכנית שבנויה בשבילך",
    text: "ממלאים כמה פרטים ומטרה (5 ק\"מ עד מרתון), ומקבלים תוכנית שבועית שעולה בהדרגה, עם שבוע קל כל שלושה או ארבעה שבועות, לפי כללים מהמחקר על ריצה. אפשר לשנות כל אימון: סוג, מרחק, יום ושעה.",
  },
  {
    icon: "🎯",
    layer: 0,
    title: "כל אימון עם קצב יעד",
    text: "לכל אימון יש מבנה (חימום, עיקר, שחרור) וטווח קצב. ריצות קלות צריכות להיות באמת קלות. אחרי שמתעדים ריצה, האפליקציה אומרת במשפט אחד איך היה.",
  },
  {
    icon: "📈",
    layer: 2,
    title: "כושר, עייפות ורעננות",
    text: "כושר = האימון של 6 השבועות האחרונים. עייפות = השבוע האחרון. רעננות = ההפרש. בזמן בנייה מרגישים קצת עייפים, וזה בסדר. לפני המרוץ התוכנית מורידה עומס כדי שתגיע רענן. בכל מקום יש ⓘ להסבר.",
  },
  {
    icon: "⌚",
    layer: 3,
    title: "לשעון, ליומן ולמאמן",
    text: "כל אימון יורד לשעון Garmin כקובץ ונכנס ליומן של הטלפון עם תזכורת. מאמן שבוחרים בפרופיל רואה את אותה תוכנית ויכול לשנות אותה.",
  },
];

/** A short walkthrough, shown once and available again from the profile. */
export function Intro({ onDone }: { onDone: () => void }) {
  const [i, setI] = useState(0);
  const slide = SLIDES[i];
  const last = i === SLIDES.length - 1;
  return (
    <div className="intro" role="dialog" aria-modal="true" aria-labelledby="intro-title">
      <div className="intro-card">
        <div className="intro-figure" aria-hidden="true">
          <ErrorBoundary fallback={<span className="intro-icon">{slide.icon}</span>}>
            <Suspense fallback={null}><WatchFigure focus={slide.layer} fallback={slide.icon} /></Suspense>
          </ErrorBoundary>
        </div>
        <h2 id="intro-title">{slide.title}</h2>
        <p>{slide.text}</p>
        <div className="intro-dots" aria-label={`שלב ${i + 1} מתוך ${SLIDES.length}`}>
          {SLIDES.map((_, j) => <span key={j} className={j === i ? "on" : ""} />)}
        </div>
        <div className="row-between">
          <button type="button" className="link" onClick={onDone}>דילוג</button>
          <div className="row">
            {i > 0 && <button type="button" onClick={() => setI(i - 1)}>הקודם</button>}
            <button type="button" className="primary" onClick={() => (last ? onDone() : setI(i + 1))}>{last ? "יאללה, מתחילים" : "הבא"}</button>
          </div>
        </div>
      </div>
    </div>
  );
}
