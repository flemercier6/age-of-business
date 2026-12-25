import type { EmployeeProfile, OfficeLevel, Rotation, ZoneType } from '../core/types';
import { ITEM_K, ROOM_BOUNDS } from './spriteManifest';

/**
 * Constantes PUREMENT visuelles (couleurs, tailles, mise en page écran).
 * Volontairement séparées de balance.ts : ici rien n'influe sur le gameplay.
 */

const vw = typeof window !== 'undefined' ? window.innerWidth : 760;
const vh = typeof window !== 'undefined' ? window.innerHeight : 760;

/**
 * Densité de pixels de l'écran : le canvas est dessiné à la résolution physique
 * puis réduit par CSS, sinon les sprites sont flous sur les écrans Retina.
 * Toutes les tailles ci-dessous sont en pixels CANVAS (= pixels CSS × DPR).
 */
export const DPR = Math.min(2, typeof window !== 'undefined' ? window.devicePixelRatio || 1 : 1);

/** Le canvas Phaser occupe tout le viewport. */
export const CANVAS = { width: Math.round(vw * DPR), height: Math.round(vh * DPR) };

/**
 * Part de l'écran réservée au plateau du joueur ; le concurrent prend le reste. Le joueur
 * agit sur son plateau, il ne fait que surveiller celui du concurrent.
 */
export const PLAYER_W = Math.round(CANVAS.width * 0.62);
export const AI_W = CANVAS.width - PLAYER_W;

/** Hauteur de la barre HUD + status en haut (overlay HTML fixe). */
export const HUD_TOP_H = 80 * DPR;
/** Hauteur du footer de contrôles en bas (overlay HTML fixe). */
export const HUD_BOT_H = 72 * DPR;

const ref = Math.min(760, Math.min(vw, vh));
const r = (ref / 760) * DPR;

export const LAYOUT = {
  margin: Math.max(6 * DPR, Math.round(12 * r)),
  /** Largeur maximale d'une case. */
  maxTile: Math.max(40 * DPR, Math.round(212 * r)),
  /** Hauteur du banc (employés non assignés), au-dessus du footer. */
  benchHeight: Math.max(58 * DPR, Math.round(84 * r)),
  benchSlot: Math.max(38 * DPR, Math.round(58 * r)),
};

/** Police des étiquettes posées sur le plateau. */
export const LABEL_FONT = 'Inter, system-ui, -apple-system, "Segoe UI", sans-serif';

export const COLORS = {
  background: 0x16141a,
  divider: 0x45475a,
  /** Repères au sol des cases libres et surbrillance au survol. */
  floorMark: 0xfffaf0,
  selection: 0xf38ba8,
  pill: 0xffffff,
  pillText: '#3a3532',
  pillTextSelected: '#ffffff',
  progressTrack: 0xd9d3ca,
  /** Pastille des aménagements qui profitent à tous les métiers. */
  sharedDot: 0xe0a23c,
  bench: 0x26222b,
  benchLabel: '#b9b0bf',
};

/** Couleur de chaque pôle : sa dalle au sol, et sa pastille sur une étiquette blanche. */
export const ZONE_DOT: Record<ZoneType, number> = {
  engineering: 0x4f7fc9,
  marketing: 0xcf6a58,
  sales: 0x4b9a5b,
  hr: 0xb0569f,
  finance: 0xd09a1c,
};

export const ZONE_LABEL: Record<ZoneType, string> = {
  engineering: 'Engineering',
  marketing: 'Marketing',
  sales: 'Sales',
  hr: 'RH',
  finance: 'Finance',
};

const PROFILE_LABEL: Record<EmployeeProfile | 'cofounder', string> = {
  cofounder: 'Cofounder',
  stagiaire: 'Stagiaire',
  manager: 'Manager',
  headOf: 'Head of',
};

/** Nom d'un employé sur son étiquette : son niveau, ou « CEO » pour le cofondateur qui dirige. */
export const nameOf = (e: { profile: EmployeeProfile | 'cofounder'; isCeo: boolean }): string => (e.isCeo ? 'CEO' : PROFILE_LABEL[e.profile]);

/** Amplitude du petit saut quand un bureau pivote (1 = arrivée d'un employé). */
export const ROTATE_HOP = 0.3;

/** Durée de l'envol d'un employé qui quitte l'entreprise. */
export const LEAVE_MS = 700;

/** Opacité de la dalle de couleur sous le bureau d'un pôle : le sol reste visible au travers. */
export const POLE_TILE_ALPHA = 0.3;

/** Teinte de fin de journée posée sur les alentours : l'œil reste sur la pièce, éclairée. */
export const OUTSIDE_TINT = 0xcfd0de;

/** Opacité du mobilier d'un bureau construit mais sans employé. */
export const EMPTY_DESK_ALPHA = 0.5;

/**
 * Ordre d'affichage dans l'espace monde. Le mobilier est trié par profondeur
 * iso : une case plus proche de la caméra (row + col plus grand) passe devant.
 */
export const DEPTH = {
  /** Rue, jardin, immeubles : tout ce qui entoure la pièce. */
  outside: -10,
  /** Façades des étages du dessous, chacune par-dessus la précédente. */
  storey: (floor: number) => -9 + floor * 0.1,
  room: 0,
  floorMarks: 2,
  outline: 3,
  /** `d` = row + col de la case. */
  prop: (d: number) => 10 + d * 5,
  station: (d: number, part: StationPart, rotation: Rotation) =>
    11 + d * 5 + STATION_ORDER[facesCamera(rotation) ? 'front' : 'back'][part],
  /** `d` = row + col de son centre : devant les postes derrière lui, derrière ceux de devant. */
  amenity: (d: number) => 12 + d * 5,
  pill: (d: number) => 1000 + d * 2,
};

/** `overlay` = ce qui s'ajoute à la figurine (visage, hélice). */
type StationPart = 'chair' | 'character' | 'overlay' | 'arms' | 'chairBack' | 'desk';

/**
 * Vrai si l'employé fait face à la caméra : son bureau est alors devant lui.
 * Sinon on le voit de dos, et c'est le dossier de sa chaise qui passe devant.
 */
const facesCamera = (rotation: Rotation): boolean => rotation < 2;

const STATION_ORDER: Record<'front' | 'back', Record<StationPart, number>> = {
  front: { chairBack: 0, chair: 0, character: 1, overlay: 1.5, desk: 2, arms: 3 },
  back: { desk: 0, arms: 0.5, chair: 1, character: 2, overlay: 2.5, chairBack: 3 },
};

/**
 * Cadre la pièce entière (murs compris) dans la largeur disponible, entre le
 * HUD du haut et le banc. Renvoie la taille d'une case (losange 2:1), l'unité
 * de taille du mobilier et la position du centre de la case (0, 0).
 */
export function computeBoardLayout(level: OfficeLevel, availableWidth: number) {
  const b = ROOM_BOUNDS[level];
  const top = HUD_TOP_H + LAYOUT.margin;
  const availW = availableWidth - LAYOUT.margin * 2;
  const availH = CANVAS.height - HUD_BOT_H - LAYOUT.benchHeight - LAYOUT.margin - top;

  const fit = Math.min(LAYOUT.maxTile, availW / (b.right - b.left), availH / (b.bottom - b.top));
  const tileHeight = Math.max(16, Math.floor(fit / 2));
  const tileWidth = tileHeight * 2;

  return {
    tileWidth,
    tileHeight,
    itemWidth: tileWidth * ITEM_K,
    originX: Math.round(availableWidth / 2 - ((b.left + b.right) / 2) * tileWidth),
    originY: Math.round(top + availH / 2 - ((b.top + b.bottom) / 2) * tileWidth),
  };
}
