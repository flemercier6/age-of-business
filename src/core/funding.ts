import type { Balance } from '../config/balance';
import { AGES, ageBlocker, reached, type Age } from './ages';
import type { GameState } from './gamestate';
import { financeCut, staffed } from './selectors';

/** Levée de fonds conclue : le CASH reçu, et la part de ce que paie chaque client promise en échange,
 *  jusqu'à la fin de la partie. */
export interface Round {
  age: Age;
  cash: number;
  share: number;
}

/** Prêt en cours : la banque prend `share` de ce que paie chaque client tant que `due` n'est pas nul. */
export interface Loan {
  cash: number;
  share: number;
  due: number;
}

/** Une condition pour obtenir un financement, et où l'on en est. */
export interface Need {
  kind: 'finance' | 'clients' | 'tech';
  required: number;
  owned: number;
}

const isMet = (need: Need): boolean => need.owned >= need.required;

function needBlocker(needs: Need[]): string | null {
  const missing = needs.find((need) => !isMet(need));
  if (!missing) return null;
  if (missing.kind === 'finance') return 'Il faut une équipe Finance';
  return missing.kind === 'clients' ? `Il faut ${missing.required} clients` : `Il faut ${missing.required} TECH`;
}

/** Une équipe Finance négocie, dès que ce pôle existe. Avant, le CEO s'en charge. */
function financeNeed(s: GameState, b: Balance): Need[] {
  return reached(s, b.zones.finance.age) ? [{ kind: 'finance', required: 1, owned: staffed(s, 'finance') }] : [];
}

/** Part négociée par la Finance, au pour cent près. */
const negotiated = (s: GameState, share: number, b: Balance): number =>
  Math.round(share * (1 - financeCut(s, 'shareCut', b)) * 100) / 100;

/** Levée de fonds de cet âge, aux conditions que la Finance obtient ; null si elle est déjà faite. */
export function roundOffer(s: GameState, b: Balance): { cash: number; share: number } | null {
  const { cash, share } = b.ages[s.age].funding;
  return s.rounds.some((round) => round.age === s.age) ? null : { cash, share: negotiated(s, share, b) };
}

/** Ce que les investisseurs veulent voir avant de signer. */
export function roundNeeds(s: GameState, b: Balance): Need[] {
  const { clients, tech } = b.ages[s.age].funding;
  return [
    ...financeNeed(s, b),
    { kind: 'clients', required: clients, owned: s.clients.length },
    { kind: 'tech', required: tech, owned: Math.floor(s.resources.tech) },
  ];
}

/** Ce qui empêche de lever des fonds, ou null si c'est possible. */
export function roundBlocker(s: GameState, b: Balance): string | null {
  return roundOffer(s, b) ? needBlocker(roundNeeds(s, b)) : 'Déjà levée à cet âge';
}

/** Âge où la banque commence à prêter. */
export const firstLoanAge = (b: Balance): Age => AGES.find((age) => b.ages[age].loanMax > 0)!;

/**
 * Conditions d'un prêt. L'intérêt baisse quand le montant monte : `interest.smallest` pour le plus
 * petit prêt, `interest.largest` pour le plus gros du jeu. Il compte deux fois : c'est la part que
 * la banque prend sur chaque client, et ce qu'elle veut en plus du montant prêté.
 */
export function loanTerms(s: GameState, cash: number, b: Balance): Loan {
  const { min, interest } = b.loans;
  const biggest = Math.max(...AGES.map((age) => b.ages[age].loanMax));
  const size = Math.log(cash / min) / Math.log(biggest / min);
  const share = negotiated(s, interest.smallest + (interest.largest - interest.smallest) * size, b);
  return { cash, share, due: Math.round(cash * (1 + share)) };
}

/** Ce que la banque veut voir avant de prêter ce montant : des clients qui paient, en proportion. */
export function loanNeeds(s: GameState, cash: number, b: Balance): Need[] {
  return [...financeNeed(s, b), { kind: 'clients', required: Math.ceil(cash / b.loans.cashPerClient), owned: s.clients.length }];
}

/** Ce qui empêche d'emprunter ce montant, ou null si c'est possible. */
export function loanBlocker(s: GameState, cash: number, b: Balance): string | null {
  const { loanMax } = b.ages[s.age];
  if (loanMax === 0) return ageBlocker(s, firstLoanAge(b));
  if (s.loan) return 'Un seul prêt à la fois';
  if (!(cash >= b.loans.min && cash <= loanMax)) return 'Montant refusé';
  return needBlocker(loanNeeds(s, cash, b));
}
