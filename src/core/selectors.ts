import type { Balance } from '../config/balance';
import { ageBlocker, AGES } from './ages';
import { spotsThrough, type Amenity, type AmenityRotation, type Spot } from './amenity';
import type { Employee } from './employee';
import type { GameState, LastingAttack } from './gamestate';
import { inside, space } from './office';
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

/** Coût CASH/sec des campagnes : une par Marketing au travail. */
export function marketingCashCostPerSec(s: GameState, b: Balance): number {
  return staffed(s, 'marketing') * b.zones.marketing.cashCostPerSec;
}

/** Multiplicateur apporté par la BRAND à l'acquisition de tous les Sales (1 = aucun effet). */
export function brandSalesMultiplier(s: GameState, b: Balance): number {
  const { brandMultiplierPerBrand, brandForMaxBonus } = b.zones.sales;
  return 1 + Math.min(s.resources.brand, brandForMaxBonus) * brandMultiplierPerBrand;
}

/** Vrai si quelqu'un travaille à ce bureau : installé, et formé à son métier. */
export function isActive(zone: Zone): boolean {
  return zone.assignedEmployeeId !== null && zone.trainingSec === 0;
}

/** Production d'un bureau, 1 = un Manager sans aménagement ; 0 si personne n'y travaille encore. */
export function deskOutput(s: GameState, zone: Zone, b: Balance): number {
  const e = isActive(zone) ? s.employees.find((x) => x.id === zone.assignedEmployeeId) : undefined;
  return e ? e.productionMultiplier * teamOutput(s, zone.type, zone.pos.floor, b) : 0;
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

/** Vrai si un bureau ou un aménagement occupe déjà la case. */
export function isOccupied(s: GameState, pos: GridPos): boolean {
  return zoneAt(s, pos) !== undefined || amenityAt(s, pos) !== undefined;
}

/**
 * Où poser un aménagement en cliquant sur `pos` : un emplacement libre d'un seul tenant, ou null.
 * `moving` : l'aménagement qu'on déplace, dont les cases comptent comme libres.
 */
export function findSpot(
  s: GameState,
  type: AmenityType,
  pos: GridPos,
  b: Balance,
  rotations: AmenityRotation[] = [0, 1],
  moving?: Amenity,
): Spot | null {
  const free = (c: GridPos) => inside(s.office, c) && !zoneAt(s, c) && [undefined, moving].includes(amenityAt(s, c));
  const spots = rotations.flatMap((rotation) => spotsThrough(type, pos, rotation, b));
  return spots.find((spot) => spot.cells.every(free)) ?? null;
}

/** Ce qui empêche d'installer un aménagement en cliquant sur `pos`, ou null si c'est possible. */
export function amenityBlocker(s: GameState, type: AmenityType, pos: GridPos, b: Balance): string | null {
  const cfg = b.amenities[type];
  const locked = ageBlocker(s, cfg.age);
  if (locked) return locked;
  if (cfg.unique && s.amenities.some((a) => a.type === type && serves(a, pos.floor, b))) return 'Déjà installé';
  if (!findSpot(s, type, pos, b)) return cfg.size[0] * cfg.size[1] > 1 ? `Il faut ${cfg.size.join(' × ')} cases libres` : 'Case déjà occupée';
  return s.resources.cash < cfg.cost ? 'CASH insuffisant' : null;
}

/** Vrai si l'effet d'un aménagement atteint cet étage. */
function serves(a: Amenity, floor: number, b: Balance): boolean {
  return b.amenities[a.type].reach === 'company' || a.cells[0].floor === floor;
}

/** Part des Engineers d'un étage équipés d'un serveur, de 0 à 1. */
export function serverCoverage(s: GameState, floor: number, b: Balance): number {
  const engineers = s.zones.filter((z) => z.type === 'engineering' && z.pos.floor === floor && isActive(z)).length;
  const servers = s.amenities.filter((a) => a.type === 'servers' && a.cells[0].floor === floor && a.buildSecondsRemaining === 0).length;
  return engineers === 0 ? 0 : Math.min(1, (servers * b.serversFor) / engineers);
}

/** Production d'un métier à un étage, 1 = normale : les aménagements en service l'augmentent. */
export function teamOutput(s: GameState, type: ZoneType, floor: number, b: Balance): number {
  const shared = s.amenities.reduce((sum, a) => {
    const helps = a.buildSecondsRemaining === 0 && a.type !== 'servers' && serves(a, floor, b);
    return sum + (helps ? b.amenities[a.type].output : 0);
  }, 1);
  return type === 'engineering' ? shared + b.amenities.servers.output * serverCoverage(s, floor, b) : shared;
}

/** Cases encore libres, tous étages compris. */
export function freeSpace(s: GameState): number {
  return space(s.office) - s.zones.length - s.amenities.reduce((sum, a) => sum + a.cells.length, 0);
}

/** Effectif : les employés, et ceux dont le recrutement est en cours. */
export function population(s: GameState): number {
  return s.employees.length + hirings(s).length;
}

/** Effectif maximum : il dépend de la taille des locaux. */
export function headcountLimit(s: GameState, b: Balance): number {
  return b.offices[s.office.level].floors.slice(0, s.office.floors).reduce((sum, floor) => sum + floor.headcount, 0);
}

/** Bureaux de ce pôle où quelqu'un travaille. */
export function staffed(s: GameState, type: ZoneType): number {
  return s.zones.filter((z) => z.type === type && isActive(z)).length;
}

/** Bureaux vides dont la recrue est en route. */
export function hirings(s: GameState): Zone[] {
  return s.zones.filter((z) => z.hiring !== null);
}

/**
 * La capacité de recruter : seuls le CEO et les RH s'en occupent, une personne à la fois chacun.
 * Vitesse de chaque recruteur, du plus rapide au plus lent (1 = le CEO, ou un Manager des RH).
 */
export function recruiters(s: GameState, b: Balance): number[] {
  const hr = s.zones.filter((z) => z.type === 'hr').map((z) => deskOutput(s, z, b));
  const ceo = s.employees.filter((e) => e.isCeo).map(() => 1);
  return [...ceo, ...hr].filter((speed) => speed > 0).sort((x, y) => y - x);
}

/** Secondes avant qu'un recruteur se libère (0 = l'un d'eux est disponible). */
export function recruiterFreeInSec(s: GameState, b: Balance): number {
  const speeds = recruiters(s, b);
  const busy = hirings(s);
  return busy.length < speeds.length ? 0 : Math.min(...speeds.map((speed, i) => busy[i].hiring!.secondsRemaining / speed));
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
 *  Sans bureau, il attend au premier. */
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
  if (population(s) >= headcountLimit(s, b)) return `Effectif maximum : ${headcountLimit(s, b)}`;
  if (hirings(s).length >= recruiters(s, b).length) return 'Recruteurs occupés';
  if (s.resources.cash < cashCost) return 'CASH insuffisant';
  return s.resources.brand < brandCost ? 'BRAND insuffisante' : null;
}

/** Ce qui empêche de créer un pôle, ou null si c'est possible. */
export function poleBlocker(s: GameState, type: ZoneType, b: Balance): string | null {
  const { age, buildCost } = b.zones[type];
  return ageBlocker(s, age) ?? (s.resources.cash < buildCost ? 'CASH insuffisant' : null);
}

/** Ce qui empêche un employé de changer de métier en gardant son bureau, ou null si c'est possible. */
export function roleBlocker(s: GameState, e: Employee, type: ZoneType, b: Balance): string | null {
  const zone = s.zones.find((z) => z.id === e.assignedZoneId);
  if (!zone) return 'Il lui faut un bureau';
  if (zone.type === type) return 'C’est déjà son rôle';
  return ageBlocker(s, b.zones[type].age) ?? (s.resources.cash < b.roleChange.cost ? 'CASH insuffisant' : null);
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
  return staffed(s, 'marketing') > 0;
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
