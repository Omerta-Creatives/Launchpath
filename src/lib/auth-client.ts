"use client";

import { createAuthClient } from "better-auth/react";
import { inferAdditionalFields, twoFactorClient } from "better-auth/client/plugins";
import type { auth } from "@/lib/auth";

export const authClient = createAuthClient({
  plugins: [
    inferAdditionalFields<typeof auth>(),
    twoFactorClient({
      onTwoFactorRedirect() {
        if (typeof window !== "undefined") {
          const params = new URLSearchParams(window.location.search);
          const next = params.get("redirectedFrom") || "/dashboard";
          window.location.href = `/mfa?redirectedFrom=${encodeURIComponent(next)}`;
        }
      },
    }),
  ],
});
