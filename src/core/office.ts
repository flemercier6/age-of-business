import type { Balance } from '../config/balance';
import type { GridPos, OfficeLevel, ZoneType } from './types';

/**
 * Les locaux : une grille découpée en PÔLES, identique à chaque étage, et l'ESPACE
 * disponible. (Données pures en floor/row/col — aucune dépendance au rendu.)
 */
export interface Office {
  level: OfficeLevel;
  /** Étages occupés ; toujours 1 au garage. */
  floors: number;
  rows: number;
  cols: number;
  /** Pôle de chaque case d'un étage, [row][col] ; null = allée. */
  poles: (ZoneType | null)[][];
  /** ESPACE : cases des pôles, tous étages compris. Chacune accueille un poste ou un aménagement. */
  space: number;
}

const POLE_OF_LETTER: Record<string, ZoneType> = { E: 'engineering', M: 'marketing', S: 'sales', R: 'hr' };

export function createOffice(level: OfficeLevel, balance: Balance): Office {
  const poles = balance.offices[level].plan.map((line) => [...line].map((letter) => POLE_OF_LETTER[letter] ?? null));
  return { level, floors: 1, rows: poles.length, cols: poles[0].length, poles, space: cellsPerFloor(poles) };
}

/** Un étage de plus, avec les mêmes pôles que les autres. */
export function addFloor(office: Office): void {
  office.floors += 1;
  office.space += cellsPerFloor(office.poles);
}

function cellsPerFloor(poles: Office['poles']): number {
  return poles.flat().filter(Boolean).length;
}

/** Pôle auquel appartient une case, ou null (allée, hors grille, étage pas encore acheté). */
export function poleAt(office: Office, pos: GridPos): ZoneType | null {
  if (pos.floor < 0 || pos.floor >= office.floors) return null;
  return office.poles[pos.row]?.[pos.col] ?? null;
}

/** Toutes les cases d'un pôle, étage par étage, du fond vers l'avant. */
export function poleCells(office: Office, type: ZoneType): GridPos[] {
  return Array.from({ length: office.floors }, (_, floor) => floor).flatMap((floor) =>
    office.poles.flatMap((line, row) => line.flatMap((pole, col) => (pole === type ? [{ floor, row, col }] : []))),
  );
}
