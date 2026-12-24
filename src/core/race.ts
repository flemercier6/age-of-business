import type { Balance, RivalLevel } from '../config/balance';
import { playbook, rivalDecide } from './aiPlayer';
import { createInitialState, type GameState } from './gamestate';
import { applyIncident, INCIDENTS } from './incident';
import { tick } from './simulation';
import type { IncidentType } from './types';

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

  incident.inSec -= dt;
  if (incident.inSec <= 0) {
    const impact = applyIncident(player, incident.type, b);
    applyIncident(rival, incident.type, b);
    race.lastIncident = { type: incident.type, impact, atSec: player.elapsedSec };
    const [min, max] = b.incidents.everySec;
    race.incident = { type: drawIncident(incident.type), inSec: min + Math.random() * (max - min) };
  }

  const goal = b.competition.winClients;
  if (player.gameOver) return;
  if (player.clients.length >= goal) race.winner = 'player';
  else if (rival.clients.length >= goal) race.winner = 'rival';
}

/** Tire un imprévu au hasard, jamais le même deux fois de suite. */
function drawIncident(previous: IncidentType | null): IncidentType {
  const pool = INCIDENTS.filter((type) => type !== previous);
  return pool[Math.floor(Math.random() * pool.length)];
}
