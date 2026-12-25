import type { Balance } from '../config/balance';
import type { GameState } from './gamestate';

/**
 * Les quatre âges d'une entreprise, comme dans Age of Empires : on passe au suivant en
 * payant du CASH, de la TECH et de la BRAND, et il ouvre de nouveaux étages, équipements,
 * profils et financements. Ce que chacun coûte et permet est dans balance.ts.
 */
export type Age = 'garage' | 'startup' | 'scaleup' | 'corpo';
export const AGES: readonly Age[] = ['garage', 'startup', 'scaleup', 'corpo'];

export const AGE_LABEL: Record<Age, string> = {
  garage: 'Age of Garage',
  startup: 'Age of Startup',
  scaleup: 'Age of Scale-up',
  corpo: 'Age of Corpo',
};

/** Levée de fonds conclue : le CASH reçu, et la part de ce que paie chaque client promise en échange. */
export interface Round {
  age: Age;
  cash: number;
  share: number;
}

/** Vrai si l'entreprise a atteint cet âge, ou l'a dépassé. */
export function reached(s: GameState, age: Age): boolean {
  return AGES.indexOf(s.age) >= AGES.indexOf(age);
}

/** Ce qui bloque un achat réservé à un âge plus avancé, ou null. */
export function ageBlocker(s: GameState, age: Age): string | null {
  return reached(s, age) ? null : `Dès l’${AGE_LABEL[age]}`;
}

/** L'âge suivant, ou null au dernier. */
export function nextAge(s: GameState): Age | null {
  return AGES[AGES.indexOf(s.age) + 1] ?? null;
}

/** Ce qui empêche de passer à l'âge suivant, ou null si c'est possible. */
export function advanceBlocker(s: GameState, b: Balance): string | null {
  const next = nextAge(s);
  if (!next) return 'Dernier âge atteint';
  const { cash, tech, brand } = b.ages[next];
  if (s.resources.cash < cash) return 'CASH insuffisant';
  if (s.resources.tech < tech) return 'TECH insuffisante';
  return s.resources.brand < brand ? 'BRAND insuffisante' : null;
}
