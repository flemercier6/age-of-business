import type { Balance } from '../config/balance';
import type { Client } from './client';
import type { GameState, Strike } from './gamestate';
import { ageBlocker } from './ages';
import { floorsOwned, headcountLimit, measureShield, poachTargets, population, revenuePerSec, shieldOf } from './selectors';
import { hire, leave } from './simulation';
import type { AttackType } from './types';
import { shakeStock } from './victory';

/**
 * Coups bas entre concurrents, inspirés de vraies affaires de start-ups. Comme dans la
 * vraie vie, ils tombent sans prévenir et ne se rattrapent pas : on ne s'en protège que
 * d'avance, par ses investissements et par des mesures achetées pour ça (shieldOf).
 * Les deux entreprises ont les mêmes, au même prix, et le même délai entre deux.
 */

/** Interdits par la loi : déjoués, ils laissent des preuves et coûtent une amende à leur auteur. */
export const ILLEGAL: readonly AttackType[] = ['smear', 'fakeDemos', 'hack'];

/** Ce qu'un coup bas coûte à son auteur : plus il est gros, plus il dépense. */
export function attackPrice(attacker: GameState, type: AttackType, b: Balance): number {
  return Math.max(b.rivalry.minCash, b.rivalry.attacks[type].revenueSec * revenuePerSec(attacker, b));
}

/** Ce qui empêche de porter un coup bas, ou null si c'est possible. */
export function attackBlocker(attacker: GameState, target: GameState, type: AttackType, b: Balance): string | null {
  const locked = ageBlocker(attacker, b.rivalry.attacks[type].age);
  if (locked) return locked;
  if (floorsOwned(target) === 0) return 'Encore au garage';
  if (attacker.strikeInSec > 0) return `Dans ${Math.ceil(attacker.strikeInSec)} s`;
  return attacker.resources.cash <= attackPrice(attacker, type, b) ? 'CASH insuffisant' : null;
}

/** Ce que l'auteur sait de la protection d'en face : la part de son dernier coup de ce type qui est
 *  passée, ou null s'il n'a jamais essayé. */
export function lastSeen(attacker: GameState, type: AttackType): Strike | null {
  return attacker.strikes.filter((strike) => strike.type === type).pop() ?? null;
}

/** Porte un coup bas : l'auteur le paie, la cible encaisse ce que sa protection laisse passer. */
export function attack(attacker: GameState, target: GameState, type: AttackType, b: Balance): Strike {
  const price = attackPrice(attacker, type, b);
  attacker.resources.cash -= price;
  attacker.strikeInSec = b.rivalry.cooldownSec;
  const strength = 1 - shieldOf(target, type, b);
  const impact = strength > 0 ? strike(attacker, target, type, strength, price, b) : 0;
  const fine = strength <= 0 && ILLEGAL.includes(type) ? payFine(attacker, b) : 0;
  if (impact > 0) shakeStock(target, strength, b);
  target.struck.push(type);
  const outcome = { type, strength: Math.max(0, strength), impact, fine, atSec: attacker.elapsedSec };
  attacker.strikes.push(outcome);
  return outcome;
}

function strike(attacker: GameState, target: GameState, type: AttackType, strength: number, price: number, b: Balance): number {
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
    case 'priceWar':
      target.effects.priceWar = cfg.priceWar.durationSec;
      return Math.round(cfg.priceWar.cut * strength * 100);
    case 'lawsuit':
      // Guerre d'usure : chaque dollar dépensé en avocats oblige l'autre à en dépenser aussi.
      target.effects.lawsuit = cfg.lawsuit.durationSec;
      target.legalBill = (price * cfg.lawsuit.billShare) / cfg.lawsuit.durationSec;
      return Math.max(1, Math.round(target.legalBill * strength));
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
