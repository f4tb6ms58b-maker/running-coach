import { createContext, useContext, useEffect, useId } from "react";

/** The sheet collects which of its forms hold typing that was not saved. */
export const UnsavedContext = createContext<((formId: string, dirty: boolean) => void) | null>(null);

/** Tells the sheet around this form whether closing it now would lose something. */
export function useUnsaved(dirty: boolean): void {
  const report = useContext(UnsavedContext);
  const id = useId();
  useEffect(() => {
    report?.(id, dirty);
    return () => report?.(id, false);
  }, [report, id, dirty]);
}
