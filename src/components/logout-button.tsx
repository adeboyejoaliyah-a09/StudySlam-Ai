"use client";

import { useState } from "react";

export function LogoutButton() {
  const [busy, setBusy] = useState(false);
  return (
    <button
      type="button"
      disabled={busy}
      onClick={async () => {
        setBusy(true);
        const response = await fetch("/api/auth/logout", { method: "POST" });
        if (response.redirected) window.location.assign(response.url);
        else if (!response.ok) setBusy(false);
      }}
      className="mt-3 block text-sm font-semibold text-slate-500 hover:text-indigo-700"
    >
      {busy ? "Signing out..." : "Sign out"}
    </button>
  );
}
