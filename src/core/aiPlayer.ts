import type { Balance } from '../config/balance';
import { applyCommand, type Command } from './commands';
import type { GameState } from './gamestate';
import { population, unassignedEmployees, zoneAt } from './selectors';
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
  const cmd = launchProduct(s, b) ?? staffZone(s, b) ?? relocate(s, b) ?? buildZone(s, b);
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
  if (population(s) >= s.office.populationCap || !canAfford(s, b.profiles.manager.cashCost, b)) return null;
  return { kind: 'recruit', profile: 'manager', zoneId: zone.id };
}

/** Déménage une fois le garage plein et occupé, quand les clients commencent à payer. */
function relocate(s: GameState, b: Balance): Command | null {
  const full = population(s) >= s.office.populationCap;
  const ready = s.office.level === 'garage' && s.flags.mvpLaunched && full;
  return ready && canAfford(s, b.offices.relocateCost, b) ? { kind: 'relocate' } : null;
}

/** Construit la prochaine zone, seulement s'il y a de quoi l'occuper ensuite. */
function buildZone(s: GameState, b: Balance): Command | null {
  if (s.zones.length >= s.office.populationCap) return null;
  const pos = nextEmptyCell(s);
  if (!pos) return null;
  const zoneType = nextZoneType(s, b);
  const vacant = s.zones.filter((z) => z.assignedEmployeeId === null).length + 1;
  const toRecruit = Math.max(0, vacant - unassignedEmployees(s).length);
  const cost = b.zones[zoneType].buildCost + toRecruit * b.profiles.manager.cashCost;
  return canAfford(s, cost, b) ? { kind: 'buildZone', pos, zoneType } : null;
}

/** Engineering d'abord (TECH du MVP), un Sales, le reste de l'Engineering, puis des Sales. */
function nextZoneType(s: GameState, b: Balance): ZoneType {
  const count = (type: ZoneType) => s.zones.filter((z) => z.type === type).length;
  const engineering = count('engineering');
  if (engineering === 0) return 'engineering';
  if (count('sales') === 0) return 'sales';
  return engineering < b.competition.ai.engineeringZones ? 'engineering' : 'sales';
}

function nextEmptyCell(s: GameState): GridPos | null {
  for (let row = 0; row < s.office.rows; row++) {
    for (let col = 0; col < s.office.cols; col++) {
      if (!zoneAt(s, { row, col })) return { row, col };
    }
  }
  return null;
}
