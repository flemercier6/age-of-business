import type { Balance, RivalLevel } from '../config/balance';
import { advanceBlocker, nextAge, reached } from './ages';
import { applyCommand, type Command } from './commands';
import { loanBlocker, loanTerms, roundBlocker } from './funding';
import type { GameState } from './gamestate';
import { outageSec } from './incident';
import { isMet } from './needs';
import { floorCells } from './office';
import { attackBlocker, attackPrice, lastSeen } from './rivalry';
import {
  amenityBlocker,
  averageMood,
  clientPrice,
  expandBlocker,
  floorsOwned,
  headcountLimit,
  isOccupied,
  measureBlocker,
  netCashPerSec,
  nextFloor,
  population,
  promotion,
  promotionBlocker,
  recruiterFreeInSec,
  recruiters,
  revenuePerSec,
  runningCostPerSec,
  serverCoverage,
  staffed,
  teamBuildingCost,
  unassignedEmployees,
  versionCost,
} from './selectors';
import { ATTACKS, ENGINES, type AmenityType, type AttackType, type EmployeeProfile, type Engine, type GridPos, type ZoneType } from './types';
import { buyoutBlocker, ipoBlocker, ipoNeeds } from './victory';

/** Façon de jouer d'un niveau de difficulté (détail des réglages dans balance.ts). */
export interface Playbook {
  strategy: 'usual' | 'mastered';
  decisionIntervalSec: number;
  cashReserve: number;
  reserveSec: number;
  followsPlayer: boolean;
  rushesAges: boolean;
  recruits: EmployeeProfile;
  headOfs: boolean;
  hr: readonly number[];
  finance: readonly number[];
  rounds: number;
  loans: boolean;
  promotes: boolean;
  upgrades: number;
  teamBuildingBelow: number;
  amenities: readonly AmenityType[];
  attacks: readonly AttackType[];
  attackEverySec: readonly [number, number];
  learns: boolean;
  protectsAfter: number;
  protectShare: number;
  savesFrom: number;
  buysRival: boolean;
}

/** Façon de grandir : le métier principal, et les bureaux d'appoint (détail dans balance.ts). */
export type Strategy = Record<Engine, readonly number[]> & { lead: Engine; servers: number };

export function strategyOf(lead: Engine, play: Playbook, b: Balance): Strategy {
  return { lead, ...b.competition.strategies[play.strategy][lead] };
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
 * Il ne fait pas faillite tout seul : chaque achat laisse `cashReserve` en caisse, chaque dépense
 * continue (étage, campagne) doit être finançable, et il coupe son Marketing si la
 * caisse fond quand même. Seuls les coups bas du joueur peuvent le pousser à bout.
 */
const RULES: Rule[] = [cutCosts, buyRival, goPublic, raiseFunds, protect, advance, borrow, launchProduct, staffZone, cheerTeam, promoteLead, expand, equip, buildZone];

/** Joue une action pour le concurrent. Appelée toutes les `decisionIntervalSec`. */
export function rivalDecide(s: GameState, player: GameState, level: RivalLevel, lead: Engine, b: Balance): void {
  if (s.gameOver) return;
  const play = playbook(level, b);
  const x: Situation = { s, b, play, plan: strategyOf(lead, play, b), player };
  for (const rule of RULES) {
    const cmd = rule(x);
    if (cmd) {
      applyCommand(s, cmd, b, player);
      return;
    }
  }
}

/**
 * Prochain coup bas du concurrent, jamais le même deux fois de suite, ou null s'il n'en a
 * pas les moyens. Il ne voit pas les protections du joueur, pas plus que le joueur ne voit les
 * siennes : les plus malins retentent ce qui est le mieux passé, et s'abstiennent si plus rien ne
 * passe ; les autres choisissent au hasard.
 */
export function chooseAttack(s: GameState, player: GameState, level: RivalLevel, b: Balance): AttackType | null {
  const play = playbook(level, b);
  const ready = play.attacks.filter((type) => !attackBlocker(s, player, type, b) && hasReserve(s, play, attackPrice(s, type, b), b));
  const fresh = ready.filter((type) => type !== s.strikes[s.strikes.length - 1]?.type || ready.length === 1);
  if (!play.learns) return pick(fresh);
  const hopeful = fresh.filter((type) => hope(s, type, b) >= b.competition.leastHope);
  const best = Math.max(...hopeful.map((type) => hope(s, type, b)));
  return pick(hopeful.filter((type) => hope(s, type, b) === best));
}

const pick = <T>(list: readonly T[]): T | null => list[Math.floor(Math.random() * list.length)] ?? null;

/** Ce qu'il espère d'un coup bas : ce qui est passé la dernière fois, un souvenir qui s'efface. */
function hope(s: GameState, type: AttackType, b: Balance): number {
  const seen = lastSeen(s, type);
  return seen ? Math.min(1, seen.strength + (s.elapsedSec - seen.atSec) / b.competition.forgetSec) : 1;
}

/** Vrai s'il a tant de CASH d'avance qu'un coup bas ne le ralentit plus. */
export function canPress(s: GameState, level: RivalLevel, b: Balance): boolean {
  return playbook(level, b).learns && s.resources.cash >= revenuePerSec(s, b) * b.competition.pressSec;
}

/** De quoi payer les dépenses continues quand rien ne rentre : pendant une panne, puis jusqu'au
 *  prochain versement. */
function safetyCash(s: GameState, b: Balance): number {
  return b.competition.panicCash + runningCostPerSec(s, b) * (outageSec(s, b) + b.revenue.billingCycleSec);
}

/** Vrai si une dépense laisse la réserve intacte. */
function hasReserve(s: GameState, play: Playbook, cost: number, b: Balance): boolean {
  return s.resources.cash - cost >= Math.max(safetyCash(s, b), play.cashReserve, play.reserveSec * revenuePerSec(s, b));
}

/** Vrai s'il peut payer l'achat. En perte, la réserve sert à embaucher des Sales. */
function canAfford({ s, b, play }: Situation, cost: number, type?: ZoneType): boolean {
  if (savesForIpo(s, play, b)) return false;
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
 * sien, ou tous sauf un s'il est pressé (au garage, dès que son MVP est lancé). Un niveau facile attend que le joueur y soit déjà.
 */
function targetAge({ s, b, play, player }: Situation) {
  const next = nextAge(s);
  if (!next || !s.flags.mvpLaunched) return null;
  if (floorsOwned(s) < b.ages[s.age].floors - (play.rushesAges ? 1 : 0)) return null;
  return play.followsPlayer && !reached(player, next) ? null : b.ages[next];
}

/** Passe à l'âge suivant. */
function advance(x: Situation): Command | null {
  const target = targetAge(x);
  return target && !advanceBlocker(x.s, x.b) && canAfford(x, target.cash) ? { kind: 'advanceAge' } : null;
}

/** Rachète le joueur dès que c'est possible, si son niveau s'y risque. */
function buyRival({ s, b, play, player }: Situation): Command | null {
  return play.buysRival && !buyoutBlocker(s, player, b) ? { kind: 'bid' } : null;
}

/** Entre en bourse dès qu'il en a les moyens, en gardant de quoi tenir. */
function goPublic({ s, b, play }: Situation): Command | null {
  const spare = s.resources.cash - b.victory.ipo.cash >= Math.max(safetyCash(s, b), play.cashReserve);
  return spare && !ipoBlocker(s, b) ? { kind: 'goPublic' } : null;
}

/** Vrai quand il ne lui manque que du CASH pour entrer en bourse, et qu'il en est assez près pour ne
 *  plus rien acheter d'autre. */
function savesForIpo(s: GameState, play: Playbook, b: Balance): boolean {
  const missing = s.listing ? [] : ipoNeeds(s, b).filter((need) => !isMet(need));
  return missing.length === 1 && missing[0].kind === 'cash' && s.resources.cash >= b.victory.ipo.cash * play.savesFrom;
}

/** Se protège contre un coup bas qu'il a déjà pris `protectsAfter` fois, ou dès que la protection ne
 *  lui coûte presque rien (`protectShare` de sa caisse). */
function protect({ s, b, play }: Situation): Command | null {
  const against = ATTACKS.find((type) => {
    const { cash } = b.rivalry.measures[type];
    const wanted = s.struck.filter((hit) => hit === type).length >= play.protectsAfter || cash <= s.resources.cash * play.protectShare;
    return wanted && !measureBlocker(s, type, b) && hasReserve(s, play, cash, b);
  });
  return against ? { kind: 'protect', against } : null;
}

/** Lève les fonds de son âge, si son niveau s'y risque encore. */
function raiseFunds({ s, b, play }: Situation): Command | null {
  return s.rounds.length < play.rounds && !roundBlocker(s, b) ? { kind: 'raiseFunds' } : null;
}

/** Emprunte ce que la banque accorde quand il lui manque du CASH pour l'âge ou l'étage suivant, si
 *  ses revenus supportent les remboursements. */
function borrow(x: Situation): Command | null {
  const { s, b, play } = x;
  const goal = targetAge(x)?.cash ?? nextFloor(s, b)?.cash;
  if (!play.loans || goal === undefined || canAfford(x, goal)) return null;
  const { step, cashPerClient } = b.loans;
  const { loanMax } = b.ages[s.age];
  const cash = Math.min(loanMax, Math.floor((s.clients.length * cashPerClient) / step) * step);
  if (cash < loanMax / 2 || loanBlocker(s, cash, b)) return null;
  const instalment = (s.clients.length * clientPrice(s, b) * loanTerms(s, cash, b).share) / b.revenue.billingCycleSec;
  return canSustain(x, instalment) ? { kind: 'borrow', cash } : null;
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

/** BRAND qu'il peut dépenser sans retarder l'âge qu'il vise ou la bourse. */
function spareBrand(x: Situation): number {
  const { s, b } = x;
  const { age, cash, brand } = b.victory.ipo;
  const listingSoon = reached(s, age) && s.resources.cash >= cash / 2;
  return s.resources.brand - Math.max(targetAge(x)?.brand ?? 0, listingSoon ? brand : 0);
}

/** Occupe le premier bureau prêt : un employé libre, de préférence du métier, sinon une recrue. */
function staffZone(x: Situation): Command | null {
  const { s, b, play, plan } = x;
  const zone = s.zones.find(
    (z) => z.buildSecondsRemaining === 0 && z.assignedEmployeeId === null && !z.hiring && canSustain(x, runningCost(x, z.type)),
  );
  if (!zone) return null;
  const idle = unassignedEmployees(s);
  const free = idle.find((e) => e.role === zone.type) ?? idle[0];
  if (free) return { kind: 'assign', employeeId: free.id, pos: zone.pos };
  if (population(s) >= headcountLimit(s, b) || recruiterFreeInSec(s, b) > 0) return null;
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

/** Promouvoir quelqu'un du métier principal : autant de production en plus qu'une recrue, sans prendre de place. */
function promoteLead(x: Situation): Command | null {
  const { s, b, play, plan } = x;
  if (!play.promotes) return null;
  const team = s.employees.filter((e) => s.zones.some((z) => z.type === plan.lead && z.assignedEmployeeId === e.id));
  const ready = team.find((e) => !promotionBlocker(s, e, b) && spareBrand(x) >= promotion(e, b)!.brand && canAfford(x, promotion(e, b)!.cash));
  return ready ? { kind: 'promote', employeeId: ready.id } : null;
}

/**
 * Achète un étage quand son effectif est presque au complet, et que ses revenus en paient les
 * charges ; un niveau facile attend que le joueur soit plus grand que lui.
 */
function expand(x: Situation): Command | null {
  const { s, b, play, player } = x;
  const next = nextFloor(s, b);
  if (!next || expandBlocker(s, b)) return null;
  if (floorsOwned(s) > 0 && s.employees.length < headcountLimit(s, b) * b.competition.fullTeam) return null;
  const firstBills = next.chargesPerSec * b.revenue.billingCycleSec;
  if (!canAfford(x, next.cash + firstBills) || netCashPerSec(s, b) < next.chargesPerSec) return null;
  return !play.followsPlayer || floorsOwned(player) > floorsOwned(s) ? { kind: 'expand' } : null;
}

/** Dans l'immeuble, installe à chaque étage les aménagements prévus, le long des murs du fond ; et
 *  des serveurs là où travaillent ses Engineers. */
function equip(x: Situation): Command | null {
  const { s, b, play, plan } = x;
  if (floorsOwned(s) === 0) return null;
  const servers = s.amenities.filter((a) => a.type === 'servers').length;
  const wanted: AmenityType[] = servers < Math.floor(staffed(s, 'engineering') * plan.servers) ? ['servers', ...play.amenities] : [...play.amenities];
  for (const type of wanted) {
    const { cost, cashPerSec, size } = b.amenities[type];
    if (!canAfford(x, cost) || !canSustain(x, cashPerSec)) continue;
    const floors = floorsOf(s).filter((floor) => spareCells(x, floor) >= size[0] * size[1] && (type !== 'servers' || needsServer(x, floor)));
    const pos = floors.flatMap((floor) => floorCells(s.office, floor)).find((c) => !amenityBlocker(s, type, c, b));
    if (pos) return { kind: 'buildAmenity', pos, amenity: type };
  }
  return null;
}

/** Cases d'un étage dont les bureaux de tout son effectif n'auront pas besoin. */
function spareCells({ s, b }: Situation, floor: number): number {
  const desks = s.zones.filter((z) => z.pos.floor === floor).length;
  const free = floorCells(s.office, floor).filter((c) => !isOccupied(s, c)).length;
  return free - Math.max(0, b.offices[s.office.level].floors[floor].headcount - desks);
}

const floorsOf = (s: GameState): number[] => Array.from({ length: s.office.floors }, (_, floor) => floor);

/** Vrai si des Engineers de l'étage attendent un serveur, sans compter ceux en cours d'installation. */
function needsServer({ s, b }: Situation, floor: number): boolean {
  const engineers = s.zones.some((z) => z.type === 'engineering' && z.pos.floor === floor);
  const works = s.amenities.some((a) => a.type === 'servers' && a.cells[0].floor === floor && a.buildSecondsRemaining > 0);
  return engineers && !works && serverCoverage(s, floor, b) < 1;
}

/** Crée le prochain pôle, seulement s'il y a de quoi l'occuper ensuite : des gens, ou un recruteur. */
function buildZone(x: Situation): Command | null {
  const { s, b, play } = x;
  if (s.zones.length >= headcountLimit(s, b)) return null;
  const pole = nextPoles(x).find((type) => canSustain(x, runningCost(x, type)));
  const pos = pole && deskSpot(x, pole);
  if (!pole || !pos) return null;
  const vacant = s.zones.filter((z) => z.assignedEmployeeId === null && !z.hiring).length + 1;
  const toRecruit = Math.max(0, vacant - unassignedEmployees(s).length);
  if (toRecruit > recruiters(s, b).length + 1) return null;
  const cost = b.zones[pole].buildCost + toRecruit * b.profiles[play.recruits].cashCost;
  return canAfford(x, cost, pole) ? { kind: 'buildZone', pos, pole } : null;
}

/** Prochains pôles, par ordre d'envie : de quoi lancer le MVP et vendre, les bureaux d'appoint, les
 *  RH et la Finance visés, puis le métier principal. */
function nextPoles({ s, b, play, plan }: Situation): ZoneType[] {
  const count = (type: ZoneType) => s.zones.filter((z) => z.type === type).length;
  const short = (type: ZoneType, perStage: readonly number[]) => count(type) < perStage[Math.min(floorsOwned(s), perStage.length - 1)];
  const wanted: ZoneType[] = [];
  if (count('engineering') === 0) wanted.push('engineering');
  if (count('sales') === 0) wanted.push('sales');
  for (const type of ENGINES) if (short(type, plan[type])) wanted.push(type);
  if (short('hr', play.hr)) wanted.push('hr');
  // Au dernier âge, la bourse demande une équipe Finance.
  const bankers = reached(s, b.victory.ipo.age) ? b.victory.ipo.finance : 0;
  if (short('finance', play.finance) || count('finance') < bankers) wanted.push('finance');
  wanted.push(plan.lead, 'sales');
  return wanted.filter((type) => reached(s, b.zones[type].age));
}

/** Où créer un pôle : au premier étage qui a de la place, à côté des collègues, loin des murs du
 *  fond où vont les aménagements. */
function deskSpot({ s, b }: Situation, type: ZoneType): GridPos | null {
  const { floors } = b.offices[s.office.level];
  const floor = floorsOf(s).find((f) => s.zones.filter((z) => z.pos.floor === f).length < floors[f].headcount);
  if (floor === undefined) return null;
  const colleagues = s.zones.filter((z) => z.type === type && z.pos.floor === floor);
  const neighbours = (c: GridPos) => colleagues.filter((z) => Math.abs(z.pos.row - c.row) + Math.abs(z.pos.col - c.col) === 1).length;
  const free = floorCells(s.office, floor).reverse().filter((c) => !isOccupied(s, c));
  return free.reduce<GridPos | null>((best, c) => (best && neighbours(best) >= neighbours(c) ? best : c), null);
}
