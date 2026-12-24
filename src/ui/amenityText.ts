import type { Balance } from '../config/balance';
import type { AmenityType } from '../core/types';

export const AMENITY_LABEL: Record<AmenityType, string> = {
  coffee: 'Coin café',
  arcade: 'Bornes d’arcade',
  pingPong: 'Ping-pong',
  lounge: 'Salon',
  kitchen: 'Cuisine',
  phoneBox: 'Cabines téléphoniques',
  meetingRoom: 'Salle de réunion',
  amphi: 'Amphi',
  servers: 'Serveurs',
};

/** Effet d'un aménagement : « humeur +0.4 », « Sales +10 % », « Engineering +50 % · −1 $/s ». */
export function amenityEffect(type: AmenityType, poleLabel: string, b: Balance): string {
  const { mood, output, reach, cashPerSec } = b.amenities[type];
  if (mood > 0) return `humeur +${mood}`;
  const boost = `${reach === 'company' ? 'toute l’entreprise' : poleLabel} +${Math.round(output * 100)} %`;
  return cashPerSec > 0 ? `${boost} · −${cashPerSec} $/s` : boost;
}
