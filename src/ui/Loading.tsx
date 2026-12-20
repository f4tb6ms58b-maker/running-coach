/** While data loads: the outline of a screen, so the page does not jump when it arrives. */
export function Loading() {
  return (
    <div className="skeleton-screen" role="status" aria-live="polite">
      <span className="sr-only">טוען…</span>
      <div className="skeleton skeleton-hero" />
      <div className="skeleton skeleton-card" />
      <div className="skeleton skeleton-card" />
    </div>
  );
}
