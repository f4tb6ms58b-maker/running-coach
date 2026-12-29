import { type RefObject, useEffect, useRef } from "react";

const REACH = 70; // px around the button where it starts to lean

/** The button leans towards a nearby mouse. Touch screens and reduced motion keep it still. */
export function useMagnet<T extends HTMLElement>(): RefObject<T | null> {
  const ref = useRef<T>(null);
  useEffect(() => {
    if (!matchMedia("(hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)").matches) return;
    let leaning = false;
    const onMove = (e: PointerEvent) => {
      const el = ref.current;
      if (!el) return;
      const r = el.getBoundingClientRect();
      const outX = Math.max(r.left - e.clientX, 0, e.clientX - r.right);
      const outY = Math.max(r.top - e.clientY, 0, e.clientY - r.bottom);
      const pull = 1 - Math.hypot(outX, outY) / REACH;
      if (pull <= 0) {
        if (leaning) el.style.translate = "";
        leaning = false;
        return;
      }
      leaning = true;
      const x = ((e.clientX - (r.left + r.right) / 2) / (r.width / 2 + REACH)) * 12 * pull;
      const y = ((e.clientY - (r.top + r.bottom) / 2) / (r.height / 2 + REACH)) * 9 * pull;
      el.style.translate = `${x.toFixed(1)}px ${y.toFixed(1)}px`;
    };
    addEventListener("pointermove", onMove, { passive: true });
    return () => removeEventListener("pointermove", onMove);
  }, []);
  return ref;
}
