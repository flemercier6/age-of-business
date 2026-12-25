import { AGES, AGE_LABEL, type Age } from './ages';
import type { GameState } from './gamestate';
import { staffed } from './selectors';

/** Une condition à remplir (financement, bourse, rachat...), et où l'on en est. */
export interface Need {
  kind: 'age' | 'finance' | 'clients' | 'tech' | 'brand' | 'cash' | 'share';
  /** Pour un âge : son rang. Pour une part de marché : de 0 à 1. */
  required: number;
  owned: number;
}

export const isMet = (need: Need): boolean => need.owned >= need.required;

export const ageNeed = (s: GameState, age: Age): Need => ({ kind: 'age', required: AGES.indexOf(age), owned: AGES.indexOf(s.age) });
export const financeNeed = (s: GameState, required: number): Need => ({ kind: 'finance', required, owned: staffed(s, 'finance') });
export const clientsNeed = (s: GameState, required: number): Need => ({ kind: 'clients', required, owned: s.clients.length });
export const stockNeed = (s: GameState, kind: 'tech' | 'brand' | 'cash', required: number): Need => ({
  kind,
  required,
  owned: Math.floor(s.resources[kind]),
});

/** Première condition qui manque, en clair, ou null si toutes sont remplies. */
export function needBlocker(needs: Need[]): string | null {
  const missing = needs.find((need) => !isMet(need));
  if (!missing) return null;
  const { kind, required } = missing;
  switch (kind) {
    case 'age':
      return `Dès l’${AGE_LABEL[AGES[required]]}`;
    case 'finance':
      return required > 1 ? `Il faut ${required} personnes en Finance` : 'Il faut une équipe Finance';
    case 'clients':
      return `Il faut ${required} clients`;
    case 'share':
      return `Il faut ${Math.round(required * 100)} % du marché`;
    case 'cash':
      return 'CASH insuffisant';
    default:
      return `Il faut ${required} ${kind.toUpperCase()}`;
  }
}
