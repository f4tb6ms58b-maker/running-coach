import { Component, type ErrorInfo, type ReactNode } from "react";

interface State {
  failed: boolean;
}

/**
 * A screen that crashes while drawing shows a way out instead of a blank page.
 * Saved data is not touched: reloading draws everything again from it.
 */
export class ErrorBoundary extends Component<{ children: ReactNode; /** Shown instead of the full crash message, for parts the page works without. */ fallback?: ReactNode }, State> {
  state: State = { failed: false };

  static getDerivedStateFromError(): State {
    return { failed: true };
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error(error, info.componentStack);
  }

  render() {
    if (!this.state.failed) return this.props.children;
    if (this.props.fallback !== undefined) return this.props.fallback;
    return (
      <div className="setup-screen">
        <section className="card stack crash" role="alert">
          <h2>משהו השתבש בהצגת המסך</h2>
          <p>הנתונים שלך שמורים. רענון הדף בדרך כלל פותר את זה.</p>
          <div className="actions">
            <button type="button" className="primary" onClick={() => location.reload()}>רענון</button>
            <button type="button" onClick={() => { location.hash = "today"; location.reload(); }}>חזרה למסך הראשי</button>
          </div>
        </section>
      </div>
    );
  }
}
