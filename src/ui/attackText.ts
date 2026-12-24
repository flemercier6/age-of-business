import type { Balance } from '../config/balance';
import type { GameState } from '../core/gamestate';
import type { Race } from '../core/race';
import { ILLEGAL } from '../core/rivalry';
import { poachTargets, shieldOf } from '../core/selectors';
import type { AttackType } from '../core/types';
import { money, percent, plural } from './format';

export const ATTACK_LABEL: Record<AttackType, string> = {
  poach: 'Débauchage',
  brandBid: 'Enchères sur votre nom',
  lawsuit: 'Procès en contrefaçon',
  smear: 'Faux avis',
  fakeDemos: 'Fausses démos',
  hack: 'Piratage',
};

/** Ce que fait la riposte, sur le bouton. */
export const COUNTER_LABEL: Record<AttackType, string> = {
  poach: 'Contre-offre',
  brandBid: 'Surenchérir',
  lawsuit: 'Transiger',
  smear: 'Démentir',
  fakeDemos: 'Filtrer',
  hack: 'Colmater',
};

/** Ce que le coup bas annoncé ferait s'il tombait maintenant, et ce qui en protège d'avance. */
export function attackForecast(type: AttackType, s: GameState, b: Balance): string {
  const cfg = b.rivalry.attacks;
  const strength = 1 - shieldOf(s, type, b);
  switch (type) {
    case 'poach': {
      const count = poachTargets(s, b).length;
      return count > 0
        ? `Il fait une offre à ${plural(count, 'recrue')}. Une équipe heureuse ne l’écoute pas.`
        : 'Votre équipe est heureuse : personne ne l’écoute.';
    }
    case 'brandBid':
      return `Il achète votre nom sur Google : ${percent(cfg.brandBid.clientsDiverted * strength)} de vos nouveaux clients iraient chez lui pendant ${cfg.brandBid.durationSec} s. La BRAND vous protège.`;
    case 'lawsuit':
      return `Vos avocats prendraient ${percent(cfg.lawsuit.revenueShare * strength)} de vos revenus pendant ${cfg.lawsuit.durationSec} s. Chaque amélioration du MVP vous protège.`;
    case 'smear':
      return `Vous perdriez ${Math.round(s.resources.brand * cfg.smear.brandLost * strength)} de BRAND, bloquée pendant ${cfg.smear.durationSec} s. Chaque Marketing occupé vous protège.`;
    case 'fakeDemos':
      return `De faux prospects feraient perdre ${percent(cfg.fakeDemos.salesLost * strength)} de leur temps à vos Sales pendant ${cfg.fakeDemos.durationSec} s. Les Head of ne s’y laissent pas prendre.`;
    case 'hack':
      return `Il volerait ${plural(Math.round(s.clients.length * cfg.hack.clientsStolen * strength), 'client')}. Chaque Engineering occupé vous protège.`;
  }
}

/** Bilan d'un coup bas qui vient de tomber, ou d'être contré. */
export function attackOutcome({ type, countered, impact }: NonNullable<Race['lastAttack']>): string {
  if (countered) return ILLEGAL.includes(type) ? `contré, preuves à l’appui : il paie ${money(impact)} d’amende.` : 'contré.';
  if (impact === 0) return 'sans effet : vous étiez protégé.';
  switch (type) {
    case 'poach':
      return `${plural(impact, 'recrue')} ${impact > 1 ? 'partent' : 'part'} chez lui.`;
    case 'brandBid':
      return `${impact}\u00a0% de vos nouveaux clients vont chez lui.`;
    case 'lawsuit':
      return `vos avocats prennent ${impact}\u00a0% de vos revenus.`;
    case 'smear':
      return `−${impact} de BRAND, et vos campagnes ne prennent plus.`;
    case 'fakeDemos':
      return `vos Sales perdent ${impact}\u00a0% de leur temps.`;
    case 'hack':
      return `${plural(impact, 'client')} ${impact > 1 ? 'partent' : 'part'} chez lui.`;
  }
}
