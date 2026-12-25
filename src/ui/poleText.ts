import type { Balance } from '../config/balance';
import type { GameState } from '../core/gamestate';
import { financeCut, hrCoverage } from '../core/selectors';
import type { ZoneType } from '../core/types';
import { percent } from './format';

/** Un pôle donne son nom au métier de qui s'y installe. */
export const POLE: Record<ZoneType, { label: string; css: string }> = {
  engineering: { label: 'Engineering', css: 'zone-eng' },
  marketing: { label: 'Marketing', css: 'zone-mkt' },
  sales: { label: 'Sales', css: 'zone-sales' },
  hr: { label: 'RH', css: 'zone-hr' },
  finance: { label: 'Finance', css: 'zone-fin' },
};

export const POLES = Object.keys(POLE) as ZoneType[];

/** Ce que fait un pôle, en trois mots, pour le menu de création. */
export function poleEffect(type: ZoneType, b: Balance): string {
  switch (type) {
    case 'engineering':
      return 'Produit de la TECH';
    case 'marketing':
      return `Produit de la BRAND · −${b.zones.marketing.cashCostPerSec} $/s`;
    case 'sales':
      return 'Signe des CLIENTS';
    case 'hr':
      return 'Recrute et suit l’équipe';
    case 'finance':
      return 'Négocie fonds et prêts, réduit les frais';
  }
}

/** Ce que fait un pôle, en détail, sans dire comment s'en servir : au joueur de trouver sa stratégie. */
export function poleRole(s: GameState, type: ZoneType, b: Balance): string {
  const { hr, marketing, finance } = b.zones;
  switch (type) {
    case 'engineering':
      return 'Produit de la TECH.';
    case 'marketing':
      return `Produit de la BRAND. Coûte ${marketing.cashCostPerSec}&nbsp;$/s par Marketing au travail.`;
    case 'sales':
      return 'Signe des CLIENTS, une fois le MVP lancé.';
    case 'hr':
      return `Recrute une personne à la fois, et remplace les départs. Suit ${hr.recruitsPerDesk} recrues : leur moral s’use ${1 / (1 - hr.moodLossCut)} fois moins vite. Prépare aussi les BSPCE, et permet d’augmenter, de promouvoir ou de licencier.<br>Équipe suivie : ${percent(hrCoverage(s, b))}`;
    case 'finance': {
      const { shareCut, chargesCut, auditCut } = finance;
      const cut = (on: 'shareCut' | 'chargesCut' | 'auditCut'): string => percent(financeCut(s, on, b));
      return `Négocie les levées de fonds et les prêts bancaires. Chaque Finance allège la part des investisseurs et l’intérêt de la banque (−${percent(shareCut.perDesk)}), les charges (−${percent(chargesCut.perDesk)}) et les contrôles fiscaux (−${percent(auditCut.perDesk)}).<br>En ce moment : −${cut('shareCut')}, −${cut('chargesCut')} et −${cut('auditCut')}`;
    }
  }
}
