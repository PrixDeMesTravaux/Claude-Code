import { RequireAccount } from "@/components/auth/require-account";

/** Espace CLIENT — réservé aux comptes de type « client ». */
export default function EspaceClientLayout({ children }: { children: React.ReactNode }) {
  return <RequireAccount type="client">{children}</RequireAccount>;
}
