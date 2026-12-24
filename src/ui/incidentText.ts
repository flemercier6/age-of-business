import type { Balance } from '../config/balance';
import type { GameState } from '../core/gamestate';
import { badBuzzLoss, outageSec, unhappyRecruits } from '../core/incident';
import type { Race } from '../core/race';
import type { IncidentType } from '../core/types';
import { money, plural } from './format';

export const INCIDENT_LABEL: Record<IncidentType, string> = {
  outage: 'Panne informatique',
  badBuzz: 'Bad buzz',
  headhunter: 'Chasseur de têtes',
  audit: 'Contrôle fiscal',
  priceWar: 'Guerre des prix',
  boom: 'Engouement du marché',
};

const percent = (share: number): string => `${Math.round(share * 100)}\u00a0%`;

/** Ce que l'imprévu annoncé ferait au joueur s'il tombait maintenant, et comment s'en protéger. */
export function incidentForecast(type: IncidentType, s: GameState, b: Balance): string {
  const cfg = b.incidents;
  switch (type) {
    case 'outage':
      return `Ni ventes ni versements pendant ${Math.round(outageSec(s, b))} s. Chaque Engineering occupé raccourcit la panne.`;
    case 'badBuzz':
      return `Il vous coûterait ${plural(Math.round(s.clients.length * badBuzzLoss(s, b)), 'client')}. La BRAND vous protège.`;
    case 'headhunter':
      return `${plural(unhappyRecruits(s, b).length, 'recrue')} de mauvaise humeur risquent de partir. Pensez au team building.`;
    case 'audit':
      return `${percent(cfg.audit.cashShare)} de votre CASH, soit ${money(s.resources.cash * cfg.audit.cashShare)}. Investissez avant.`;
    case 'priceWar':
      return `Versements en baisse pendant ${cfg.priceWar.durationSec} s. Chaque amélioration du MVP limite la baisse.`;
    case 'boom':
      return `Vos Sales iront ${percent(cfg.boom.salesBonus)} plus vite pendant ${cfg.boom.durationSec} s.`;
  }
}

/** Bilan d'un imprévu qui vient de tomber. */
export function incidentOutcome({ type, impact }: NonNullable<Race['lastIncident']>): string {
  switch (type) {
    case 'outage':
      return `Plus de ventes ni de versements pendant ${impact} s.`;
    case 'badBuzz':
      return impact > 0 ? `${plural(impact, 'client')} en moins.` : 'Votre BRAND vous a protégé.';
    case 'headhunter':
      return impact > 0 ? `${plural(impact, 'recrue')} en moins.` : 'Personne n’est parti.';
    case 'audit':
      return `−${money(impact)}.`;
    case 'priceWar':
      return impact > 0 ? `Vos clients paient ${impact}\u00a0% de moins.` : 'Votre produit tient ses prix.';
    case 'boom':
      return `Vos Sales vont ${impact}\u00a0% plus vite.`;
  }
}
