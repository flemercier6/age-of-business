import type { Balance } from '../config/balance';
import type { AmenityType, GridPos } from './types';

/** Les deux orientations possibles, toutes deux face à la caméra. */
export type AmenityRotation = 0 | 1;

/** Un aménagement (espace détente, cabines, salle de réunion...), posé dans l'espace commun ou à la place de postes. */
export interface Amenity {
  /** Numéroté avec les zones : un identifiant désigne soit un poste, soit un aménagement. */
  id: number;
  type: AmenityType;
  /** Cases occupées, celle du fond en premier. */
  cells: GridPos[];
  rotation: AmenityRotation;
  /** Secondes restantes avant la fin des travaux (0 = en service). */
  buildSecondsRemaining: number;
  buildTotalSec: number;
}

/** Emplacement d'un aménagement : ses cases et son orientation. */
export type Spot = Pick<Amenity, 'cells' | 'rotation'>;

export function createAmenity(id: number, type: AmenityType, spot: Spot, buildTimeSec: number): Amenity {
  return { id, type, ...spot, buildSecondsRemaining: buildTimeSec, buildTotalSec: buildTimeSec };
}

/** Tous les emplacements d'une orientation donnée qui passent par la case `pos`. */
export function spotsThrough(type: AmenityType, pos: GridPos, rotation: AmenityRotation, b: Balance): Spot[] {
  const [depth, width] = b.amenities[type].size;
  const [rows, cols] = rotation === 0 ? [depth, width] : [width, depth];
  const spots: Spot[] = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cells = Array.from({ length: rows * cols }, (_, i) => ({
        floor: pos.floor,
        row: pos.row - r + Math.floor(i / cols),
        col: pos.col - c + (i % cols),
      }));
      spots.push({ cells, rotation });
    }
  }
  return spots;
}
