import type { Balance, RivalLevel } from '../config/balance';
import { advanceBlocker, nextAge, reached } from './ages';
import { applyCommand, type Command } from './commands';
import type { GameState } from './gamestate';
import { outageSec } from './incident';
import { areaCells } from './office';
import { attackPrice } from './rivalry';
import {
  amenityAt,
  amenityBlocker,
  averageMood,
  employeeAt,
  expandBlocker,
  floorsOwned,
  fundingBlocker,
  isOccupied,
  netCashPerSec,
  nextFloor,
  population,
  promotion,
  promotionBlocker,
  runningCostPerSec,
  shieldOf,
  staffed,
  suits,
  teamBuildingCost,
  unassignedEmployees,
  versionCost,
} from './selectors';
import { ENGINES, type AmenityType, type AttackType, type EmployeeProfile, type Engine, type GridPos, type ZoneType } from './types';

/** Façon de jouer d'un niveau de difficulté (détail des réglages dans balance.ts). */
export interface Playbook {
  decisionIntervalSec: number;
  cashReserve: number;
  followsPlayer: boolean;
  recruits: EmployeeProfile;
  headOfs: boolean;
  hr: readonly number[];
  finance: readonly number[];
  rounds: number;
  promotes: boolean;
  upgrades: number;
  teamBuildingBelow: number;
  amenities: readonly AmenityType[];
  attacks: readonly AttackType[];
  attackEverySec: readonly [number, number];
  aimsAtWeakness: boolean;
}

/** Façon de grandir : le pôle principal, et les postes d'appoint (détail dans balance.ts). */
export type Strategy = Record<Engine, readonly number[]> & { lead: Engine; servers: number };

export function strategyOf(lead: Engine, b: Balance): Strategy {
  return { lead, ...b.competition.strategies[lead] };
}

/** Ce que voit le concurrent au moment de décider. */
interface Situation {
  s: GameState;
  b: Balance;
  play: Playbook;
  plan: Strategy;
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
const RULES: Rule[] = [cutCosts, advance, raiseFunds, launchProduct, staffZone, cheerTeam, promoteLead, expand, equip, buildZone];

/** Joue une action pour le concurrent. Appelée toutes les `decisionIntervalSec`. */
export function rivalDecide(s: GameState, player: GameState, level: RivalLevel, lead: Engine, b: Balance): void {
  if (s.gameOver) return;
  const x: Situation = { s, b, play: playbook(level, b), plan: strategyOf(lead, b), player };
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
  if (s.gameOver || !hasReserve(s, play, attackPrice(s, b), b)) return null;
  const learnt = play.attacks.filter((type) => reached(s, b.rivalry.measures[type].age));
  const known = learnt.filter((type) => type !== previous || learnt.length === 1);
  const shields = known.map((type) => shieldOf(player, type, b));
  const options = play.aimsAtWeakness ? known.filter((_, i) => shields[i] === Math.min(...shields)) : known;
  return options[Math.floor(Math.random() * options.length)] ?? null;
}

/** De quoi payer les dépenses continues quand rien ne rentre : pendant une panne, puis jusqu'au
 *  prochain versement. */
function safetyCash(s: GameState, b: Balance): number {
  return b.competition.panicCash + runningCostPerSec(s, b) * (outageSec(s, b) + b.revenue.billingCycleSec);
}

/** Vrai si une dépense laisse la réserve intacte. */
function hasReserve(s: GameState, play: Playbook, cost: number, b: Balance): boolean {
  return s.resources.cash - cost >= Math.max(safetyCash(s, b), play.cashReserve);
}

/** Vrai s'il peut payer l'achat. En perte, la réserve sert à embaucher des Sales. */
function canAfford({ s, b, play }: Situation, cost: number, type?: ZoneType): boolean {
  const rescue = type === 'sales' && s.flags.mvpLaunched && netCashPerSec(s, b) < 0;
  return rescue ? s.resources.cash - cost >= b.competition.panicCash : hasReserve(s, play, cost, b);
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
  if (!losing || s.resources.cash >= safetyCash(s, b)) return null;
  const active = s.zones.find((z) => z.type === 'marketing' && z.assignedEmployeeId !== null);
  return active ? { kind: 'unassign', employeeId: active.assignedEmployeeId! } : null;
}

/**
 * L'âge que vise le concurrent, ou null : le suivant, dès qu'il a tous les étages que permet le
 * sien (au garage, dès que son MVP est lancé). Un niveau facile attend que le joueur y soit déjà.
 */
function targetAge({ s, b, play, player }: Situation) {
  const next = nextAge(s);
  if (!next || !s.flags.mvpLaunched || floorsOwned(s) < b.ages[s.age].floors) return null;
  return play.followsPlayer && !reached(player, next) ? null : b.ages[next];
}

/** Passe à l'âge suivant. */
function advance(x: Situation): Command | null {
  const target = targetAge(x);
  return target && !advanceBlocker(x.s, x.b) && canAfford(x, target.cash) ? { kind: 'advanceAge' } : null;
}

/** Lève les fonds de son âge, si son niveau s'y risque encore. */
function raiseFunds({ s, b, play }: Situation): Command | null {
  return s.rounds.length < play.rounds && !fundingBlocker(s, b) ? { kind: 'raiseFunds' } : null;
}

/** MVP SaaS dès que possible, puis les améliorations que son niveau connaît, enfin de nouvelles
 *  versions. Il garde de côté la TECH de l'âge qu'il vise. */
function launchProduct(x: Situation): Command | null {
  const { s, b, play } = x;
  const { mvpSaaS, upgrades } = b.product;
  if (!s.flags.mvpLaunched) {
    const ready = s.resources.tech >= mvpSaaS.techCost && canAfford(x, mvpSaaS.cashCost);
    return ready ? { kind: 'launchMvp', mvpType: 'saas' } : null;
  }
  const spare = s.resources.tech - (targetAge(x)?.tech ?? 0);
  const next = s.flags.mvpUpgradeLevel < play.upgrades ? upgrades[s.flags.mvpUpgradeLevel] : undefined;
  if (next && reached(s, next.age)) return spare >= next.techCost ? { kind: 'upgradeMvp' } : null;
  return reached(s, b.product.versions.age) && spare >= versionCost(s, b) ? { kind: 'releaseVersion' } : null;
}

/** Dépense continue d'un poste de plus : le salaire, et les campagnes du Marketing. */
function runningCost({ b, play }: Situation, type: ZoneType): number {
  return b.profiles[play.recruits].salaryPerSec + (type === 'marketing' ? b.zones.marketing.cashCostPerSec : 0);
}

/** BRAND qu'il peut dépenser sans retarder l'âge qu'il vise. */
function spareBrand(x: Situation): number {
  return x.s.resources.brand - (targetAge(x)?.brand ?? 0);
}

/** Occupe la première zone prête : un employé libre, sinon une recrue. */
function staffZone(x: Situation): Command | null {
  const { s, b, play, plan } = x;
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
  const star = play.headOfs && zone.type === plan.lead && reached(s, headOf.age) && spareBrand(x) >= headOf.brandCost && canAfford(x, headOf.cashCost) && canSustain(x, headOf.salaryPerSec);
  const profile = star ? 'headOf' : play.recruits;
  return canAfford(x, b.profiles[profile].cashCost, zone.type) ? { kind: 'recruit', profile, zoneId: zone.id } : null;
}

/** Team building quand le moral baisse : moins cher que de remplacer les départs. */
function cheerTeam(x: Situation): Command | null {
  const morale = averageMood(x.s, x.b);
  const low = morale !== null && morale < x.play.teamBuildingBelow;
  return low && canAfford(x, teamBuildingCost(x.s, x.b)) ? { kind: 'teamBuilding' } : null;
}

/** Promouvoir quelqu'un du pôle principal : autant de production en plus qu'un poste neuf, sans prendre de place. */
function promoteLead(x: Situation): Command | null {
  const { s, b, play, plan } = x;
  if (!play.promotes) return null;
  const team = s.employees.filter((e) => s.zones.some((z) => z.type === plan.lead && z.assignedEmployeeId === e.id));
  const ready = team.find((e) => !promotionBlocker(s, e, b) && spareBrand(x) >= promotion(e, b)!.brand && canAfford(x, promotion(e, b)!.cash));
  return ready ? { kind: 'promote', employeeId: ready.id } : null;
}

/**
 * Achète un étage quand son pôle principal est plein et au travail, et que ses revenus en paient
 * les charges ; un niveau facile attend que le joueur soit plus grand que lui.
 */
function expand(x: Situation): Command | null {
  const { s, b, play, plan, player } = x;
  const next = nextFloor(s, b);
  if (!next || expandBlocker(s, b)) return null;
  if (floorsOwned(s) > 0 && areaCells(s.office, plan.lead).some((c) => !amenityAt(s, c) && !employeeAt(s, c))) return null;
  const firstBills = next.chargesPerSec * b.revenue.billingCycleSec;
  if (!canAfford(x, next.cash + firstBills) || netCashPerSec(s, b) < next.chargesPerSec) return null;
  return !play.followsPlayer || floorsOwned(player) > floorsOwned(s) ? { kind: 'expand', plan: plan.lead } : null;
}

/** Dans l'immeuble, installe à chaque étage les aménagements prévus : dans l'espace commun, ou au
 *  bout du pôle principal. */
function equip(x: Situation): Command | null {
  const { s, b, play, plan } = x;
  if (floorsOwned(s) === 0) return null;
  const servers = s.amenities.filter((a) => a.type === 'servers').length;
  const wanted: AmenityType[] = servers < Math.floor(staffed(s, 'engineering') * plan.servers) ? ['servers', ...play.amenities] : [...play.amenities];
  for (const type of wanted) {
    const { cost, cashPerSec } = b.amenities[type];
    if (!canAfford(x, cost) || !canSustain(x, cashPerSec)) continue;
    const area = suits(type, 'common', b) ? 'common' : plan.lead;
    const pos = areaCells(s.office, area).reverse().find((c) => !amenityBlocker(s, type, c, b));
    if (pos) return { kind: 'buildAmenity', pos, amenity: type };
  }
  return null;
}

/** Construit le prochain poste, seulement s'il y a de quoi l'occuper ensuite. */
function buildZone(x: Situation): Command | null {
  const { s, b, play } = x;
  const next = nextCells(x).find(({ type }) => canSustain(x, runningCost(x, type)));
  if (!next) return null;
  const vacant = s.zones.filter((z) => z.assignedEmployeeId === null).length + 1;
  const toRecruit = Math.max(0, vacant - unassignedEmployees(s).length);
  const cost = b.zones[next.type].buildCost + toRecruit * b.profiles[play.recruits].cashCost;
  return canAfford(x, cost, next.type) ? { kind: 'buildZone', pos: next.pos } : null;
}

/** Prochains postes, par ordre d'envie : de quoi lancer le MVP et vendre, les postes d'appoint et
 *  les RH et la Finance visés, puis le pôle principal, enfin des Sales. */
function nextCells({ s, play, plan }: Situation): { type: ZoneType; pos: GridPos }[] {
  const count = (type: ZoneType) => s.zones.filter((z) => z.type === type).length;
  const short = (type: ZoneType, perStage: readonly number[]) => count(type) < perStage[Math.min(floorsOwned(s), perStage.length - 1)];
  const wanted: ZoneType[] = [];
  if (count('engineering') === 0) wanted.push('engineering');
  if (count('sales') === 0) wanted.push('sales');
  for (const type of ENGINES) if (short(type, plan[type])) wanted.push(type);
  if (short('hr', play.hr)) wanted.push('hr');
  if (short('finance', play.finance)) wanted.push('finance');
  wanted.push(plan.lead, 'sales');
  return wanted.flatMap((type) => {
    const pos = areaCells(s.office, type).find((c) => !isOccupied(s, c));
    return pos ? [{ type, pos }] : [];
  });
}
