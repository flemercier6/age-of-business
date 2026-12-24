import type { Balance } from '../config/balance';
import type { GridPos, OfficeLevel, ZoneType } from './types';

/**
 * Le bureau définit la grille, son découpage en PÔLES et l'ESPACE disponible.
 * (Données pures en row/col — aucune dépendance au rendu.)
 */
export interface Office {
  level: OfficeLevel;
  rows: number;
  cols: number;
  /** Pôle de chaque case, [row][col] ; null = allée. */
  poles: (ZoneType | null)[][];
  /** ESPACE : nombre de cases des pôles. Chacune accueille un poste ou un aménagement. */
  space: number;
}

const POLE_OF_LETTER: Record<string, ZoneType> = { E: 'engineering', M: 'marketing', S: 'sales' };

export function createOffice(level: OfficeLevel, balance: Balance): Office {
  const poles = balance.offices[level].plan.map((line) => [...line].map((letter) => POLE_OF_LETTER[letter] ?? null));
  return { level, rows: poles.length, cols: poles[0].length, poles, space: poles.flat().filter(Boolean).length };
}

/** Pôle auquel appartient une case, ou null (allée, hors grille). */
export function poleAt(office: Office, pos: GridPos): ZoneType | null {
  return office.poles[pos.row]?.[pos.col] ?? null;
}

/** Toutes les cases d'un pôle, du fond vers l'avant. */
export function poleCells(office: Office, type: ZoneType): GridPos[] {
  return office.poles.flatMap((line, row) => line.flatMap((pole, col) => (pole === type ? [{ row, col }] : [])));
}
