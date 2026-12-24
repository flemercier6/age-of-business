import type { RivalLevel } from '../config/balance';

/** Niveaux de difficulté, du plus facile au plus coriace. */
export const LEVELS: RivalLevel[] = ['veryEasy', 'easy', 'normal', 'hard', 'veryHard'];

export const LEVEL_LABEL: Record<RivalLevel, string> = {
  veryEasy: 'Très facile',
  easy: 'Facile',
  normal: 'Moyen',
  hard: 'Difficile',
  veryHard: 'Très difficile',
};

export const LEVEL_STYLE: Record<RivalLevel, string> = {
  veryEasy: 'Il hésite, laisse dormir son CASH et n’achète un étage qu’après vous.',
  easy: 'Il joue lentement et n’achète un étage qu’après vous.',
  normal: 'Il suit son propre plan, sans vous attendre.',
  hard: 'Il enchaîne vite, mise sur le Marketing et soigne son équipe.',
  veryHard: 'Il investit sans temps mort, empile le Marketing et recrute des Head of.',
};
