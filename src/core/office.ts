import type { Balance } from '../config/balance';
import type { GridPos, OfficeLevel } from './types';

/**
 * Les locaux : une grille de cases toutes pareilles. Le bâtiment, c'est ses murs : tout ce qu'on pose
 * au sol, bureau ou aménagement, prend de l'ESPACE, là où l'on veut.
 * (Données pures en floor/row/col — aucune dépendance au rendu.)
 */
export interface Office {
  level: OfficeLevel;
  /** Étages occupés ; toujours 1 au garage. */
  floors: number;
  rows: number;
  cols: number;
}

export function createOffice(level: OfficeLevel, b: Balance): Office {
  const [rows, cols] = b.offices[level].size;
  return { level, floors: 1, rows, cols };
}

/** ESPACE : nombre de cases, tous étages compris. */
export function space({ floors, rows, cols }: Office): number {
  return floors * rows * cols;
}

/** Vrai si la case existe, à un étage déjà acheté. */
export function inside(office: Office, { floor, row, col }: GridPos): boolean {
  return floor >= 0 && floor < office.floors && row >= 0 && row < office.rows && col >= 0 && col < office.cols;
}

/** Toutes les cases d'un étage, du fond vers l'avant. */
export function floorCells({ rows, cols }: Office, floor: number): GridPos[] {
  return Array.from({ length: rows * cols }, (_, i) => ({ floor, row: Math.floor(i / cols), col: i % cols }));
}
