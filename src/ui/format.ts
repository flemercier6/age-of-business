/** Durée de présence probable, arrondie : "45 s", "8 min". */
export function formatStay(sec: number): string {
  return sec < 60 ? `${Math.round(sec)} s` : `${Math.round(sec / 60)} min`;
}

/** « 1 case », « 3 cases », « 2 bureaux ». */
export const plural = (n: number, word: string, many = `${word}s`): string => `${n} ${n > 1 ? many : word}`;

/** Montant arrondi, milliers séparés : « 25 000 $ ». */
export const money = (amount: number): string => `${Math.round(amount).toLocaleString('fr-FR')} $`;

/** Prix unitaire, avec ses centimes s'il en a : « 12 $ », « 10,20 $ ». */
export const price = (amount: number): string =>
  `${amount.toLocaleString('fr-FR', { minimumFractionDigits: Number.isInteger(amount) ? 0 : 2, maximumFractionDigits: 2 })} $`;

/** Part en pourcentage : 0.25 → « 25 % ». */
export const percent = (share: number): string => `${Math.round(share * 100)}\u00a0%`;
