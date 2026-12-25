import type { Balance } from '../config/balance';
import type { GridPos, OfficeLevel } from './types';

/**
 * Les locaux : une grille de cases toutes pareilles. Le bâtiment, c'est ses murs : tout ce qu'on pose
 * au sol, bureau ou aménagement, prend de l'ESPACE, là où l'on veut, sauf devant la porte d'entrée.
 * (Données pures en floor/row/col — aucune dépendance au rendu.)
 */
export interface Office {
  level: OfficeLevel;
  /** Étages occupés ; toujours 1 au garage. */
  floors: number;
  rows: number;
  cols: number;
  /** Cases [rangée, colonne] du premier niveau, devant la porte : on y passe, on n'y pose rien. */
  entrance: readonly (readonly [number, number])[];
}

export function createOffice(level: OfficeLevel, b: Balance): Office {
  const { size, entrance } = b.offices[level];
  const [rows, cols] = size;
  return { level, floors: 1, rows, cols, entrance };
}

/** ESPACE : nombre de cases utilisables, tous étages compris. */
export function space({ floors, rows, cols, entrance }: Office): number {
  return floors * rows * cols - entrance.length;
}

const isEntrance = ({ entrance }: Office, { floor, row, col }: GridPos): boolean => floor === 0 && entrance.some(([r, c]) => r === row && c === col);

/** Vrai si la case est utilisable, à un étage déjà acheté. */
export function usable(office: Office, pos: GridPos): boolean {
  const { floor, row, col } = pos;
  const inside = floor >= 0 && floor < office.floors && row >= 0 && row < office.rows && col >= 0 && col < office.cols;
  return inside && !isEntrance(office, pos);
}

/** Les cases utilisables d'un étage, du fond vers l'avant. */
export function floorCells(office: Office, floor: number): GridPos[] {
  const { rows, cols } = office;
  const cells = Array.from({ length: rows * cols }, (_, i) => ({ floor, row: Math.floor(i / cols), col: i % cols }));
  return cells.filter((pos) => !isEntrance(office, pos));
}
