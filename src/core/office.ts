import type { Balance } from '../config/balance';
import type { FloorPlan, GridPos, OfficeLevel, ZoneType } from './types';

/** Ce qu'on peut poser sur une case : les postes d'un pôle, ou, dans l'espace commun, des aménagements seulement. */
export type Area = ZoneType | 'common';

/**
 * Les locaux : une grille découpée en PÔLES et en espace commun, selon le plan choisi à chaque étage.
 * Le bâtiment, c'est ses murs : tout ce qu'on pose au sol prend de l'ESPACE.
 * (Données pures en floor/row/col — aucune dépendance au rendu.)
 */
export interface Office {
  level: OfficeLevel;
  /** Étages occupés ; toujours 1 au garage. */
  floors: number;
  rows: number;
  cols: number;
  /** Plan de chaque étage occupé. */
  plans: FloorPlan[];
  /** Destination de chaque case, [floor][row][col]. Les zones se touchent : il n'y a pas d'allée. */
  areas: Area[][][];
  /** ESPACE : nombre de cases, tous étages compris. */
  space: number;
}

const AREA_OF_LETTER: Record<string, Area> = { E: 'engineering', M: 'marketing', S: 'sales', R: 'hr', F: 'finance', C: 'common' };

export function createOffice(plan: FloorPlan, b: Balance): Office {
  const office: Office = { level: plan === 'garage' ? 'garage' : 'office', floors: 0, rows: 0, cols: 0, plans: [], areas: [], space: 0 };
  addFloor(office, plan, b);
  return office;
}

/** Un étage de plus. Tous ont les mêmes murs ; seul le partage entre les pôles change. */
export function addFloor(office: Office, plan: FloorPlan, b: Balance): void {
  const lines = plan === 'garage' ? b.offices.garage.plans.garage : b.offices.office.plans[plan];
  const areas = lines.map((line) => [...line].map((letter) => AREA_OF_LETTER[letter]));
  office.floors += 1;
  office.rows = areas.length;
  office.cols = areas[0].length;
  office.plans.push(plan);
  office.areas.push(areas);
  office.space += areas.flat().length;
}

/** Destination d'une case, ou null (hors grille, étage pas encore acheté). */
export function areaAt(office: Office, pos: GridPos): Area | null {
  return office.areas[pos.floor]?.[pos.row]?.[pos.col] ?? null;
}

/** Pôle auquel appartient une case, ou null (espace commun, hors grille). */
export function poleAt(office: Office, pos: GridPos): ZoneType | null {
  const area = areaAt(office, pos);
  return area === 'common' ? null : area;
}

/** Toutes les cases d'un pôle ou de l'espace commun, étage par étage, du fond vers l'avant. */
export function areaCells(office: Office, type: Area): GridPos[] {
  return office.areas.flatMap((lines, floor) =>
    lines.flatMap((line, row) => line.flatMap((area, col) => (area === type ? [{ floor, row, col }] : []))),
  );
}
