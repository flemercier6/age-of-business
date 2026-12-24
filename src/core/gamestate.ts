import type { Balance } from '../config/balance';
import type { Amenity } from './amenity';
import type { Client } from './client';
import { createEmployee, type Employee } from './employee';
import { createOffice, type Office } from './office';
import type { Resources } from './resources';
import type { IncidentType, ZoneType } from './types';
import type { Zone } from './zone';

export interface Flags {
  mvpLaunched: boolean;
  /** Niveau d'amélioration du MVP : 0 = base (revenu défini par le type SaaS/AI),
   *  jusqu'à balance.product.upgrades.length. Chaque palier acquis ajoute son
   *  bonus au revenu par versement (cumulatif). */
  mvpUpgradeLevel: number;
}

/** Imprévus dont l'effet dure un moment. */
export type LastingIncident = Extract<IncidentType, 'outage' | 'priceWar' | 'boom'>;

/** Trace d'un départ, pour prévenir le joueur. */
export interface Departure {
  profile: Employee['profile'];
  /** Département quitté, ou null s'il était sur le banc. */
  zoneType: ZoneType | null;
  /** Étage quitté, ou null s'il était sur le banc. */
  floor: number | null;
}

/**
 * État complet du monde. Données pures (sérialisables), aucune référence
 * à Phaser ni aux pixels. Le rendu lit cet état ; les commandes le mutent.
 */
export interface GameState {
  office: Office;
  zones: Zone[];
  amenities: Amenity[];
  employees: Employee[];
  /** Employés partis depuis le début de la partie, du plus ancien au plus récent. */
  departures: Departure[];
  clients: Client[];
  resources: Resources;
  flags: Flags;
  /** CASH reçu par client à chaque versement (défini au choix du MVP, 0 avant). */
  mvpRevenuePerPayment: number;
  /** Progression fractionnaire vers le prochain client acquis (Sales). */
  clientAccrual: number;
  /** Temps écoulé dans le cycle de facturation courant (secondes). */
  billingTimerSec: number;
  /** Temps écoulé depuis la dernière pulsation de paie (secondes). */
  payrollTimerSec: number;
  /** Secondes restantes de chaque imprévu en cours (0 = aucun). */
  effects: Record<LastingIncident, number>;
  /** Temps de survie écoulé (secondes). */
  elapsedSec: number;
  /** Pause d'observation : la simulation s'arrête, aucun ordre accepté. */
  paused: boolean;
  gameOver: boolean;
  gameOverReason: string | null;
  /** Compteurs d'identifiants. */
  nextZoneId: number; // zones et aménagements
  nextEmployeeId: number;
  nextClientId: number;
}

export function createInitialState(balance: Balance): GameState {
  const office = createOffice('garage', balance);

  const employees: Employee[] = [];
  for (let i = 0; i < balance.start.cofounders; i++) {
    // Les employés de départ sont des cofounders (couleur distinctive).
    employees.push(createEmployee(i + 1, balance.employee.salaryPerSec, balance.happiness.max, true, 1.0, 'cofounder'));
  }

  return {
    office,
    zones: [],
    amenities: [],
    employees,
    departures: [],
    clients: [],
    resources: { cash: balance.resources.startingCash, tech: 0, brand: 0 },
    flags: { mvpLaunched: false, mvpUpgradeLevel: 0 },
    mvpRevenuePerPayment: 0,
    clientAccrual: 0,
    billingTimerSec: 0,
    payrollTimerSec: 0,
    effects: { outage: 0, priceWar: 0, boom: 0 },
    elapsedSec: 0,
    paused: false,
    gameOver: false,
    gameOverReason: null,
    nextZoneId: 1,
    nextEmployeeId: balance.start.cofounders + 1,
    nextClientId: 1,
  };
}
