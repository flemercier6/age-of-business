/**
 * Types de base partagés par toute la LOGIQUE.
 * La logique ne parle qu'en coordonnées grille cartésiennes (row/col).
 * Aucune notion de pixel/écran ici (ni ailleurs dans core/).
 */

/** Position dans la grille : row = ligne, col = colonne. */
export interface GridPos {
  row: number;
  col: number;
}

/** Les 3 types de zones de département de la V1. */
export type ZoneType = 'engineering' | 'marketing' | 'sales';

/**
 * Orientation d'un poste, en quarts de tour : 0 = face au bas-gauche de l'écran,
 * 1 = bas-droite, 2 = haut-droite, 3 = haut-gauche. Purement cosmétique.
 */
export type Rotation = 0 | 1 | 2 | 3;

/** Profil d'un employé recruté (détermine coût, salaire et multiplicateur de production). */
export type EmployeeProfile = 'stagiaire' | 'manager' | 'headOf';

/** Aménagements : les cinq premiers améliorent l'humeur, les autres la production. */
export type AmenityType =
  | 'coffee'
  | 'arcade'
  | 'pingPong'
  | 'lounge'
  | 'kitchen'
  | 'phoneBox'
  | 'meetingRoom'
  | 'amphi'
  | 'servers';

/** Niveaux de bureau de la V1. */
export type OfficeLevel = 'garage' | 'office';

export function posEquals(a: GridPos, b: GridPos): boolean {
  return a.row === b.row && a.col === b.col;
}

export function posKey(p: GridPos): string {
  return `${p.row},${p.col}`;
}
