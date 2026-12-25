import type { Balance } from '../config/balance';
import type { Client } from './client';
import type { GameState } from './gamestate';
import { headcountLimit, measureShield, poachTargets, population, revenuePerSec, shieldOf } from './selectors';
import { hire, leave } from './simulation';
import type { AttackType } from './types';

/**
 * Coups bas entre concurrents, inspirés de vraies affaires de start-ups. Comme dans la
 * vraie vie, ils tombent sans prévenir et ne se rattrapent pas : on ne s'en protège que
 * d'avance, par ses investissements et par des mesures achetées pour ça (shieldOf).
 */

/** Interdits par la loi : déjoués, ils laissent des preuves et coûtent une amende à leur auteur. */
export const ILLEGAL: readonly AttackType[] = ['smear', 'fakeDemos', 'hack'];

/** Ce qu'un coup bas a donné. */
export interface AttackOutcome {
  /** Ampleur : recrues, clients, points de BRAND ou % ; 0 s'il a été déjoué. */
  impact: number;
  /** Amende payée par son auteur, en $. */
  fine: number;
}

/** Ce qu'un coup bas coûte à son auteur. */
export function attackPrice(attacker: GameState, b: Balance): number {
  const { minCash, revenueSec } = b.rivalry.price;
  return Math.max(minCash, revenueSec * revenuePerSec(attacker, b));
}

/** Porte un coup bas : l'auteur le paie, la cible encaisse ce que sa protection laisse passer. */
export function attack(attacker: GameState, target: GameState, type: AttackType, b: Balance): AttackOutcome {
  attacker.resources.cash -= attackPrice(attacker, b);
  const strength = 1 - shieldOf(target, type, b);
  const impact = strength > 0 ? strike(attacker, target, type, strength, b) : 0;
  return { impact, fine: strength <= 0 && ILLEGAL.includes(type) ? payFine(attacker, b) : 0 };
}

function strike(attacker: GameState, target: GameState, type: AttackType, strength: number, b: Balance): number {
  const cfg = b.rivalry.attacks;
  switch (type) {
    case 'poach': {
      const loyalty = measureShield(target, 'poach', b); // des parts dans l'entreprise retiennent
      const targets = poachTargets(target, b).filter(() => Math.random() >= loyalty);
      for (const e of targets) {
        leave(target, e);
        if (population(attacker) < headcountLimit(attacker, b)) hire(attacker, e.profile, b);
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
