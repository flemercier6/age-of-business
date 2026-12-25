import type { EmployeeProfile, ZoneType } from './types';

/**
 * Un employé (cofondateur ou recrue). Son métier n'est pas définitif : il prend celui du bureau où
 * on l'installe, après une formation s'il en change.
 * assignedZoneId === null => sans bureau (sur le « banc »).
 */
export interface Employee {
  id: number;
  salaryPerSec: number;
  /** Multiplicateur appliqué à la production de la zone assignée. */
  productionMultiplier: number;
  /** Profil de recrutement ou 'cofounder' pour les fondateurs de départ. */
  profile: EmployeeProfile | 'cofounder';
  assignedZoneId: number | null;
  /** Métier qu'il sait faire, ou null s'il n'a encore jamais eu de bureau. */
  role: ZoneType | null;
  /** Humeur propre, de 1 à 5, sans les aménagements (voir moodOf). Sans effet sur un cofondateur. */
  happiness: number;
  /** Temps passé à un poste depuis l'embauche ou la dernière promotion (secondes). */
  experienceSec: number;
  /** Vrai pour les 2 cofondateurs de départ : ils ne partent jamais. */
  isCofounder: boolean;
  /** Celui des cofondateurs qui dirige : avec les RH, lui seul peut recruter. */
  isCeo: boolean;
}

export function createEmployee(
  id: number,
  salaryPerSec: number,
  happiness: number,
  isCofounder = false,
  productionMultiplier = 1.0,
  profile: EmployeeProfile | 'cofounder' = 'cofounder',
): Employee {
  return { id, salaryPerSec, productionMultiplier, profile, assignedZoneId: null, role: null, happiness, experienceSec: 0, isCofounder, isCeo: false };
}
