import { RequireAccount } from "@/components/auth/require-account";

/** Espace PARTENAIRE — réservé aux comptes de type « partenaire ». */
export default function EspacePartenaireLayout({ children }: { children: React.ReactNode }) {
  return <RequireAccount type="partenaire">{children}</RequireAccount>;
}
