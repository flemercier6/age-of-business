import type { Balance } from '../config/balance';
import type { GameState } from '../core/gamestate';
import type { Race } from '../core/race';
import { poachTargets, staffed } from '../core/selectors';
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

/** Mesure à acheter contre chaque coup bas. */
export const MEASURE_LABEL: Record<AttackType, string> = {
  poach: 'BSPCE pour tous',
  brandBid: 'Dépôt de marque',
  lawsuit: 'Dépôt de brevets',
  smear: 'Veille des avis',
  fakeDemos: 'Filtre des leads',
  hack: 'Audit de sécurité',
};

/** Ce que risque le joueur sans aucune protection. */
export function attackRisk(type: AttackType, b: Balance): string {
  const cfg = b.rivalry.attacks;
  switch (type) {
    case 'poach':
      return `Jusqu’à ${percent(cfg.poach.teamShare)} de l’équipe part chez lui`;
    case 'brandBid':
      return `${percent(cfg.brandBid.clientsDiverted)} des nouveaux clients détournés, ${cfg.brandBid.durationSec} s`;
    case 'lawsuit':
      return `${percent(cfg.lawsuit.revenueShare)} des revenus en avocats, ${cfg.lawsuit.durationSec} s`;
    case 'smear':
      return `${percent(cfg.smear.brandLost)} de la BRAND perdue, bloquée ${cfg.smear.durationSec} s`;
    case 'fakeDemos':
      return `Sales ${percent(cfg.fakeDemos.salesLost)} plus lents, ${cfg.fakeDemos.durationSec} s`;
    case 'hack':
      return `${percent(cfg.hack.clientsStolen)} des clients volés`;
  }
}

/** Comment s'en protéger, et où en est le joueur. */
export function protectionAdvice(type: AttackType, s: GameState, b: Balance): string {
  const cfg = b.rivalry.attacks;
  switch (type) {
    case 'poach': {
      const tempted = poachTargets(s, b).length;
      const advice = staffed(s, 'hr') === 0 ? 'Montez une équipe RH' : 'Gardez le moral haut';
      return `${advice}${tempted > 0 ? ` : ${plural(tempted, 'recrue')} écoute${tempted > 1 ? 'raient' : 'rait'} son offre` : ''}`;
    }
    case 'brandBid':
      return `Montez la BRAND : ${Math.floor(s.resources.brand)} sur ${cfg.brandBid.brandShield}`;
    case 'lawsuit':
      return `Améliorez le MVP : ${s.flags.mvpUpgradeLevel} sur ${b.product.upgrades.length}`;
    case 'smear':
      return `+${percent(cfg.smear.shieldPerMarketer)} par Marketing occupé : ${staffed(s, 'marketing')}`;
    case 'fakeDemos':
      return `En Sales : Manager ${percent(cfg.fakeDemos.wariness.manager)}, Head of ${percent(cfg.fakeDemos.wariness.headOf)}`;
    case 'hack':
      return `+${percent(cfg.hack.shieldPerEngineer)} par Engineering occupé : ${staffed(s, 'engineering')}`;
  }
}

/** Bilan d'un coup bas qui vient de tomber. */
export function attackOutcome({ type, impact, fine }: NonNullable<Race['lastAttack']>): string {
  if (fine > 0) return `déjoué, preuves à l’appui : il paie ${money(fine)} d’amende.`;
  if (impact === 0) return 'déjoué : vous étiez protégé.';
  switch (type) {
    case 'poach':
      return `${plural(impact, 'recrue')} ${impact > 1 ? 'partent' : 'part'} chez lui.`;
    case 'brandBid':
      return `il achète votre nom sur Google, ${impact}\u00a0% de vos nouveaux clients vont chez lui.`;
    case 'lawsuit':
      return `vos avocats prennent ${impact}\u00a0% de vos revenus.`;
    case 'smear':
      return `−${impact} de BRAND, et vos campagnes ne prennent plus.`;
    case 'fakeDemos':
      return `de faux prospects font perdre ${impact}\u00a0% de leur temps à vos Sales.`;
    case 'hack':
      return `il vole votre fichier, ${plural(impact, 'client')} ${impact > 1 ? 'partent' : 'part'} chez lui.`;
  }
}
