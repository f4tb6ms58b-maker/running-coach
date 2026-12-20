import { useState } from "react";
import type { AccountApi } from "../../storage/types";

/** Who is signed in, and signing out. */
export function AccountCard({ api }: { api: AccountApi }) {
  const [busy, setBusy] = useState(false);
  const { displayName, username, role } = api.account;
  return (
    <section className="card stack">
      <h2>החשבון שלי</h2>
      <p>
        <strong>{displayName}</strong> · {role === "coach" ? "מאמן" : "מתאמן"}
        <br />
        <span className="muted small">שם משתמש: <bdi dir="ltr">{username}</bdi></span>
      </p>
      <button
        type="button"
        disabled={busy}
        onClick={async () => {
          setBusy(true);
          await api.signOut().catch(() => setBusy(false));
        }}
      >
        {busy ? "יוצא…" : "יציאה מהחשבון"}
      </button>
    </section>
  );
}
