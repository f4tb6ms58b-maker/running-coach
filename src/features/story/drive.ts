import { type Pose, type Watch, createWatch } from "./watch";

interface Options {
  /** Where the watch should be now; asked again on every frame that is drawn. */
  goal: () => Pose;
  /** Where it starts. Without it, the first frame is already at the goal. */
  from?: Pose;
  /** How slowly it follows, in ms. */
  ease: number;
  /** Alone in its frame, instead of beside the page's text. */
  centred?: boolean;
  /** No WebGL, or it was lost. */
  onFail: () => void;
}

/** Draws the watch gliding towards its goal, and only while it moves and is on screen. */
export function driveWatch(canvas: HTMLCanvasElement, { goal, from, ease, centred, onFail }: Options): { wake: () => void; stop: () => void } {
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let watch: Watch | null = null;
  let frame = 0;
  let last = 0;
  let gone = false;
  let visible = false;
  let now: Pose | null = from && !calm ? { ...from } : null;

  const tick = (time: number) => {
    frame = 0;
    // The same glide at any frame rate; after a rest, start from one normal frame.
    const step = 1 - Math.exp(-(last ? Math.min(time - last, 100) : 16) / ease);
    last = 0;
    if (!watch || !visible) return;
    const to = goal();
    let moving = false;
    if (!now || calm) now = to;
    else
      for (const k of Object.keys(to) as (keyof Pose)[]) {
        const d = to[k] - now[k];
        if (Math.abs(d) > 0.0005) moving = true;
        now[k] += d * step;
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
  const onResize = () => {
    watch?.resize();
    wake();
  };
  const onLost = (e: Event) => {
    e.preventDefault();
    if (!gone) onFail();
  };
  const seen = new IntersectionObserver(([e]) => {
    visible = e.isIntersecting;
    wake();
  });

  // The screen's text is drawn with the page's fonts, so wait for them (but not for long).
  const fonts = Promise.all([document.fonts.load("700 100px Karantina", "פ"), document.fonts.load('700 100px "Barlow Condensed"', "4")]);
  void Promise.race([fonts, new Promise((r) => setTimeout(r, 2500))]).catch(() => {}).then(() => {
    if (gone) return;
    watch = createWatch(canvas, centred);
    if (!watch) return onFail();
    wake();
  });
  seen.observe(canvas);
  addEventListener("resize", onResize);
  canvas.addEventListener("webglcontextlost", onLost);
  return {
    wake,
    stop: () => {
      gone = true;
      cancelAnimationFrame(frame);
      seen.disconnect();
      removeEventListener("resize", onResize);
      canvas.removeEventListener("webglcontextlost", onLost);
    },
  };
}
