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
  easy: 'Il joue lentement et investit tard. Quelques coups bas.',
  normal: 'Il suit son propre plan, emprunte peu et vous gêne souvent.',
  hard: 'Ses équipes sont bien réparties et il s’endette pour grandir. Tous les coups sont permis, piratage compris.',
  veryHard: 'Il ne perd pas une seconde, retient ce qui marche contre vous et frappe sans relâche. Très peu de joueurs le battront.',
};
