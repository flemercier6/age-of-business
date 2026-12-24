import type { Balance, RivalLevel } from '../config/balance';
import { applyCommand, type Command } from './commands';
import type { GameState } from './gamestate';
import { outageSec } from './incident';
import { areaCells } from './office';
import { attackPrice } from './rivalry';
import {
  amenityBlocker,
  averageMood,
  expandBlocker,
  floorsOwned,
  isOccupied,
  netCashPerSec,
  nextFloor,
  population,
  promotion,
  promotionBlocker,
  runningCostPerSec,
  shieldOf,
  suits,
  teamBuildingCost,
  unassignedEmployees,
} from './selectors';
import type { AmenityType, AttackType, EmployeeProfile, GridPos, ZoneType } from './types';

/** Façon de jouer d'un niveau de difficulté (détail des réglages dans balance.ts). */
export interface Playbook {
  decisionIntervalSec: number;
  cashReserve: number;
  followsPlayer: boolean;
  recruits: EmployeeProfile;
  headOfs: boolean;
  engineering: readonly number[];
  marketing: readonly number[];
  hr: readonly number[];
  promotes: boolean;
  upgrades: number;
  teamBuildingBelow: number;
  amenities: readonly AmenityType[];
  attacks: readonly AttackType[];
  attackEverySec: readonly [number, number];
  aimsAtWeakness: boolean;
}

/** Ce que voit le concurrent au moment de décider. */
interface Situation {
  s: GameState;
  b: Balance;
  play: Playbook;
  player: GameState;
}

/** Une règle « si les faits sont réunis, alors cet ordre », ou null si elle ne s'applique pas. */
type Rule = (x: Situation) => Command | null;

export function playbook(level: RivalLevel, b: Balance): Playbook {
  return b.competition.levels[level];
}

/**
 * Le concurrent n'apprend pas : comme l'adversaire d'Age of Empires, il relit une
 * liste de règles écrites à la main et applique la première qui convient. Il passe
 * par applyCommand() comme le joueur, avec les mêmes prix et les mêmes limites.
 *
 * Il ne fait pas faillite : chaque achat laisse `cashReserve` en caisse, chaque dépense
 * continue (étage, campagne) doit être finançable, et il coupe son Marketing si la
 * caisse fond quand même.
 */
const RULES: Rule[] = [cutCosts, launchProduct, staffZone, cheerTeam, promoteSeller, expand, equip, buildZone];

/** Joue une action pour le concurrent. Appelée toutes les `decisionIntervalSec`. */
export function rivalDecide(s: GameState, player: GameState, level: RivalLevel, b: Balance): void {
  if (s.gameOver) return;
  const x: Situation = { s, b, play: playbook(level, b), player };
  for (const rule of RULES) {
    const cmd = rule(x);
    if (cmd) {
      applyCommand(s, cmd, b);
      return;
    }
  }
}

/**
 * Prochain coup bas du concurrent, jamais le même deux fois de suite, ou null s'il n'en a
 * pas les moyens. Les plus malins visent ce que le joueur protège le moins, les autres
 * choisissent au hasard.
 */
export function chooseAttack(s: GameState, player: GameState, level: RivalLevel, previous: AttackType | null, b: Balance): AttackType | null {
  const play = playbook(level, b);
  if (s.gameOver || !canAfford({ s, b, play, player }, attackPrice(s, b))) return null;
  const known = play.attacks.filter((type) => type !== previous || play.attacks.length === 1);
  const shields = known.map((type) => shieldOf(player, type, b));
  const options = play.aimsAtWeakness ? known.filter((_, i) => shields[i] === Math.min(...shields)) : known;
  return options[Math.floor(Math.random() * options.length)] ?? null;
}

/** De quoi payer les dépenses continues pendant une panne, quand plus rien ne rentre. */
function safetyCash({ s, b }: Situation): number {
  return b.competition.panicCash + runningCostPerSec(s, b) * outageSec(s, b);
}

/** Vrai si l'achat laisse la réserve intacte. En perte, elle sert à embaucher des Sales. */
function canAfford(x: Situation, cost: number, type?: ZoneType): boolean {
  const { s, b, play } = x;
  const rescue = type === 'sales' && s.flags.mvpLaunched && netCashPerSec(s, b) < 0;
  return s.resources.cash - cost >= (rescue ? b.competition.panicCash : Math.max(safetyCash(x), play.cashReserve));
}

/** Vrai si une dépense continue de plus est couverte par le revenu, ou un moment par ce qui
 *  restera en caisse après avoir payé `cost`. */
function canSustain({ s, b, play }: Situation, cashPerSec: number, cost = 0): boolean {
  const deficit = cashPerSec - netCashPerSec(s, b);
  return cashPerSec === 0 || deficit <= 0 || s.resources.cash - cost - play.cashReserve >= deficit * b.competition.runwaySec;
}

/** La caisse baisse et ne tiendrait pas une panne : arrête une campagne Marketing. */
function cutCosts(x: Situation): Command | null {
  const { s, b } = x;
  const losing = netCashPerSec(s, b) < 0 || s.effects.outage > 0;
  if (!losing || s.resources.cash >= safetyCash(x)) return null;
  const active = s.zones.find((z) => z.type === 'marketing' && z.assignedEmployeeId !== null);
  return active ? { kind: 'unassign', employeeId: active.assignedEmployeeId! } : null;
}

/** MVP SaaS dès que possible, puis les améliorations que son niveau connaît. */
function launchProduct(x: Situation): Command | null {
  const { s, b, play } = x;
  const { mvpSaaS, upgrades } = b.product;
  if (!s.flags.mvpLaunched) {
    const ready = s.resources.tech >= mvpSaaS.techCost && canAfford(x, mvpSaaS.cashCost);
    return ready ? { kind: 'launchMvp', mvpType: 'saas' } : null;
  }
  const next = s.flags.mvpUpgradeLevel < play.upgrades ? upgrades[s.flags.mvpUpgradeLevel] : undefined;
  return next && s.resources.tech >= next.techCost ? { kind: 'upgradeMvp' } : null;
}

/** Dépense continue d'un poste de plus : le salaire, et les campagnes du Marketing. */
function runningCost({ b, play }: Situation, type: ZoneType): number {
  return b.profiles[play.recruits].salaryPerSec + (type === 'marketing' ? b.zones.marketing.cashCostPerSec : 0);
}

/** Occupe la première zone prête : un employé libre, sinon une recrue. */
function staffZone(x: Situation): Command | null {
  const { s, b, play } = x;
  const zone = s.zones.find(
    (z) =>
      z.buildSecondsRemaining === 0 &&
      z.assignedEmployeeId === null &&
      canSustain(x, runningCost(x, z.type)),
  );
  if (!zone) return null;
  const [free] = unassignedEmployees(s);
  if (free) return { kind: 'assign', employeeId: free.id, pos: zone.pos };
  if (population(s) >= s.office.space) return null;
  const { headOf } = b.profiles;
  const star = play.headOfs && zone.type === 'sales' && s.resources.brand >= headOf.brandCost && canAfford(x, headOf.cashCost) && canSustain(x, headOf.salaryPerSec);
  const profile = star ? 'headOf' : play.recruits;
  return canAfford(x, b.profiles[profile].cashCost, zone.type) ? { kind: 'recruit', profile, zoneId: zone.id } : null;
}

/** Team building quand le moral baisse : moins cher que de remplacer les départs. */
function cheerTeam(x: Situation): Command | null {
  const morale = averageMood(x.s, x.b);
  const low = morale !== null && morale < x.play.teamBuildingBelow;
  return low && canAfford(x, teamBuildingCost(x.s, x.b)) ? { kind: 'teamBuilding' } : null;
}

/** Promouvoir un Sales : autant de clients en plus qu'un poste neuf, sans prendre de place. */
function promoteSeller(x: Situation): Command | null {
  const { s, b, play } = x;
  if (!play.promotes) return null;
  const sellers = s.employees.filter((e) => s.zones.some((z) => z.type === 'sales' && z.assignedEmployeeId === e.id));
  const ready = sellers.find((e) => !promotionBlocker(s, e, b) && canAfford(x, promotion(e, b)!.cash));
  return ready ? { kind: 'promote', employeeId: ready.id } : null;
}

/**
 * Achète un étage quand ses Sales n'ont plus de place et que ses revenus en paient les
 * charges ; un niveau facile attend que le joueur soit plus grand que lui.
 */
function expand(x: Situation): Command | null {
  const { s, b, play, player } = x;
  const next = nextFloor(s, b);
  if (!next || expandBlocker(s, b)) return null;
  if (floorsOwned(s) > 0 && areaCells(s.office, 'sales').some((c) => !isOccupied(s, c))) return null;
  if (!canAfford(x, next.cash) || netCashPerSec(s, b) < next.chargesPerSec) return null;
  return !play.followsPlayer || floorsOwned(player) > floorsOwned(s) ? { kind: 'expand' } : null;
}

/** Dans l'immeuble, installe à chaque étage les aménagements prévus : dans l'espace commun, ou au
 *  bout du pôle concerné. */
function equip(x: Situation): Command | null {
  const { s, b, play } = x;
  if (floorsOwned(s) === 0) return null;
  for (const type of play.amenities) {
    const { cost, cashPerSec, reach } = b.amenities[type];
    if (!canAfford(x, cost) || !canSustain(x, cashPerSec)) continue;
    const area = suits(type, 'common', b) ? 'common' : reach === 'engineering' ? 'engineering' : 'sales';
    const pos = areaCells(s.office, area).reverse().find((c) => !amenityBlocker(s, type, c, b));
    if (pos) return { kind: 'buildAmenity', pos, amenity: type };
  }
  return null;
}

/** Construit le prochain poste, seulement s'il y a de quoi l'occuper ensuite. */
function buildZone(x: Situation): Command | null {
  const { s, b, play } = x;
  const next = nextCell(x);
  if (!next) return null;
  const vacant = s.zones.filter((z) => z.assignedEmployeeId === null).length + 1;
  const toRecruit = Math.max(0, vacant - unassignedEmployees(s).length);
  const cost = b.zones[next.type].buildCost + toRecruit * b.profiles[play.recruits].cashCost;
  return canAfford(x, cost, next.type) && canSustain(x, runningCost(x, next.type)) ? { kind: 'buildZone', pos: next.pos } : null;
}

/** Un Engineering (TECH du MVP), un Sales, puis l'Engineering, le Marketing et les RH visés, enfin des Sales. */
function nextCell({ s, play }: Situation): { type: ZoneType; pos: GridPos } | null {
  const count = (type: ZoneType) => s.zones.filter((z) => z.type === type).length;
  const target = (perStage: readonly number[]) => perStage[Math.min(floorsOwned(s), perStage.length - 1)];
  const wanted: ZoneType[] = [];
  if (count('engineering') === 0) wanted.push('engineering');
  if (count('sales') === 0) wanted.push('sales');
  if (count('engineering') < target(play.engineering)) wanted.push('engineering');
  if (count('marketing') < target(play.marketing)) wanted.push('marketing');
  if (count('hr') < target(play.hr)) wanted.push('hr');
  wanted.push('sales');
  for (const type of wanted) {
    const pos = areaCells(s.office, type).find((c) => !isOccupied(s, c));
    if (pos) return { type, pos };
  }
  return null;
}
