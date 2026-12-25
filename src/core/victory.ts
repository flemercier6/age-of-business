import type { Balance } from '../config/balance';
import type { GameState } from './gamestate';
import { ageNeed, clientsNeed, financeNeed, needBlocker, stockNeed, type Need } from './needs';
import { fullClientPrice, clientPrice, floorsOwned, revenuePerSec } from './selectors';

/**
 * Les quatre façons de gagner, ouvertes aux deux entreprises, comme dans Age of Empires. La
 * faillite de l'autre est immédiate ; les trois autres se tiennent un moment, à la vue de tous :
 * l'autre a le temps de réagir.
 */
export type VictoryType = 'bankruptcy' | 'monopoly' | 'ipo' | 'buyout';
export const VICTORIES: readonly VictoryType[] = ['bankruptcy', 'monopoly', 'ipo', 'buyout'];

/** Entreprise cotée en bourse. */
export interface Listing {
  /** Cours de l'action. */
  price: number;
  /** Ventes par seconde, en moyenne sur les derniers temps, et celles que le marché attend. */
  sales: number;
  expected: number;
  leftSec: number;
}

/** Offre de rachat en cours : `cash` est déjà sorti de la caisse. */
export interface Bid {
  cash: number;
  leftSec: number;
}

/** Part des clients actifs du marché, à deux, de 0 à 1. */
export function marketShare(s: GameState, foe: GameState): number {
  const total = s.clients.length + foe.clients.length;
  return total === 0 ? 0 : s.clients.length / total;
}

export function monopolyNeeds(s: GameState, foe: GameState, b: Balance): Need[] {
  const { clients, share } = b.victory.monopoly;
  return [clientsNeed(s, clients), { kind: 'share', required: share, owned: marketShare(s, foe) }];
}

export function ipoNeeds(s: GameState, b: Balance): Need[] {
  const { age, finance, clients, brand, cash } = b.victory.ipo;
  return [ageNeed(s, age), financeNeed(s, finance), clientsNeed(s, clients), stockNeed(s, 'brand', brand), stockNeed(s, 'cash', cash)];
}

export function ipoBlocker(s: GameState, b: Balance): string | null {
  return s.listing ? 'Déjà en bourse' : needBlocker(ipoNeeds(s, b));
}

/** Entre en bourse : le marché attend au moins les ventes du jour, au prix normal. */
export function openListing(s: GameState, b: Balance): Listing {
  const { startPrice, holdSec } = b.victory.ipo;
  const sales = (s.clients.length * fullClientPrice(s, b)) / b.revenue.billingCycleSec;
  return { price: startPrice, sales, expected: sales, leftSec: holdSec };
}

/** Un coup dur connu du public : l'action décroche tout de suite. `strength` : de 0 à 1. */
export function shakeStock(s: GameState, strength: number, b: Balance): void {
  if (s.listing) s.listing.price -= b.victory.ipo.shock * strength;
}

/** Ce que vaut une entreprise : sa caisse, ses locaux, et ce qu'elle gagne pendant un moment. */
export function valuation(s: GameState, b: Balance): number {
  const premises = b.offices.office.floors.slice(0, floorsOwned(s)).reduce((sum, floor) => sum + floor.cash, 0);
  return s.resources.cash + premises + revenuePerSec(s, b) * b.victory.buyout.valueSec;
}

/** Prix d'un rachat : ce que l'entreprise vaut, avec la prime qui décide ses actionnaires. */
export function buyoutPrice(foe: GameState, b: Balance): number {
  const { premium, minCash, roundTo } = b.victory.buyout;
  return Math.max(minCash, Math.ceil((valuation(foe, b) * premium) / roundTo) * roundTo);
}

/** Taille qu'il faut avoir, et garder jusqu'à la signature. */
const sizeNeed = (s: GameState, foe: GameState, b: Balance): Need =>
  clientsNeed(s, Math.max(1, Math.ceil(foe.clients.length * b.victory.buyout.clientsRatio)));

export function buyoutNeeds(s: GameState, foe: GameState, b: Balance): Need[] {
  const { age, finance } = b.victory.buyout;
  return [ageNeed(s, age), financeNeed(s, finance), sizeNeed(s, foe, b), stockNeed(s, 'cash', buyoutPrice(foe, b))];
}

export function buyoutBlocker(s: GameState, foe: GameState, b: Balance): string | null {
  return s.bid ? 'Offre déjà lancée' : needBlocker(buyoutNeeds(s, foe, b));
}

/** La bourse avance. Renvoie vrai si l'entreprise a tenu jusqu'au bout. */
export function stepListing(s: GameState, dt: number, b: Balance): boolean {
  const { listing } = s;
  if (!listing) return false;
  const { startPrice, growthPerMin, averageSec, reactionSec, delistPrice } = b.victory.ipo;
  const now = (s.clients.length * clientPrice(s, b)) / b.revenue.billingCycleSec;
  listing.sales += ((now - listing.sales) * dt) / averageSec;
  // Le marché en veut toujours plus : il part du record, et l'augmente chaque minute.
  listing.expected = Math.max(listing.sales, listing.expected * (1 + growthPerMin) ** (dt / 60));
  listing.price += (((startPrice * listing.sales) / listing.expected - listing.price) * dt) / reactionSec;
  listing.leftSec -= dt;
  if (listing.price > delistPrice) return listing.leftSec <= 0;
  s.listing = null;
  s.setbacks.push('ipo');
  return false;
}

/** L'offre de rachat avance. Renvoie vrai si elle aboutit. */
export function stepBid(s: GameState, foe: GameState, dt: number, b: Balance): boolean {
  const { bid } = s;
  if (!bid) return false;
  bid.leftSec -= dt;
  if (!needBlocker([sizeNeed(s, foe, b)])) return bid.leftSec <= 0;
  // La cible a trop grossi : elle refuse, et les banques gardent leurs frais.
  s.resources.cash += bid.cash * (1 - b.victory.buyout.breakFee);
  s.bid = null;
  s.setbacks.push('buyout');
  return false;
}
