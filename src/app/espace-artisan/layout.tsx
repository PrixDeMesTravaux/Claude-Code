import { RequireAccount } from "@/components/auth/require-account";

/** Espace ARTISAN — réservé aux comptes de type « artisan ». */
export default function EspaceArtisanLayout({ children }: { children: React.ReactNode }) {
  return <RequireAccount type="artisan">{children}</RequireAccount>;
}
