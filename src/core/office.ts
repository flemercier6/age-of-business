import type { Balance } from '../config/balance';
import type { GridPos, OfficeLevel, ZoneType } from './types';

/**
 * Le bureau définit la grille, son découpage en PÔLES et le plafond de population.
 * (Données pures en row/col — aucune dépendance au rendu.)
 */
export interface Office {
  level: OfficeLevel;
  rows: number;
  cols: number;
  /** Pôle de chaque case, [row][col] ; null = allée. */
  poles: (ZoneType | null)[][];
  /** Plafond de population = nombre max d'employés (vient du bureau). */
  populationCap: number;
}

const POLE_OF_LETTER: Record<string, ZoneType> = { E: 'engineering', M: 'marketing', S: 'sales' };

export function createOffice(level: OfficeLevel, balance: Balance): Office {
  const spec = balance.offices[level];
  const poles = spec.plan.map((line) => [...line].map((letter) => POLE_OF_LETTER[letter] ?? null));
  return { level, rows: poles.length, cols: poles[0].length, poles, populationCap: spec.populationCap };
}

/** Pôle auquel appartient une case, ou null (allée, hors grille). */
export function poleAt(office: Office, pos: GridPos): ZoneType | null {
  return office.poles[pos.row]?.[pos.col] ?? null;
}

/** Toutes les cases d'un pôle, du fond vers l'avant. */
export function poleCells(office: Office, type: ZoneType): GridPos[] {
  return office.poles.flatMap((line, row) => line.flatMap((pole, col) => (pole === type ? [{ row, col }] : [])));
}
