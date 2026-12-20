import { useCallback, useEffect, useState } from "react";

export const ROUTES = ["today", "calendar", "progress", "profile"] as const;
export type Route = (typeof ROUTES)[number];

const parse = (): Route => {
  const h = location.hash.slice(1);
  return (ROUTES as readonly string[]).includes(h) ? (h as Route) : "today";
};

/** The current screen, kept in the URL hash so it survives reloads and can be linked. */
export function useHashRoute(): [Route, (r: Route) => void] {
  const [route, setRoute] = useState<Route>(parse);
  useEffect(() => {
    const onChange = () => setRoute(parse());
    addEventListener("hashchange", onChange);
    return () => removeEventListener("hashchange", onChange);
  }, []);
  const go = useCallback((r: Route) => {
    location.hash = r;
    scrollTo(0, 0);
  }, []);
  return [route, go];
}
