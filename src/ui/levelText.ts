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
  veryEasy: 'Il hésite, laisse dormir son CASH et n’achète un étage qu’après vous. Rares coups bas.',
  easy: 'Il joue lentement, n’achète un étage qu’après vous et débauche vos équipes.',
  normal: 'Il suit son propre plan. Procès, fausses démos : il commence à vous gêner.',
  hard: 'Il enchaîne vite et fait monter ses équipes en grade. Tous les coups sont permis, piratage compris.',
  veryHard: 'Il investit sans temps mort et frappe souvent, là où vous êtes le plus faible.',
};
