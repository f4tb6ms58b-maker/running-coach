import { type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { useBackToClose } from "./backToClose";
import { UnsavedContext } from "./unsaved";

interface Props {
  title: string;
  onClose: () => void;
  children: ReactNode;
  /** Continues the blue track under the title: the numbers and the shape of a workout. */
  band?: ReactNode;
  /** Stays visible at the bottom while the content scrolls. */
  footer?: ReactNode;
}

const FOCUSABLE =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])';

/**
 * A modal panel that slides up from the bottom on phones and sits centred on wide screens.
 * Tab stays inside it, Escape and the back button close it (asking first when typing would be lost), and focus goes back to whatever opened it.
 */
export function Sheet({ title, onClose, children, band, footer }: Props) {
  const panel = useRef<HTMLDivElement>(null);
  const unsaved = useRef(new Set<string>());
  const [asking, setAsking] = useState(false);
  const report = useCallback((id: string, dirty: boolean) => {
    if (dirty) unsaved.current.add(id);
    else unsaved.current.delete(id);
    if (unsaved.current.size === 0) setAsking(false);
  }, []);

  /** Closes, unless a form has unsaved typing: then asks. Returns whether it closed. */
  const requestClose = useCallback(() => {
    if (unsaved.current.size > 0) {
      setAsking(true);
      return false;
    }
    onClose();
    return true;
  }, [onClose]);
  useBackToClose(requestClose);
  const close = useRef(requestClose);
  useEffect(() => {
    close.current = requestClose;
  }, [requestClose]);

  useEffect(() => {
    const opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") return void close.current();
      const box = panel.current;
      if (e.key !== "Tab" || !box) return;
      const items = [...box.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.getClientRects().length > 0);
      if (items.length === 0) return e.preventDefault();
      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;
      if (e.shiftKey && (active === first || active === box || !box.contains(active))) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && (active === last || !box.contains(active))) {
        e.preventDefault();
        first.focus();
      }
    };
    addEventListener("keydown", onKey);
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    panel.current?.focus();
    return () => {
      removeEventListener("keydown", onKey);
      document.body.style.overflow = overflow;
      if (opener?.isConnected) opener.focus();
    };
  }, []);

  return (
    <div className="sheet-backdrop" onClick={requestClose}>
      <div
        className="sheet"
        role="dialog"
        aria-modal="true"
        aria-label={title}
        tabIndex={-1}
        ref={panel}
        onClick={(e) => e.stopPropagation()}
      >
        <header className="sheet-head">
          <h2>{title}</h2>
          <button type="button" className="icon-btn" onClick={requestClose} aria-label="סגירה">✕</button>
          {asking && (
            <div className="sheet-ask" role="alertdialog" aria-label="פרטים שלא נשמרו">
              <p>מה שהקלדת עוד לא נשמר.</p>
              <div className="row">
                <button type="button" className="primary" autoFocus onClick={() => setAsking(false)}>להמשיך למלא</button>
                <button type="button" onClick={onClose}>לסגור בלי לשמור</button>
              </div>
            </div>
          )}
        </header>
        <UnsavedContext value={report}>
          {band && <div className="hero sheet-band">{band}</div>}
          <div className="sheet-body">{children}</div>
          {footer}
        </UnsavedContext>
      </div>
    </div>
  );
}
