/**
 * Proxy Next.js (remplaçant de middleware.ts) : rafraîchit la session Supabase
 * et protège les espaces par rôle. En mode démo (Supabase non configuré),
 * laisse passer — les pages affichent alors les données de démonstration.
 */
import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";

const PROTECTED: Record<string, string[]> = {
  "/espace-client": ["client", "admin"],
  "/espace-artisan": ["artisan", "admin"],
  "/espace-partenaire": ["partenaire", "admin"],
  "/admin": ["admin"],
};

export default async function proxy(request: NextRequest) {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) return NextResponse.next(); // mode démo

  let response = NextResponse.next({ request });
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
        response = NextResponse.next({ request });
        cookiesToSet.forEach(({ name, value, options }) =>
          response.cookies.set(name, value, options)
        );
      },
    },
  });

  const path = request.nextUrl.pathname;
  const required = Object.entries(PROTECTED).find(([prefix]) => path.startsWith(prefix))?.[1];

  if (required) {
    // 1) Utilisateur validé côté serveur (getUser interroge Supabase).
    let user = (await supabase.auth.getUser()).data.user;
    // 2) Repli si l'appel réseau serveur échoue (ex : dev sans accès sortant) :
    //    session décodée localement depuis le cookie (sans requête réseau).
    if (!user) {
      user = (await supabase.auth.getSession()).data.session?.user ?? null;
    }
    if (!user) {
      const redirect = new URL("/connexion", request.url);
      redirect.searchParams.set("next", path);
      return NextResponse.redirect(redirect);
    }
    // Rôle : le profil (source de vérité) si joignable, sinon le claim du JWT.
    let role: string | undefined;
    try {
      const { data: profile } = await supabase.from("profiles").select("role").eq("id", user.id).single();
      role = profile?.role;
    } catch {
      // requête réseau indisponible : on retombe sur le claim
    }
    role = role ?? (user.user_metadata?.role as string | undefined) ?? (user.app_metadata?.role as string | undefined);
    if (!role || !required.includes(role)) {
      return NextResponse.redirect(new URL("/", request.url));
    }
  }

  return response;
}

export const config = {
  matcher: ["/espace-client/:path*", "/espace-artisan/:path*", "/espace-partenaire/:path*", "/admin/:path*"],
};
