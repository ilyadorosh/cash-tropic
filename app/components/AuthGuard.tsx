"use client";

import { useEffect, useState, type ReactNode } from "react";
import { askAdminCode, hasAdminCode } from "@/app/lib/admin-fetch";

/** Hides the admin UI until a code is entered. The API does the real check. */
export default function AuthGuard({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false);

  useEffect(() => setReady(hasAdminCode()), []);

  if (ready) return <>{children}</>;
  return (
    <div style={{ padding: 24 }}>
      <button onClick={() => setReady(askAdminCode())}>Enter admin code</button>
    </div>
  );
}
