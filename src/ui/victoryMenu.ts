import type { Balance } from '../config/balance';
import { AGE_LABEL } from '../core/ages';
import type { GameState } from '../core/gamestate';
import type { Side } from '../core/race';
import { netCashPerSec } from '../core/selectors';
import {
  buyoutBlocker,
  buyoutNeeds,
  buyoutPrice,
  ipoBlocker,
  ipoNeeds,
  marketShare,
  monopolyNeeds,
  type Listing,
  type VictoryType,
} from '../core/victory';
import { clock, minutes, money, percent, plural } from './format';
import { needsHtml } from './needText';

export const VICTORY_LABEL: Record<VictoryType, string> = {
  bankruptcy: 'Faillite',
  monopoly: 'Monopole',
  ipo: 'Entrée en bourse',
  buyout: 'Rachat',
};

type Monopoly = { side: Side; heldSec: number } | null;

const monopolyLeft = (monopoly: NonNullable<Monopoly>, b: Balance): string => clock(b.victory.monopoly.holdSec - monopoly.heldSec);

const listingText = ({ price, leftSec }: Listing): string => `cours ${Math.ceil(price)}, encore ${clock(leftSec)}`;

const bar = (share: number): string => `<div class="gauge"><div style="width:${Math.max(0, Math.min(1, share)) * 100}%"></div></div>`;

const signHtml = (id: string, label: string, cash: number, blocked: boolean): string =>
  `<button id="${id}" ${blocked ? 'disabled' : ''}>${label}<span class="cost">${money(cash)}</span></button>`;

interface Card {
  type: VictoryType;
  rule: string;
  /** Où en est le joueur : conditions, jauge, bouton. */
  mine: string;
  /** Où en est le concurrent. */
  his: string;
}

function bankruptcyCard(s: GameState, rival: GameState, b: Balance): Card {
  const cash = (e: GameState): string => `${money(Math.floor(e.resources.cash))} ${netCashPerSec(e, b) >= 0 ? '▲' : '▼'}`;
  return {
    type: 'bankruptcy',
    rule: 'Une entreprise dont le CASH tombe à zéro a perdu, tout de suite.',
    mine: `<p>Vous : <b>${cash(s)}</b></p>`,
    his: `<b>${cash(rival)}</b>`,
  };
}

function monopolyCard(s: GameState, rival: GameState, monopoly: Monopoly, b: Balance): Card {
  const { clients, share, holdSec } = b.victory.monopoly;
  const running = monopoly?.side === 'player' ? `${bar(monopoly.heldSec / holdSec)}<p>Encore <b>${monopolyLeft(monopoly, b)}</b></p>` : '';
  return {
    type: 'monopoly',
    rule: `Garder ${clients} clients et ${percent(share)} du marché pendant ${minutes(holdSec)}. Passer dessous, même un instant, remet le compteur à zéro.`,
    mine: needsHtml(monopolyNeeds(s, rival, b)) + running,
    his: monopoly?.side === 'rival' ? `<b class="bad">gagne dans ${monopolyLeft(monopoly, b)}</b>` : `${plural(rival.clients.length, 'client')}, ${percent(marketShare(rival, s))} du marché`,
  };
}

function ipoCard(s: GameState, rival: GameState, b: Balance): Card {
  const { cash, holdSec, startPrice, delistPrice, growthPerMin, shock } = b.victory.ipo;
  const { listing } = s;
  return {
    type: 'ipo',
    rule: `Tenir ${minutes(holdSec)} avec un cours au-dessus de ${delistPrice}. Il part de ${startPrice} et suit vos ventes de la dernière minute, comparées à votre record, que le marché relève de ${percent(growthPerMin)} par minute. Chaque attaque subie et chaque imprévu coûte jusqu’à ${shock} points. Sorti de la cote, vous perdez les frais.`,
    mine: listing
      ? `${bar((listing.price - delistPrice) / (startPrice - delistPrice))}<p>En bourse : <b>${listingText(listing)}</b></p>`
      : needsHtml(ipoNeeds(s, b)) + signHtml('go-public', 'Entrer en bourse', cash, s.paused || ipoBlocker(s, b) !== null),
    his: rival.listing ? `<b class="bad">en bourse, ${listingText(rival.listing)}</b>` : AGE_LABEL[rival.age],
  };
}

function buyoutCard(s: GameState, rival: GameState, b: Balance): Card {
  const { premium, clientsRatio, closingSec, breakFee } = b.victory.buyout;
  const { bid } = s;
  return {
    type: 'buyout',
    rule: `Payer ${premium} fois ce que vaut l’autre, puis rester ${clientsRatio} fois plus gros que lui pendant ${minutes(closingSec)}, le temps de signer. Sinon l’offre tombe, et ${percent(breakFee)} du prix est perdu.`,
    mine: bid
      ? `${bar(1 - bid.leftSec / closingSec)}<p>Offre de ${money(bid.cash)} : signature dans <b>${clock(bid.leftSec)}</b></p>`
      : needsHtml(buyoutNeeds(s, rival, b)) + signHtml('bid', 'Lancer l’offre', buyoutPrice(rival, b), s.paused || buyoutBlocker(s, rival, b) !== null),
    his: rival.bid ? `<b class="bad">vous rachète, signature dans ${clock(rival.bid.leftSec)}</b>` : `il lui faudrait ${money(buyoutPrice(s, b))} pour vous racheter`,
  };
}

/** Le menu Victoire : les quatre façons de gagner, leurs conditions, et où en sont les deux entreprises. */
export function victoryHtml(s: GameState, rival: GameState, monopoly: Monopoly, b: Balance): string {
  const cards = [bankruptcyCard(s, rival, b), monopolyCard(s, rival, monopoly, b), ipoCard(s, rival, b), buyoutCard(s, rival, b)];
  return `
    <div class="modal wide">
      <h2>Quatre façons de gagner</h2>
      <p>Les mêmes règles pour vous et pour lui. La première atteinte met fin à la partie.</p>
      <div class="offers victories">
        ${cards.map(({ type, rule, mine, his }) => `<section><h3>${VICTORY_LABEL[type]}</h3><p>${rule}</p>${mine}<p class="his">Concurrent : ${his}</p></section>`).join('')}
      </div>
      <div class="options"><button data-close>Fermer</button></div>
    </div>
  `;
}

/** Victoires en marche, celles du joueur et celles du concurrent, pour le bandeau. */
export function runningVictories(s: GameState, rival: GameState, monopoly: Monopoly, b: Balance): { mine: boolean; text: string }[] {
  const lines: { mine: boolean; text: string }[] = [];
  const add = (mine: boolean, title: string, text: string): void => void lines.push({ mine, text: `<strong>${title}</strong> ${text}` });
  for (const [mine, { listing, bid }] of [[true, s], [false, rival]] as const) {
    if (monopoly && mine === (monopoly.side === 'player')) add(mine, mine ? 'Votre monopole' : 'Son monopole', `victoire dans ${monopolyLeft(monopoly, b)}`);
    if (listing) add(mine, mine ? 'Vous êtes en bourse' : 'Il est en bourse', `${listingText(listing)}`);
    if (bid) add(mine, mine ? 'Vous le rachetez' : 'Il vous rachète', `signature dans ${clock(bid.leftSec)}`);
  }
  return lines;
}

/** Une victoire manquée : ce qui s'est passé. */
export const setbackText = (type: 'ipo' | 'buyout', mine: boolean): string =>
  type === 'ipo'
    ? mine ? 'Votre cours s’est effondré : vous sortez de la bourse, frais perdus' : 'Son cours s’est effondré : le concurrent sort de la bourse'
    : mine ? 'Votre offre de rachat tombe : le concurrent a trop grossi' : 'Son offre de rachat tombe : vous avez trop grossi';

/** Récit de fin de partie. */
export const endText = (type: VictoryType, won: boolean): string => {
  const texts: Record<VictoryType, [won: string, lost: string]> = {
    bankruptcy: ['Le concurrent a fait faillite.', 'Votre caisse est vide : vous faites faillite.'],
    monopoly: ['Le marché est à vous.', 'Le marché est à lui.'],
    ipo: ['Votre entrée en bourse est un succès.', 'Son entrée en bourse est un succès.'],
    buyout: ['Vous avez racheté votre concurrent.', 'Le concurrent a racheté votre entreprise.'],
  };
  return texts[type][won ? 0 : 1];
};
