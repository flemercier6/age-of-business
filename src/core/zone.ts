import type { GridPos, Rotation, ZoneType } from './types';

/**
 * Une ZONE occupe exactement 1 case et a une capacité de 1 employé.
 * Elle est d'abord "en construction" (buildSecondsRemaining > 0) pendant
 * buildTotalSec secondes, puis devient active.
 */
export interface Zone {
  id: number;
  pos: GridPos;
  type: ZoneType;
  assignedEmployeeId: number | null;
  /** Orientation du poste (cosmétique, aucun effet sur la production). */
  rotation: Rotation;
  /** Secondes restantes avant la fin de la construction (0 = opérationnelle). */
  buildSecondsRemaining: number;
  /** Durée totale de construction, pour calculer la progression [0–1]. */
  buildTotalSec: number;
}

/** buildTimeSec = 0 pour les zones déjà construites (état initial). */
export function createZone(id: number, pos: GridPos, type: ZoneType, buildTimeSec = 0): Zone {
  return {
    id,
    pos,
    type,
    assignedEmployeeId: null,
    // Les postes voisins ne regardent pas tous dans la même direction.
    rotation: (pos.row + pos.col) % 2 === 0 ? 0 : 1,
    buildSecondsRemaining: buildTimeSec,
    buildTotalSec: buildTimeSec,
  };
}
