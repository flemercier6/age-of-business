import type { Balance } from '../config/balance';
import { AGES, type Age } from '../core/ages';
import type { AmenityType, AttackType, EmployeeProfile, ZoneType } from '../core/types';
import { AMENITY_LABEL } from './amenityText';
import { ATTACK_LABEL, MEASURE_LABEL } from './attackText';
import { money } from './format';
import { POLE } from './poleText';
import { VICTORY_LABEL } from './victoryMenu';

/** Nom de la levée de fonds de chaque âge. */
export const FUNDING_LABEL: Record<Age, string> = { garage: 'Seed', startup: 'Série A', scaleup: 'Série B', corpo: 'Série C' };

/** Emblème d'un âge, rendu par tools/art/ages.py. */
export const emblemHtml = (age: Age): string => `<img class="emblem" src="assets/age_${age}.webp" alt="">`;

export interface AgePrice {
  cash: number;
  tech: number;
  brand: number;
}

/** Prix d'un âge, chaque ressource grisée ou verte selon qu'on en a assez : « 1 500 $ · 30 TECH · 8 BRAND ». */
export function agePriceHtml({ cash, tech, brand }: AgePrice, owned: AgePrice): string {
  const part = (text: string, ok: boolean): string => `<span class="${ok ? 'enough' : 'short'}">${text}</span>`;
  return [
    part(money(cash), owned.cash >= cash),
    part(`${tech} TECH`, owned.tech >= tech),
    part(`${brand} BRAND`, owned.brand >= brand),
  ].join(' · ');
}

const PROFILE: Record<EmployeeProfile, string> = { stagiaire: 'Stagiaires', manager: 'Managers', headOf: 'Head of' };

/** Tout ce qu'un âge ouvre, lu dans balance.ts : le menu ne peut pas mentir. */
export function ageUnlocks(age: Age, b: Balance): string[] {
  const { floors, loanMax } = b.ages[age];
  const opens = <K extends string>(table: Record<K, { age: Age }>): K[] => (Object.keys(table) as K[]).filter((key) => table[key].age === age);
  const before = b.ages[AGES[Math.max(0, AGES.indexOf(age) - 1)]].floors;
  const list: string[] = [];
  if (floors === 0) list.push(`Un garage de ${b.offices.garage.floors[0].headcount} places`);
  else list.push(before === 0 ? `L’immeuble, ${floors} étages` : `Jusqu’à ${floors} étages`);
  const poles = opens<ZoneType>(b.zones).map((type) => POLE[type].label);
  if (poles.length > 0) list.push(`Pôles ${poles.join(', ')}`);
  if (floors === 0) list.push('Le MVP');
  list.push(`Levée de fonds : ${FUNDING_LABEL[age]}`);
  if (loanMax > 0) list.push(`Prêts jusqu’à ${money(loanMax)}`);
  list.push(...opens<EmployeeProfile>(b.profiles).map((p) => PROFILE[p]));
  b.product.upgrades.forEach((u, i) => u.age === age && list.push(`Produit : palier ${i + 1}`));
  if (b.product.versions.age === age) list.push('Nouvelles versions du produit');
  list.push(...opens<AmenityType>(b.amenities).map((a) => AMENITY_LABEL[a]));
  const measures = opens<AttackType>(b.rivalry.measures).map((m) => MEASURE_LABEL[m]);
  if (measures.length > 0) list.push(`Protections : ${measures.join(', ')}`);
  const attacks = opens<AttackType>(b.rivalry.attacks).map((a) => ATTACK_LABEL[a]);
  if (attacks.length > 0) list.push(`Attaques : ${attacks.join(', ')}`);
  const { ipo, buyout } = b.victory;
  const victories = opens({ ipo, buyout }).map((v) => VICTORY_LABEL[v]);
  if (victories.length > 0) list.push(`Victoires : ${victories.join(', ')}`);
  return list;
}
