import type { RivalLevel } from './config/balance';
import type { Race } from './core/race';

/**
 * Partie en cours, gardée dans le navigateur : une partie dure 30 à 60 minutes, un
 * rechargement ne doit pas la perdre. Changer `VERSION` quand la forme de `Race` ou
 * l'équilibrage change trop pour reprendre une ancienne partie.
 */
const VERSION = 10;
const RACE_KEY = 'aob-race';
const LEVEL_KEY = 'aob-level';

/** Le stockage peut être plein ou interdit (navigation privée) : on joue alors sans. */
function attempt<T>(action: () => T): T | null {
  try {
    return action();
  } catch {
    return null;
  }
}

export function saveRace(race: Race): void {
  attempt(() => localStorage.setItem(RACE_KEY, JSON.stringify({ version: VERSION, race })));
}

export function loadRace(): Race | null {
  return attempt(() => {
    const saved = JSON.parse(localStorage.getItem(RACE_KEY) ?? 'null');
    return saved?.version === VERSION ? (saved.race as Race) : null;
  });
}

export function clearRace(): void {
  attempt(() => localStorage.removeItem(RACE_KEY));
}

export function saveLevel(level: RivalLevel): void {
  attempt(() => localStorage.setItem(LEVEL_KEY, level));
}

/** Dernier niveau joué, tel qu'enregistré. */
export function loadLevel(): string | null {
  return attempt(() => localStorage.getItem(LEVEL_KEY));
}
