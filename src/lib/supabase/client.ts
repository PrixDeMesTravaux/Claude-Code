"use client";

/**
 * Client Supabase navigateur. L'application fonctionne en « mode démo »
 * (données locales) tant que les variables d'environnement ne sont pas
 * configurées — utile en développement et pour la présentation.
 */
import { createBrowserClient } from "@supabase/ssr";
import type { SupabaseClient } from "@supabase/supabase-js";

export const isSupabaseConfigured = () =>
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

/**
 * Client navigateur SINGLETON. Une seule instance évite plusieurs clients Auth
 * en concurrence sur le verrou `navigator.locks` (deadlock de getUser/refresh).
 */
let browserClient: SupabaseClient | null = null;

export function createClient() {
  if (!isSupabaseConfigured()) return null;
  if (!browserClient) {
    browserClient = createBrowserClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        auth: {
          // Lock no-op : certains navigateurs embarqués bloquent sur
          // navigator.locks (getUser/refresh en deadlock). On exécute
          // directement — un seul client singleton, pas de concurrence.
          lock: async <R>(_name: string, _timeout: number, fn: () => Promise<R>) => fn(),
        },
      }
    );
  }
  return browserClient;
}
