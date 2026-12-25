import type { Balance } from '../config/balance';
import type { GameState } from './gamestate';
import { financeCut, moodOf, priceCut, recruits, staffed } from './selectors';
import { leave } from './simulation';
import type { IncidentType } from './types';

/**
 * Imprévus de la vie d'entreprise. Chacun vise un domaine : la panne ceux qui ont
 * délaissé l'Engineering, le bad buzz la BRAND, le chasseur de têtes l'humeur, le
 * contrôle fiscal le CASH qui dort et la Finance, la guerre des prix le produit.
 */
export const INCIDENTS: IncidentType[] = ['outage', 'badBuzz', 'headhunter', 'audit', 'priceWar', 'boom'];

/** Durée d'une panne pour cette entreprise : chaque Engineering occupé la raccourcit. */
export function outageSec(s: GameState, b: Balance): number {
  return b.incidents.outage.durationSec / (1 + staffed(s, 'engineering'));
}

/** Part des clients emportés par un bad buzz : la BRAND protège. */
export function badBuzzLoss(s: GameState, b: Balance): number {
  const { clientsLost, brandShield } = b.incidents.badBuzz;
  return clientsLost * Math.max(0, 1 - s.resources.brand / brandShield);
}

/** Recrues que le chasseur de têtes peut débaucher. */
export function unhappyRecruits(s: GameState, b: Balance) {
  return recruits(s).filter((e) => moodOf(e, s, b) < b.incidents.headhunter.belowMood);
}

/** Part du CASH prise par un contrôle fiscal : des comptes bien tenus l'allègent. */
export function auditShare(s: GameState, b: Balance): number {
  return b.incidents.audit.cashShare * (1 - financeCut(s, 'auditCut', b));
}

/** Applique un imprévu. Renvoie son ampleur : secondes, clients, recrues, $ ou %. */
export function applyIncident(s: GameState, type: IncidentType, b: Balance): number {
  if (s.gameOver) return 0;
  const cfg = b.incidents;
  switch (type) {
    case 'outage':
      s.effects.outage = outageSec(s, b);
      return Math.round(s.effects.outage);
    case 'badBuzz':
      return s.clients.splice(0, Math.round(s.clients.length * badBuzzLoss(s, b))).length;
    case 'headhunter': {
      const leaving = unhappyRecruits(s, b).filter(() => Math.random() < cfg.headhunter.leaveChance);
      for (const e of leaving) leave(s, e);
      return leaving.length;
    }
    case 'audit': {
      const tax = s.resources.cash * auditShare(s, b);
      s.resources.cash -= tax;
      return Math.round(tax);
    }
    case 'priceWar':
      s.effects.priceWar = cfg.priceWar.durationSec;
      return Math.round(priceCut(s, b) * 100);
    case 'boom':
      s.effects.boom = cfg.boom.durationSec;
      return Math.round(cfg.boom.clientsBonus * 100);
  }
}
