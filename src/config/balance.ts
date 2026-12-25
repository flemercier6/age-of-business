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

  /**
   * Les quatre âges. On passe au suivant en payant `cash`, `tech` et `brand`, comme dans Age of
   * Empires. Chaque âge ouvre :
   * - `floors`  : étages de l'immeuble qu'on peut posséder en tout (0 = le garage seulement) ;
   * - `funding` : sa levée de fonds, une seule fois et seulement pendant cet âge. `cash` arrive
   *               d'un coup, et `share` de ce que paie chaque client part chez les investisseurs,
   *               jusqu'à la fin. Ils veulent voir `clients` clients et `tech` TECH, qui ne sont
   *               pas dépensés. Dès que le pôle Finance existe, il en faut un pour négocier ;
   * - `loanMax` : le plus gros prêt possible (voir `loans`), toujours moins que la levée du même âge ;
   * - tout ce qui porte son nom dans un champ `age` ci-dessous : pôles, profils, aménagements,
   *   paliers du produit, coups bas et leur parade.
   */
  ages: {
    garage: { cash: 0, tech: 0, brand: 0, floors: 0, funding: { cash: 5000, share: 0.1, clients: 6, tech: 20 }, loanMax: 0 },
    startup: { cash: 1500, tech: 30, brand: 8, floors: 2, funding: { cash: 12000, share: 0.15, clients: 50, tech: 100 }, loanMax: 5000 },
    scaleup: { cash: 6000, tech: 120, brand: 20, floors: 3, funding: { cash: 40000, share: 0.15, clients: 110, tech: 200 }, loanMax: 18000 },
    corpo: { cash: 25000, tech: 250, brand: 40, floors: 5, funding: { cash: 120000, share: 0.2, clients: 180, tech: 250 }, loanMax: 50000 },
  },

  /**
   * Prêts bancaires, un seul à la fois, négociés par la Finance. On choisit le montant, entre `min`
   * et le `loanMax` de l'âge. La banque prend une part de ce que paie chaque client, l'intérêt,
   * jusqu'à récupérer le montant plus ce même intérêt. Exemple à 20 % : 10 000 $ empruntés,
   * 20 % de chaque versement, jusqu'à 12 000 $ remboursés.
   */
  loans: {
    min: 1000,
    /** Pas du curseur. */
    step: 500,
    /** Ce qu'elle prête par client actif. */
    cashPerClient: 250,
    /** Moins on demande, plus l'intérêt est élevé : du plus petit prêt au plus gros du jeu. Ajouté
     *  aux parts des quatre levées, il doit rester sous 1, sinon un client coûterait du CASH. */
    interest: { smallest: 0.35, largest: 0.15 },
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
   * Profils qu'on peut recruter, pour un bureau vide. Seuls le CEO et les RH recrutent, une personne
   * à la fois chacun : `hiringSec` est le temps qu'y passe le CEO ou un Manager des RH (la moitié
   * pour un Head of, le double pour un stagiaire).
   */
  profiles: {
    stagiaire: {
      age: 'garage',
      cashCost: 150,
      brandCost: 0,
      salaryPerSec: 0,
      /** La zone produit à demi-vitesse. */
      productionMultiplier: 0.5,
      /** Durée moyenne avant son départ, à un bonheur de 3/5 (voir `happiness`). */
      staySec: 450,
      hiringSec: 10,
    },
    manager: {
      age: 'garage',
      cashCost: 400,
      brandCost: 0,
      salaryPerSec: 0,
      /** Production nominale. */
      productionMultiplier: 1.0,
      staySec: 1200,
      hiringSec: 20,
    },
    headOf: {
      age: 'scaleup',
      cashCost: 900,
      /** Coût additionnel en BRAND (réputation nécessaire pour attirer le talent). */
      brandCost: 15,
      salaryPerSec: 0,
      /** La zone produit au double du rythme nominal. */
      productionMultiplier: 2.0,
      staySec: 2400,
      hiringSec: 40,
    },
  },

  /**
   * Changer de métier. Un employé peut passer dans un bureau libre d'un autre pôle (gratuit), ou
   * garder le sien, qui change alors de pôle avec lui (`cost`). Dans les deux cas il se forme
   * pendant `trainingSec`, sans rien produire.
   */
  roleChange: { cost: 150, trainingSec: 20 },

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
    lossPerSecWorking: 1 / 300,
    lossPerSecOnBench: 1 / 75,
    /** Vitesse de départ aux niveaux 1, 2, 3, 4 et 5 (2 = part deux fois plus vite),
     *  progressive entre deux niveaux. */
    leaveSpeed: [4, 2, 1, 0.5, 0.25],
    /** Team building : remonte le bonheur de toute l'équipe d'un coup. */
    teamBuilding: { costPerEmployee: 100, gain: 2 },
  },

  /**
   * Aménagements : posés sur des cases libres, où l'on veut.
   * - `size`       : [rangées, colonnes] occupées, d'un seul tenant ;
   * - `mood`       : niveaux d'humeur en plus pour les équipes de l'étage ;
   * - `output`     : part de production en plus, pour ceux que désigne `reach` ;
   * - `reach`      : 'floor' = toutes les équipes de son étage, 'company' = tous les étages,
   *                  'engineering' = `serversFor` Engineers de son étage par exemplaire ;
   * - `unique`     : un seul exemplaire là où il a un effet, sinon autant qu'on veut,
   *                  dans la limite des cases libres ;
   * - `cashPerSec` : coût de fonctionnement, en continu dès la mise en service ;
   * - `age`        : l'âge à partir duquel on peut l'installer.
   */
  amenities: {
    coffee: { age: 'garage', cost: 200, cashPerSec: 0, size: [1, 1], mood: 0.4, output: 0, reach: 'floor', unique: true },
    arcade: { age: 'garage', cost: 300, cashPerSec: 0, size: [1, 1], mood: 0.5, output: 0, reach: 'floor', unique: true },
    pingPong: { age: 'startup', cost: 350, cashPerSec: 0, size: [1, 2], mood: 0.7, output: 0, reach: 'floor', unique: true },
    lounge: { age: 'startup', cost: 500, cashPerSec: 0, size: [2, 2], mood: 1, output: 0, reach: 'floor', unique: true },
    kitchen: { age: 'scaleup', cost: 700, cashPerSec: 0, size: [2, 2], mood: 1.3, output: 0, reach: 'floor', unique: true },
    phoneBox: { age: 'startup', cost: 400, cashPerSec: 0, size: [1, 1], mood: 0, output: 0.1, reach: 'floor', unique: true },
    meetingRoom: { age: 'scaleup', cost: 900, cashPerSec: 0, size: [1, 2], mood: 0, output: 0.15, reach: 'floor', unique: true },
    amphi: { age: 'corpo', cost: 2500, cashPerSec: 0, size: [2, 3], mood: 0, output: 0.25, reach: 'company', unique: true },
    servers: { age: 'startup', cost: 400, cashPerSec: 1, size: [1, 1], mood: 0, output: 0.5, reach: 'engineering', unique: false },
  },
  /** Engineers équipés par un serveur. */
  serversFor: 2,
  /** Durée des travaux d'un aménagement, en secondes. */
  amenityBuildTimeSec: 20,

  /** Les pôles : 1 case, 1 bureau, 1 employé au plus. On les crée où l'on veut, dès leur `age`. */
  zones: {
    engineering: {
      age: 'garage',
      buildCost: 250,
      /** Durée de construction en secondes. */
      buildTimeSec: 35,
      /** TECH produite par seconde si un employé y est assigné (1 toutes les 3s). */
      techPerSec: 1 / 3,
    },
    marketing: {
      age: 'garage',
      buildCost: 350,
      buildTimeSec: 35,
      /** BRAND produite par seconde (se stabilise à brandPerSec / brand.erosionPerSec). */
      brandPerSec: 1 / 3,
      cashCostPerSec: 2,
      /** Clients qui viennent d'eux-mêmes, par point de BRAND et par seconde. */
      clientsPerSecPerBrand: 0.004,
    },
    sales: {
      age: 'garage',
      buildCost: 350,
      buildTimeSec: 35,
      baseClientsPerSec: 1 / 30,
      /** Bonus d'acquisition par point de BRAND, pour TOUS les Sales à la fois... */
      brandMultiplierPerBrand: 0.034,
      /** ... jusqu'à ce niveau de BRAND : au-delà, on les connaît déjà. */
      brandForMaxBonus: 40,
    },
    /** RH : elles recrutent (`profiles.*.hiringSec`) et gardent l'équipe. */
    hr: {
      age: 'startup',
      buildCost: 350,
      buildTimeSec: 35,
      /** Recrues suivies par un poste ; au-delà, l'effet sur le moral se dilue. */
      recruitsPerDesk: 15,
      /** Ralentissement de l'usure du moral quand toute l'équipe est suivie. */
      moodLossCut: 0.5,
      /** CASH auquel elles ne touchent pas pour remplacer un départ. */
      cashReserve: 500,
      /** Augmentation : une prime, en part du prix d'embauche ; l'humeur remonte au maximum. */
      raiseShare: 0.5,
      /** Licenciement : l'indemnité, en part du prix d'embauche. Le bureau disparaît avec la personne. */
      severanceShare: 0.5,
      /** Promotion : temps passé à son poste avant d'y prétendre. Elle coûte l'écart entre les deux
       *  prix d'embauche, BRAND comprise ; l'humeur remonte au maximum. */
      promotionAfterSec: { stagiaire: 180, manager: 360 },
      /** Temps de travail d'un poste RH entre deux promotions. */
      promotionEverySec: 120,
    },
    /** Finance : elle négocie levées de fonds (`ages.*.funding`) et prêts (`loans`), et tient les comptes. Chaque effet
     *  est donné par poste tenu par un Manager, jusqu'à un maximum. */
    finance: {
      age: 'startup',
      buildCost: 350,
      buildTimeSec: 35,
      /** Baisse de la part des investisseurs, et de l'intérêt de la banque. */
      shareCut: { perDesk: 0.1, max: 0.5 },
      /** Baisse des charges des étages. */
      chargesCut: { perDesk: 0.05, max: 0.4 },
      /** Baisse de ce que prend un contrôle fiscal. */
      auditCut: { perDesk: 0.25, max: 1 },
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
     * Paliers d'amélioration du MVP : chacun coûte de la TECH et ajoute un bonus permanent à ce
     * que paie chaque client à chaque versement. Ils s'achètent dans l'ordre, MVP lancé.
     */
    upgrades: [
      { age: 'garage', techCost: 80, revenuePerPaymentBonus: 2 },
      { age: 'startup', techCost: 150, revenuePerPaymentBonus: 5 },
      { age: 'scaleup', techCost: 250, revenuePerPaymentBonus: 10 },
      { age: 'corpo', techCost: 400, revenuePerPaymentBonus: 15 },
    ],
    /** Nouvelles versions, sans limite : chacune fait venir des clients toute seule, pour
     *  toujours, et coûte `techCostStep` de plus que la précédente. */
    versions: { age: 'startup', techCost: 160, techCostStep: 16, clientsPerSec: 0.12 },
  },

  /** Réputation (BRAND). */
  brand: {
    /** Part de la BRAND qui s'use chaque seconde, avec ou sans Marketing. */
    erosionPerSec: 1 / 60,
  },

  /**
   * Les locaux : `size` = [rangées, colonnes] par étage, chaque case recevant un bureau ou un
   * morceau d'aménagement. `headcount` : employés que chaque étage autorise en plus, moins que de
   * cases, donc le reste sert aux aménagements. `chargesPerSec` se paie en continu, même vide.
   * L'immeuble s'achète étage par étage. `entrance` : cases [rangée, colonne] devant la porte de la
   * rue, au premier niveau : elles restent libres.
   */
  offices: {
    garage: {
      size: [2, 2],
      entrance: [],
      floors: [{ cash: 0, chargesPerSec: 0, headcount: 4 }],
    },
    office: {
      size: [6, 5],
      entrance: [[2, 0], [3, 0]],
      floors: [
        { cash: 2500, chargesPerSec: 4, headcount: 20 },
        { cash: 8000, chargesPerSec: 14, headcount: 20 },
        { cash: 20000, chargesPerSec: 36, headcount: 20 },
        { cash: 45000, chargesPerSec: 64, headcount: 20 },
        { cash: 80000, chargesPerSec: 96, headcount: 20 },
      ],
    },
  },

  /** État initial de la partie. */
  start: {
    /** Nombre de cofounders non assignés au démarrage. */
    cofounders: 2,
  },

  /**
   * Imprévus : ils frappent les deux entreprises en même temps, et font d'autant plus
   * mal qu'on a négligé un domaine. Ils sont annoncés, le temps de s'y préparer.
   */
  incidents: {
    /** Premier imprévu, puis écart au hasard entre deux (secondes). */
    firstSec: 300,
    everySec: [150, 270],
    noticeSec: 30,
    /** Panne : plus de ventes ni de versements. Durée divisée par (1 + Engineering occupés). */
    outage: { durationSec: 90 },
    /** Bad buzz : part des clients qui partent, réduite jusqu'à zéro à ce niveau de BRAND. */
    badBuzz: { clientsLost: 0.3, brandShield: 40 },
    /** Chasseur de têtes : chance de partir de chaque recrue sous cette humeur. */
    headhunter: { belowMood: 3, leaveChance: 0.5 },
    /** Contrôle fiscal : part du CASH qui dort en caisse. */
    audit: { cashShare: 0.2 },
    /** Engouement pour le secteur : les clients arrivent plus vite. */
    boom: { durationSec: 60, clientsBonus: 0.5 },
  },

  /**
   * Coups bas d'une entreprise contre l'autre, les mêmes pour les deux. Ils tombent sans prévenir :
   * on ne s'en protège que d'avance, en investissant dans le domaine visé et en achetant la mesure
   * prévue contre chacun (`measures`). Les deux s'ajoutent, jusqu'à 100 %.
   */
  rivalry: {
    /** Temps entre deux coups bas d'une même entreprise. */
    cooldownSec: 45,
    /** Un coup bas coûte à son auteur des secondes de ses propres revenus (`attacks.*.revenueSec`),
     *  et au moins ce montant. */
    minCash: 300,
    /** Coup illégal déjoué (protection à 100 %) : part de son CASH que son auteur paie en amende. */
    fineShare: 0.1,
    /** Mesures achetées une fois pour toutes, et la part du coup que chacune arrête. `age` : celui où
     *  l'on peut l'acheter, toujours avant que l'autre puisse porter le coup (`attacks.*.age`). Elles se
     *  paient toutes en CASH : aucune façon de grandir n'est mieux protégée qu'une autre d'office. */
    measureShield: 0.5,
    measures: {
      poach: { age: 'startup', cash: 1800 },
      brandBid: { age: 'startup', cash: 1000 },
      priceWar: { age: 'startup', cash: 1500 },
      lawsuit: { age: 'startup', cash: 1600 },
      smear: { age: 'startup', cash: 1400 },
      fakeDemos: { age: 'startup', cash: 1200 },
      hack: { age: 'startup', cash: 2000 },
    },
    attacks: {
      /** Débauchage : part de l'équipe approchée, parmi les recrues sous cette humeur. Elles
       *  partent chez l'auteur, s'il a la place. */
      poach: { age: 'startup', revenueSec: 12, belowMood: 3.5, teamShare: 0.15 },
      /** Enchères sur notre nom (Google Ads) : part des nouveaux clients détournés. Il faudrait
       *  `brandShield` de BRAND pour ne plus rien perdre. */
      brandBid: { age: 'startup', revenueSec: 12, durationSec: 90, clientsDiverted: 0.5, brandShield: 80 },
      /** Guerre des prix : la cible doit baisser les siens. Des comptes bien tenus l'amortissent, par
       *  poste Finance tenu par un Manager. L'auteur, lui, vend à perte : c'est cher. */
      priceWar: { age: 'startup', revenueSec: 20, durationSec: 90, cut: 0.4, shieldPerDesk: 0.1 },
      /** Procès en contrefaçon : la cible paie en avocats `billShare` fois ce que l'auteur a dépensé. Le
       *  plus riche des deux peut donc étouffer l'autre. Chaque palier du MVP protège. */
      lawsuit: { age: 'scaleup', revenueSec: 20, durationSec: 90, billShare: 2, shieldPerUpgrade: 0.12 },
      /** Faux avis : part de la BRAND perdue, puis plus aucun gain pendant ce temps. */
      smear: { age: 'scaleup', revenueSec: 10, durationSec: 60, brandLost: 0.6, shieldPerMarketer: 0.15 },
      /** Fausses demandes de démo : ralentit les Sales, sauf les profils assez méfiants (1 = jamais dupe). */
      fakeDemos: {
        age: 'startup',
        revenueSec: 10,
        durationSec: 75,
        salesLost: 0.5,
        wariness: { stagiaire: 0, manager: 0.3, headOf: 1, cofounder: 1 },
      },
      /** Piratage du fichier clients : part des clients qui passent chez le concurrent. */
      hack: { age: 'scaleup', revenueSec: 25, clientsStolen: 0.2, shieldPerEngineer: 0.15 },
    },
  },

  /**
   * Quatre façons de gagner, ouvertes aux deux entreprises (voir victory.ts). La première, la
   * faillite de l'autre, n'a pas de réglage : sa caisse tombe à zéro.
   */
  victory: {
    /** Monopole : tenir `clients` clients et `share` du marché, sans jamais passer dessous. */
    monopoly: { clients: 300, share: 0.8, holdSec: 360 },
    /**
     * Entrée en bourse : des frais, des conditions, puis un cours à tenir au-dessus de `delistPrice`.
     * Il suit les ventes, comparées à ce que le marché attend : le record, plus `growthPerMin`
     * chaque minute. Chaque coup dur public (coup bas, imprévu) coûte jusqu'à `shock`.
     */
    ipo: {
      age: 'corpo',
      cash: 300000,
      clients: 200,
      brand: 40,
      finance: 3,
      holdSec: 600,
      startPrice: 100,
      delistPrice: 80,
      growthPerMin: 0.02,
      /** Le marché juge les ventes en moyenne sur ce temps : une vague passagère ne fait pas un record. */
      averageSec: 60,
      /** Temps que met le cours à se remettre d'un coup dur. */
      reactionSec: 40,
      shock: 10,
    },
    /**
     * Rachat : le prix est ce que vaut l'autre (caisse, étages, `valueSec` de revenus), multiplié par
     * `premium`. Il faut être `clientsRatio` fois plus gros, et le rester `closingSec` : sinon l'offre
     * tombe, et `breakFee` du prix est perdu.
     */
    buyout: { age: 'corpo', finance: 3, clientsRatio: 3, valueSec: 600, premium: 3, minCash: 300000, roundTo: 10000, closingSec: 180, breakFee: 0.3 },
  },

  /** Le concurrent. */
  competition: {
    /** Niveau proposé à la première partie. */
    defaultLevel: 'normal',
    /**
     * Le concurrent, du plus facile au plus coriace. Comme dans Age of Empires II, il
     * ne triche à AUCUN niveau : même CASH de départ, mêmes prix, mêmes limites, et ses
     * coups bas (`rivalry`) lui coûtent du CASH. Un niveau ne change que sa façon de jouer :
     * - `strategy`            : sa répartition des équipes (`strategies`) ;
     * - `decisionIntervalSec` : temps de réflexion entre deux actions ;
     * - `cashReserve`         : CASH qu'il garde de côté, donc investi trop tard ;
     * - `reserveSec`          : réserve en plus, en secondes de ses revenus, pour tenir un procès ;
     * - `followsPlayer`       : ne s'agrandit que si le joueur est déjà plus grand que lui ;
     * - `rushesAges`          : change d'âge sans attendre le dernier étage du sien ;
     * - `recruits`            : profil embauché d'ordinaire ;
     * - `headOfs`             : prend des Head of dans son métier principal dès que sa BRAND suffit ;
     * - `hr`                  : bureaux RH visés en tout au garage, puis avec 1, 2... étages ;
     * - `finance`             : bureaux Finance visés, de la même façon ;
     * - `rounds`              : levées de fonds qu'il s'autorise en tout, dès qu'il le peut ;
     * - `loans`               : emprunte quand il lui manque du CASH pour s'agrandir ;
     * - `promotes`            : fait promouvoir ses équipes par les RH dès qu'il le peut ;
     * - `upgrades`            : paliers du MVP qu'il pense à acheter ;
     * - `teamBuildingBelow`   : humeur moyenne sous laquelle il offre un team building
     *                           (0 = il n'y pense jamais) ;
     * - `amenities`           : aménagements installés à chaque étage, dans l'ordre ;
     * - `attacks`             : coups bas qu'il s'autorise, légaux d'abord, puis illégaux ;
     * - `attackEverySec`      : temps entre deux coups bas, tiré dans cet intervalle ;
     * - `learns`              : retente les coups bas qui sont le mieux passés, au lieu de choisir
     *                           au hasard. Il ne voit pas les protections du joueur ;
     * - `protectsAfter`       : achète la mesure contre un coup bas après l'avoir pris tant de fois ;
     * - `protectShare`        : part de sa caisse sous laquelle une protection s'achète sans attendre ;
     * - `savesFrom`           : part des frais de bourse à partir de laquelle il n'achète plus rien d'autre ;
     * - `buysRival`           : rachète le joueur s'il en a les moyens.
     */
    levels: {
      veryEasy: {
        strategy: 'usual',
        decisionIntervalSec: 20,
        cashReserve: 4000,
        reserveSec: 0,
        followsPlayer: true,
        rushesAges: false,
        recruits: 'manager',
        headOfs: false,
        hr: [0],
        finance: [0],
        rounds: 0,
        loans: false,
        promotes: false,
        upgrades: 2,
        teamBuildingBelow: 1.5,
        amenities: [],
        attacks: ['brandBid'],
        attackEverySec: [360, 540],
        learns: false,
        protectsAfter: 9,
        protectShare: 0,
        savesFrom: 1,
        buysRival: false,
      },
      easy: {
        strategy: 'usual',
        decisionIntervalSec: 10,
        cashReserve: 4000,
        reserveSec: 0,
        followsPlayer: false,
        rushesAges: false,
        recruits: 'manager',
        headOfs: false,
        hr: [0, 0, 1, 2],
        finance: [0, 1],
        rounds: 1,
        loans: false,
        promotes: true,
        upgrades: 4,
        teamBuildingBelow: 2.5,
        amenities: ['pingPong'],
        attacks: ['brandBid', 'poach', 'lawsuit', 'fakeDemos', 'priceWar'],
        attackEverySec: [180, 280],
        learns: false,
        protectsAfter: 3,
        protectShare: 0,
        savesFrom: 1,
        buysRival: false,
      },
      normal: {
        strategy: 'usual',
        decisionIntervalSec: 5,
        cashReserve: 3000,
        reserveSec: 10,
        followsPlayer: false,
        rushesAges: false,
        recruits: 'manager',
        headOfs: false,
        hr: [0, 0, 1, 2],
        finance: [0, 1, 1, 2],
        rounds: 3,
        loans: false,
        promotes: true,
        upgrades: 4,
        teamBuildingBelow: 3,
        amenities: ['phoneBox', 'pingPong', 'kitchen'],
        attacks: ['brandBid', 'poach', 'lawsuit', 'fakeDemos', 'priceWar'],
        attackEverySec: [90, 140],
        learns: false,
        protectsAfter: 1,
        protectShare: 0,
        savesFrom: 1,
        buysRival: false,
      },
      hard: {
        strategy: 'mastered',
        decisionIntervalSec: 4,
        cashReserve: 2000,
        reserveSec: 20,
        followsPlayer: false,
        rushesAges: true,
        recruits: 'manager',
        headOfs: true,
        hr: [0, 0, 1, 2, 3],
        finance: [0, 1, 1, 2, 3],
        rounds: 4,
        loans: true,
        promotes: true,
        upgrades: 4,
        teamBuildingBelow: 3.3,
        amenities: ['phoneBox', 'pingPong', 'kitchen'],
        attacks: ['brandBid', 'poach', 'lawsuit', 'fakeDemos', 'priceWar', 'smear', 'hack'],
        attackEverySec: [100, 150],
        learns: false,
        protectsAfter: 1,
        protectShare: 0,
        savesFrom: 1,
        buysRival: true,
      },
      veryHard: {
        strategy: 'mastered',
        decisionIntervalSec: 1,
        cashReserve: 1500,
        reserveSec: 25,
        followsPlayer: false,
        rushesAges: true,
        recruits: 'manager',
        headOfs: true,
        hr: [0, 1, 2, 3, 4],
        finance: [0, 1, 1, 2, 3],
        rounds: 4,
        loans: true,
        promotes: true,
        upgrades: 4,
        teamBuildingBelow: 3.7,
        amenities: ['phoneBox', 'pingPong', 'kitchen', 'meetingRoom', 'amphi'],
        attacks: ['brandBid', 'poach', 'lawsuit', 'fakeDemos', 'priceWar', 'smear', 'hack'],
        attackEverySec: [60, 80],
        learns: true,
        protectsAfter: 1,
        protectShare: 0.1,
        savesFrom: 0.3,
        buysRival: true,
      },
    },
    /**
     * Les trois façons de grandir. Le concurrent en tire une au hasard à chaque partie. Les nombres
     * sont les bureaux visés en tout au garage, puis avec 1, 2... étages ; tout le reste de
     * l'effectif va à son métier principal.
     * - `servers` : serveurs par bureau d'Engineering.
     * `usual` est une répartition honnête ; `mastered`, la meilleure trouvée en simulant des centaines
     * de parties, avec les mêmes règles que le joueur.
     */
    strategies: {
      usual: {
        sales: { sales: [1], engineering: [1, 3, 4], marketing: [1, 2, 3, 4], servers: 0 },
        marketing: { sales: [2], engineering: [1, 3, 4], marketing: [1], servers: 0 },
        engineering: { sales: [2, 4], engineering: [1], marketing: [1, 1, 2, 3], servers: 0.5 },
      },
      mastered: {
        sales: { sales: [1], engineering: [1, 6, 12, 17, 22, 26], marketing: [1, 2, 4, 7, 10, 14], servers: 0 },
        marketing: { sales: [2, 3, 7, 11, 16, 22], engineering: [1, 5, 8, 12, 14, 16], marketing: [1], servers: 0.5 },
        engineering: { sales: [1, 5, 11, 19, 27, 38], engineering: [1], marketing: [2, 3, 6, 10, 13, 17], servers: 0.35 },
      },
    },
    /** Il attaque d'autant plus vite quand le joueur est en bourse ou lance un rachat, ou, s'il est malin
     *  (`learns`), quand sa caisse dépasse `pressSec` secondes de ses revenus. */
    eagerness: 2,
    pressSec: 120,
    /** Un malin s'abstient quand ses derniers coups sont passés à moins de cette part. Il oublie peu à
     *  peu, et retente tout au bout de `forgetSec`. */
    leastHope: 0.35,
    forgetSec: 900,
    /** Part de l'effectif permis qu'il lui faut avant d'acheter un étage de plus. */
    fullTeam: 0.9,
    /** Une dépense continue (Marketing, serveur) n'est lancée que si le revenu la
     *  couvre, ou si la caisse peut la payer pendant ce temps (secondes). */
    runwaySec: 240,
    /** CASH qu'il garde en plus de quoi tenir une panne : dessous, il coupe son
     *  Marketing. C'est ce qui l'empêche de faire faillite. */
    panicCash: 150,
  },
} as const;

/** Type dérivé de la config — passé explicitement à la logique (testable). */
export type Balance = typeof BALANCE;

/** Niveau de difficulté choisi par le joueur. */
export type RivalLevel = keyof Balance['competition']['levels'];
