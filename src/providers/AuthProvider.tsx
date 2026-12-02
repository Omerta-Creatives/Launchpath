"use client";

import { createContext, useCallback, useContext, useMemo } from "react";
import { ThemeProvider, type ThemeProviderProps } from "next-themes";
import { authClient } from "@/lib/auth-client";
import { normalizeBetterAuthUser, type User } from "@/lib/auth-types";

type Props = ThemeProviderProps & { children: React.ReactNode };

type AuthContextType = {
  user: User | null;
  loading: boolean;
  refreshSession: () => Promise<void>;
  signOut: () => Promise<void>;
};

const AuthContext = createContext<AuthContextType | undefined>(undefined);

/**
 * Auth & Workspace provider backed by Better Auth + Neon Postgres.
 */
export function AuthProvider({ children, ...themeProps }: Props) {
  const { data: sessionData, isPending, refetch } = authClient.useSession();

  const user = useMemo(
    () => (sessionData?.user ? normalizeBetterAuthUser(sessionData.user) : null),
    [sessionData]
  );

  const refreshSession = useCallback(async () => {
    await refetch();
  }, [refetch]);

  const signOut = useCallback(async () => {
    await authClient.signOut();
  }, []);

  return (
    <ThemeProvider {...themeProps}>
      <AuthContext.Provider
        value={{
          user,
          loading: isPending,
          refreshSession,
          signOut,
        }}
      >
        {children}
      </AuthContext.Provider>
    </ThemeProvider>
  );
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used inside AuthProvider");
  }
  return context;
}
