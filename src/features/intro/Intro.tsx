import { useState } from "react";

const SLIDES = [
  {
    icon: "🗓️",
    title: "תוכנית שבנויה בשבילך",
    text: "ממלאים כמה פרטים ומטרה (5 ק\"מ עד מרתון), ומקבלים תוכנית שבועית שעולה בהדרגה, עם שבוע קל כל שלושה או ארבעה שבועות, לפי כללים מהמחקר על ריצה. אפשר לשנות כל אימון: סוג, מרחק, יום ושעה.",
  },
  {
    icon: "🎯",
    title: "כל אימון עם קצב יעד",
    text: "לכל אימון יש מבנה (חימום, עיקר, שחרור) וטווח קצב. ריצות קלות צריכות להיות באמת קלות. אחרי שמתעדים ריצה, האפליקציה אומרת במשפט אחד איך היה.",
  },
  {
    icon: "📈",
    title: "כושר, עייפות ורעננות",
    text: "כושר = האימון של 6 השבועות האחרונים. עייפות = השבוע האחרון. רעננות = ההפרש. בזמן בנייה מרגישים קצת עייפים, וזה בסדר. לפני המרוץ התוכנית מורידה עומס כדי שתגיע רענן. בכל מקום יש ⓘ להסבר.",
  },
  {
    icon: "⌚",
    title: "לשעון, ליומן ולמאמן",
    text: "כל אימון יורד לשעון Garmin כקובץ, נכנס ליומן של הטלפון עם תזכורת, ואפשר לשתף קישור אחד עם המאמן: שניכם רואים ומשנים את אותה תוכנית.",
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
        <div className="intro-icon" aria-hidden="true">{slide.icon}</div>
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
