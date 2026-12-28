import { useEffect, useRef } from "react";

/** How many panels are open now (a panel remounted by React must not add a second history entry). */
let open = 0;

const inPanel = () => !!(history.state as { panel?: true } | null)?.panel;
const enter = () => {
  try {
    if (!inPanel()) history.pushState({ panel: true }, "");
  } catch {
    // no history here (sandboxed page): the panel still closes with its own button
  }
};

/**
 * The phone's back button closes the open panel instead of changing the screen behind it.
 * `onBack` returns false to keep the panel open (e.g. to ask about unsaved typing first).
 */
export function useBackToClose(onBack: () => boolean): void {
  const back = useRef(onBack);
  useEffect(() => {
    back.current = onBack;
  }, [onBack]);

  useEffect(() => {
    open++;
    enter();
    const onPop = () => {
      if (!inPanel() && !back.current()) enter();
    };
    addEventListener("popstate", onPop);
    return () => {
      open--;
      removeEventListener("popstate", onPop);
      // Closed some other way: drop the entry this panel added.
      setTimeout(() => {
        if (open === 0 && inPanel()) history.back();
      });
    };
  }, []);
}
