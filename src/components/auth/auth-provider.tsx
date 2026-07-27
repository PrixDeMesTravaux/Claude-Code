"use client";

/**
 * Contexte d'authentification global. Résout le compte courant via l'API
 * unifiée (Supabase si configuré, sinon démo localStorage) et le partage à
 * toute l'application. Les composants utilisent `useAuth()` au lieu d'accéder
 * directement au backend.
 */
import { createContext, useCallback, useContext, useEffect, useState } from "react";
import { currentAccount, onAuthChange, signOut as doSignOut, type CompteClient } from "@/services/auth-client";

interface AuthContextValue {
  compte: CompteClient | null;
  loading: boolean;
  refresh: () => Promise<void>;
  signOut: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue>({
  compte: null,
  loading: true,
  refresh: async () => {},
  signOut: async () => {},
});

export function useAuth() {
  return useContext(AuthContext);
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [compte, setCompte] = useState<CompteClient | null>(null);
  const [loading, setLoading] = useState(true);

  const refresh = useCallback(async () => {
    try {
      setCompte(await currentAccount());
    } catch {
      setCompte(null);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
    // Supabase : changements de session ; démo : focus / storage (multi-onglets).
    const off = onAuthChange(refresh);
    const onFocus = () => refresh();
    window.addEventListener("focus", onFocus);
    window.addEventListener("storage", onFocus);
    return () => {
      off();
      window.removeEventListener("focus", onFocus);
      window.removeEventListener("storage", onFocus);
    };
  }, [refresh]);

  const signOut = useCallback(async () => {
    await doSignOut();
    await refresh();
  }, [refresh]);

  return (
    <AuthContext.Provider value={{ compte, loading, refresh, signOut }}>
      {children}
    </AuthContext.Provider>
  );
}
