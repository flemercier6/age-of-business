import type { Balance } from '../config/balance';
import type { Client } from './client';
import type { GameState } from './gamestate';
import { poachTargets, population, revenuePerSec, shieldOf } from './selectors';
import { hire, leave } from './simulation';
import type { AttackType } from './types';

/**
 * Coups bas entre concurrents, tous tirés de vraies affaires de start-ups. Chacun est
 * annoncé, vise un domaine précis, et se pare de deux façons : d'avance, en ayant
 * investi dans ce domaine (shieldOf), ou sur le moment, en payant la riposte.
 */

/** Interdits par la loi : contrés, ils laissent des preuves et coûtent une amende à leur auteur. */
export const ILLEGAL: readonly AttackType[] = ['smear', 'fakeDemos', 'hack'];

/** Ce qu'un coup bas coûte à son auteur. */
export function attackPrice(attacker: GameState, b: Balance): number {
  const { minCash, revenueSec } = b.rivalry.price;
  return Math.max(minCash, revenueSec * revenuePerSec(attacker, b));
}

/** L'auteur paie, la cible est prévenue. */
export function launchAttack(attacker: GameState, target: GameState, type: AttackType, b: Balance): void {
  attacker.resources.cash -= attackPrice(attacker, b);
  target.threat = { type, inSec: b.rivalry.noticeSec, countered: false };
}

/** Prix de la riposte : l'embauche des recrues à retenir, sinon une part des revenus ou de la TECH. */
export function counterCost(s: GameState, type: AttackType, b: Balance): { cash: number; tech: number } {
  if (type === 'poach') {
    return { cash: poachTargets(s, b).reduce((sum, { profile }) => sum + b.profiles[profile].cashCost, 0), tech: 0 };
  }
  const { cashSec, techPerClient } = b.rivalry.attacks[type].counter;
  const { minCash, minTech } = b.rivalry.counter;
  return {
    cash: cashSec > 0 ? Math.round(Math.max(minCash, cashSec * revenuePerSec(s, b))) : 0,
    tech: techPerClient > 0 ? Math.round(Math.max(minTech, techPerClient * s.clients.length)) : 0,
  };
}

/** Ce qui empêche de contrer le coup bas annoncé, ou null si c'est possible. */
export function counterBlocker(s: GameState, b: Balance): string | null {
  if (!s.threat || s.threat.countered) return 'Aucun coup bas à contrer';
  if (shieldOf(s, s.threat.type, b) >= 1) return 'Vous êtes déjà protégé';
  const { cash, tech } = counterCost(s, s.threat.type, b);
  if (s.resources.cash <= cash) return 'CASH insuffisant';
  return s.resources.tech < tech ? 'TECH insuffisante' : null;
}

/**
 * Le coup bas annoncé tombe, ou retombe sur son auteur s'il a été contré. Renvoie son
 * ampleur : recrues, clients, points de BRAND ou %, et l'amende en $ s'il est contré.
 */
export function resolveAttack(attacker: GameState, target: GameState, b: Balance): number {
  const { threat } = target;
  if (!threat) return 0;
  target.threat = null;
  const { type } = threat;
  if (threat.countered) return ILLEGAL.includes(type) ? payFine(attacker, b) : 0;

  const cfg = b.rivalry.attacks;
  const strength = 1 - shieldOf(target, type, b);
  if (strength <= 0) return 0;
  switch (type) {
    case 'poach': {
      const targets = poachTargets(target, b);
      for (const e of targets) {
        leave(target, e);
        if (population(attacker) < attacker.office.space) hire(attacker, e.profile, b);
      }
      return targets.length;
    }
    case 'hack': {
      const stolen = target.clients.splice(0, Math.round(target.clients.length * cfg.hack.clientsStolen * strength));
      handOver(stolen, attacker);
      return stolen.length;
    }
    case 'smear': {
      const lost = target.resources.brand * cfg.smear.brandLost * strength;
      target.resources.brand -= lost;
      target.effects.smear = cfg.smear.durationSec;
      return Math.round(lost);
    }
    case 'brandBid':
      target.effects.brandBid = cfg.brandBid.durationSec;
      return Math.round(cfg.brandBid.clientsDiverted * strength * 100);
    case 'lawsuit':
      target.effects.lawsuit = cfg.lawsuit.durationSec;
      return Math.round(cfg.lawsuit.revenueShare * strength * 100);
    case 'fakeDemos':
      target.effects.fakeDemos = cfg.fakeDemos.durationSec;
      return Math.round(cfg.fakeDemos.salesLost * strength * 100);
  }
}

/** Des clients passent chez l'autre entreprise, avec les versements qu'il leur reste. */
export function handOver(clients: Client[], to: GameState): void {
  for (const { paymentsRemaining } of clients) to.clients.push({ id: to.nextClientId++, paymentsRemaining });
}

function payFine(attacker: GameState, b: Balance): number {
  const fine = attacker.resources.cash * b.rivalry.fineShare;
  attacker.resources.cash -= fine;
  return Math.round(fine);
}
