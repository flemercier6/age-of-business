import type { EmployeeProfile, GridPos, Rotation, ZoneType } from './types';

/** Recrutement en cours pour un bureau vide : déjà payé, il attend le travail d'un recruteur. */
export interface Hiring {
  profile: EmployeeProfile;
  /** Travail qui reste, en secondes d'un recruteur (0 = la recrue arrive). */
  secondsRemaining: number;
  totalSec: number;
}

/**
 * Un pôle : 1 case, 1 bureau, 1 employé au plus, qui en prend le métier. On le crée où l'on veut.
 * Il est d'abord « en construction » (buildSecondsRemaining > 0), puis on y installe quelqu'un.
 */
export interface Zone {
  id: number;
  pos: GridPos;
  type: ZoneType;
  assignedEmployeeId: number | null;
  /** Temps de formation qui reste à l'employé, s'il faisait un autre métier : il ne produit pas encore. */
  trainingSec: number;
  hiring: Hiring | null;
  /** Profil de la recrue qui vient de quitter ce bureau, que les RH cherchent à remplacer. */
  vacancy: EmployeeProfile | null;
  /** Orientation du bureau (cosmétique, aucun effet sur la production). */
  rotation: Rotation;
  /** Secondes restantes avant la fin de la construction (0 = opérationnel). */
  buildSecondsRemaining: number;
  /** Durée totale de construction, pour calculer la progression [0–1]. */
  buildTotalSec: number;
}

/** buildTimeSec = 0 pour les pôles déjà construits. */
export function createZone(id: number, pos: GridPos, type: ZoneType, buildTimeSec = 0): Zone {
  return {
    id,
    pos,
    type,
    assignedEmployeeId: null,
    trainingSec: 0,
    hiring: null,
    vacancy: null,
    // Les bureaux voisins ne regardent pas tous dans la même direction.
    rotation: (pos.row + pos.col) % 2 === 0 ? 0 : 1,
    buildSecondsRemaining: buildTimeSec,
    buildTotalSec: buildTimeSec,
  };
}
