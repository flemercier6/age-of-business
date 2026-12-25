import type { Balance, RivalLevel } from '../config/balance';
import { canPress, chooseAttack, playbook, rivalDecide } from './aiPlayer';
import { applyCommand } from './commands';
import { createInitialState, type GameState } from './gamestate';
import { applyIncident, INCIDENTS } from './incident';
import { handOver } from './rivalry';
import { floorsOwned } from './selectors';
import { tick } from './simulation';
import { ENGINES, type Engine, type IncidentType } from './types';
import { monopolyNeeds, stepBid, stepListing, type VictoryType } from './victory';
import { needBlocker } from './needs';

/**
 * Une partie : deux entreprises face à face, jusqu'à ce que l'une gagne (voir victory.ts).
 * Données pures, donc sérialisables : c'est aussi ce qu'on enregistre pour la reprendre.
 */
export type Side = 'player' | 'rival';

export interface Race {
  level: RivalLevel;
  /** Façon de grandir du concurrent, tirée au hasard. */
  rivalPlan: Engine;
  player: GameState;
  rival: GameState;
  /** Temps écoulé depuis la dernière action du concurrent (secondes). */
  rivalTimerSec: number;
  /** Prochain imprévu. Il est annoncé quand `inSec` passe sous `noticeSec`. */
  incident: { type: IncidentType; inSec: number };
  /** Dernier imprévu tombé et son ampleur chez le joueur, pour que l'écran le raconte. */
  lastIncident: { type: IncidentType; impact: number; atSec: number } | null;
  /** Temps avant que le concurrent prépare son prochain coup bas (secondes). */
  nextAttackSec: number;
  /** Qui tient le monopole, et depuis combien de temps (secondes). */
  monopoly: { side: Side; heldSec: number } | null;
  winner: Side | null;
  victory: VictoryType | null;
}

export function createRace(level: RivalLevel, b: Balance): Race {
  return {
    level,
    rivalPlan: ENGINES[Math.floor(Math.random() * ENGINES.length)],
    player: createInitialState(b),
    rival: createInitialState(b),
    rivalTimerSec: 0,
    incident: { type: drawIncident(null), inSec: b.incidents.firstSec },
    lastIncident: null,
    nextAttackSec: drawDelay(playbook(level, b).attackEverySec),
    monopoly: null,
    winner: null,
    victory: null,
  };
}

/** Avance la partie d'un pas de dt secondes, sauf si elle est en pause ou finie. */
export function stepRace(race: Race, dt: number, b: Balance): void {
  const { player, rival, incident } = race;
  if (race.winner || player.paused) return;
  tick(player, dt, b);
  tick(rival, dt, b);

  race.rivalTimerSec += dt;
  const decisionSec = playbook(race.level, b).decisionIntervalSec;
  if (race.rivalTimerSec >= decisionSec) {
    race.rivalTimerSec -= decisionSec;
    rivalDecide(rival, player, race.level, race.rivalPlan, b);
  }

  stepRivalry(race, dt, b);

  incident.inSec -= dt;
  if (incident.inSec <= 0) {
    const impact = applyIncident(player, incident.type, b);
    applyIncident(rival, incident.type, b);
    race.lastIncident = { type: incident.type, impact, atSec: player.elapsedSec };
    race.incident = { type: drawIncident(incident.type), inSec: drawDelay(b.incidents.everySec) };
  }

  stepVictories(race, dt, b);
}

/** Fait avancer les quatre victoires. À égalité, celle du joueur est examinée d'abord. */
function stepVictories(race: Race, dt: number, b: Balance): void {
  const win = (winner: Side, victory: VictoryType): void => {
    if (!race.winner) Object.assign(race, { winner, victory });
  };
  if (race.player.gameOver) win('rival', 'bankruptcy');
  if (race.rival.gameOver) win('player', 'bankruptcy');

  const sides = [['player', race.player, race.rival], ['rival', race.rival, race.player]] as const;
  const leader = sides.find(([, s, foe]) => !needBlocker(monopolyNeeds(s, foe, b)))?.[0];
  if (!leader) race.monopoly = null;
  else {
    // Passer sous la barre, même un instant, remet le compteur à zéro.
    if (race.monopoly?.side !== leader) race.monopoly = { side: leader, heldSec: 0 };
    race.monopoly.heldSec += dt;
    if (race.monopoly.heldSec >= b.victory.monopoly.holdSec) win(leader, 'monopoly');
  }

  for (const [side, s, foe] of sides) {
    if (stepListing(s, dt, b)) win(side, 'ipo');
    if (stepBid(s, foe, dt, b)) win(side, 'buyout');
  }
}

/**
 * Coups bas du concurrent contre le joueur, sans prévenir. Il ignore un joueur encore au
 * garage, et ne frappe jamais pendant l'annonce d'un imprévu.
 */
function stepRivalry(race: Race, dt: number, b: Balance): void {
  const { player, rival } = race;
  handOver(player.divertedClients.splice(0), rival);
  handOver(rival.divertedClients.splice(0), player);

  if (floorsOwned(player) === 0) return;
  // Entrer en bourse ou lancer un rachat fait de vous une cible.
  const eager = player.listing || player.bid || canPress(rival, race.level, b);
  race.nextAttackSec -= dt * (eager ? b.competition.eagerness : 1);
  if (race.nextAttackSec > 0 || race.incident.inSec <= b.incidents.noticeSec) return;
  const type = chooseAttack(rival, player, race.level, b);
  if (!type) return;
  applyCommand(rival, { kind: 'attack', type }, b, player);
  race.nextAttackSec = drawDelay(playbook(race.level, b).attackEverySec);
}

/** Durée au hasard dans un intervalle (secondes). */
function drawDelay([min, max]: readonly [number, number]): number {
  return min + Math.random() * (max - min);
}

/** Tire un imprévu au hasard, jamais le même deux fois de suite. */
function drawIncident(previous: IncidentType | null): IncidentType {
  const pool = INCIDENTS.filter((type) => type !== previous);
  return pool[Math.floor(Math.random() * pool.length)];
}
