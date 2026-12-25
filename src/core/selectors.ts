import type { Balance } from '../config/balance';
import { ageBlocker, AGES } from './ages';
import { spotsThrough, type Amenity, type AmenityRotation, type Spot } from './amenity';
import type { Employee } from './employee';
import type { GameState, LastingAttack } from './gamestate';
import { areaAt, poleAt, type Area } from './office';
import { posEquals, type AmenityType, type AttackType, type EmployeeProfile, type Engine, type GridPos, type ZoneType } from './types';
import type { Zone } from './zone';

/** Burn rate = somme des salaires/sec (assignés ou non). */
export function burnRate(s: GameState): number {
  return s.employees.reduce((sum, e) => sum + e.salaryPerSec, 0);
}

/** Coût de fonctionnement des aménagements en service, par seconde. */
export function amenityCashCostPerSec(s: GameState, b: Balance): number {
  return s.amenities.reduce((sum, a) => sum + (a.buildSecondsRemaining > 0 ? 0 : b.amenities[a.type].cashPerSec), 0);
}

/** Coût CASH/sec des zones Marketing actuellement actives. */
export function marketingCashCostPerSec(s: GameState, b: Balance): number {
  const active = s.zones.filter((z) => z.type === 'marketing' && z.assignedEmployeeId !== null);
  return active.length * b.zones.marketing.cashCostPerSec;
}

/** Multiplicateur apporté par la BRAND à l'acquisition de tous les Sales (1 = aucun effet). */
export function brandSalesMultiplier(s: GameState, b: Balance): number {
  const { brandMultiplierPerBrand, brandForMaxBonus } = b.zones.sales;
  return 1 + Math.min(s.resources.brand, brandForMaxBonus) * brandMultiplierPerBrand;
}

/** Production d'un poste, 1 = un Manager sans aménagement ; 0 s'il est vide ou en travaux. */
export function deskOutput(s: GameState, zone: Zone, b: Balance): number {
  const e = zone.buildSecondsRemaining > 0 ? undefined : s.employees.find((x) => x.id === zone.assignedEmployeeId);
  return e ? e.productionMultiplier * poleOutput(s, zone.type, zone.pos.floor, b) : 0;
}

/**
 * Nouveaux clients par seconde, moteur par moteur. Les Sales vont les chercher un par un,
 * la notoriété (BRAND) les fait venir, le produit les attire tout seul, version après
 * version. Les trois s'ajoutent : on gagne en misant sur l'un d'eux, ou en les mélangeant.
 */
export function growth(s: GameState, b: Balance): Record<Engine, number> {
  if (!s.flags.mvpLaunched || s.effects.outage > 0) return { sales: 0, marketing: 0, engineering: 0 };
  const demand = s.effects.boom > 0 ? 1 + b.incidents.boom.clientsBonus : 1;
  const { sales, marketing } = b.zones;
  const selling = s.zones.reduce((sum, z) => sum + (z.type === 'sales' ? deskOutput(s, z, b) : 0), 0);
  return {
    sales: demand * selling * sales.baseClientsPerSec * brandSalesMultiplier(s, b) * (1 - salesDrag(s, b)),
    marketing: demand * s.resources.brand * marketing.clientsPerSecPerBrand,
    engineering: demand * s.flags.versions * b.product.versions.clientsPerSec,
  };
}

/** TECH que coûte la prochaine version du produit. */
export function versionCost(s: GameState, b: Balance): number {
  const { techCost, techCostStep } = b.product.versions;
  return techCost + techCostStep * s.flags.versions;
}

/** Nombre de clients actifs. */
export function clientCount(s: GameState): number {
  return s.clients.length;
}

/** Prix payé par un client à chaque versement : paliers du MVP acquis, moins la guerre des prix en cours. */
export function clientPrice(s: GameState, b: Balance): number {
  let total = s.mvpRevenuePerPayment;
  for (let i = 0; i < s.flags.mvpUpgradeLevel; i++) {
    total += b.product.upgrades[i].revenuePerPaymentBonus;
  }
  return total * (1 - priceCut(s, b));
}

/** Part du prix payé par chaque client qui va aux investisseurs : celles de toutes les levées. */
export function investorsShare(s: GameState): number {
  return s.rounds.reduce((sum, round) => sum + round.share, 0);
}

/** CASH que l'entreprise reçoit d'un client à chaque versement, une fois les investisseurs servis. */
export function effectiveRevenuePerPayment(s: GameState, b: Balance): number {
  return clientPrice(s, b) * (1 - investorsShare(s));
}

/** Baisse des versements pendant une guerre des prix (0 = aucune) : un bon produit la limite. */
export function priceCut(s: GameState, b: Balance): number {
  const { cut, cutPerUpgrade } = b.incidents.priceWar;
  return s.effects.priceWar > 0 ? Math.max(0, cut - cutPerUpgrade * s.flags.mvpUpgradeLevel) : 0;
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

/** Charges des étages occupés, par seconde. La Finance les renégocie. */
export function chargesPerSec(s: GameState, b: Balance): number {
  const owned = b.offices[s.office.level].floors.slice(0, s.office.floors);
  return owned.reduce((sum, floor) => sum + floor.chargesPerSec, 0) * (1 - financeCut(s, 'chargesCut', b));
}

/** Dépenses continues, par seconde : salaires, charges, campagnes, aménagements et avocats. */
export function runningCostPerSec(s: GameState, b: Balance): number {
  return burnRate(s) + chargesPerSec(s, b) + marketingCashCostPerSec(s, b) + amenityCashCostPerSec(s, b) + legalFeesPerSec(s, b);
}

/** Variation nette de CASH/sec moyenne (revenu - dépenses continues). */
export function netCashPerSec(s: GameState, b: Balance): number {
  return revenuePerSec(s, b) - runningCostPerSec(s, b);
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

/** Vrai si un aménagement ne sert que le pôle où il se trouve : il doit alors y tenir tout entier. */
function servesItsPole(type: AmenityType, b: Balance): boolean {
  return ['pole', 'engineering'].includes(b.amenities[type].reach);
}

/** Vrai si un aménagement a sa place ici. Ceux qui profitent à tout l'étage se posent partout. */
export function suits(type: AmenityType, area: Area, b: Balance): boolean {
  if (!servesItsPole(type, b)) return true;
  return area !== 'common' && (b.amenities[type].reach === 'pole' || area === 'engineering');
}

/**
 * Où poser un aménagement en cliquant sur `pos` : un emplacement libre d'un seul tenant, de
 * préférence sans déborder sur la zone voisine, ou null. `moving` : l'aménagement qu'on
 * déplace, dont les cases comptent comme libres.
 */
export function findSpot(
  s: GameState,
  type: AmenityType,
  pos: GridPos,
  b: Balance,
  rotations: AmenityRotation[] = [0, 1],
  moving?: Amenity,
): Spot | null {
  const area = areaAt(s.office, pos);
  if (!area || !suits(type, area, b)) return null;
  const free = (c: GridPos) => areaAt(s.office, c) !== null && !zoneAt(s, c) && [undefined, moving].includes(amenityAt(s, c));
  const spots = rotations.flatMap((rotation) => spotsThrough(type, pos, rotation, b)).filter((spot) => spot.cells.every(free));
  const inside = spots.find((spot) => spot.cells.every((c) => areaAt(s.office, c) === area));
  return inside ?? (servesItsPole(type, b) ? null : spots[0]) ?? null;
}

/** Ce qui empêche d'installer un aménagement en cliquant sur `pos`, ou null si c'est possible. */
export function amenityBlocker(s: GameState, type: AmenityType, pos: GridPos, b: Balance): string | null {
  const cfg = b.amenities[type];
  const area = areaAt(s.office, pos);
  if (!area || !suits(type, area, b)) return 'Pas ici';
  const locked = ageBlocker(s, cfg.age);
  if (locked) return locked;
  if (cfg.unique && s.amenities.some((a) => a.type === type && serves(s, a, area, pos.floor, b))) return 'Déjà installé';
  if (!findSpot(s, type, pos, b)) return cfg.size[0] * cfg.size[1] > 1 ? `Il faut ${cfg.size.join(' × ')} cases libres` : 'Case déjà occupée';
  return s.resources.cash < cfg.cost ? 'CASH insuffisant' : null;
}

/** Pôle qui accueille un aménagement, ou null dans l'espace commun. */
export function amenityPole(s: GameState, a: Amenity): ZoneType | null {
  return poleAt(s.office, a.cells[0]);
}

/** Vrai si l'effet d'un aménagement atteint cet endroit, à cet étage. */
function serves(s: GameState, a: Amenity, area: Area, floor: number, b: Balance): boolean {
  const { reach } = b.amenities[a.type];
  if (reach === 'company') return true;
  return a.cells[0].floor === floor && (reach === 'floor' || amenityPole(s, a) === area);
}

/** Production d'un pôle à un étage, 1 = normale : les aménagements en service l'augmentent. */
export function poleOutput(s: GameState, pole: ZoneType, floor: number, b: Balance): number {
  return s.amenities.reduce((sum, a) => {
    const helps = a.buildSecondsRemaining === 0 && serves(s, a, pole, floor, b);
    return sum + (helps ? b.amenities[a.type].output : 0);
  }, 1);
}

/** Cases occupées, sur les `office.space` disponibles. */
export function usedSpace(s: GameState): number {
  return s.zones.length + s.amenities.reduce((sum, a) => sum + a.cells.length, 0);
}

export function population(s: GameState): number {
  return s.employees.length;
}

/** Postes de ce département occupés par quelqu'un. */
export function staffed(s: GameState, type: ZoneType): number {
  return s.zones.filter((z) => z.type === type && z.assignedEmployeeId !== null).length;
}

/** Recrues : tous les employés sauf les cofondateurs, qui ne partent jamais. */
export function recruits(s: GameState): Employee[] {
  return s.employees.filter((e) => !e.isCofounder);
}

/** Niveaux d'humeur apportés aux équipes d'un étage par ses aménagements en service. */
function amenityMood(s: GameState, floor: number, b: Balance): number {
  return s.amenities.reduce((sum, a) => {
    const helps = a.buildSecondsRemaining === 0 && a.cells[0].floor === floor;
    return sum + (helps ? b.amenities[a.type].mood : 0);
  }, 0);
}

/** Humeur d'un employé, de 1 à 5 : la sienne, plus l'effet des aménagements de son étage.
 *  Sans poste, il attend au premier. */
export function moodOf(e: Employee, s: GameState, b: Balance): number {
  if (s.amenities.length === 0) return e.happiness;
  const floor = s.zones.find((z) => z.id === e.assignedZoneId)?.pos.floor ?? 0;
  return Math.min(b.happiness.max, e.happiness + amenityMood(s, floor, b));
}

/** Force de travail d'un pôle de soutien : 1 par Manager à son poste, le double pour un Head of. */
export function strengthOf(s: GameState, type: 'hr' | 'finance', b: Balance): number {
  return s.zones.reduce((sum, z) => (z.type === type ? sum + deskOutput(s, z, b) : sum), 0);
}

/** Ce que la Finance fait économiser, de 0 à 1 : sur la part des investisseurs, les charges ou les impôts. */
export function financeCut(s: GameState, on: 'shareCut' | 'chargesCut' | 'auditCut', b: Balance): number {
  const { perDesk, max } = b.zones.finance[on];
  return Math.min(max, perDesk * strengthOf(s, 'finance', b));
}

/** Levée de fonds ouverte à cet âge, aux conditions que la Finance obtient ; null s'il n'y en a pas. */
export function fundingOffer(s: GameState, b: Balance): { cash: number; share: number } | null {
  const { funding } = b.ages[s.age];
  if (!funding || s.rounds.some((round) => round.age === s.age)) return null;
  return { cash: funding.cash, share: Math.round(funding.share * (1 - financeCut(s, 'shareCut', b)) * 100) / 100 };
}

/** Ce qui empêche de lever des fonds, ou null si c'est possible. */
export function fundingBlocker(s: GameState, b: Balance): string | null {
  if (!b.ages[s.age].funding) return ageBlocker(s, AGES.find((age) => b.ages[age].funding)!) ?? 'Pas de levée à cet âge';
  if (!fundingOffer(s, b)) return 'Déjà levée à cet âge';
  return staffed(s, 'finance') === 0 ? 'Il faut une équipe Finance' : null;
}

/** Part de l'équipe suivie par les RH, de 0 à 1. */
export function hrCoverage(s: GameState, b: Balance): number {
  const output = strengthOf(s, 'hr', b);
  return output === 0 ? 0 : Math.min(1, (output * b.zones.hr.recruitsPerDesk) / Math.max(1, recruits(s).length));
}

/** Prix d'une augmentation. */
export function raiseCost(e: Employee, b: Balance): number {
  return hiringCost(e, b) * b.zones.hr.raiseShare;
}

/** Indemnité de licenciement. */
export function severance(e: Employee, b: Balance): number {
  return hiringCost(e, b) * b.zones.hr.severanceShare;
}

function hiringCost({ profile }: Employee, b: Balance): number {
  return profile === 'cofounder' ? 0 : b.profiles[profile].cashCost;
}

/** Prochaine promotion : le niveau visé, son prix et l'expérience qui manque ; null au plus haut. */
export function promotion(e: Employee, b: Balance): { to: EmployeeProfile; cash: number; brand: number; missingSec: number } | null {
  if (e.profile !== 'stagiaire' && e.profile !== 'manager') return null;
  const to = e.profile === 'stagiaire' ? 'manager' : 'headOf';
  const missingSec = Math.max(0, b.zones.hr.promotionAfterSec[e.profile] - e.experienceSec);
  const [now, next] = [b.profiles[e.profile], b.profiles[to]];
  return { to, cash: next.cashCost - now.cashCost, brand: next.brandCost - now.brandCost, missingSec };
}

/** Augmenter, promouvoir et licencier passent par les RH. Ce qui l'empêche, ou null. */
function hrBlocker(s: GameState, e: Employee, cost: number): string | null {
  if (e.profile === 'cofounder') return 'Pas pour un cofondateur';
  if (staffed(s, 'hr') === 0) return 'Il faut une équipe RH';
  return s.resources.cash < cost ? 'CASH insuffisant' : null;
}

export function raiseBlocker(s: GameState, e: Employee, b: Balance): string | null {
  return hrBlocker(s, e, raiseCost(e, b)) ?? (moodLevel(e.happiness) >= b.happiness.max ? 'Déjà ravi' : null);
}

export function fireBlocker(s: GameState, e: Employee, b: Balance): string | null {
  return hrBlocker(s, e, severance(e, b));
}

export function promotionBlocker(s: GameState, e: Employee, b: Balance): string | null {
  const next = promotion(e, b);
  const blocker = hrBlocker(s, e, next?.cash ?? 0);
  if (blocker) return blocker;
  if (!next) return 'Déjà au plus haut';
  const locked = ageBlocker(s, b.profiles[next.to].age);
  if (locked) return locked;
  if (next.missingSec > 0) return `Encore ${Math.ceil(next.missingSec)} s d’expérience`;
  if (s.promotionSec > 0) return `RH occupées ${Math.ceil(s.promotionSec / strengthOf(s, 'hr', b))} s`;
  return s.resources.brand < next.brand ? 'BRAND insuffisante' : null;
}

/** Ce qui empêche d'embaucher ce profil, ou null si c'est possible. */
export function recruitBlocker(s: GameState, profile: EmployeeProfile, b: Balance): string | null {
  const { age, cashCost, brandCost } = b.profiles[profile];
  const locked = ageBlocker(s, age);
  if (locked) return locked;
  if (population(s) >= s.office.space) return 'Plus de place dans les locaux';
  if (s.resources.cash < cashCost) return 'CASH insuffisant';
  return s.resources.brand < brandCost ? 'BRAND insuffisante' : null;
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

/** Prochain agrandissement : l'entrée dans l'immeuble, puis un étage de plus. Prix et charges ;
 *  null quand tous les étages sont achetés. */
export function nextFloor(s: GameState, b: Balance): { cash: number; chargesPerSec: number } | null {
  return b.offices.office.floors[floorsOwned(s)] ?? null;
}

/** Étages achetés dans l'immeuble : 0 tant qu'on est au garage. */
export function floorsOwned(s: GameState): number {
  return s.office.level === 'garage' ? 0 : s.office.floors;
}

/** Ce qui empêche de s'agrandir, ou null si c'est possible. */
export function expandBlocker(s: GameState, b: Balance): string | null {
  const next = nextFloor(s, b);
  if (!next) return 'Tous les étages sont à vous';
  const locked = ageBlocker(s, AGES.find((age) => b.ages[age].floors > floorsOwned(s))!);
  if (locked) return locked;
  return s.resources.cash < next.cash ? 'CASH insuffisant' : null;
}

/** Recrue que le concurrent peut débaucher : le profil n'est jamais « cofondateur ». */
type Recruit = Employee & { profile: EmployeeProfile };

/** Recrues qui écouteraient une offre du concurrent : les plus productives parmi celles qui ont le moral bas. */
export function poachTargets(s: GameState, b: Balance): Recruit[] {
  const { belowMood, teamShare } = b.rivalry.attacks.poach;
  const team = recruits(s) as Recruit[];
  return team
    .map((e) => ({ e, mood: moodOf(e, s, b) }))
    .filter(({ mood }) => mood < belowMood)
    .sort((x, y) => y.e.productionMultiplier - x.e.productionMultiplier || x.mood - y.mood)
    .slice(0, Math.ceil(team.length * teamShare))
    .map(({ e }) => e);
}

/** Part d'un coup bas arrêtée par la mesure achetée contre lui. */
export function measureShield(s: GameState, type: AttackType, b: Balance): number {
  return s.measures.includes(type) ? b.rivalry.measureShield : 0;
}

/** Ce qui empêche d'acheter la mesure contre un coup bas, ou null si c'est possible. */
export function measureBlocker(s: GameState, type: AttackType, b: Balance): string | null {
  if (s.measures.includes(type)) return 'Déjà en place';
  const { age, cash, tech } = b.rivalry.measures[type];
  const locked = ageBlocker(s, age);
  if (locked) return locked;
  if (type === 'poach' && staffed(s, 'hr') === 0) return 'Il faut une équipe RH';
  if (s.resources.cash < cash) return 'CASH insuffisant';
  return s.resources.tech < tech ? 'TECH insuffisante' : null;
}

/** Protection contre un coup bas, de 0 (aucune) à 1 (il échoue) : la mesure achetée, et ce
 *  qu'on a investi dans le domaine visé. Au pourcent près, comme à l'écran. */
export function shieldOf(s: GameState, type: AttackType, b: Balance): number {
  const shield = investedShield(s, type, b) + measureShield(s, type, b);
  return Math.min(1, Math.round(shield * 100) / 100);
}

function investedShield(s: GameState, type: AttackType, b: Balance): number {
  const cfg = b.rivalry.attacks;
  switch (type) {
    case 'poach': {
      const most = Math.ceil(recruits(s).length * cfg.poach.teamShare);
      return most === 0 ? 1 : 1 - poachTargets(s, b).length / most;
    }
    case 'brandBid':
      return s.resources.brand / cfg.brandBid.brandShield;
    case 'lawsuit':
      return s.flags.mvpUpgradeLevel * cfg.lawsuit.shieldPerUpgrade;
    case 'smear':
      return staffed(s, 'marketing') * cfg.smear.shieldPerMarketer;
    case 'fakeDemos': {
      const sellers = s.employees.filter((e) => s.zones.some((z) => z.type === 'sales' && z.assignedEmployeeId === e.id));
      const wariness = sellers.reduce((sum, e) => sum + cfg.fakeDemos.wariness[e.profile], 0);
      return sellers.length === 0 ? 0 : wariness / sellers.length;
    }
    case 'hack':
      return staffed(s, 'engineering') * cfg.hack.shieldPerEngineer;
  }
}

/** Emprise d'un coup bas qui dure : 0 s'il est terminé, jusqu'à 1 si rien n'en protège. */
function grip(s: GameState, type: LastingAttack, b: Balance): number {
  return s.effects[type] > 0 ? 1 - shieldOf(s, type, b) : 0;
}

/** Part des nouveaux clients détournés par un concurrent qui enchérit sur notre nom. */
export function divertedShare(s: GameState, b: Balance): number {
  return b.rivalry.attacks.brandBid.clientsDiverted * grip(s, 'brandBid', b);
}

/** Part de leur temps que les Sales perdent avec de faux prospects. */
export function salesDrag(s: GameState, b: Balance): number {
  return b.rivalry.attacks.fakeDemos.salesLost * grip(s, 'fakeDemos', b);
}

/** Frais d'avocat pendant un procès, par seconde. */
export function legalFeesPerSec(s: GameState, b: Balance): number {
  const share = b.rivalry.attacks.lawsuit.revenueShare * grip(s, 'lawsuit', b);
  return share > 0 ? revenuePerSec(s, b) * share : 0;
}
