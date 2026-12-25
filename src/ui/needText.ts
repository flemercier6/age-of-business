import { AGES, AGE_LABEL } from '../core/ages';
import { isMet, type Need } from '../core/needs';
import { money, percent } from './format';

const NEED_LABEL: Record<Exclude<Need['kind'], 'age'>, string> = {
  finance: 'Équipe Finance',
  clients: 'Clients',
  tech: 'TECH',
  brand: 'BRAND',
  cash: 'CASH',
  share: 'Part de marché',
};

function progress(need: Need): string {
  const { kind, required, owned } = need;
  if (kind === 'age') return isMet(need) ? 'oui' : 'pas encore';
  if (kind === 'finance' && required === 1) return isMet(need) ? 'oui' : 'aucune';
  const text = kind === 'cash' ? money : kind === 'share' ? percent : (n: number): string => n.toLocaleString('fr-FR');
  return `${text(owned)} / ${text(required)}`;
}

/** Liste de conditions, chacune verte si elle est remplie, rouge sinon. */
export function needsHtml(needs: Need[]): string {
  const row = (need: Need): string => {
    const label = need.kind === 'age' ? AGE_LABEL[AGES[need.required]] : NEED_LABEL[need.kind];
    return `<li class="${isMet(need) ? 'met' : ''}">${label}<b>${progress(need)}</b></li>`;
  };
  return `<ul class="needs">${needs.map(row).join('')}</ul>`;
}
