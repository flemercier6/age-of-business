import type { Balance } from '../config/balance';
import { applyCommand, type Command } from './commands';
import type { GameState } from './gamestate';
import { poleCells } from './office';
import { averageMood, population, teamBuildingCost, unassignedEmployees, zoneAt } from './selectors';
import type { GridPos, ZoneType } from './types';

/**
 * Prend des décisions autonomes pour l'adversaire IA, une action à la fois.
 * Appelée à intervalle régulier dans la boucle de jeu. Passe par applyCommand()
 * comme le joueur, sur l'état exclusif de l'IA.
 *
 * L'IA ne peut pas faire faillite :
 * - chaque achat laisse au moins `cashReserve` en caisse ;
 * - elle n'ouvre pas de Marketing, seule dépense continue du jeu : sans lui, la
 *   caisse ne descend jamais sous la réserve. C'est aussi un avantage laissé au
 *   joueur, qui peut accélérer ses Sales avec la BRAND.
 */
export function aiDecide(s: GameState, b: Balance): void {
  if (s.gameOver) return;
  const cmd = launchProduct(s, b) ?? staffZone(s, b) ?? cheerTeam(s, b) ?? relocate(s, b) ?? buildZone(s, b);
  if (cmd) applyCommand(s, cmd, b);
}

/** Vrai si l'achat laisse la réserve intacte. */
function canAfford(s: GameState, cost: number, b: Balance): boolean {
  return s.resources.cash - cost >= b.competition.ai.cashReserve;
}

/** MVP SaaS dès que possible (30 TECH), puis chaque amélioration (TECH seule). */
function launchProduct(s: GameState, b: Balance): Command | null {
  const { mvpSaaS, upgrades } = b.product;
  if (!s.flags.mvpLaunched) {
    const ready = s.resources.tech >= mvpSaaS.techCost && canAfford(s, mvpSaaS.cashCost, b);
    return ready ? { kind: 'launchMvp', mvpType: 'saas' } : null;
  }
  const next = upgrades[s.flags.mvpUpgradeLevel];
  return next && s.resources.tech >= next.techCost ? { kind: 'upgradeMvp' } : null;
}

/** Occupe la première zone prête : un employé libre, sinon un manager recruté. */
function staffZone(s: GameState, b: Balance): Command | null {
  const zone = s.zones.find((z) => z.buildSecondsRemaining === 0 && z.assignedEmployeeId === null);
  if (!zone) return null;
  const [free] = unassignedEmployees(s);
  if (free) return { kind: 'assign', employeeId: free.id, pos: zone.pos };
  // Pas de stagiaire : il bloquerait une place à demi-rendement jusqu'à la fin.
  if (population(s) >= s.office.space || !canAfford(s, b.profiles.manager.cashCost, b)) return null;
  return { kind: 'recruit', profile: 'manager', zoneId: zone.id };
}

/** Team building quand le moral baisse : moins cher que de remplacer les départs. */
function cheerTeam(s: GameState, b: Balance): Command | null {
  const morale = averageMood(s, b);
  const low = morale !== null && morale < b.competition.ai.teamBuildingBelow;
  return low && canAfford(s, teamBuildingCost(s, b), b) ? { kind: 'teamBuilding' } : null;
}

/** Déménage une fois le garage plein et occupé, quand les clients commencent à payer. */
function relocate(s: GameState, b: Balance): Command | null {
  const staffed = s.zones.every((z) => z.assignedEmployeeId !== null);
  const full = staffed && !nextCell(s, b);
  const ready = s.office.level === 'garage' && s.flags.mvpLaunched && full;
  return ready && canAfford(s, b.offices.relocateCost, b) ? { kind: 'relocate' } : null;
}

/** Construit le prochain poste, seulement s'il y a de quoi l'occuper ensuite. */
function buildZone(s: GameState, b: Balance): Command | null {
  const next = nextCell(s, b);
  if (!next) return null;
  const vacant = s.zones.filter((z) => z.assignedEmployeeId === null).length + 1;
  const toRecruit = Math.max(0, vacant - unassignedEmployees(s).length);
  const cost = b.zones[next.type].buildCost + toRecruit * b.profiles.manager.cashCost;
  return canAfford(s, cost, b) ? { kind: 'buildZone', pos: next.pos } : null;
}

/** Engineering d'abord (TECH du MVP), un Sales, le reste de l'Engineering, puis des Sales. */
function nextCell(s: GameState, b: Balance): { type: ZoneType; pos: GridPos } | null {
  const count = (type: ZoneType) => s.zones.filter((z) => z.type === type).length;
  const wantsEngineering =
    count('engineering') === 0 || (count('sales') > 0 && count('engineering') < b.competition.ai.engineeringZones);
  for (const type of wantsEngineering ? (['engineering', 'sales'] as const) : (['sales'] as const)) {
    const pos = poleCells(s.office, type).find((p) => !zoneAt(s, p));
    if (pos) return { type, pos };
  }
  return null;
}
