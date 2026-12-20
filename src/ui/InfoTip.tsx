import { useEffect, useId, useRef, useState } from "react";
import { GLOSSARY, type GlossaryKey } from "./glossary";

/** A small ⓘ next to a term; tap to read what it means in plain words. */
export function InfoTip({ term }: { term: GlossaryKey }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const ref = useRef<HTMLSpanElement>(null);
  const { title, text } = GLOSSARY[term];

  useEffect(() => {
    if (!open) return;
    const close = (e: Event) => {
      if (e instanceof KeyboardEvent ? e.key === "Escape" : !ref.current?.contains(e.target as Node)) setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [open]);

  return (
    <span className="infotip" ref={ref}>
      <button type="button" className="infotip-btn" aria-label={`מה זה ${title}?`} aria-expanded={open} aria-controls={id} onClick={() => setOpen((o) => !o)}>
        i
      </button>
      {open && (
        <span id={id} role="tooltip" className="infotip-pop">
          <strong>{title}</strong> {text}
        </span>
      )}
    </span>
  );
}
