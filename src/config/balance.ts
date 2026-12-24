/**
 * ============================================================================
 *  BALANCE — Fichier UNIQUE de toutes les valeurs numériques du jeu.
 * ============================================================================
 *  Règle : AUCUN nombre "magique" ailleurs dans le code. Tout l'équilibrage
 *  du jeu se fait en itérant sur ce seul fichier.
 *
 *  Toutes les valeurs "par seconde" sont appliquées via tick(state, dt) où dt
 *  est exprimé en SECONDES (le pas de simulation est défini ci-dessous).
 * ============================================================================
 */
export const BALANCE = {
  /** Boucle de simulation. */
  simulation: {
    /** Pas de temps fixe de la simulation, en millisecondes.
     *  Petit = plus fluide / déterministe ; on accumule le delta réel. */
    fixedStepMs: 100,
  },

  /** Ressources de départ et économie globale. */
  resources: {
    /** CASH au démarrage. Game over si CASH <= 0 ("Faillite"). */
    startingCash: 10000,
  },

  /**
   * Revenu : les clients ne paient PAS en continu, mais par "versements"
   * périodiques. C'est la SEULE source de revenu du jeu.
   */
  revenue: {
    /** Période entre deux versements (secondes). */
    billingCycleSec: 10,
  },

  /**
   * Cycle de vie d'un client : à l'acquisition il tire un nombre aléatoire de
   * versements (récurrence) dans [minPayments, maxPayments]. À chaque versement
   * ce compteur décroît ; à 0 le client part (churn) et ne rapporte plus.
   */
  clientLifecycle: {
    minPayments: 1,
    maxPayments: 10,
  },

  /** Employés (cofounders — coût uniquement à l'achat, aucun salaire récurrent). */
  employee: {
    salaryPerSec: 0,
  },

  /**
   * Paie : cycle conservé mais avec salaires à 0 — la mécanique reste en place
   * si on veut réintroduire des salaires plus tard.
   */
  payroll: {
    cycleSec: 30,
  },

  /**
   * Profils de recrutement disponibles depuis les départements.
   * Chaque recrue est directement assignée à la zone depuis laquelle on recrute.
   */
  profiles: {
    stagiaire: {
      cashCost: 150,
      brandCost: 0,
      salaryPerSec: 0,
      /** La zone produit à demi-vitesse. */
      productionMultiplier: 0.5,
      /** Durée moyenne avant son départ, à un bonheur de 3/5 (voir `happiness`). */
      staySec: 180,
    },
    manager: {
      cashCost: 400,
      brandCost: 0,
      salaryPerSec: 0,
      /** Production nominale. */
      productionMultiplier: 1.0,
      staySec: 480,
    },
    headOf: {
      cashCost: 900,
      /** Coût additionnel en BRAND (réputation nécessaire pour attirer le talent). */
      brandCost: 15,
      salaryPerSec: 0,
      /** La zone produit au double du rythme nominal. */
      productionMultiplier: 2.0,
      staySec: 960,
    },
  },

  /**
   * Bonheur : de 1 (furieux) à 5 (ravi) pour chaque recrue. Un départ est tiré
   * au hasard en continu ; il est d'autant plus rapide que le bonheur est bas,
   * et d'autant plus lent que le profil est élevé (`profiles.*.staySec`).
   * Les cofondateurs ne partent pas : c'est leur entreprise.
   */
  happiness: {
    max: 5,
    /** Bonheur à l'embauche. */
    start: 4,
    /** Niveaux perdus par seconde : l'usure au travail, l'ennui sur le banc. */
    lossPerSecWorking: 1 / 120,
    lossPerSecOnBench: 1 / 30,
    /** Vitesse de départ aux niveaux 1, 2, 3, 4 et 5 (2 = part deux fois plus vite),
     *  progressive entre deux niveaux. */
    leaveSpeed: [4, 2, 1, 0.5, 0.25],
    /** Team building : remonte le bonheur de toute l'équipe d'un coup. */
    teamBuilding: { costPerEmployee: 100, gain: 2 },
  },

  /**
   * Aménagements : posés sur des cases libres d'un pôle, à la place de postes.
   * - `size`       : [rangées, colonnes] occupées, d'un seul tenant dans un pôle ;
   * - `mood`       : niveaux d'humeur en plus pour toute l'équipe ;
   * - `output`     : part de production en plus, pour ceux que désigne `reach` ;
   * - `reach`      : 'all' = toute l'entreprise, 'pole' = le pôle qui l'accueille,
   *                  'engineering' = l'Engineering, seul pôle où il se construit ;
   * - `unique`     : un seul exemplaire (par pôle quand l'effet s'y limite), sinon autant
   *                  qu'on veut, dans la limite des cases libres ;
   * - `cashPerSec` : coût de fonctionnement, en continu dès la mise en service.
   */
  amenities: {
    coffee: { cost: 200, cashPerSec: 0, size: [1, 1], mood: 0.4, output: 0, reach: 'all', unique: true },
    arcade: { cost: 350, cashPerSec: 0, size: [1, 1], mood: 0.5, output: 0, reach: 'all', unique: true },
    pingPong: { cost: 500, cashPerSec: 0, size: [1, 1], mood: 0.6, output: 0, reach: 'all', unique: true },
    lounge: { cost: 800, cashPerSec: 0, size: [1, 1], mood: 0.8, output: 0, reach: 'all', unique: true },
    kitchen: { cost: 1200, cashPerSec: 0, size: [1, 1], mood: 1, output: 0, reach: 'all', unique: true },
    phoneBox: { cost: 400, cashPerSec: 0, size: [1, 1], mood: 0, output: 0.1, reach: 'pole', unique: true },
    meetingRoom: { cost: 900, cashPerSec: 0, size: [1, 2], mood: 0, output: 0.2, reach: 'pole', unique: true },
    amphi: { cost: 2500, cashPerSec: 0, size: [2, 2], mood: 0, output: 0.25, reach: 'all', unique: true },
    servers: { cost: 400, cashPerSec: 1, size: [1, 1], mood: 0, output: 0.5, reach: 'engineering', unique: false },
  },
  /** Durée des travaux d'un aménagement, en secondes. */
  amenityBuildTimeSec: 20,

  /** Zones de département (1 case = 1 zone = 1 employé max). */
  zones: {
    engineering: {
      buildCost: 250,
      /** Durée de construction en secondes. */
      buildTimeSec: 35,
      /** TECH produite par seconde si un employé y est assigné (1 toutes les 3s). */
      techPerSec: 1 / 3,
    },
    marketing: {
      buildCost: 350,
      buildTimeSec: 35,
      /** BRAND produite par seconde (se stabilise à brandPerSec / brand.erosionPerSec). */
      brandPerSec: 1 / 3,
      cashCostPerSec: 5,
    },
    sales: {
      buildCost: 350,
      buildTimeSec: 35,
      baseClientsPerSec: 1 / 30,
      /** Bonus d'acquisition par point de BRAND, pour TOUS les Sales à la fois. */
      brandMultiplierPerBrand: 0.025,
    },
  },

  /** Options de lancement du MVP (choix exclusif, irréversible). */
  product: {
    mvpSaaS: {
      techCost: 30,
      cashCost: 200,
      /** CASH reçu d'un client à chaque versement. */
      revenuePerPayment: 10,
    },
    mvpAI: {
      techCost: 100,
      cashCost: 500,
      revenuePerPayment: 20,
    },
    /**
     * Paliers d'amélioration du MVP — accessibles via le menu d'une zone
     * Engineering (occupée OU en mode recrutement). Chaque palier coûte de la
     * TECH et ajoute un BONUS PERMANENT et CUMULATIF au montant payé par
     * chaque client à chaque versement, par-dessus le revenu du MVP choisi
     * (SaaS ou AI). Un palier ne se débloque QUE si le précédent est validé,
     * et il faut que le MVP soit déjà lancé.
     */
    upgrades: [
      { techCost: 80, revenuePerPaymentBonus: 2 },
      { techCost: 150, revenuePerPaymentBonus: 5 },
      { techCost: 250, revenuePerPaymentBonus: 10 },
    ],
  },

  /** Réputation (BRAND). */
  brand: {
    /** Part de la BRAND qui s'use chaque seconde, avec ou sans Marketing. */
    erosionPerSec: 1 / 60,
    /** Plafond de BRAND. */
    max: 100,
  },

  /**
   * Bureaux (V1 : 2 niveaux). L'ESPACE vient DU BUREAU : c'est le nombre de cases
   * de ses pôles, chacune prise par un poste ou par un aménagement.
   * On indexe par niveau ('garage' | 'office') ; relocateCost est à part.
   *
   * `plan` : une chaîne par rangée, une lettre par case. Chaque case appartient
   * à un pôle et ne reçoit que des postes de ce pôle.
   *   E = Engineering, M = Marketing, S = Sales, . = allée (rien à construire)
   * Les tapis sont des images pré-rendues : après une modification, relancer
   * `tools/art/render.py room carpet` (il lit ce plan).
   */
  offices: {
    garage: {
      plan: ['SS', 'EM'],
    },
    office: {
      plan: ['SSSSS', 'SSSSS', '.....', 'EE.MM', 'EE.MM'],
    },
    /** Coût CASH du "Déménager" (Garage -> Bureau). Les postes rejoignent leur pôle. */
    relocateCost: 4000,
  },

  /** État initial de la partie. */
  start: {
    /** Nombre de cofounders non assignés au démarrage. */
    cofounders: 2,
  },

  /** Course contre l'IA. */
  competition: {
    /** Premier à atteindre ce nombre de clients actifs simultanément gagne. */
    winClients: 20,
    /** Concurrent (IA) — il joue avec les mêmes règles et le même CASH que le joueur. */
    ai: {
      /** Temps entre deux décisions (secondes). */
      decisionIntervalSec: 1,
      /**
       * CASH auquel l'IA ne touche jamais : c'est ce qui l'empêche de faire
       * faillite. C'est aussi le réglage de DIFFICULTÉ — plus la réserve est
       * grosse, plus l'IA grandit lentement (victoire médiane en simulation :
       * 300 $ → 10 min 20, 1500 $ → 12 min 30, 3000 $ → 16 min).
       */
      cashReserve: 1500,
      /** Zones Engineering visées ; toutes les autres places vont aux Sales. */
      engineeringZones: 2,
      /** Elle offre un team building quand l'humeur moyenne passe sous ce niveau. */
      teamBuildingBelow: 3,
    },
  },
} as const;

/** Type dérivé de la config — passé explicitement à la logique (testable). */
export type Balance = typeof BALANCE;
