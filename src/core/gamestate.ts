import type { Balance } from '../config/balance';
import type { Age } from './ages';
import type { Amenity } from './amenity';
import type { Client } from './client';
import { createEmployee, type Employee } from './employee';
import type { Loan, Round } from './funding';
import { createOffice, type Office } from './office';
import type { Resources } from './resources';
import type { AttackType, IncidentType, ZoneType } from './types';
import type { Zone } from './zone';

export interface Flags {
  mvpLaunched: boolean;
  /** Niveau d'amélioration du MVP : 0 = base (revenu défini par le type SaaS/AI),
   *  jusqu'à balance.product.upgrades.length. Chaque palier acquis ajoute son
   *  bonus au revenu par versement (cumulatif). */
  mvpUpgradeLevel: number;
  /** Nouvelles versions du produit déjà sorties : chacune fait venir des clients toute seule. */
  versions: number;
}

/** Coups bas dont l'effet dure un moment. */
export type LastingAttack = Extract<AttackType, 'brandBid' | 'lawsuit' | 'smear' | 'fakeDemos'>;

/** Tout ce dont l'effet dure un moment : imprévus et coups bas. */
export type LastingEffect = Extract<IncidentType, 'outage' | 'priceWar' | 'boom'> | LastingAttack;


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
  /** Âge atteint : il décide de ce qu'on peut acheter (voir ages.ts). */
  age: Age;
  /** Levées de fonds conclues : leurs parts s'ajoutent, pour toujours. */
  rounds: Round[];
  /** Prêt bancaire en cours. */
  loan: Loan | null;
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
  /** Progression fractionnaire vers le prochain client acquis. */
  clientAccrual: number;
  /** Temps écoulé dans le cycle de facturation courant (secondes). */
  billingTimerSec: number;
  /** Temps écoulé depuis la dernière pulsation de paie (secondes). */
  payrollTimerSec: number;
  /** Secondes restantes de chaque effet en cours (0 = aucun). */
  effects: Record<LastingEffect, number>;
  /** Travail qui reste aux RH avant de pouvoir mener une autre promotion (secondes d'un poste). */
  promotionSec: number;
  /** Mesures achetées contre les coups bas. */
  measures: AttackType[];
  /** Clients qui viennent d'être détournés vers le concurrent, en attente de transfert. */
  divertedClients: Client[];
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
  employees[0].isCeo = true;

  return {
    age: 'garage',
    rounds: [],
    loan: null,
    office,
    zones: [],
    amenities: [],
    employees,
    departures: [],
    clients: [],
    resources: { cash: balance.resources.startingCash, tech: 0, brand: 0 },
    flags: { mvpLaunched: false, mvpUpgradeLevel: 0, versions: 0 },
    mvpRevenuePerPayment: 0,
    clientAccrual: 0,
    billingTimerSec: 0,
    payrollTimerSec: 0,
    effects: { outage: 0, priceWar: 0, boom: 0, brandBid: 0, lawsuit: 0, smear: 0, fakeDemos: 0 },
    promotionSec: 0,
    measures: [],
    divertedClients: [],
    elapsedSec: 0,
    paused: false,
    gameOver: false,
    gameOverReason: null,
    nextZoneId: 1,
    nextEmployeeId: balance.start.cofounders + 1,
    nextClientId: 1,
  };
}
