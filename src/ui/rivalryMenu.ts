import type { Balance } from '../config/balance';
import type { GameState } from '../core/gamestate';
import { attackBlocker, attackPrice, ILLEGAL, lastSeen } from '../core/rivalry';
import { measureBlocker, shieldOf } from '../core/selectors';
import { ATTACKS, type AttackType } from '../core/types';
import { ATTACK_LABEL, attackEffect, MEASURE_LABEL, shieldSource } from './attackText';
import { money, percent } from './format';

/** Temps qu'un coup bas pèse encore sur une entreprise, ou 0. */
const lastingSec = (s: GameState, type: AttackType): number => Math.ceil(type in s.effects ? s.effects[type as keyof GameState['effects']] : 0);

/** Ce qu'affiche un bouton : son prix, ou ce qui bloque quand ce n'est pas une question de moyens. */
const termsOf = (blocker: string | null, cost: string): string => (blocker && !/insuffisante?$/.test(blocker) ? blocker : cost);

/** Porter ce coup bas, puis ce que le dernier a donné. */
function attackHtml(s: GameState, rival: GameState, type: AttackType, b: Balance): string {
  const blocker = attackBlocker(s, rival, type, b);
  const seen = lastSeen(s, type);
  const left = lastingSec(rival, type);
  const past = seen ? `Le dernier est passé à ${percent(seen.strength)}` : 'Jamais essayé';
  return `<div>
    <button data-attack="${type}" ${s.paused || blocker ? 'disabled' : ''}>Attaquer<span class="cost">${termsOf(blocker, money(attackPrice(s, type, b)))}</span></button>
    <p>${left > 0 ? `En cours chez lui : encore ${left} s` : past}</p>
  </div>`;
}

/** Se protéger du même coup : sa jauge, ce qui la fait monter, et la mesure à acheter. */
function shieldHtml(s: GameState, type: AttackType, b: Balance): string {
  const shield = shieldOf(s, type, b);
  const owned = s.measures.includes(type);
  const blocker = measureBlocker(s, type, b);
  const terms = owned ? '✓' : termsOf(blocker, money(b.rivalry.measures[type].cash));
  return `<div>
    <button data-against="${type}" ${s.paused || blocker ? 'disabled' : ''} class="${owned ? 'owned' : ''}">${MEASURE_LABEL[type]}<span class="cost">${terms}</span></button>
    <div class="gauge"><div style="width:${shield * 100}%"></div></div>
    <p>Protégé à ${percent(shield)}<br>${shieldSource(type, s, b)}</p>
  </div>`;
}

/**
 * Le menu Concurrence : chaque coup bas, à porter ou à parer. `rivalAttacks` : ceux dont le concurrent
 * de cette partie se sert ; inutile de se protéger des autres.
 */
export function rivalryHtml(s: GameState, rival: GameState, rivalAttacks: readonly AttackType[], b: Balance): string {
  const { cooldownSec, fineShare, measureShield } = b.rivalry;
  const rows = ATTACKS.map(
    (type) => `<li>
      <h3>${ATTACK_LABEL[type]}${ILLEGAL.includes(type) ? '<span class="tag">illégal</span>' : ''}</h3>
      <p>${attackEffect(type, b)}</p>
      <div class="duel">${attackHtml(s, rival, type, b)}${rivalAttacks.includes(type) ? shieldHtml(s, type, b) : '<div><p>Ce concurrent ne s’en sert pas.</p></div>'}</div>
    </li>`,
  );
  return `
    <div class="modal wide">
      <h2>Concurrence</h2>
      <p>Les mêmes coups, aux mêmes prix, pour vous et pour lui. Une attaque toutes les ${cooldownSec} s. Illégale et déjouée, elle coûte ${percent(fineShare)} de son CASH à son auteur. Une protection s’achète une fois et arrête ${percent(measureShield)} du coup.</p>
      <ul class="attacks">${rows.join('')}</ul>
      <div class="options"><button data-close>Fermer</button></div>
    </div>
  `;
}
