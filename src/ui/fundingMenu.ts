import type { Balance } from '../config/balance';
import { AGE_LABEL, ageBlocker, nextAge } from '../core/ages';
import { firstLoanAge, loanBlocker, loanNeeds, loanTerms, roundBlocker, roundNeeds, roundOffer, type Need } from '../core/funding';
import type { GameState } from '../core/gamestate';
import { clientPrice, effectiveRevenuePerPayment } from '../core/selectors';
import { FUNDING_LABEL } from './ageText';
import { money, percent, price } from './format';

const NEED_LABEL: Record<Need['kind'], string> = { finance: 'Équipe Finance', clients: 'Clients', tech: 'TECH' };

const needHtml = ({ kind, required, owned }: Need): string => {
  const met = owned >= required;
  const count = kind === 'finance' ? (met ? 'oui' : 'aucune') : `${owned} / ${required}`;
  return `<li class="${met ? 'met' : ''}">${NEED_LABEL[kind]}<b>${count}</b></li>`;
};

/** Ce qu'on reçoit, ce que ça coûte, et ce que garde l'entreprise sur chaque client. */
function dealHtml(s: GameState, cash: number, taker: string, share: number, until: string, needs: Need[], b: Balance): string {
  const now = effectiveRevenuePerPayment(s, b);
  return `<dl class="deal">
      <dt>Vous recevez</dt><dd class="good">+${money(cash)}</dd>
      <dt>${taker}</dt><dd class="bad">${percent(share)} de ce que paie chaque client<small>${until}</small></dd>
      ${s.flags.mvpLaunched ? `<dt>Un client vous rapporte</dt><dd>${price(now)} → ${price(now - clientPrice(s, b) * share)} par versement</dd>` : ''}
    </dl>
    <h3>Conditions</h3>
    <ul class="needs">${needs.map(needHtml).join('')}</ul>`;
}

/** Bouton de signature. S'il est bloqué, la condition qui manque est en rouge juste au-dessus. */
const signHtml = (id: string, label: string, blocked: boolean): string =>
  `<button id="${id}" class="zone-fin" ${blocked ? 'disabled' : ''}>${label}</button>`;

function roundHtml(s: GameState, b: Balance): string {
  const offer = roundOffer(s, b);
  const next = nextAge(s);
  if (!offer) {
    const later = next ? `${FUNDING_LABEL[next]} : dès l’${AGE_LABEL[next]}.` : 'C’était la dernière.';
    return `<h3>Levée de fonds</h3><p data-part="round-done">${FUNDING_LABEL[s.age]} signée. ${later}</p>`;
  }
  const end = next ? `<p>N’existe que pendant l’${AGE_LABEL[s.age]}.</p>` : '';
  return `<h3>Levée de fonds : ${FUNDING_LABEL[s.age]}</h3>
    <div data-part="round">${dealHtml(s, offer.cash, 'Les investisseurs prennent', offer.share, 'jusqu’à la fin de la partie', roundNeeds(s, b), b)}</div>
    ${end}
    <div data-part="round-sign">${signHtml('fund-sign', 'Signer', s.paused || roundBlocker(s, b) !== null)}</div>`;
}

function loanHtml(s: GameState, cash: number, b: Balance): string {
  const { loanMax } = b.ages[s.age];
  const title = '<h3>Prêt bancaire</h3>';
  if (loanMax === 0) return `${title}<p data-part="loan-later">${ageBlocker(s, firstLoanAge(b))}, avec une équipe Finance.</p>`;
  if (s.loan) {
    const { share, due } = s.loan;
    const total = Math.round(s.loan.cash * (1 + share));
    return `${title}<div data-part="loan-running">
      <dl class="deal">
        <dt>Emprunté</dt><dd>${money(s.loan.cash)}</dd>
        <dt>La banque prend</dt><dd class="bad">${percent(share)} de ce que paie chaque client</dd>
        <dt>Reste à rembourser</dt><dd>${money(due)} sur ${money(total)}</dd>
      </dl>
      <div class="gauge"><div style="width:${((1 - due / total) * 100).toFixed(1)}%"></div></div>
      <p>Un seul prêt à la fois.</p>
    </div>`;
  }
  const { share, due } = loanTerms(s, cash, b);
  return `${title}
    <label class="amount">Montant demandé<input id="loan-cash" type="range" min="${b.loans.min}" max="${loanMax}" step="${b.loans.step}" value="${cash}"></label>
    <div class="ends"><span>${money(b.loans.min)}</span><span>${money(loanMax)}</span></div>
    <div data-part="loan">${dealHtml(s, cash, 'La banque prend', share, `jusqu’à ${money(due)} remboursés`, loanNeeds(s, cash, b), b)}</div>
    <div data-part="loan-sign">${signHtml('loan-sign', 'Emprunter', s.paused || loanBlocker(s, cash, b) !== null)}</div>`;
}

/** Le menu Financement. Ce qui bouge avec la partie est dans des `data-part` : le curseur, lui, reste
 *  en place sous le doigt. `loanCash` : montant choisi au curseur. */
export function fundingHtml(s: GameState, loanCash: number, b: Balance): string {
  const past = s.rounds.map((r) => `<li>${FUNDING_LABEL[r.age]} : ${money(r.cash)} reçus, ${percent(r.share)} de ce que paie chaque client</li>`);
  return `
    <div class="modal wide">
      <h2>Financement</h2>
      <div class="offers">
        <section>${roundHtml(s, b)}</section>
        <section>${loanHtml(s, loanCash, b)}</section>
      </div>
      ${past.length > 0 ? `<h3>Déjà levé</h3><ul class="past">${past.join('')}</ul>` : ''}
      <div class="options"><button id="fund-close">Fermer</button></div>
    </div>
  `;
}
