/**
 * Moteur de métrage — grandeurs géométriques par pièce (CDC §7.2).
 *
 *   Surface sol        = L × l
 *   Surface plafond    = L × l
 *   Périmètre          = 2 × (L + l)
 *   Surface murs brute = périmètre × H
 *   Surface murs nette = surface murs brute − surfaces des ouvertures
 *   Volume             = L × l × H
 *
 * Fonctions pures, déterministes, testables.
 */
import type { Opening, RoomInput, RoomMetrics } from "@/types";

const round2 = (n: number) => Math.round(n * 100) / 100;

export function openingsSurface(openings: Opening[]): number {
  return round2(
    openings.reduce((acc, o) => acc + o.width * o.height * o.count, 0)
  );
}

export function computeRoomMetrics(room: Pick<RoomInput, "length" | "width" | "height" | "openings">): RoomMetrics {
  const { length: L, width: l, height: H } = room;
  const surface_floor = round2(L * l);
  const surface_ceiling = round2(L * l);
  const perimeter = round2(2 * (L + l));
  const surface_walls_gross = round2(perimeter * H);
  const surface_openings = openingsSurface(room.openings ?? []);
  // La surface nette ne peut pas être négative : garde-fou d'incohérence.
  const surface_walls = round2(Math.max(0, surface_walls_gross - surface_openings));
  const volume = round2(L * l * H);
  return {
    surface_floor,
    surface_ceiling,
    perimeter,
    surface_walls_gross,
    surface_openings,
    surface_walls,
    volume,
    height: H,
  };
}

/** Incohérences de métrage signalées à l'agent de validation. */
export function checkRoomConsistency(room: RoomInput): string[] {
  const issues: string[] = [];
  const m = computeRoomMetrics(room);
  if (m.surface_openings > m.surface_walls_gross * 0.9) {
    issues.push(
      `${room.name} : surface d'ouvertures (${m.surface_openings} m²) incohérente avec la surface de murs brute (${m.surface_walls_gross} m²).`
    );
  }
  if (room.height < 1.8 || room.height > 6) {
    issues.push(`${room.name} : hauteur sous plafond inhabituelle (${room.height} m) — à confirmer.`);
  }
  if (m.surface_floor < 1) {
    issues.push(`${room.name} : surface au sol très faible (${m.surface_floor} m²) — vérifier les dimensions.`);
  }
  if (m.surface_floor > 200) {
    issues.push(`${room.name} : surface au sol très importante (${m.surface_floor} m²) — vérifier les dimensions.`);
  }
  return issues;
}

export function computeAllMetrics(rooms: RoomInput[]): Record<string, RoomMetrics> {
  return Object.fromEntries(rooms.map((r) => [r.id, computeRoomMetrics(r)]));
}
