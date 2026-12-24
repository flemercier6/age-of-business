import type { Balance } from '../config/balance';
import { spotsThrough, type Amenity, type AmenityRotation, type Spot } from './amenity';
import type { Employee } from './employee';
import type { GameState } from './gamestate';
import { poleAt } from './office';
import { posEquals, type AmenityType, type GridPos, type ZoneType } from './types';
import type { Zone } from './zone';

/** Burn rate = somme des salaires/sec (assignés ou non). */
export function burnRate(s: GameState): number {
  return s.employees.reduce((sum, e) => sum + e.salaryPerSec, 0);
}

/** Coût CASH/sec des zones Marketing actuellement actives. */
/** Coût de fonctionnement des aménagements en service, par seconde. */
export function amenityCashCostPerSec(s: GameState, b: Balance): number {
  return s.amenities.reduce((sum, a) => sum + (a.buildSecondsRemaining > 0 ? 0 : b.amenities[a.type].cashPerSec), 0);
}

export function marketingCashCostPerSec(s: GameState, b: Balance): number {
  const active = s.zones.filter((z) => z.type === 'marketing' && z.assignedEmployeeId !== null);
  return active.length * b.zones.marketing.cashCostPerSec;
}

/** Multiplicateur apporté par la BRAND à l'acquisition de tous les Sales (1 = aucun effet). */
export function brandSalesMultiplier(s: GameState, b: Balance): number {
  return 1 + s.resources.brand * b.zones.sales.brandMultiplierPerBrand;
}

/** Bonus d'acquisition apporté par UN Marketing (production ×1), une fois la BRAND stabilisée. */
export function marketingSalesBonus(b: Balance): number {
  return (b.zones.marketing.brandPerSec / b.brand.erosionPerSec) * b.zones.sales.brandMultiplierPerBrand;
}

/** Nombre de clients actifs. */
export function clientCount(s: GameState): number {
  return s.clients.length;
}

/**
 * Montant CASH effectivement payé par un client à chaque versement, après
 * application cumulative des paliers d'amélioration MVP déjà acquis.
 */
export function effectiveRevenuePerPayment(s: GameState, b: Balance): number {
  let total = s.mvpRevenuePerPayment;
  for (let i = 0; i < s.flags.mvpUpgradeLevel; i++) {
    total += b.product.upgrades[i].revenuePerPaymentBonus;
  }
  return total;
}

/**
 * Revenu CASH/sec MOYEN issu des clients. Le revenu réel est pulsé (un
 * versement toutes les billingCycleSec) ; on en donne la moyenne pour l'UI
 * et le calcul du net.
 */
export function revenuePerSec(s: GameState, b: Balance): number {
  return (s.clients.length * effectiveRevenuePerPayment(s, b)) / b.revenue.billingCycleSec;
}

/** Secondes restantes avant le prochain versement des clients. */
export function secondsToNextPayment(s: GameState, b: Balance): number {
  return Math.max(0, b.revenue.billingCycleSec - s.billingTimerSec);
}

/** Secondes restantes avant la prochaine pulsation de paie. */
export function secondsToNextPayroll(s: GameState, b: Balance): number {
  return Math.max(0, b.payroll.cycleSec - s.payrollTimerSec);
}

/** Variation nette de CASH/sec moyenne (revenu - salaires - coût marketing). */
export function netCashPerSec(s: GameState, b: Balance): number {
  return revenuePerSec(s, b) - burnRate(s) - marketingCashCostPerSec(s, b) - amenityCashCostPerSec(s, b);
}

export function zoneAt(s: GameState, pos: GridPos): Zone | undefined {
  return s.zones.find((z) => posEquals(z.pos, pos));
}

/** L'employé assigné à la zone située sur cette case (ou undefined). */
export function employeeAt(s: GameState, pos: GridPos): Employee | undefined {
  const zone = zoneAt(s, pos);
  if (!zone || zone.assignedEmployeeId === null) return undefined;
  return s.employees.find((e) => e.id === zone.assignedEmployeeId);
}

export function amenityAt(s: GameState, pos: GridPos): Amenity | undefined {
  return s.amenities.find((a) => a.cells.some((c) => posEquals(c, pos)));
}

/** Vrai si un poste ou un aménagement occupe déjà la case. */
export function isOccupied(s: GameState, pos: GridPos): boolean {
  return zoneAt(s, pos) !== undefined || amenityAt(s, pos) !== undefined;
}

/**
 * Où poser un aménagement en cliquant sur `pos` : le premier emplacement libre,
 * d'un seul tenant dans le pôle de la case, ou null. `moving` : l'aménagement
 * qu'on déplace, dont les cases comptent comme libres.
 */
export function findSpot(
  s: GameState,
  type: AmenityType,
  pos: GridPos,
  b: Balance,
  rotations: AmenityRotation[] = [0, 1],
  moving?: Amenity,
): Spot | null {
  const pole = poleAt(s.office, pos);
  if (!pole) return null;
  const free = (c: GridPos) =>
    poleAt(s.office, c) === pole && !zoneAt(s, c) && [undefined, moving].includes(amenityAt(s, c));
  const spots = rotations.flatMap((rotation) => spotsThrough(type, pos, rotation, b));
  return spots.find((spot) => spot.cells.every(free)) ?? null;
}

/** Ce qui empêche d'installer un aménagement en cliquant sur `pos`, ou null si c'est possible. */
export function amenityBlocker(s: GameState, type: AmenityType, pos: GridPos, b: Balance): string | null {
  const cfg = b.amenities[type];
  const pole = poleAt(s.office, pos);
  if (!pole || !fitsPole(type, pole, b)) return 'Pas dans ce pôle';
  const twin = s.amenities.some((a) => a.type === type && (cfg.reach === 'all' || amenityPole(s, a) === pole));
  if (cfg.unique && twin) return 'Déjà installé';
  const size = cfg.size[0] * cfg.size[1];
  if (!findSpot(s, type, pos, b)) return size > 1 ? `Il faut ${size} cases libres` : 'Case déjà occupée';
  return s.resources.cash < cfg.cost ? 'CASH insuffisant' : null;
}

/** Vrai si un aménagement peut se construire dans ce pôle. */
export function fitsPole(type: AmenityType, pole: ZoneType, b: Balance): boolean {
  const { reach } = b.amenities[type];
  return reach === 'all' || reach === 'pole' || reach === pole;
}

/** Pôle qui accueille un aménagement. */
export function amenityPole(s: GameState, a: Amenity): ZoneType | null {
  return poleAt(s.office, a.cells[0]);
}

/** Production d'un pôle, 1 = normale : les aménagements en service l'augmentent. */
export function poleOutput(s: GameState, pole: ZoneType, b: Balance): number {
  return s.amenities.reduce((sum, a) => {
    const cfg = b.amenities[a.type];
    const helps = a.buildSecondsRemaining === 0 && (cfg.reach === 'all' || amenityPole(s, a) === pole);
    return sum + (helps ? cfg.output : 0);
  }, 1);
}

/** Cases occupées, sur les `office.space` disponibles. */
export function usedSpace(s: GameState): number {
  return s.zones.length + s.amenities.reduce((sum, a) => sum + a.cells.length, 0);
}

export function population(s: GameState): number {
  return s.employees.length;
}

/** Recrues : tous les employés sauf les cofondateurs, qui ne partent jamais. */
export function recruits(s: GameState): Employee[] {
  return s.employees.filter((e) => !e.isCofounder);
}

/** Niveaux d'humeur apportés à toute l'équipe par les aménagements en service. */
export function amenityMood(s: GameState, b: Balance): number {
  return s.amenities.reduce((sum, a) => sum + (a.buildSecondsRemaining > 0 ? 0 : b.amenities[a.type].mood), 0);
}

/** Humeur d'un employé, de 1 à 5 : la sienne, plus l'effet des aménagements. */
export function moodOf(e: Employee, s: GameState, b: Balance): number {
  return Math.min(b.happiness.max, e.happiness + amenityMood(s, b));
}

/** Humeur en smileys entiers, de 1 (furieux) à 5 (ravi). */
export function moodLevel(mood: number): number {
  return Math.round(mood);
}

/** Humeur moyenne des recrues, ou null s'il n'y en a pas. */
export function averageMood(s: GameState, b: Balance): number | null {
  const team = recruits(s);
  return team.length === 0 ? null : team.reduce((sum, e) => sum + moodOf(e, s, b), 0) / team.length;
}

/** Durée moyenne avant le départ d'un profil, à une humeur donnée (Infinity = ne part pas). */
export function expectedStaySec(profile: Employee['profile'], mood: number, b: Balance): number {
  if (profile === 'cofounder') return Infinity;
  const speeds = b.happiness.leaveSpeed;
  const below = Math.floor(mood);
  const [slow, fast] = [speeds[Math.min(below, speeds.length - 1)], speeds[below - 1]];
  return b.profiles[profile].staySec / (fast + (slow - fast) * (mood - below));
}

export function teamBuildingCost(s: GameState, b: Balance): number {
  return recruits(s).length * b.happiness.teamBuilding.costPerEmployee;
}

export function unassignedEmployees(s: GameState): Employee[] {
  return s.employees.filter((e) => e.assignedZoneId === null);
}

/** Vrai si au moins une zone Marketing est active (produit de la Brand). */
export function isMarketingActive(s: GameState): boolean {
  return s.zones.some(
    (z) => z.type === 'marketing' && z.assignedEmployeeId !== null && z.buildSecondsRemaining === 0,
  );
}

/** Vrai si la Brand décroît actuellement (alerte visuelle). */
export function isBrandDecaying(s: GameState): boolean {
  return !isMarketingActive(s) && s.resources.brand > 0;
}

/** Peut lancer au moins une des deux options MVP. */
export function canLaunchMvp(s: GameState, b: Balance): boolean {
  if (s.flags.mvpLaunched) return false;
  const saas = b.product.mvpSaaS;
  const ai = b.product.mvpAI;
  const canSaaS = s.resources.tech >= saas.techCost && s.resources.cash >= saas.cashCost;
  const canAI = s.resources.tech >= ai.techCost && s.resources.cash >= ai.cashCost;
  return canSaaS || canAI;
}

export function canRelocate(s: GameState, b: Balance): boolean {
  return s.office.level === 'garage' && s.resources.cash >= b.offices.relocateCost;
}
