/**
 * Types de base partagés par toute la LOGIQUE.
 * La logique ne parle qu'en coordonnées grille cartésiennes (row/col).
 * Aucune notion de pixel/écran ici (ni ailleurs dans core/).
 */

/** Position au sol : row = ligne, col = colonne. */
export interface TilePos {
  row: number;
  col: number;
}

/** Une case de l'entreprise : sa position, et l'étage où elle se trouve (0 = le premier). */
export interface GridPos extends TilePos {
  floor: number;
}

/** Les pôles, donc les métiers : celui d'un employé est celui du bureau qu'il occupe. */
export type ZoneType = 'engineering' | 'marketing' | 'sales' | 'hr' | 'finance';

/** Les trois moteurs de clients, donc les trois façons de gagner : chacun est porté par un pôle. */
export type Engine = Exclude<ZoneType, 'hr' | 'finance'>;
export const ENGINES: readonly Engine[] = ['sales', 'marketing', 'engineering'];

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

/** Les locaux : le garage, puis un immeuble dont on achète les étages un par un. */
export type OfficeLevel = 'garage' | 'office';

/** Imprévus qui frappent les deux entreprises en même temps (voir incident.ts). */
export type IncidentType = 'outage' | 'badBuzz' | 'headhunter' | 'audit' | 'boom';

/** Coups bas d'une entreprise contre l'autre (voir rivalry.ts). */
export type AttackType = 'brandBid' | 'priceWar' | 'poach' | 'fakeDemos' | 'lawsuit' | 'smear' | 'hack';
export const ATTACKS: readonly AttackType[] = ['brandBid', 'priceWar', 'poach', 'fakeDemos', 'lawsuit', 'smear', 'hack'];

export function posEquals(a: GridPos, b: GridPos): boolean {
  return a.floor === b.floor && a.row === b.row && a.col === b.col;
}

export function posKey(p: GridPos): string {
  return `${p.floor},${p.row},${p.col}`;
}
