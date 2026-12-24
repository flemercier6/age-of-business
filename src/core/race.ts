import type { Balance, RivalLevel } from '../config/balance';
import { chooseAttack, playbook, rivalDecide } from './aiPlayer';
import { createInitialState, type GameState } from './gamestate';
import { applyIncident, INCIDENTS } from './incident';
import { handOver, launchAttack, resolveAttack } from './rivalry';
import { floorsOwned } from './selectors';
import { tick } from './simulation';
import type { AttackType, IncidentType } from './types';

/**
 * Une partie : deux entreprises qui courent vers le même nombre de clients. Données
 * pures, donc sérialisables : c'est aussi ce qu'on enregistre pour la reprendre.
 */
export interface Race {
  level: RivalLevel;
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
  /** Dernier coup bas subi par le joueur : son ampleur, ou l'amende du concurrent s'il est contré. */
  lastAttack: { type: AttackType; countered: boolean; impact: number; atSec: number } | null;
  winner: 'player' | 'rival' | null;
}

export function createRace(level: RivalLevel, b: Balance): Race {
  return {
    level,
    player: createInitialState(b),
    rival: createInitialState(b),
    rivalTimerSec: 0,
    incident: { type: drawIncident(null), inSec: b.incidents.firstSec },
    lastIncident: null,
    nextAttackSec: drawDelay(playbook(level, b).attackEverySec),
    lastAttack: null,
    winner: null,
  };
}

/** Avance la partie d'un pas de dt secondes, sauf si elle est en pause ou finie. */
export function stepRace(race: Race, dt: number, b: Balance): void {
  const { player, rival, incident } = race;
  if (race.winner || player.paused || player.gameOver) return;
  tick(player, dt, b);
  tick(rival, dt, b);

  race.rivalTimerSec += dt;
  const decisionSec = playbook(race.level, b).decisionIntervalSec;
  if (race.rivalTimerSec >= decisionSec) {
    race.rivalTimerSec -= decisionSec;
    rivalDecide(rival, player, race.level, b);
  }

  stepRivalry(race, dt, b);

  incident.inSec -= dt;
  if (incident.inSec <= 0) {
    const impact = applyIncident(player, incident.type, b);
    applyIncident(rival, incident.type, b);
    race.lastIncident = { type: incident.type, impact, atSec: player.elapsedSec };
    race.incident = { type: drawIncident(incident.type), inSec: drawDelay(b.incidents.everySec) };
  }

  const goal = b.competition.winClients;
  if (player.gameOver) return;
  if (player.clients.length >= goal) race.winner = 'player';
  else if (rival.clients.length >= goal) race.winner = 'rival';
}

/**
 * Coups bas du concurrent contre le joueur : l'un tombe, puis il en prépare un autre. Il
 * ignore un joueur encore au garage, et n'attaque jamais pendant l'annonce d'un imprévu.
 */
function stepRivalry(race: Race, dt: number, b: Balance): void {
  const { player, rival, lastAttack } = race;
  handOver(player.divertedClients.splice(0), rival);

  const { threat } = player;
  if (threat) {
    threat.inSec -= dt;
    if (threat.inSec > 0 && !threat.countered) return;
    const impact = resolveAttack(rival, player, b);
    race.lastAttack = { type: threat.type, countered: threat.countered, impact, atSec: player.elapsedSec };
    return;
  }

  if (floorsOwned(player) === 0) return;
  race.nextAttackSec -= dt;
  if (race.nextAttackSec > 0 || race.incident.inSec <= b.rivalry.noticeSec) return;
  const type = chooseAttack(rival, player, race.level, lastAttack?.type ?? null, b);
  if (!type) return;
  launchAttack(rival, player, type, b);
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
