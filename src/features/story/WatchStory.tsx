import { useEffect, useRef, useState } from "react";
import { useMagnet } from "../../ui/useMagnet";
import { type Pose, type Watch, createWatch } from "./watch";

/** One stop per layer of the watch, from the screen down to the sensor. */
const LAYERS = [
  { title: "מה לרוץ היום, ובאיזה קצב", text: "לכל חלק באימון יש טווח קצב משלו.", example: true },
  { title: "תוכנית שנבנית שבוע אחרי שבוע", text: "הנפח עולה בהדרגה, עם שבוע קל כל שלושה או ארבעה שבועות, ויורד לפני המרוץ." },
  { title: "כושר, עייפות ורעננות", text: "כל ריצה שמתעדים מעדכנת את המצב הגופני, את הקצבים ואת הצפי למרוץ." },
  { title: "הריצה חוזרת ליומן", text: "מחברים את Garmin פעם אחת דרך intervals.icu, והריצות נכנסות ליומן ומשויכות לאימון. אפשר גם לייבא קובץ מהשעון." },
];

const clamp = (n: number) => Math.max(0, Math.min(1, n));
const ease = (t: number) => t * t * (3 - 2 * t);

/**
 * Scrolling takes a running watch apart: the canvas stays in place while the steps pass over it.
 * The steps are ordinary text in the page, so they read the same without WebGL or motion.
 */
export default function WatchStory({ onStart }: { onStart: () => void }) {
  const root = useRef<HTMLElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const magnet = useMagnet<HTMLButtonElement>();
  const [flat, setFlat] = useState(false);

  useEffect(() => {
    const el = canvas.current!;
    const section = root.current!;
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let watch: Watch | null = null;
    let frame = 0;
    let gone = false;
    let visible = false;
    const pointer = { x: 0, y: 0 };
    let now: Pose | null = null;

    /** Where the scroll says the watch should be. */
    const target = (): Pose => {
      const h = innerHeight;
      const stops = section.querySelectorAll<HTMLElement>(".story-step");
      // 0 while the opening is on screen, 1..4 when that layer's text is centred, 5 at the end.
      const s = -section.getBoundingClientRect().top / (stops[0]?.offsetHeight || h);
      const open = calm ? 1 : ease(clamp((s - 0.15) / 0.7)) * (1 - ease(clamp((s - 4.25) / 0.65)));
      const at = s - 1;
      const layer = Math.floor(at), part = at - layer;
      // Rest on each layer, then move quickly to the next.
      const focus = calm ? Math.round(at) : layer + ease(clamp((part - 0.3) / 0.4));
      return { open, focus: Math.max(0, Math.min(3, focus)), along: calm ? 0.5 : clamp(s / 5), turnX: pointer.y * 0.12, turnY: pointer.x * 0.3 };
    };

    let last = 0;
    const tick = (time: number) => {
      frame = 0;
      // The same glide at any frame rate; after a rest, start from one normal frame.
      const step = 1 - Math.exp(-(last ? Math.min(time - last, 100) : 16) / 95);
      last = 0;
      if (!watch || !visible) return;
      const goal = target();
      let moving = false;
      if (!now || calm) now = goal;
      else
        for (const k of Object.keys(goal) as (keyof Pose)[]) {
          const d = goal[k] - now[k];
          if (Math.abs(d) > 0.0005) moving = true;
          now[k] += d * step; // glide after the scroll instead of jumping with it
        }
      watch.draw(now);
      if (moving) {
        last = time;
        wake();
      }
    };
    const wake = () => {
      if (!frame && !gone) frame = requestAnimationFrame(tick);
    };

    const onMove = (e: PointerEvent) => {
      if (e.pointerType !== "mouse" || calm) return;
      pointer.x = (e.clientX / innerWidth) * 2 - 1;
      pointer.y = (e.clientY / innerHeight) * 2 - 1;
      wake();
    };
    const onResize = () => {
      watch?.resize();
      wake();
    };
    const onLost = (e: Event) => {
      e.preventDefault();
      if (!gone) setFlat(true);
    };
    const seen = new IntersectionObserver(([e]) => {
      visible = e.isIntersecting;
      wake();
    });

    // The screen's text is drawn with the page's fonts, so wait for them (but not for long).
    const fonts = Promise.all([document.fonts.load("700 100px Karantina", "פ"), document.fonts.load('700 100px "Barlow Condensed"', "4")]);
    void Promise.race([fonts, new Promise((r) => setTimeout(r, 2500))]).catch(() => {}).then(() => {
      if (gone) return;
      watch = createWatch(el);
      if (!watch) return setFlat(true);
      wake();
    });
    seen.observe(section);
    addEventListener("scroll", wake, { passive: true });
    addEventListener("resize", onResize);
    addEventListener("pointermove", onMove, { passive: true });
    el.addEventListener("webglcontextlost", onLost);
    return () => {
      gone = true;
      cancelAnimationFrame(frame);
      seen.disconnect();
      removeEventListener("scroll", wake);
      removeEventListener("resize", onResize);
      removeEventListener("pointermove", onMove);
      el.removeEventListener("webglcontextlost", onLost);
    };
  }, []);

  return (
    <section ref={root} id="story" className={`story${flat ? " is-flat" : ""}`} aria-labelledby="story-h">
      <div className="story-stage" aria-hidden="true"><canvas ref={canvas} /></div>
      <div className="story-steps">
        <div className="story-step story-open">
          <h2 id="story-h" className="story-title">מה יש בפנים</h2>
          <p className="story-cue">גוללים, והשעון נפתח שכבה אחרי שכבה.</p>
        </div>
        {LAYERS.map((l) => (
          <article key={l.title} className="story-step">
            <div className="glass">
              <h3>{l.title}</h3>
              <p>{l.text}{l.example && <span className="story-cue"> על המסך כאן: אימון לדוגמה.</span>}</p>
            </div>
          </article>
        ))}
        <div className="story-step story-end">
          <h2 className="story-title">הריצה הבאה מחכה</h2>
          <button ref={magnet} type="button" className="bib" onClick={onStart}>פתיחת חשבון</button>
        </div>
      </div>
    </section>
  );
}
