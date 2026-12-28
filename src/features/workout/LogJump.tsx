import { type RefObject, useEffect, useState } from "react";

/** Stays at the bottom of a workout until the log form scrolls into view, and jumps to it. */
export function LogJump({ form }: { form: RefObject<HTMLDivElement | null> }) {
  const [below, setBelow] = useState(false);
  useEffect(() => {
    const el = form.current;
    if (!el || typeof IntersectionObserver === "undefined") return;
    // "In view" means the first fields show, not just the form's top edge.
    const seen = new IntersectionObserver(([e]) => setBelow(!e.isIntersecting && e.boundingClientRect.top > 0), { rootMargin: "0px 0px -160px 0px" });
    seen.observe(el);
    return () => seen.disconnect();
  }, [form]);

  const jump = () => {
    const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
    form.current?.scrollIntoView({ behavior: calm ? "auto" : "smooth", block: "start" });
    form.current?.querySelector<HTMLInputElement>("#log-duration")?.focus({ preventScroll: true });
  };

  if (!below) return null;
  return <div className="sheet-foot"><button type="button" className="bib" onClick={jump}>רצתי, לתיעוד</button></div>;
}
