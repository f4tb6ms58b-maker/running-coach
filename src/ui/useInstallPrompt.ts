import { useEffect, useState } from "react";

interface InstallEvent extends Event {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
}

let deferred: InstallEvent | null = null;
const listeners = new Set<() => void>();
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (e) => {
    e.preventDefault();
    deferred = e as InstallEvent;
    listeners.forEach((l) => l());
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    listeners.forEach((l) => l());
  });
}

export type InstallState = "installed" | "promptable" | "ios" | "unavailable";

function current(): InstallState {
  if (window.matchMedia?.("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone) return "installed";
  if (deferred) return "promptable";
  if (/iPhone|iPad|iPod/.test(navigator.userAgent)) return "ios";
  return "unavailable";
}

/** Whether the app can be added to the home screen, and how. */
export function useInstallPrompt() {
  const [state, setState] = useState<InstallState>(current);
  useEffect(() => {
    const update = () => setState(current());
    listeners.add(update);
    return () => void listeners.delete(update);
  }, []);
  const install = async () => {
    if (!deferred) return;
    await deferred.prompt();
    await deferred.userChoice;
    deferred = null;
    setState(current());
  };
  return { state, install };
}
