import type { Balance } from '../config/balance';
import type { GridPos, OfficeLevel, ZoneType } from './types';

/** Ce qu'on peut poser sur une case : les postes d'un pôle, ou, dans l'espace commun, des aménagements seulement. */
export type Area = ZoneType | 'common';

/**
 * Les locaux : une grille découpée en PÔLES et en espace commun, identique à chaque étage.
 * Le bâtiment, c'est ses murs : tout ce qu'on pose au sol prend de l'ESPACE.
 * (Données pures en floor/row/col — aucune dépendance au rendu.)
 */
export interface Office {
  level: OfficeLevel;
  /** Étages occupés ; toujours 1 au garage. */
  floors: number;
  rows: number;
  cols: number;
  /** Destination de chaque case d'un étage, [row][col] ; null = passage (hall d'entrée, allée). */
  areas: (Area | null)[][];
  /** ESPACE : cases où l'on peut poser quelque chose, tous étages compris. */
  space: number;
}

const AREA_OF_LETTER: Record<string, Area> = { E: 'engineering', M: 'marketing', S: 'sales', R: 'hr', C: 'common' };

export function createOffice(level: OfficeLevel, balance: Balance): Office {
  const areas = balance.offices[level].plan.map((line) => [...line].map((letter) => AREA_OF_LETTER[letter] ?? null));
  return { level, floors: 1, rows: areas.length, cols: areas[0].length, areas, space: cellsPerFloor(areas) };
}

/** Un étage de plus, avec le même plan que les autres. */
export function addFloor(office: Office): void {
  office.floors += 1;
  office.space += cellsPerFloor(office.areas);
}

function cellsPerFloor(areas: Office['areas']): number {
  return areas.flat().filter(Boolean).length;
}

/** Destination d'une case, ou null (passage, hors grille, étage pas encore acheté). */
export function areaAt(office: Office, pos: GridPos): Area | null {
  if (pos.floor < 0 || pos.floor >= office.floors) return null;
  return office.areas[pos.row]?.[pos.col] ?? null;
}

/** Pôle auquel appartient une case, ou null (espace commun ou case inutilisable). */
export function poleAt(office: Office, pos: GridPos): ZoneType | null {
  const area = areaAt(office, pos);
  return area === 'common' ? null : area;
}

/** Toutes les cases d'un pôle ou de l'espace commun, étage par étage, du fond vers l'avant. */
export function areaCells(office: Office, type: Area): GridPos[] {
  return Array.from({ length: office.floors }, (_, floor) => floor).flatMap((floor) =>
    office.areas.flatMap((line, row) => line.flatMap((area, col) => (area === type ? [{ floor, row, col }] : []))),
  );
}
