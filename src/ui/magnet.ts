const REACH = 70; // px around a button where it starts to lean

/** The yellow buttons lean towards a nearby mouse. Touch screens and reduced motion keep them still. */
export function startMagnet(): void {
  if (!matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)").matches) return;
  let leaning: HTMLElement | null = null;
  const rest = () => {
    if (leaning) leaning.style.translate = "";
    leaning = null;
  };
  const onMove = (e: PointerEvent) => {
    const inSheet = document.querySelector(".sheet"); // what is behind an open sheet stays still
    let best: { el: HTMLElement; r: DOMRect; pull: number } | null = null;
    for (const el of (inSheet ?? document).querySelectorAll<HTMLElement>("button.bib:not(:disabled), .fab")) {
      const r = el.getBoundingClientRect();
      const x = Math.max(r.left - e.clientX, 0, e.clientX - r.right);
      const y = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom);
      const pull = 1 - Math.hypot(x, y) / REACH;
      if (pull > 0 && (!best || pull > best.pull)) best = { el, r, pull };
    }
    if (best?.el !== leaning) rest();
    if (!best) return;
    const { el, r, pull } = best;
    leaning = el;
    const x = ((e.clientX - (r.left + r.right) / 2) / (r.width / 2 + REACH)) * 12 * pull;
    const y = ((e.clientY - (r.top + r.bottom) / 2) / (r.height / 2 + REACH)) * 9 * pull;
    el.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
  };
  addEventListener("pointermove", onMove, { passive: true });
  document.documentElement.addEventListener("pointerleave", rest);
}
