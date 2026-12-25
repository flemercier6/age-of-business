import type { Balance, RivalLevel } from '../config/balance';
import { advanceBlocker, AGE_LABEL, ageBlocker, AGES, nextAge, reached, type Age } from '../core/ages';
import type { Amenity } from '../core/amenity';
import type { Command } from '../core/commands';
import type { Employee } from '../core/employee';
import type { Departure, GameState } from '../core/gamestate';
import { areaAt, areaCells, type Area } from '../core/office';
import { playbook } from '../core/aiPlayer';
import type { Race } from '../core/race';
import {
  amenityBlocker,
  amenityPole,
  averageMood,
  canLaunchMvp,
  chargesPerSec,
  clientPrice,
  effectiveRevenuePerPayment,
  expandBlocker,
  financeCut,
  findSpot,
  fireBlocker,
  floorsOwned,
  fundingBlocker,
  fundingOffer,
  hrCoverage,
  investorsShare,
  isBrandDecaying,
  isOccupied,
  measureBlocker,
  moodLevel,
  moodOf,
  netCashPerSec,
  nextFloor,
  poleOutput,
  population,
  promotion,
  promotionBlocker,
  raiseBlocker,
  raiseCost,
  recruitBlocker,
  recruits,
  revenuePerSec,
  runningCostPerSec,
  secondsToNextPayment,
  secondsToNextPayroll,
  severance,
  shieldOf,
  staffed,
  suits,
  teamBuildingCost,
  usedSpace,
  versionCost,
} from '../core/selectors';
import { loadLevel, saveLevel } from '../save';
import { ENGINES, type AmenityType, type AttackType, type EmployeeProfile, type Engine, type GridPos, type ZoneType } from '../core/types';
import type { Zone } from '../core/zone';
import { agePriceHtml, ageUnlocks, emblemHtml, FUNDING_LABEL } from './ageText';
import { AMENITY_LABEL, amenityEffect } from './amenityText';
import { ATTACK_LABEL, attackOutcome, attackRisk, MEASURE_LABEL, protectionAdvice } from './attackText';
import { formatStay, money, percent, plural, price } from './format';
import { INCIDENT_LABEL, incidentForecast, incidentOutcome } from './incidentText';
import { LEVEL_LABEL, LEVEL_STYLE, LEVELS } from './levelText';
import { PersonCard, type PersonAction } from './PersonCard';
import { smileyHtml } from './smiley';

/** Durée d'affichage du bilan d'un imprévu, et d'un coup bas que rien n'annonçait (secondes de jeu). */
const OUTCOME_SEC = 10;
const ATTACK_SEC = 15;

const POLE: Record<ZoneType, { label: string; css: string }> = {
  engineering: { label: 'Engineering', css: 'zone-eng' },
  marketing: { label: 'Marketing', css: 'zone-mkt' },
  sales: { label: 'Sales', css: 'zone-sales' },
  hr: { label: 'RH', css: 'zone-hr' },
  finance: { label: 'Finance', css: 'zone-fin' },
};

/**
 * HUD en overlay HTML/DOM (au-dessus du canvas Phaser).
 * Lit l'état en lecture seule via sync() ; émet des Command via dispatch().
 * Aucune règle de gameplay ici : les boutons ne font qu'envoyer des ordres.
 */
export class Hud {
  private statusEl: HTMLElement;
  private incidentEl: HTMLElement;
  private shownIncident = '';
  private attackEl: HTMLElement;
  private shownAttack = '';
  /** Coups bas dont le concurrent de cette partie est capable. */
  private rivalAttacks: readonly AttackType[] = [];
  /** Ascenseur : un bouton par étage, au bord du plateau du joueur. */
  private floorsEl: HTMLElement;
  private shownFloors = '';
  private overlayEl: HTMLElement;
  /** Pastille de l'âge du joueur : elle ouvre le menu des âges. */
  private ageEl: HTMLButtonElement;
  private shownAge = '';
  /** Âges déjà annoncés, ou null tant que la partie n'est pas affichée. */
  private agesSeen: { player: Age; rival: Age } | null = null;

  private btnMvp!: HTMLButtonElement;
  private btnExpand!: HTMLButtonElement;
  private btnTeam!: HTMLButtonElement;
  private btnProtect!: HTMLButtonElement;
  private btnFund!: HTMLButtonElement;
  private btnRotate!: HTMLButtonElement;

  /** Poste de l'employé sélectionné, cible du bouton « Pivoter ». */
  private selectedZoneId: number | null = null;
  /** Fiche de la recrue sélectionnée. */
  private person: PersonCard;
  /** Menu de départ ou écran de fin affiché : le plateau ne répond plus. */
  private locked = false;

  private flashMsg = '';
  /** Une nouvelle à savoir, et non un ordre refusé. */
  private flashIsNews = false;
  private flashUntil = 0;
  /** Départs déjà annoncés au joueur. */
  private departuresSeen = 0;
  /** Dernier moral affiché, pour ne redessiner le smiley que s'il change. */
  private shownMorale = '';

  /** Cases que prendrait l'aménagement survolé dans le menu, à montrer sur le plateau. */
  preview: GridPos[] = [];

  /** Dernier état synchronisé — utilisé par les menus pour vérifier l'affordabilité. */
  private lastState: GameState | null = null;

  constructor(
    private dispatch: (cmd: Command) => void,
    showFloor: (floor: number) => void,
    private balance: Balance,
  ) {
    const top = document.getElementById('hud-top')!;
    const controls = document.getElementById('controls')!;
    this.overlayEl = document.getElementById('overlay')!;

    // Barre de statut (pause / messages), insérée juste après la barre du haut.
    this.statusEl = document.createElement('div');
    this.statusEl.id = 'hud-status';
    top.insertAdjacentElement('afterend', this.statusEl);
    this.incidentEl = document.createElement('div');
    this.incidentEl.id = 'hud-incident';
    this.statusEl.insertAdjacentElement('afterend', this.incidentEl);
    this.attackEl = document.createElement('div');
    this.attackEl.id = 'hud-attack';
    this.incidentEl.insertAdjacentElement('afterend', this.attackEl);

    this.ageEl = document.getElementById('label-player') as HTMLButtonElement;
    this.ageEl.addEventListener('click', () => this.openAges());

    this.floorsEl = document.createElement('div');
    this.floorsEl.id = 'floors';
    document.getElementById('side-labels')!.insertAdjacentElement('afterend', this.floorsEl);
    this.floorsEl.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('button');
      if (btn) showFloor(Number(btn.dataset.floor));
    });

    const win = this.balance.competition.winClients;
    top.innerHTML = `
      ${this.stat('CASH', 'v-cash')}
      ${this.stat('TECH', 'v-tech')}
      ${this.stat('BRAND', 'v-brand')}
      ${this.stat('CLIENTS', 'v-clients')}
      ${this.stat('ESPACE', 'v-space')}
      ${this.stat('MORAL', 'v-morale')}
      ${this.stat('BURN /s', 'v-burn')}
      ${this.stat('REVENU /s', 'v-rev')}
      ${this.stat('INVESTISSEURS', 'v-investors')}
      ${this.stat('SURVIE', 'v-time')}
      ${this.stat(`COURSE → ${win}`, 'v-race')}
    `;

    controls.innerHTML = `
      <button id="btn-mvp"></button>
      <button id="btn-expand"></button>
      <button id="btn-fund"></button>
      <button id="btn-team"></button>
      <button id="btn-protect"></button>
      <button id="btn-rotate">Pivoter</button>
      <span class="hint">ESPACE = pause · ↑ ↓ = changer d’étage · R = pivoter · clic case libre = aménager · clic bureau vide = recruter · clic employé puis clic droit = réassigner</span>
    `;
    this.btnMvp = document.getElementById('btn-mvp') as HTMLButtonElement;
    this.btnExpand = document.getElementById('btn-expand') as HTMLButtonElement;
    this.btnTeam = document.getElementById('btn-team') as HTMLButtonElement;

    this.btnProtect = document.getElementById('btn-protect') as HTMLButtonElement;
    this.btnProtect.title = 'Où le concurrent peut vous atteindre, et comment vous protéger.';

    this.btnFund = document.getElementById('btn-fund') as HTMLButtonElement;
    this.btnFund.addEventListener('click', () => this.openFunding());
    this.btnMvp.addEventListener('click', () => (this.lastState?.flags.mvpLaunched ? this.openUpgrades() : this.openMvpModal()));
    this.btnProtect.addEventListener('click', () => this.openProtections());
    this.btnRotate = document.getElementById('btn-rotate') as HTMLButtonElement;
    this.btnExpand.addEventListener('click', () => this.openFloorMenu());
    this.btnTeam.addEventListener('click', () => this.dispatch({ kind: 'teamBuilding' }));
    this.person = new PersonCard(controls, (kind, employeeId) => this.dispatch({ kind, employeeId }));
    this.btnRotate.addEventListener('click', () => {
      if (this.selectedZoneId !== null) this.dispatch({ kind: 'rotate', id: this.selectedZoneId });
    });
  }

  private stat(label: string, id: string): string {
    return `<div class="stat"><span class="label">${label}</span><span class="value" id="${id}">–</span></div>`;
  }

  flash(message: string, durationMs = 2500, news = false): void {
    this.flashMsg = message;
    this.flashIsNews = news;
    this.flashUntil = performance.now() + durationMs;
  }

  /** Prévient le joueur : un poste vient de se vider. */
  private announce({ profile, zoneType, floor }: Departure, tower: boolean): void {
    const where = tower && floor !== null ? ` à l’étage ${floor + 1}` : '';
    const from = zoneType ? `le pôle ${POLE[zoneType].label}${where}` : 'le banc';
    const replaceable = zoneType && this.lastState && staffed(this.lastState, 'hr') > 0;
    this.flash(`Un ${this.profileLabel(profile)} a quitté ${from}${replaceable ? ' : les RH cherchent un remplaçant' : ''}`, 5000);
  }

  /**
   * Menu de départ : reprendre la partie enregistrée (`start(null)`) ou en commencer
   * une au niveau choisi.
   */
  openStartMenu(saved: Race | null, start: (level: RivalLevel | null) => void): void {
    const { winClients, defaultLevel } = this.balance.competition;
    const last = loadLevel() ?? defaultLevel;
    const resume = saved
      ? `<button id="resume" class="picked"><strong>Reprendre la partie</strong>
          <small>${LEVEL_LABEL[saved.level]} · ${this.formatTime(saved.player.elapsedSec)} · ${plural(saved.player.clients.length, 'client')} contre ${saved.rival.clients.length}</small>
        </button>
        <h3>Ou nouvelle partie (elle remplace celle en cours)</h3>`
      : '<h3>Choisissez votre concurrent</h3>';
    this.locked = true;
    this.overlayEl.innerHTML = `
      <div class="modal">
        <h2>Age of Business</h2>
        <p>Le premier à ${winClients} clients actifs gagne. Comptez 30 à 60 minutes.</p>
        <div class="options start-menu">
          ${resume}
          ${LEVELS.map((level) => `<button data-level="${level}" class="${!saved && level === last ? 'picked' : ''}">
            <strong>${LEVEL_LABEL[level]}</strong><small>${LEVEL_STYLE[level]}</small>
          </button>`).join('')}
        </div>
        <p class="note">Il paie tout au même prix que vous, et chaque coup bas lui coûte du CASH. Mais il frappe sans prévenir : protégez-vous avant.</p>
      </div>
    `;
    const begin = (level: RivalLevel | null): void => {
      this.agesSeen = null;
      if (level) saveLevel(level);
      this.locked = false;
      this.closeOverlay();
      start(level);
    };
    document.getElementById('resume')?.addEventListener('click', () => {
      // Les départs d'avant la reprise ont déjà été annoncés.
      this.departuresSeen = saved?.player.departures.length ?? 0;
      begin(null);
    });
    this.overlayEl.querySelectorAll<HTMLButtonElement>('button[data-level]').forEach((btn) => {
      btn.addEventListener('click', () => begin(btn.dataset.level as RivalLevel));
    });
    this.overlayEl.classList.add('active');
  }

  /** Vrai quand la fenêtre ouverte attend une réponse : un clic à côté ne la ferme pas. */
  isModalLocked(): boolean {
    return this.locked;
  }

  isMenuOpen(): boolean {
    return this.overlayEl.classList.contains('active');
  }

  /** Case libre : dans un pôle, un poste de ce département ou un aménagement ; dans l'espace commun, un aménagement. */
  openBuildMenu(pos: GridPos): void {
    const s = this.lastState;
    const area = s && areaAt(s.office, pos);
    if (this.locked || !area) return;
    const b = this.balance;
    const free = areaCells(s.office, area).filter((c) => c.floor === pos.floor && !isOccupied(s, c)).length;
    const boost = area === 'common' ? 0 : Math.round((poleOutput(s, area, pos.floor, b) - 1) * 100);
    this.overlayEl.innerHTML = `
      <div class="modal">
        <h2>${area === 'common' ? 'Espace commun' : `Pôle ${POLE[area].label}`}</h2>
        <p>${this.areaRole(s, area)}<br>Espace libre : ${plural(free, 'case')} ici, ${s.office.space - usedSpace(s)} en tout${boost > 0 ? ` · Efficacité +${boost} %` : ''}</p>
        <div class="options">
          ${area === 'common' ? '' : `<button id="build-ok" class="${POLE[area].css}">Installer un poste<span class="cost">${b.zones[area].buildCost} $</span></button>`}
          ${this.amenityButtonsHtml(s, pos, area)}
          <button id="build-cancel">Annuler</button>
        </div>
      </div>
    `;
    document.getElementById('build-ok')?.addEventListener('click', () => {
      this.dispatch({ kind: 'buildZone', pos });
      this.closeOverlay();
    });
    this.overlayEl.querySelectorAll<HTMLButtonElement>('button[data-amenity]').forEach((btn) => {
      const amenity = btn.dataset.amenity as AmenityType;
      btn.addEventListener('mouseenter', () => (this.preview = findSpot(s, amenity, pos, b)?.cells ?? []));
      btn.addEventListener('mouseleave', () => (this.preview = []));
      btn.addEventListener('click', () => {
        this.dispatch({ kind: 'buildAmenity', pos, amenity });
        this.closeOverlay();
      });
    });
    document.getElementById('build-cancel')?.addEventListener('click', () => this.closeOverlay());
    this.overlayEl.classList.add('active');
  }

  /** Ce que produit un pôle, sans dire comment s'en servir : au joueur de trouver sa stratégie. */
  private areaRole(s: GameState, area: Area): string {
    const { hr, marketing } = this.balance.zones;
    switch (area) {
      case 'engineering':
        return 'Produit de la TECH.';
      case 'marketing':
        return `Produit de la BRAND. Coûte ${marketing.cashCostPerSec}&nbsp;$/s par poste occupé.`;
      case 'sales':
        return 'Signe des CLIENTS, une fois le MVP lancé.';
      case 'hr':
        return `Un poste suit ${hr.recruitsPerDesk} recrues : leur moral s’use ${1 / (1 - hr.moodLossCut)} fois moins vite. Les RH remplacent aussi les départs, préparent les BSPCE, et permettent d’augmenter, de promouvoir ou de licencier.<br>Équipe suivie : ${percent(hrCoverage(s, this.balance))}`;
      case 'finance': {
        const { shareCut, chargesCut, auditCut } = this.balance.zones.finance;
        const cut = (on: 'shareCut' | 'chargesCut' | 'auditCut'): string => percent(financeCut(s, on, this.balance));
        return `Permet de lever des fonds. Chaque poste allège la part des investisseurs (−${percent(shareCut.perDesk)}), les charges (−${percent(chargesCut.perDesk)}) et les contrôles fiscaux (−${percent(auditCut.perDesk)}).<br>En ce moment : −${cut('shareCut')}, −${cut('chargesCut')} et −${cut('auditCut')}`;
      }
      case 'common':
        return 'À meubler pour toute l’équipe. Pas de bureau ici.';
    }
  }

  /** Les aménagements au choix, humeur puis efficacité ; ceux qui n'ont pas la place disent pourquoi. */
  private amenityButtonsHtml(s: GameState, pos: GridPos, area: Area): string {
    const b = this.balance;
    const types = (Object.keys(b.amenities) as AmenityType[]).filter((t) => suits(t, area, b));
    const poleLabel = area === 'common' ? '' : POLE[area].label;
    const button = (type: AmenityType): string => {
      const { age, cost, size } = b.amenities[type];
      const blocker = amenityBlocker(s, type, pos, b);
      const affordable = s.resources.cash >= cost;
      const note = ageBlocker(s, age) ?? (blocker && affordable ? blocker : amenityEffect(type, poleLabel, b));
      return `<button data-amenity="${type}" ${blocker ? 'disabled' : ''}>
        <strong>${AMENITY_LABEL[type]}</strong><small>${note}</small>
        <small>${cost} $ · ${size[0] * size[1] > 1 ? `${size.join(' × ')} cases` : '1 case'}</small>
      </button>`;
    };
    const section = (title: string, list: AmenityType[]): string =>
      `<h3>${title}</h3><div class="amenities">${list.map(button).join('')}</div>`;
    return (
      section(`Détente : l’équipe${s.office.floors > 1 ? ' de l’étage' : ''} reste plus longtemps`, types.filter((t) => b.amenities[t].mood > 0)) +
      section('Efficacité : les équipes produisent plus', types.filter((t) => b.amenities[t].output > 0))
    );
  }

  /** Aménagement déjà posé : le pivoter, ou libérer la place. */
  openAmenityMenu(amenity: Amenity): void {
    const s = this.lastState;
    if (this.locked || !s) return;
    const pole = amenityPole(s, amenity);
    const effect = amenityEffect(amenity.type, pole ? POLE[pole].label : '', this.balance);
    const left = Math.ceil(amenity.buildSecondsRemaining);
    this.overlayEl.innerHTML = `
      <div class="modal">
        <h2>${AMENITY_LABEL[amenity.type]}</h2>
        <p>Effet : ${effect}${left > 0 ? ` · ouvre dans ${left} s` : ''}</p>
        <div class="options">
          <button id="amenity-rotate">Pivoter</button>
          <button id="amenity-remove">Retirer (libère la place, sans remboursement)</button>
          <button id="amenity-close">Fermer</button>
        </div>
      </div>
    `;
    document.getElementById('amenity-rotate')?.addEventListener('click', () => this.dispatch({ kind: 'rotate', id: amenity.id }));
    document.getElementById('amenity-remove')?.addEventListener('click', () => {
      this.dispatch({ kind: 'removeAmenity', id: amenity.id });
      this.closeOverlay();
    });
    document.getElementById('amenity-close')?.addEventListener('click', () => this.closeOverlay());
    this.overlayEl.classList.add('active');
  }

  /** Poste vide : recruter, le pivoter ou le retirer. */
  openRecruitMenu(zone: Zone): void {
    const s = this.lastState;
    if (this.locked || !s) return;
    const b = this.balance;
    const output: Record<EmployeeProfile, string> = { stagiaire: 'Demi-production', manager: 'Production nominale', headOf: 'Double production' };
    const profiles = (Object.keys(b.profiles) as EmployeeProfile[]).map((profile) => {
      const { age, cashCost, brandCost, productionMultiplier, staySec } = b.profiles[profile];
      const note = ageBlocker(s, age) ?? `${output[profile]} · reste ~${formatStay(staySec)}`;
      return `<button class="profile-${profile.toLowerCase()}" data-profile="${profile}" ${recruitBlocker(s, profile, b) ? 'disabled' : ''}>
        <strong>${this.profileLabel(profile)}</strong> <span class="profile-mult">×${productionMultiplier.toFixed(1)}</span>
        <br><small>${note}</small>
        <span class="cost">${cashCost} $${brandCost > 0 ? ` + ${brandCost} ◆` : ''}</span>
      </button>`;
    });

    this.overlayEl.innerHTML = `
      <div class="modal">
        <h2>${POLE[zone.type].label} · Recruter</h2>
        <p>Poste vide — plus le niveau est élevé, plus la recrue reste longtemps :</p>
        <div class="options">
          ${profiles.join('')}
          ${population(s) >= s.office.space ? '<p class="warn-inline">Plus de place dans les locaux</p>' : ''}
          <button id="zone-rotate">Pivoter le bureau</button>
          <button id="zone-remove">Retirer le bureau (libère la case, sans remboursement)</button>
          <button id="zone-cancel">Annuler</button>
        </div>
      </div>
    `;

    this.overlayEl.querySelectorAll<HTMLButtonElement>('button[data-profile]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.dispatch({ kind: 'recruit', profile: btn.dataset.profile as EmployeeProfile, zoneId: zone.id });
        this.closeOverlay();
      });
    });
    document.getElementById('zone-remove')?.addEventListener('click', () => {
      this.dispatch({ kind: 'removeDesk', zoneId: zone.id });
      this.closeOverlay();
    });
    // Le menu reste ouvert : on peut enchaîner plusieurs quarts de tour.
    document.getElementById('zone-rotate')?.addEventListener('click', () => {
      this.dispatch({ kind: 'rotate', id: zone.id });
    });
    document.getElementById('zone-cancel')?.addEventListener('click', () => this.closeOverlay());
    this.overlayEl.classList.add('active');
  }

  /** Achat d'un étage : le joueur choisit le pôle qui aura la grande salle. C'est là que se décide
   *  sa stratégie, mais on ne le lui dit pas. */
  openFloorMenu(): void {
    const s = this.lastState;
    const b = this.balance;
    const next = s && nextFloor(s, b);
    if (this.locked || !next) return;
    const css: Record<string, string> = { S: 'sales', M: 'mkt', E: 'eng', R: 'hr', F: 'fin', C: 'common' };
    const { plans } = b.offices.office;
    const options = ENGINES.map((engine) => {
      const cells = plans[engine].flatMap((line) => [...line].map((letter) => `<i class="p-${css[letter]}"></i>`)).join('');
      return `<button data-plan="${engine}" class="${POLE[engine].css}" ${expandBlocker(s, b) ? 'disabled' : ''}>
        <span class="plan" style="grid-template-columns:repeat(${plans[engine][0].length},1fr)">${cells}</span>
        <strong>Étage ${POLE[engine].label}</strong>
      </button>`;
    });
    this.overlayEl.innerHTML = `
      <div class="modal">
        <h2>${floorsOwned(s) === 0 ? 'Entrer dans l’immeuble' : `Étage ${floorsOwned(s) + 1}`}</h2>
        <p>${money(next.cash)}, puis ${next.chargesPerSec} $/s de charges. À qui donnez-vous la grande salle ? Le choix est définitif.</p>
        <div class="options floor-menu">${options.join('')}<button id="floor-cancel">Annuler</button></div>
      </div>
    `;
    this.overlayEl.querySelectorAll<HTMLButtonElement>('button[data-plan]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.dispatch({ kind: 'expand', plan: btn.dataset.plan as Engine });
        this.closeOverlay();
      });
    });
    document.getElementById('floor-cancel')?.addEventListener('click', () => this.closeOverlay());
    this.overlayEl.classList.add('active');
  }

  /** Dépenses de TECH une fois le MVP lancé. L'effet d'une version n'est pas dit : il se découvre. */
  openUpgrades(): void {
    const s = this.lastState;
    if (this.locked || !s) return;
    const { upgrades } = this.balance.product;
    const cost = versionCost(s, this.balance);
    const notYet = ageBlocker(s, this.balance.product.versions.age);
    const level = s.flags.mvpUpgradeLevel;
    const tiers = upgrades.map((u, i) => {
      const locked = ageBlocker(s, u.age);
      const status = i < level ? 'Acquis ✓' : locked ?? (i === level ? 'Acheter' : 'Verrouillé');
      return `<button class="zone-eng" data-tier="${i}" ${i !== level || locked || s.resources.tech < u.techCost ? 'disabled' : ''}>
        Palier ${i + 1} : ${status} <span class="cost">${u.techCost} TECH · +${u.revenuePerPaymentBonus} $/versement</span>
      </button>`;
    });
    this.overlayEl.innerHTML = `
      <div class="modal">
        <h2>Améliorer le produit</h2>
        <p>Chaque client paie ${price(clientPrice(s, this.balance))}, toutes les ${this.balance.revenue.billingCycleSec} s${investorsShare(s) > 0 ? `, dont ${price(effectiveRevenuePerPayment(s, this.balance))} pour vous` : ''}.</p>
        <div class="options">
          <button id="release" class="zone-eng" ${notYet || s.resources.tech < cost ? 'disabled' : ''}>
            Sortir la version ${s.flags.versions + 2} <span class="cost">${notYet ?? `${cost} TECH`}</span>
          </button>
          ${tiers.join('')}
          <button id="upgrades-close">Fermer</button>
        </div>
      </div>
    `;
    this.overlayEl.querySelectorAll<HTMLButtonElement>('button[data-tier]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.dispatch({ kind: 'upgradeMvp' });
        this.openUpgrades();
      });
    });
    document.getElementById('release')?.addEventListener('click', () => {
      this.dispatch({ kind: 'releaseVersion' });
      this.openUpgrades();
    });
    document.getElementById('upgrades-close')?.addEventListener('click', () => this.closeOverlay());
    this.overlayEl.classList.add('active');
  }

  openMvpModal(): void {
    if (this.locked || !this.lastState) return;
    const s = this.lastState;
    const b = this.balance;
    const saas = b.product.mvpSaaS;
    const ai = b.product.mvpAI;
    const tech = Math.floor(s.resources.tech);
    const cash = Math.floor(s.resources.cash);

    const canSaaS = tech >= saas.techCost && cash >= saas.cashCost;
    const canAI = tech >= ai.techCost && cash >= ai.cashCost;

    this.overlayEl.innerHTML = `
      <div class="modal">
        <h2>Lancer le MVP</h2>
        <p>Quel produit lancez-vous ?</p>
        <div class="options">
          <button id="mvp-saas" ${canSaaS ? '' : 'disabled'}>
            <strong>MVP SaaS</strong>
            <br><small>Revenu ${saas.revenuePerPayment} $ / versement client</small>
            <span class="cost">${saas.techCost} TECH + ${saas.cashCost} $</span>
          </button>
          <button id="mvp-ai" ${canAI ? '' : 'disabled'}>
            <strong>MVP AI</strong>
            <br><small>Revenu ${ai.revenuePerPayment} $ / versement client</small>
            <span class="cost">${ai.techCost} TECH + ${ai.cashCost} $</span>
          </button>
          <button id="mvp-cancel">Annuler</button>
        </div>
      </div>
    `;
    document.getElementById('mvp-saas')?.addEventListener('click', () => {
      this.dispatch({ kind: 'launchMvp', mvpType: 'saas' });
      this.closeOverlay();
    });
    document.getElementById('mvp-ai')?.addEventListener('click', () => {
      this.dispatch({ kind: 'launchMvp', mvpType: 'ai' });
      this.closeOverlay();
    });
    document.getElementById('mvp-cancel')?.addEventListener('click', () => this.closeOverlay());
    this.overlayEl.classList.add('active');
  }

  /** Ce que le concurrent peut faire au joueur, sa protection actuelle, et comment l'améliorer. */
  openProtections(): void {
    const s = this.lastState;
    if (this.locked || !s) return;
    const b = this.balance;
    const rows = this.rivalAttacks.map((type) => {
      const shield = shieldOf(s, type, b);
      const { age, cash, tech } = b.rivalry.measures[type];
      const owned = s.measures.includes(type);
      const terms = owned ? '✓' : ageBlocker(s, age) ?? (tech > 0 ? `${tech} TECH` : money(cash));
      return `<li>
        <strong>${ATTACK_LABEL[type]}</strong><b>${percent(shield)}</b>
        <div class="gauge"><div style="width:${shield * 100}%"></div></div>
        <p>${attackRisk(type, b)}<br><em>${protectionAdvice(type, s, b)}</em></p>
        <button data-against="${type}" ${s.paused || measureBlocker(s, type, b) ? 'disabled' : ''} class="${owned ? 'owned' : ''}">${MEASURE_LABEL[type]}<span class="cost">${terms}</span></button>
      </li>`;
    });
    this.overlayEl.innerHTML = `
      <div class="modal wide">
        <h2>Protection</h2>
        <p>Il frappe sans prévenir : seul ce que vous avez fait avant vous protège. Chaque mesure s’achète une fois et arrête ${percent(b.rivalry.measureShield)} du coup.</p>
        <ul class="protections">${rows.join('')}</ul>
        <div class="options"><button id="protect-close">Fermer</button></div>
      </div>
    `;
    document.getElementById('protect-close')?.addEventListener('click', () => this.closeOverlay());
    this.overlayEl.querySelectorAll<HTMLButtonElement>('button[data-against]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.dispatch({ kind: 'protect', against: btn.dataset.against as AttackType });
        this.openProtections();
      });
    });
    this.overlayEl.classList.add('active');
  }

  closeOverlay(): void {
    this.preview = [];
    this.overlayEl.innerHTML = '';
    this.overlayEl.classList.remove('active');
  }

  /** `floor` : étage regardé par le joueur. */
  sync(race: Race, floor: number, selectedEmployeeId: number | null): void {
    const { player: s, rival } = race;
    this.lastState = s;
    this.rivalAttacks = playbook(race.level, this.balance).attacks;
    this.selectedZoneId = s.employees.find((e) => e.id === selectedEmployeeId)?.assignedZoneId ?? null;
    const b = this.balance;
    const net = netCashPerSec(s, b);
    const rev = revenuePerSec(s, b);
    const burn = runningCostPerSec(s, b);

    // CASH avec indicateur de tendance (net positif/négatif).
    const cashEl = this.value('v-cash');
    cashEl.textContent = `${money(Math.floor(s.resources.cash))} ${net >= 0 ? '▲' : '▼'}`;
    cashEl.className = `value ${net >= 0 ? 'good' : 'bad'}`;

    // TECH avec indication MVP.
    const techEl = this.value('v-tech');
    if (s.flags.mvpLaunched) {
      techEl.textContent = `${Math.floor(s.resources.tech)} ✓MVP`;
      techEl.className = 'value good';
    } else {
      techEl.textContent = `${Math.floor(s.resources.tech)}`;
      techEl.className = 'value';
    }

    // BRAND, avec une alerte quand plus aucun Marketing ne l'entretient.
    const brandEl = this.value('v-brand');
    const decaying = isBrandDecaying(s);
    brandEl.textContent = `${s.resources.brand.toFixed(1)}${decaying ? ' ↓' : ''}`;
    brandEl.className = `value ${decaying ? 'warn' : ''}`;

    this.value('v-clients').textContent = `${s.clients.length}`;

    const used = usedSpace(s);
    const spaceEl = this.value('v-space');
    spaceEl.textContent = `${used}/${s.office.space}`;
    spaceEl.className = `value ${used >= s.office.space ? 'warn' : ''}`;

    this.syncMorale(s);
    for (; this.departuresSeen < s.departures.length; this.departuresSeen++) {
      this.announce(s.departures[this.departuresSeen], s.office.floors > 1);
    }

    const burnEl = this.value('v-burn');
    burnEl.textContent = `${burn.toFixed(0)} $`;
    burnEl.title = `Dont ${chargesPerSec(s, b)} $/s de charges pour les étages`;
    this.value('v-rev').textContent = `${rev.toFixed(1)} $`;
    const share = investorsShare(s);
    const investorsEl = this.value('v-investors');
    investorsEl.textContent = percent(share);
    investorsEl.title = 'Leur part de ce que paie chaque client';
    investorsEl.parentElement!.hidden = share === 0;
    this.value('v-time').textContent = this.formatTime(s.elapsedSec);

    // Course — score des deux parties.
    const raceEl = this.value('v-race');
    const lead = s.clients.length - rival.clients.length;
    raceEl.textContent = `VOUS ${s.clients.length} · LUI ${rival.clients.length}`;
    raceEl.className = `value ${lead > 0 ? 'good' : lead < 0 ? 'bad' : ''}`;
    this.value('rival-level').textContent = LEVEL_LABEL[race.level];
    this.syncAges(race);
    this.syncIncident(race);
    this.syncAttack(race);
    this.syncFloors(s, floor);

    // Boutons.
    const blocked = s.paused || this.locked;
    this.btnRotate.disabled = blocked || this.selectedZoneId === null;

    const team = recruits(s);
    const party = teamBuildingCost(s, b);
    const delighted = team.every((e) => moodLevel(moodOf(e, s, b)) >= b.happiness.max);
    this.btnTeam.innerHTML = `Team building${team.length > 0 ? ` <span class="cost">${money(party)}</span>` : ''}`;
    this.btnTeam.disabled = blocked || delighted || s.resources.cash < party;
    this.person.sync(this.locked || this.isMenuOpen() ? null : this.personActions(s, team.find((e) => e.id === selectedEmployeeId)), s.paused);

    const shields = this.rivalAttacks.map((type) => shieldOf(s, type, b));
    const protection = shields.reduce((sum, shield) => sum + shield, 0) / shields.length;
    this.btnProtect.innerHTML = `Protection <span class="cost">${percent(protection)}</span>`;
    this.btnProtect.disabled = this.locked;

    const upgrade = b.product.upgrades[s.flags.mvpUpgradeLevel];
    if (s.flags.mvpLaunched) {
      const open = (age: Age, cost: number): number => (reached(s, age) ? cost : Infinity);
      const cheapest = Math.min(open(b.product.versions.age, versionCost(s, b)), upgrade ? open(upgrade.age, upgrade.techCost) : Infinity);
      const terms = cheapest === Infinity ? 'au prochain âge' : `dès ${cheapest} TECH`;
      this.btnMvp.innerHTML = `Améliorer le produit <span class="cost">${terms}</span>`;
      this.btnMvp.disabled = blocked;
    } else {
      this.btnMvp.innerHTML = 'Lancer le MVP';
      this.btnMvp.disabled = blocked || !canLaunchMvp(s, b);
    }

    const next = nextFloor(s, b);
    if (next) {
      const garage = floorsOwned(s) === 0;
      const name = garage ? 'Immeuble' : `Étage ${floorsOwned(s) + 1}`;
      const allowed = floorsOwned(s) < b.ages[s.age].floors;
      const terms = allowed ? `${money(next.cash)} + ${next.chargesPerSec} $/s` : expandBlocker(s, b);
      this.btnExpand.innerHTML = `${name} <span class="cost">${terms}</span>`;
      this.btnExpand.title = `${garage ? 'Emménager au premier étage' : 'Acheter un étage de plus'} : ${money(next.cash)}, puis ${next.chargesPerSec} $/s de charges.`;
      this.btnExpand.disabled = blocked || expandBlocker(s, b) !== null;
    } else {
      this.btnExpand.innerHTML = 'Immeuble complet ✓';
      this.btnExpand.title = '';
      this.btnExpand.disabled = true;
    }

    const offer = fundingOffer(s, b);
    const closed = fundingBlocker(s, b);
    this.btnFund.innerHTML = `Lever des fonds <span class="cost">${offer ? `${FUNDING_LABEL[s.age]} · ${money(offer.cash)}` : closed}</span>`;
    this.btnFund.disabled = blocked || !offer;

    // Statut : pause > message flash > rien.
    if (s.paused && !s.gameOver) {
      this.statusEl.textContent = '⏸ PAUSE — observation seule (ESPACE pour reprendre)';
      this.statusEl.style.color = 'var(--accent)';
    } else if (performance.now() < this.flashUntil) {
      this.statusEl.textContent = `${this.flashIsNews ? '' : '⚠ '}${this.flashMsg}`;
      this.statusEl.style.color = this.flashIsNews ? 'var(--warn)' : 'var(--bad)';
    } else if (s.clients.length > 0) {
      const nextPay = Math.ceil(secondsToNextPayment(s, b));
      const salaryTotal = s.employees.reduce((sum, e) => sum + e.salaryPerSec, 0) * b.payroll.cycleSec;
      if (salaryTotal > 0) {
        const nextSal = Math.ceil(secondsToNextPayroll(s, b));
        if (nextSal <= nextPay) {
          this.statusEl.textContent = `Paie dans ${nextSal}s (−${salaryTotal} $) · Clients dans ${nextPay}s (+${money(s.clients.length * effectiveRevenuePerPayment(s, b))})`;
          this.statusEl.style.color = salaryTotal > s.resources.cash ? 'var(--bad)' : 'var(--warn)';
        } else {
          this.statusEl.textContent = `Prochain versement clients dans ${nextPay}s (+${money(s.clients.length * effectiveRevenuePerPayment(s, b))})`;
          this.statusEl.style.color = 'var(--good)';
        }
      } else {
        this.statusEl.textContent = `Prochain versement clients dans ${nextPay}s (+${money(s.clients.length * effectiveRevenuePerPayment(s, b))})`;
        this.statusEl.style.color = 'var(--good)';
      }
    } else {
      this.statusEl.textContent = '';
    }

    if (s.gameOver && !this.locked) this.showGameOver(s);
  }

  /** La pastille d'âge du joueur, celle du concurrent, et l'annonce de tout changement. */
  private syncAges({ player: s, rival }: Race): void {
    const next = nextAge(s);
    const ready = next !== null && advanceBlocker(s, this.balance) === null;
    const goal = next ? agePriceHtml(this.balance.ages[next], s.resources) : 'Dernier âge';
    const html = `${emblemHtml(s.age)}<span><strong>${AGE_LABEL[s.age]}</strong><small>${ready ? `Passer à l’${AGE_LABEL[next]}` : goal}</small></span>`;
    if (html !== this.shownAge) this.ageEl.innerHTML = this.shownAge = html;
    this.ageEl.classList.toggle('ready', ready);
    this.value('rival-age').textContent = AGE_LABEL[rival.age];

    const seen = this.agesSeen;
    this.agesSeen = { player: s.age, rival: rival.age };
    if (seen && seen.rival !== rival.age) this.flash(`Le concurrent entre dans l’${AGE_LABEL[rival.age]}`, 6000, true);
    if (seen && seen.player !== s.age) this.celebrate(s.age);
  }

  /** Annonce un nouvel âge au milieu du plateau, sans arrêter le jeu. */
  private celebrate(age: Age): void {
    const banner = document.createElement('div');
    banner.id = 'new-age';
    banner.innerHTML = `${emblemHtml(age)}<strong>${AGE_LABEL[age]}</strong>`;
    banner.addEventListener('animationend', (e) => e.target === banner && banner.remove());
    document.getElementById('new-age')?.remove();
    this.overlayEl.insertAdjacentElement('afterend', banner);
  }

  /** Les quatre âges, ce que chacun ouvre, et le passage au suivant. */
  openAges(): void {
    const s = this.lastState;
    if (this.locked || !s) return;
    const b = this.balance;
    const next = nextAge(s);
    const cards = AGES.map((age) => {
      const status = age === s.age ? 'Vous y êtes' : reached(s, age) ? 'Passé' : agePriceHtml(b.ages[age], s.resources);
      return `<li class="${age === s.age ? 'current' : reached(s, age) ? '' : 'ahead'}">
        ${emblemHtml(age)}<strong>${AGE_LABEL[age]}</strong><p class="status">${status}</p>
        <ul>${ageUnlocks(age, b).map((x) => `<li>${x}</li>`).join('')}</ul>
      </li>`;
    });
    const go = next
      ? `<button id="advance" class="picked" ${s.paused || advanceBlocker(s, b) ? 'disabled' : ''}>Passer à l’${AGE_LABEL[next]}<span class="cost">${agePriceHtml(b.ages[next], s.resources)}</span></button>`
      : '';
    this.overlayEl.innerHTML = `
      <div class="modal wide">
        <h2>Les quatre âges</h2>
        <ol class="ages">${cards.join('')}</ol>
        ${fundingOffer(s, b) && next ? `<p>La levée ${FUNDING_LABEL[s.age]} n’existe que pendant l’${AGE_LABEL[s.age]}.</p>` : ''}
        <div class="options">${go}<button id="ages-close">Fermer</button></div>
      </div>
    `;
    document.getElementById('advance')?.addEventListener('click', () => {
      this.dispatch({ kind: 'advanceAge' });
      this.closeOverlay();
    });
    document.getElementById('ages-close')?.addEventListener('click', () => this.closeOverlay());
    this.overlayEl.classList.add('active');
  }

  /** Levée de fonds de l'âge en cours : ce qu'on reçoit, et ce que chaque client rapportera ensuite. */
  openFunding(): void {
    const s = this.lastState;
    const b = this.balance;
    const offer = s && fundingOffer(s, b);
    if (this.locked || !offer) return;
    const blocker = fundingBlocker(s, b);
    const now = effectiveRevenuePerPayment(s, b);
    const after = clientPrice(s, b) * (1 - investorsShare(s) - offer.share);
    const past = s.rounds.map((r) => `<li>${FUNDING_LABEL[r.age]} : ${money(r.cash)} reçus, ${percent(r.share)} par client</li>`);
    this.overlayEl.innerHTML = `
      <div class="modal">
        <h2>Lever des fonds : ${FUNDING_LABEL[s.age]}</h2>
        <dl class="deal">
          <dt>Vous recevez</dt><dd class="good">+${money(offer.cash)}</dd>
          <dt>Les investisseurs prennent</dt><dd class="bad">${percent(offer.share)} de ce que paie chaque client</dd>
          ${s.flags.mvpLaunched ? `<dt>Un client vous rapporte</dt><dd>${price(now)} → ${price(after)} par versement</dd>` : ''}
        </dl>
        <p>Pour tous vos clients, jusqu’à la fin de la partie. La ${FUNDING_LABEL[s.age]} n’existe que pendant l’${AGE_LABEL[s.age]}.</p>
        ${past.length > 0 ? `<h3>Déjà levé</h3><ul class="past">${past.join('')}</ul>` : ''}
        <div class="options">
          <button id="fund-sign" class="zone-fin" ${s.paused || blocker ? 'disabled' : ''}>Signer<span class="cost">${blocker ?? ''}</span></button>
          <button id="fund-close">Fermer</button>
        </div>
      </div>
    `;
    document.getElementById('fund-sign')?.addEventListener('click', () => {
      this.dispatch({ kind: 'raiseFunds' });
      this.closeOverlay();
    });
    document.getElementById('fund-close')?.addEventListener('click', () => this.closeOverlay());
    this.overlayEl.classList.add('active');
  }

  /** Fiche d'une recrue : qui elle est, et ce que les RH peuvent faire pour elle. */
  private personActions(s: GameState, e: Employee | undefined): Parameters<PersonCard['sync']>[0] {
    if (!e) return null;
    const b = this.balance;
    const pole = s.zones.find((z) => z.id === e.assignedZoneId)?.type;
    const next = promotion(e, b);
    const actions: Record<PersonAction, { label: string; price: string; note: string; blocker: string | null }> = {
      raise: { label: 'Augmenter', price: money(raiseCost(e, b)), note: 'Son humeur remonte au maximum', blocker: raiseBlocker(s, e, b) },
      promote: {
        label: next ? `Promouvoir ${this.profileLabel(next.to)}` : 'Promouvoir',
        price: next ? `${money(next.cash)}${next.brand > 0 ? ` + ${next.brand} ◆` : ''}` : '',
        note: 'Produit deux fois plus, ravi, sur la même case',
        blocker: promotionBlocker(s, e, b),
      },
      fire: { label: 'Licencier', price: money(severance(e, b)), note: 'Son bureau part aussi : la case se libère', blocker: fireBlocker(s, e, b) },
    };
    const mood = moodLevel(moodOf(e, s, b));
    return { id: e.id, title: `${this.profileLabel(e.profile)} · ${pole ? POLE[pole].label : 'sans poste'}`, mood, actions };
  }

  /** L'ascenseur : étages possédés, celui qu'on regarde, et les postes à pourvoir de chacun. */
  private syncFloors(s: GameState, current: number): void {
    const count = floorsOwned(s);
    const floors = Array.from({ length: count > 1 ? count : 0 }, (_, i) => count - 1 - i);
    const html = floors
      .map((floor) => {
        const vacant = s.zones.filter((z) => z.pos.floor === floor && z.assignedEmployeeId === null && z.buildSecondsRemaining === 0).length;
        const badge = vacant > 0 ? `<span class="vacant" title="${plural(vacant, 'poste')} à pourvoir">${vacant}</span>` : '';
        const plan = s.office.plans[floor] as Engine;
        const name = `Étage ${floor + 1} · ${POLE[plan].label}`;
        return `<button data-floor="${floor}" class="${POLE[plan].css} ${floor === current ? 'picked' : ''}" aria-label="${name}" title="${name}">${floor + 1}${badge}</button>`;
      })
      .join('');
    if (html === this.shownFloors) return;
    this.shownFloors = html;
    this.floorsEl.innerHTML = html;
  }

  /** Bandeau des imprévus : celui qui vient de tomber, ceux qui durent, celui qui arrive. */
  private syncIncident({ player: s, incident, lastIncident }: Race): void {
    const b = this.balance;
    const lines: string[] = [];
    if (lastIncident && s.elapsedSec - lastIncident.atSec < OUTCOME_SEC) {
      lines.push(`<strong>${INCIDENT_LABEL[lastIncident.type]}</strong> ${incidentOutcome(lastIncident)}`);
    } else {
      for (const type of ['outage', 'priceWar', 'boom'] as const) {
        if (s.effects[type] > 0) lines.push(`<strong>${INCIDENT_LABEL[type]}</strong> encore ${Math.ceil(s.effects[type])} s`);
      }
    }
    if (incident.inSec <= b.incidents.noticeSec) {
      lines.push(`<strong>${INCIDENT_LABEL[incident.type]} dans ${Math.ceil(incident.inSec)} s</strong> ${incidentForecast(incident.type, s, b)}`);
    }
    const html = lines.map((line) => `<div>${line}</div>`).join('');
    if (html === this.shownIncident) return;
    this.shownIncident = html;
    this.incidentEl.innerHTML = html;
  }

  /** Bandeau du concurrent : le coup bas qui vient de tomber, puis ce qu'il en reste. */
  private syncAttack({ player: s, lastAttack }: Race): void {
    const fresh = lastAttack && s.elapsedSec - lastAttack.atSec < ATTACK_SEC;
    const lasting = (['brandBid', 'lawsuit', 'smear', 'fakeDemos'] as const).filter((type) => s.effects[type] > 0);
    const html = fresh
      ? `<strong>${ATTACK_LABEL[lastAttack.type]} :</strong> ${attackOutcome(lastAttack)}`
      : lasting.map((type) => `<strong>${ATTACK_LABEL[type]}</strong> encore ${Math.ceil(s.effects[type])} s`).join(' · ');
    if (html === this.shownAttack) return;
    this.shownAttack = html;
    this.attackEl.innerHTML = html;
    this.attackEl.className = fresh && lastAttack.impact === 0 ? 'won' : '';
  }

  /** Humeur moyenne des recrues, avec son smiley. */
  private syncMorale(s: GameState): void {
    const morale = averageMood(s, this.balance);
    const text = morale === null ? '–' : `${smileyHtml(moodLevel(morale))}${morale.toFixed(1)}`;
    if (text === this.shownMorale) return;
    this.shownMorale = text;
    const el = this.value('v-morale');
    el.innerHTML = text;
    el.className = `value ${morale !== null && moodLevel(morale) <= 2 ? 'bad' : ''}`;
  }

  showRaceResult({ winner, level, player, rival }: Race): void {
    this.locked = true;
    this.closeOverlay();
    const won = winner === 'player';
    const win = this.balance.competition.winClients;
    this.overlayEl.innerHTML = `
      <div class="modal ${won ? 'win' : 'gameover'}">
        <h2>${won ? 'VICTOIRE !' : 'DÉFAITE'}</h2>
        <p>${won
          ? `Vous avez atteint ${win} clients avant le concurrent !`
          : `Le concurrent vous a devancé avec ${win} clients.`
        }</p>
        <p>Vous : ${plural(player.clients.length, 'client')} · Concurrent : ${plural(rival.clients.length, 'client')}<br>Niveau ${LEVEL_LABEL[level].toLowerCase()} · ${this.formatTime(player.elapsedSec)}</p>
        <div class="options">
          <button id="restart">Rejouer</button>
        </div>
      </div>
    `;
    document.getElementById('restart')?.addEventListener('click', () => location.reload());
    this.overlayEl.classList.add('active');
  }

  private showGameOver(s: GameState): void {
    this.locked = true;
    this.closeOverlay();
    this.overlayEl.innerHTML = `
      <div class="modal gameover">
        <h2>${s.gameOverReason ?? 'Game over'}</h2>
        <p>Vous avez survécu ${this.formatTime(s.elapsedSec)} · ${s.clients.length} clients actifs à la fin.</p>
        <div class="options">
          <button id="restart">Rejouer</button>
        </div>
      </div>
    `;
    document.getElementById('restart')?.addEventListener('click', () => location.reload());
    this.overlayEl.classList.add('active');
  }

  private profileLabel(profile: EmployeeProfile | 'cofounder'): string {
    const labels: Record<string, string> = {
      cofounder: 'Cofounder',
      stagiaire: 'Stagiaire',
      manager: 'Manager',
      headOf: 'Head of',
    };
    return labels[profile] ?? profile;
  }

  private value(id: string): HTMLElement {
    return document.getElementById(id)!;
  }

  private formatTime(sec: number): string {
    const total = Math.floor(sec);
    const m = Math.floor(total / 60);
    const s = total % 60;
    return `${m}:${s.toString().padStart(2, '0')}`;
  }
}
