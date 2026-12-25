import type { Balance } from '../config/balance';
import { ageBlocker, advanceBlocker, nextAge } from './ages';
import { createAmenity } from './amenity';
import type { Employee } from './employee';
import type { GameState } from './gamestate';
import { addFloor, areaCells, createOffice, poleAt } from './office';
import {
  amenityBlocker,
  amenityPole,
  expandBlocker,
  findSpot,
  fireBlocker,
  fundingBlocker,
  fundingOffer,
  isOccupied,
  measureBlocker,
  moodLevel,
  moodOf,
  nextFloor,
  promotion,
  promotionBlocker,
  raiseBlocker,
  raiseCost,
  recruitBlocker,
  recruits,
  severance,
  suits,
  teamBuildingCost,
  versionCost,
  zoneAt,
} from './selectors';
import { closeDesk, dismiss, recruitAt, sit } from './simulation';
import type { AmenityType, AttackType, EmployeeProfile, Engine, GridPos, Rotation } from './types';
import { createZone } from './zone';

/**
 * Intentions du joueur (pattern Command). Tous les ordres passent par
 * applyCommand() : un SEUL point d'entrée qui valide et applique. C'est aussi
 * là qu'est centralisée la règle "aucun ordre pendant la pause".
 */
export type Command =
  | { kind: 'buildZone'; pos: GridPos }
  | { kind: 'assign'; employeeId: number; pos: GridPos }
  | { kind: 'unassign'; employeeId: number }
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
  | { kind: 'expand'; plan: Engine }
  | { kind: 'advanceAge' }
  | { kind: 'raiseFunds' }
  | { kind: 'protect'; against: AttackType };

export interface CommandResult {
  ok: boolean;
  reason?: string;
}

const fail = (reason: string): CommandResult => ({ ok: false, reason });
const ok = (): CommandResult => ({ ok: true });

export function applyCommand(s: GameState, cmd: Command, b: Balance): CommandResult {
  if (s.gameOver) return fail('Partie terminée');
  if (s.paused) return fail('En pause — aucun ordre possible');

  switch (cmd.kind) {
    case 'buildZone':
      return buildZone(s, cmd.pos, b);
    case 'assign':
      return assign(s, cmd.employeeId, cmd.pos);
    case 'unassign':
      return unassign(s, cmd.employeeId);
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
      return expand(s, cmd.plan, b);
    case 'advanceAge':
      return advanceAge(s, b);
    case 'raiseFunds':
      return raiseFunds(s, b);
    case 'protect':
      return protect(s, cmd.against, b);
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

/** Installe un poste. Son département est celui du pôle auquel appartient la case. */
function buildZone(s: GameState, pos: GridPos, b: Balance): CommandResult {
  const type = poleAt(s.office, pos);
  if (!type) return fail('Aucun pôle ici');
  if (isOccupied(s, pos)) return fail('Case déjà occupée');
  const cost = b.zones[type].buildCost;
  if (s.resources.cash < cost) return fail('CASH insuffisant');
  s.resources.cash -= cost;
  s.zones.push(createZone(s.nextZoneId++, { ...pos }, type, b.zones[type].buildTimeSec));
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

function assign(s: GameState, employeeId: number, pos: GridPos): CommandResult {
  const emp = s.employees.find((e) => e.id === employeeId);
  if (!emp) return fail('Employé introuvable');
  const zone = zoneAt(s, pos);
  if (!zone) return fail('Aucune zone ici');
  if (zone.buildSecondsRemaining > 0) return fail('Zone en construction');
  if (zone.assignedEmployeeId !== null && zone.assignedEmployeeId !== emp.id) {
    return fail('Zone déjà occupée');
  }
  // Libère l'ancienne zone de l'employé (réaffectation).
  if (emp.assignedZoneId !== null) {
    const old = s.zones.find((z) => z.id === emp.assignedZoneId);
    if (old) old.assignedEmployeeId = null;
  }
  sit(emp, zone);
  return ok();
}

function unassign(s: GameState, employeeId: number): CommandResult {
  const emp = s.employees.find((e) => e.id === employeeId);
  if (!emp) return fail('Employé introuvable');
  if (emp.assignedZoneId === null) return fail('Employé déjà libre');
  const zone = s.zones.find((z) => z.id === emp.assignedZoneId);
  if (zone) zone.assignedEmployeeId = null;
  emp.assignedZoneId = null;
  return ok();
}

function recruit(s: GameState, profile: EmployeeProfile, zoneId: number, b: Balance): CommandResult {
  const zone = s.zones.find((z) => z.id === zoneId);
  if (!zone) return fail('Zone introuvable');
  if (zone.buildSecondsRemaining > 0) return fail('Zone en construction');
  if (zone.assignedEmployeeId !== null) return fail('Zone déjà occupée');

  const blocker = recruitBlocker(s, profile, b);
  if (blocker) return fail(blocker);
  recruitAt(s, zone, profile, b);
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
 *  `plan` : le pôle qui y aura la grande salle. */
function expand(s: GameState, plan: Engine, b: Balance): CommandResult {
  const next = nextFloor(s, b);
  const blocker = expandBlocker(s, b);
  if (blocker || !next) return fail(blocker ?? 'Tous les étages sont à vous');
  s.resources.cash -= next.cash;
  if (s.office.level === 'garage') moveIn(s, plan, b);
  else addFloor(s.office, plan, b);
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
  const blocker = fundingBlocker(s, b);
  const offer = fundingOffer(s, b);
  if (blocker || !offer) return fail(blocker ?? '');
  s.resources.cash += offer.cash;
  s.rounds.push({ age: s.age, ...offer });
  return ok();
}

/** Achète la mesure prévue contre un coup bas, une fois pour toutes. */
function protect(s: GameState, against: AttackType, b: Balance): CommandResult {
  const blocker = measureBlocker(s, against, b);
  if (blocker) return fail(blocker);
  const { cash, tech } = b.rivalry.measures[against];
  s.resources.cash -= cash;
  s.resources.tech -= tech;
  s.measures.push(against);
  return ok();
}

/** Tout le monde emménage dans l'immeuble. Les aménagements d'abord, du plus grand au plus petit,
 *  dans leur pôle ou dans l'espace commun ; puis chaque poste dans son pôle. */
function moveIn(s: GameState, plan: Engine, b: Balance): void {
  const { zones } = s;
  const amenities = s.amenities.map((a) => ({ a, pole: amenityPole(s, a) }));
  amenities.sort((x, y) => y.a.cells.length - x.a.cells.length);
  s.office = createOffice(plan, b);
  s.zones = [];
  s.amenities = [];
  for (const { a, pole } of amenities) {
    const cells = areaCells(s.office, suits(a.type, 'common', b) ? 'common' : pole!);
    s.amenities.push(Object.assign(a, cells.map((c) => findSpot(s, a.type, c, b)).find((x) => x !== null)));
  }
  for (const zone of zones) {
    zone.pos = areaCells(s.office, zone.type).find((c) => !isOccupied(s, c)) ?? zone.pos;
    s.zones.push(zone);
  }
}
