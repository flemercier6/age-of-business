import type { Balance } from '../config/balance';
import { ageBlocker, advanceBlocker, nextAge } from './ages';
import { createAmenity } from './amenity';
import type { Employee } from './employee';
import { attack, attackBlocker } from './rivalry';
import { buyoutBlocker, buyoutPrice, ipoBlocker, openListing } from './victory';
import { loanBlocker, loanTerms, roundBlocker, roundOffer } from './funding';
import type { GameState } from './gamestate';
import { createOffice, usable } from './office';
import {
  amenityBlocker,
  expandBlocker,
  findSpot,
  fireBlocker,
  isOccupied,
  measureBlocker,
  moodLevel,
  moodOf,
  nextFloor,
  poleBlocker,
  promotion,
  promotionBlocker,
  raiseBlocker,
  raiseCost,
  recruitBlocker,
  recruits,
  roleBlocker,
  severance,
  teamBuildingCost,
  versionCost,
  zoneAt,
} from './selectors';
import { closeDesk, dismiss, learn, sit, startHiring, vacate } from './simulation';
import type { AmenityType, AttackType, EmployeeProfile, GridPos, Rotation, ZoneType } from './types';
import { createZone } from './zone';

/**
 * Intentions du joueur (pattern Command). Tous les ordres passent par
 * applyCommand() : un SEUL point d'entrée qui valide et applique. C'est aussi
 * là qu'est centralisée la règle "aucun ordre pendant la pause".
 */
export type Command =
  | { kind: 'buildZone'; pos: GridPos; pole: ZoneType }
  | { kind: 'assign'; employeeId: number; pos: GridPos }
  | { kind: 'unassign'; employeeId: number }
  | { kind: 'changeRole'; employeeId: number; role: ZoneType }
  | { kind: 'recruit'; profile: EmployeeProfile; zoneId: number }
  | { kind: 'teamBuilding' }
  | { kind: 'raise'; employeeId: number }
  | { kind: 'promote'; employeeId: number }
  | { kind: 'fire'; employeeId: number }
  | { kind: 'removeDesk'; zoneId: number }
  | { kind: 'rotate'; id: number }
  | { kind: 'buildAmenity'; pos: GridPos; amenity: AmenityType }
  | { kind: 'removeAmenity'; id: number }
  | { kind: 'launchMvp'; mvpType: 'saas' | 'ai' }
  | { kind: 'upgradeMvp' }
  | { kind: 'releaseVersion' }
  | { kind: 'expand' }
  | { kind: 'advanceAge' }
  | { kind: 'raiseFunds' }
  | { kind: 'borrow'; cash: number }
  | { kind: 'protect'; against: AttackType }
  | { kind: 'attack'; type: AttackType }
  | { kind: 'goPublic' }
  | { kind: 'bid' };

export interface CommandResult {
  ok: boolean;
  reason?: string;
}

const fail = (reason: string): CommandResult => ({ ok: false, reason });
const ok = (): CommandResult => ({ ok: true });

/** `foe` : l'autre entreprise, visée par les coups bas et les offres de rachat. */
export function applyCommand(s: GameState, cmd: Command, b: Balance, foe: GameState): CommandResult {
  if (s.gameOver) return fail('Partie terminée');
  if (s.paused) return fail('En pause — aucun ordre possible');

  switch (cmd.kind) {
    case 'buildZone':
      return buildZone(s, cmd.pos, cmd.pole, b);
    case 'assign':
      return assign(s, cmd.employeeId, cmd.pos, b);
    case 'unassign':
      return unassign(s, cmd.employeeId);
    case 'changeRole':
      return changeRole(s, cmd.employeeId, cmd.role, b);
    case 'recruit':
      return recruit(s, cmd.profile, cmd.zoneId, b);
    case 'teamBuilding':
      return teamBuilding(s, b);
    case 'raise':
      return raise(s, cmd.employeeId, b);
    case 'promote':
      return promote(s, cmd.employeeId, b);
    case 'fire':
      return fire(s, cmd.employeeId, b);
    case 'removeDesk':
      return removeDesk(s, cmd.zoneId);
    case 'rotate':
      return rotate(s, cmd.id, b);
    case 'buildAmenity':
      return buildAmenity(s, cmd.pos, cmd.amenity, b);
    case 'removeAmenity':
      return removeAmenity(s, cmd.id);
    case 'launchMvp':
      return launchMvp(s, cmd.mvpType, b);
    case 'upgradeMvp':
      return upgradeMvp(s, b);
    case 'releaseVersion':
      return releaseVersion(s, b);
    case 'expand':
      return expand(s, b);
    case 'advanceAge':
      return advanceAge(s, b);
    case 'raiseFunds':
      return raiseFunds(s, b);
    case 'borrow':
      return borrow(s, cmd.cash, b);
    case 'protect':
      return protect(s, cmd.against, b);
    case 'attack':
      return strikeAt(s, foe, cmd.type, b);
    case 'goPublic':
      return goPublic(s, b);
    case 'bid':
      return bidFor(s, foe, b);
  }
}

function upgradeMvp(s: GameState, b: Balance): CommandResult {
  if (!s.flags.mvpLaunched) return fail('Lancez d’abord le MVP');
  const upgrades = b.product.upgrades;
  if (s.flags.mvpUpgradeLevel >= upgrades.length) return fail('Toutes les améliorations sont acquises');
  const next = upgrades[s.flags.mvpUpgradeLevel];
  const locked = ageBlocker(s, next.age);
  if (locked) return fail(locked);
  if (s.resources.tech < next.techCost) return fail('TECH insuffisante');
  s.resources.tech -= next.techCost;
  s.flags.mvpUpgradeLevel += 1;
  return ok();
}

/** Sort une nouvelle version du produit : elle attire des clients toute seule, pour toujours. */
function releaseVersion(s: GameState, b: Balance): CommandResult {
  if (!s.flags.mvpLaunched) return fail('Lancez d’abord le MVP');
  const locked = ageBlocker(s, b.product.versions.age);
  if (locked) return fail(locked);
  const cost = versionCost(s, b);
  if (s.resources.tech < cost) return fail('TECH insuffisante');
  s.resources.tech -= cost;
  s.flags.versions += 1;
  return ok();
}

/** Crée un pôle sur une case libre : un bureau, à occuper ensuite. */
function buildZone(s: GameState, pos: GridPos, type: ZoneType, b: Balance): CommandResult {
  if (!usable(s.office, pos)) return fail('On n’y pose rien');
  if (isOccupied(s, pos)) return fail('Case déjà occupée');
  const blocker = poleBlocker(s, type, b);
  if (blocker) return fail(blocker);
  const { buildCost, buildTimeSec } = b.zones[type];
  s.resources.cash -= buildCost;
  s.zones.push(createZone(s.nextZoneId++, { ...pos }, type, buildTimeSec));
  return ok();
}

/** Installe un aménagement qui passe par la case `pos`. */
function buildAmenity(s: GameState, pos: GridPos, type: AmenityType, b: Balance): CommandResult {
  const blocker = amenityBlocker(s, type, pos, b);
  const spot = findSpot(s, type, pos, b);
  if (blocker || !spot) return fail(blocker ?? 'Pas ici');
  s.resources.cash -= b.amenities[type].cost;
  s.amenities.push(createAmenity(s.nextZoneId++, type, spot, b.amenityBuildTimeSec));
  return ok();
}

/** Libère la place occupée par un aménagement, sans remboursement. */
function removeAmenity(s: GameState, id: number): CommandResult {
  const index = s.amenities.findIndex((a) => a.id === id);
  if (index < 0) return fail('Aménagement introuvable');
  s.amenities.splice(index, 1);
  return ok();
}

/**
 * Pivote un poste d'un quart de tour, ou change l'orientation d'un aménagement
 * s'il a la place de tourner. Gratuit, y compris pendant les travaux.
 */
function rotate(s: GameState, id: number, b: Balance): CommandResult {
  const zone = s.zones.find((z) => z.id === id);
  if (zone) {
    zone.rotation = ((zone.rotation + 1) % 4) as Rotation;
    return ok();
  }
  const amenity = s.amenities.find((a) => a.id === id);
  if (!amenity) return fail('Rien à pivoter ici');
  const turned = amenity.rotation === 0 ? 1 : 0;
  const spot = amenity.cells.map((c) => findSpot(s, amenity.type, c, b, [turned], amenity)).find((x) => x !== null);
  if (!spot) return fail('Pas la place de pivoter');
  Object.assign(amenity, spot);
  return ok();
}

/** Installe quelqu'un à un bureau libre : il en prend le métier, quitte à se former. */
function assign(s: GameState, employeeId: number, pos: GridPos, b: Balance): CommandResult {
  const emp = s.employees.find((e) => e.id === employeeId);
  if (!emp) return fail('Employé introuvable');
  const zone = zoneAt(s, pos);
  if (!zone) return fail('Aucun bureau ici');
  if (zone.assignedEmployeeId === emp.id) return ok();
  if (zone.buildSecondsRemaining > 0) return fail('Bureau en construction');
  if (zone.hiring) return fail('Recrutement en cours');
  if (zone.assignedEmployeeId !== null) return fail('Bureau déjà occupé');
  const old = s.zones.find((z) => z.id === emp.assignedZoneId);
  if (old) vacate(old);
  sit(emp, zone, b);
  return ok();
}

function unassign(s: GameState, employeeId: number): CommandResult {
  const emp = s.employees.find((e) => e.id === employeeId);
  if (!emp) return fail('Employé introuvable');
  if (emp.assignedZoneId === null) return fail('Employé déjà libre');
  const zone = s.zones.find((z) => z.id === emp.assignedZoneId);
  if (zone) vacate(zone);
  emp.assignedZoneId = null;
  return ok();
}

/** Change le métier d'un employé sans qu'il bouge : son bureau change de pôle avec lui. */
function changeRole(s: GameState, employeeId: number, role: ZoneType, b: Balance): CommandResult {
  const emp = s.employees.find((e) => e.id === employeeId);
  const zone = s.zones.find((z) => z.assignedEmployeeId === employeeId);
  const blocker = emp ? roleBlocker(s, emp, role, b) : 'Employé introuvable';
  if (!emp || !zone || blocker) return fail(blocker ?? '');
  s.resources.cash -= b.roleChange.cost;
  zone.type = role;
  learn(emp, zone, b);
  return ok();
}

/** Lance un recrutement pour un bureau vide. Il est payé d'avance ; la recrue arrive à la fin. */
function recruit(s: GameState, profile: EmployeeProfile, zoneId: number, b: Balance): CommandResult {
  const zone = s.zones.find((z) => z.id === zoneId);
  if (!zone) return fail('Bureau introuvable');
  if (zone.buildSecondsRemaining > 0) return fail('Bureau en construction');
  if (zone.assignedEmployeeId !== null) return fail('Bureau déjà occupé');
  if (zone.hiring) return fail('Recrutement en cours');

  const blocker = recruitBlocker(s, profile, b);
  if (blocker) return fail(blocker);
  startHiring(s, zone, profile, b);
  return ok();
}

/** Une prime pour une seule recrue, négociée par les RH : elle retrouve tout son enthousiasme. */
function raise(s: GameState, employeeId: number, b: Balance): CommandResult {
  return manage(s, employeeId, (e) => raiseBlocker(s, e, b), (e) => {
    s.resources.cash -= raiseCost(e, b);
    e.happiness = b.happiness.max;
  });
}

/** Les RH font monter une recrue expérimentée au niveau suivant, sans qu'elle change de poste. */
function promote(s: GameState, employeeId: number, b: Balance): CommandResult {
  return manage(s, employeeId, (e) => promotionBlocker(s, e, b), (e) => {
    const { to, cash, brand } = promotion(e, b)!;
    const { salaryPerSec, productionMultiplier } = b.profiles[to];
    s.resources.cash -= cash;
    s.resources.brand -= brand;
    s.promotionSec = b.zones.hr.promotionEverySec;
    Object.assign(e, { profile: to, salaryPerSec, productionMultiplier, happiness: b.happiness.max, experienceSec: 0 });
  });
}

/** Les RH licencient une recrue contre une indemnité : elle part, et sa case se libère. */
function fire(s: GameState, employeeId: number, b: Balance): CommandResult {
  return manage(s, employeeId, (e) => fireBlocker(s, e, b), (e) => {
    s.resources.cash -= severance(e, b);
    dismiss(s, e);
  });
}

/** Décision des RH sur une personne, si rien ne l'empêche. */
function manage(s: GameState, id: number, blockerOf: (e: Employee) => string | null, act: (e: Employee) => void): CommandResult {
  const emp = s.employees.find((e) => e.id === id);
  const blocker = emp ? blockerOf(emp) : 'Employé introuvable';
  if (!emp || blocker) return fail(blocker ?? '');
  act(emp);
  return ok();
}

/** Retire un poste vide, sans remboursement : la case se libère. */
function removeDesk(s: GameState, zoneId: number): CommandResult {
  const zone = s.zones.find((z) => z.id === zoneId);
  if (!zone) return fail('Poste introuvable');
  if (zone.assignedEmployeeId !== null) return fail('Poste occupé');
  if (zone.hiring) return fail('Recrutement en cours');
  closeDesk(s, zone);
  return ok();
}

/** Remonte l'humeur de toutes les recrues, au poste comme sur le banc. */
function teamBuilding(s: GameState, b: Balance): CommandResult {
  const { max, teamBuilding: cfg } = b.happiness;
  const team = recruits(s);
  if (team.length === 0) return fail('Aucune recrue à motiver');
  if (team.every((e) => moodLevel(moodOf(e, s, b)) >= max)) return fail('L’équipe est déjà ravie');
  const cost = teamBuildingCost(s, b);
  if (s.resources.cash < cost) return fail('CASH insuffisant');
  s.resources.cash -= cost;
  for (const e of team) e.happiness = Math.min(max, e.happiness + cfg.gain);
  return ok();
}

function launchMvp(s: GameState, mvpType: 'saas' | 'ai', b: Balance): CommandResult {
  if (s.flags.mvpLaunched) return fail('MVP déjà lancé');
  const cfg = mvpType === 'saas' ? b.product.mvpSaaS : b.product.mvpAI;
  if (s.resources.tech < cfg.techCost) return fail('TECH insuffisante');
  if (s.resources.cash < cfg.cashCost) return fail('CASH insuffisant');
  s.resources.tech -= cfg.techCost;
  s.resources.cash -= cfg.cashCost;
  s.flags.mvpLaunched = true;
  s.mvpRevenuePerPayment = cfg.revenuePerPayment;
  return ok();
}

/** Quitte le garage pour le premier étage de l'immeuble, puis en achète un de plus à chaque fois.
 *  Au déménagement, chacun garde sa case : le garage tient dans un coin de l'étage. */
function expand(s: GameState, b: Balance): CommandResult {
  const next = nextFloor(s, b);
  const blocker = expandBlocker(s, b);
  if (blocker || !next) return fail(blocker ?? 'Tous les étages sont à vous');
  s.resources.cash -= next.cash;
  if (s.office.level === 'garage') s.office = createOffice('office', b);
  else s.office.floors += 1;
  return ok();
}

/** Passe à l'âge suivant : il ouvre de nouveaux achats (voir balance.ts). */
function advanceAge(s: GameState, b: Balance): CommandResult {
  const next = nextAge(s);
  const blocker = advanceBlocker(s, b);
  if (blocker || !next) return fail(blocker ?? '');
  const { cash, tech, brand } = b.ages[next];
  s.resources.cash -= cash;
  s.resources.tech -= tech;
  s.resources.brand -= brand;
  s.age = next;
  return ok();
}

/** Lève les fonds de cet âge : du CASH tout de suite, contre une part de ce que paie chaque client. */
function raiseFunds(s: GameState, b: Balance): CommandResult {
  const blocker = roundBlocker(s, b);
  const offer = roundOffer(s, b);
  if (blocker || !offer) return fail(blocker ?? '');
  s.resources.cash += offer.cash;
  s.rounds.push({ age: s.age, ...offer });
  return ok();
}

/** Emprunte à la banque : du CASH tout de suite, remboursé avec intérêt sur ce que paient les clients. */
function borrow(s: GameState, cash: number, b: Balance): CommandResult {
  const blocker = loanBlocker(s, cash, b);
  if (blocker) return fail(blocker);
  s.loan = loanTerms(s, cash, b);
  s.resources.cash += cash;
  return ok();
}

/** Achète la mesure prévue contre un coup bas, une fois pour toutes. */
function protect(s: GameState, against: AttackType, b: Balance): CommandResult {
  const blocker = measureBlocker(s, against, b);
  if (blocker) return fail(blocker);
  s.resources.cash -= b.rivalry.measures[against].cash;
  s.measures.push(against);
  return ok();
}

/** Porte un coup bas à l'autre entreprise. */
function strikeAt(s: GameState, foe: GameState, type: AttackType, b: Balance): CommandResult {
  const blocker = attackBlocker(s, foe, type, b);
  if (blocker) return fail(blocker);
  attack(s, foe, type, b);
  return ok();
}

/** Entre en bourse : il faudra tenir le cours jusqu'au bout. */
function goPublic(s: GameState, b: Balance): CommandResult {
  const blocker = ipoBlocker(s, b);
  if (blocker) return fail(blocker);
  s.resources.cash -= b.victory.ipo.cash;
  s.listing = openListing(s, b);
  return ok();
}

/** Lance une offre de rachat sur l'autre entreprise. Le prix est payé tout de suite. */
function bidFor(s: GameState, foe: GameState, b: Balance): CommandResult {
  const blocker = buyoutBlocker(s, foe, b);
  if (blocker) return fail(blocker);
  const cash = buyoutPrice(foe, b);
  s.resources.cash -= cash;
  s.bid = { cash, leftSec: b.victory.buyout.closingSec };
  return ok();
}
