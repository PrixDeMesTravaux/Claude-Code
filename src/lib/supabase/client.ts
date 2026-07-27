"use client";

/**
 * Client Supabase navigateur. L'application fonctionne en « mode démo »
 * (données locales) tant que les variables d'environnement ne sont pas
 * configurées — utile en développement et pour la présentation.
 */
import { createBrowserClient } from "@supabase/ssr";

export const isSupabaseConfigured = () =>
  Boolean(process.env.NEXT_PUBLIC_SUPABASE_URL && process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY);

export function createClient() {
  if (!isSupabaseConfigured()) return null;
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!
  );
}
