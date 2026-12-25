import type { Balance } from '../config/balance';
import type { GameState, Strike } from '../core/gamestate';
import { poachTargets, staffed } from '../core/selectors';
import type { AttackType } from '../core/types';
import { money, percent, plural } from './format';

export const ATTACK_LABEL: Record<AttackType, string> = {
  poach: 'Débauchage',
  brandBid: 'Enchères sur le nom',
  priceWar: 'Guerre des prix',
  lawsuit: 'Procès en contrefaçon',
  smear: 'Faux avis',
  fakeDemos: 'Fausses démos',
  hack: 'Piratage',
};

/** Mesure à acheter contre chaque coup bas. */
export const MEASURE_LABEL: Record<AttackType, string> = {
  poach: 'BSPCE pour tous',
  brandBid: 'Dépôt de marque',
  priceWar: 'Contrats annuels',
  lawsuit: 'Dépôt de brevets',
  smear: 'Veille des avis',
  fakeDemos: 'Filtre des leads',
  hack: 'Audit de sécurité',
};

/** Ce que subit une cible sans aucune protection. Vaut pour les deux entreprises. */
export function attackEffect(type: AttackType, b: Balance): string {
  const cfg = b.rivalry.attacks;
  switch (type) {
    case 'poach':
      return `Jusqu’à ${percent(cfg.poach.teamShare)} de l’équipe change de camp`;
    case 'brandBid':
      return `${percent(cfg.brandBid.clientsDiverted)} des nouveaux clients détournés, ${cfg.brandBid.durationSec} s`;
    case 'priceWar':
      return `Les clients paient ${percent(cfg.priceWar.cut)} de moins, ${cfg.priceWar.durationSec} s`;
    case 'lawsuit':
      return `La cible paie en avocats ${cfg.lawsuit.billShare} fois le prix de l’attaque, sur ${cfg.lawsuit.durationSec} s`;
    case 'smear':
      return `${percent(cfg.smear.brandLost)} de la BRAND perdue, puis bloquée ${cfg.smear.durationSec} s`;
    case 'fakeDemos':
      return `Sales ${percent(cfg.fakeDemos.salesLost)} plus lents, ${cfg.fakeDemos.durationSec} s`;
    case 'hack':
      return `${percent(cfg.hack.clientsStolen)} des clients changent de camp`;
  }
}

/** Ce qui protège le joueur de ce coup bas, et où il en est. */
export function shieldSource(type: AttackType, s: GameState, b: Balance): string {
  const cfg = b.rivalry.attacks;
  switch (type) {
    case 'poach': {
      const tempted = poachTargets(s, b).length;
      return tempted === 0 ? 'Personne n’écouterait son offre' : `${plural(tempted, 'recrue')} de mauvaise humeur écoute${tempted > 1 ? 'raient' : 'rait'} son offre`;
    }
    case 'brandBid':
      return `BRAND : ${Math.floor(s.resources.brand)} sur ${cfg.brandBid.brandShield}`;
    case 'priceWar':
      return `+${percent(cfg.priceWar.shieldPerDesk)} par Manager en Finance : ${staffed(s, 'finance')} en poste`;
    case 'lawsuit':
      return `+${percent(cfg.lawsuit.shieldPerUpgrade)} par palier du produit : ${s.flags.mvpUpgradeLevel} sur ${b.product.upgrades.length}`;
    case 'smear':
      return `+${percent(cfg.smear.shieldPerMarketer)} par Marketing occupé : ${staffed(s, 'marketing')}`;
    case 'fakeDemos':
      return `En Sales : Manager ${percent(cfg.fakeDemos.wariness.manager)}, Head of ${percent(cfg.fakeDemos.wariness.headOf)}`;
    case 'hack':
      return `+${percent(cfg.hack.shieldPerEngineer)} par Engineering occupé : ${staffed(s, 'engineering')}`;
  }
}

/** Bilan d'un coup bas que le joueur vient de subir. */
export function hitText({ type, strength, impact, fine }: Strike): string {
  if (fine > 0) return `déjoué, preuves à l’appui : il paie ${money(fine)} d’amende.`;
  if (impact === 0) return strength > 0 ? 'sans effet, il n’y avait rien à prendre.' : 'déjoué : vous étiez protégé.';
  switch (type) {
    case 'poach':
      return `${plural(impact, 'recrue')} ${impact > 1 ? 'partent' : 'part'} chez lui.`;
    case 'brandBid':
      return `il achète votre nom sur Google, ${impact}\u00a0% de vos nouveaux clients vont chez lui.`;
    case 'priceWar':
      return `il casse ses prix, vos clients paient ${impact}\u00a0% de moins.`;
    case 'lawsuit':
      return `vos avocats vous coûtent ${money(impact)} par seconde.`;
    case 'smear':
      return `−${impact} de BRAND, et vos campagnes prennent mal.`;
    case 'fakeDemos':
      return `de faux prospects font perdre ${impact}\u00a0% de leur temps à vos Sales.`;
    case 'hack':
      return `il vole votre fichier, ${plural(impact, 'client')} ${impact > 1 ? 'partent' : 'part'} chez lui.`;
  }
}

/** Bilan d'un coup bas que le joueur vient de porter. */
export function strikeText({ type, strength, impact, fine }: Strike): string {
  if (fine > 0) return `déjoué, preuves à l’appui : vous payez ${money(fine)} d’amende.`;
  if (impact === 0) return strength > 0 ? 'sans effet, il n’y avait rien à prendre.' : 'déjoué : il était protégé.';
  switch (type) {
    case 'poach':
      return `${plural(impact, 'recrue')} ${impact > 1 ? 'quittent' : 'quitte'} le concurrent.`;
    case 'brandBid':
      return `${impact}\u00a0% de ses nouveaux clients viennent chez vous.`;
    case 'priceWar':
      return `ses clients paient ${impact}\u00a0% de moins.`;
    case 'lawsuit':
      return `ses avocats lui coûtent ${money(impact)} par seconde.`;
    case 'smear':
      return `il perd ${impact} de BRAND.`;
    case 'fakeDemos':
      return `ses Sales perdent ${impact}\u00a0% de leur temps.`;
    case 'hack':
      return `${plural(impact, 'client')} ${impact > 1 ? 'passent' : 'passe'} chez vous.`;
  }
}
