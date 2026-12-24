import type { Balance, RivalLevel } from '../config/balance';
import type { Amenity } from '../core/amenity';
import type { Command } from '../core/commands';
import type { Employee } from '../core/employee';
import type { Departure, GameState } from '../core/gamestate';
import { poleAt, poleCells } from '../core/office';
import { playbook } from '../core/aiPlayer';
import type { Race } from '../core/race';
import {
  amenityBlocker,
  amenityPole,
  averageMood,
  brandSalesMultiplier,
  canLaunchMvp,
  chargesPerSec,
  effectiveRevenuePerPayment,
  expandBlocker,
  fitsPole,
  floorsOwned,
  hrCoverage,
  isBrandDecaying,
  isOccupied,
  marketingSalesBonus,
  measureBlocker,
  moodLevel,
  moodOf,
  netCashPerSec,
  nextFloor,
  poleOutput,
  population,
  raiseBlocker,
  raiseCost,
  recruits,
  revenuePerSec,
  runningCostPerSec,
  secondsToNextPayment,
  secondsToNextPayroll,
  shieldOf,
  staffed,
  teamBuildingCost,
  usedSpace,
} from '../core/selectors';
import { loadLevel, saveLevel } from '../save';
import type { AmenityType, AttackType, EmployeeProfile, GridPos, ZoneType } from '../core/types';
import type { Zone } from '../core/zone';
import { AMENITY_LABEL, amenityEffect } from './amenityText';
import { ATTACK_LABEL, attackOutcome, attackRisk, MEASURE_LABEL, protectionAdvice } from './attackText';
import { formatStay, money, percent, plural } from './format';
import { INCIDENT_LABEL, incidentForecast, incidentOutcome } from './incidentText';
import { LEVEL_LABEL, LEVEL_STYLE, LEVELS } from './levelText';
import { smileyHtml } from './smiley';

/** Durée d'affichage du bilan d'un imprévu, et d'un coup bas que rien n'annonçait (secondes de jeu). */
const OUTCOME_SEC = 10;
const ATTACK_SEC = 15;

const POLE: Record<ZoneType, { label: string; css: string }> = {
  engineering: { label: 'Engineering', css: 'zone-eng' },
  marketing: { label: 'Marketing', css: 'zone-mkt' },
  sales: { label: 'Sales', css: 'zone-sales' },
  hr: { label: 'RH', css: 'zone-hr' },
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

  private btnMvp!: HTMLButtonElement;
  private btnExpand!: HTMLButtonElement;
  private btnTeam!: HTMLButtonElement;
  private btnProtect!: HTMLButtonElement;
  private btnRotate!: HTMLButtonElement;

  private zoneMenuZoneId: number | null = null;
  /** Poste de l'employé sélectionné, cible du bouton « Pivoter ». */
  private selectedZoneId: number | null = null;
  /** Recrue sélectionnée que les RH peuvent augmenter : le bouton du team building sert alors à ça. */
  private raiseId: number | null = null;
  /** Menu de départ ou écran de fin affiché : le plateau ne répond plus. */
  private locked = false;

  private flashMsg = '';
  private flashUntil = 0;
  /** Départs déjà annoncés au joueur. */
  private departuresSeen = 0;
  /** Dernier moral affiché, pour ne redessiner le smiley que s'il change. */
  private shownMorale = '';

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
      ${this.stat('SURVIE', 'v-time')}
      ${this.stat(`COURSE → ${win}`, 'v-race')}
    `;

    controls.innerHTML = `
      <button id="btn-mvp"></button>
      <button id="btn-expand"></button>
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

    this.btnMvp.addEventListener('click', () => this.openMvpModal());
    this.btnProtect.addEventListener('click', () => this.openProtections());
    this.btnRotate = document.getElementById('btn-rotate') as HTMLButtonElement;
    this.btnExpand.addEventListener('click', () => this.dispatch({ kind: 'expand' }));
    this.btnTeam.addEventListener('click', () =>
      this.dispatch(this.raiseId === null ? { kind: 'teamBuilding' } : { kind: 'raise', employeeId: this.raiseId }),
    );
    this.btnRotate.addEventListener('click', () => {
      if (this.selectedZoneId !== null) this.dispatch({ kind: 'rotate', id: this.selectedZoneId });
    });
  }

  private stat(label: string, id: string): string {
    return `<div class="stat"><span class="label">${label}</span><span class="value" id="${id}">–</span></div>`;
  }

  flash(message: string, durationMs = 2500): void {
    this.flashMsg = message;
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

  /** Place libre d'un pôle : y installer un poste de ce département, ou un aménagement. */
  openBuildMenu(pos: GridPos): void {
    const s = this.lastState;
    const pole = s && poleAt(s.office, pos);
    if (this.locked || !pole) return;
    const b = this.balance;
    const role: Record<ZoneType, string> = {
      engineering: 'Produit de la TECH, pour lancer puis améliorer le MVP.',
      marketing: `Accélère tous vos Sales (+${Math.round(marketingSalesBonus(b) * 100)} %), coûte ${b.zones.marketing.cashCostPerSec}&nbsp;$/s.`,
      sales: 'Acquiert des CLIENTS, une fois le MVP lancé.',
      hr: `Un poste suit ${b.zones.hr.recruitsPerDesk} recrues : leur moral s’use ${1 / (1 - b.zones.hr.moodLossCut)} fois moins vite. Les RH remplacent aussi les départs, négocient les augmentations et préparent les BSPCE.<br>Équipe suivie : ${percent(hrCoverage(s, b))}`,
    };
    const free = poleCells(s.office, pole).filter((c) => c.floor === pos.floor && !isOccupied(s, c)).length;
    const boost = Math.round((poleOutput(s, pole, pos.floor, b) - 1) * 100);
    this.overlayEl.innerHTML = `
      <div class="modal">
        <h2>Pôle ${POLE[pole].label}</h2>
        <p>${role[pole]}<br>Espace libre : ${plural(free, 'case')} dans ce pôle, ${s.office.space - usedSpace(s)} en tout${boost > 0 ? ` · Efficacité +${boost} %` : ''}</p>
        <div class="options">
          <button id="build-ok" class="${POLE[pole].css}">Installer un poste<span class="cost">${b.zones[pole].buildCost} $</span></button>
          ${this.amenityButtonsHtml(s, pos, pole)}
          <button id="build-cancel">Annuler</button>
        </div>
      </div>
    `;
    document.getElementById('build-ok')?.addEventListener('click', () => {
      this.dispatch({ kind: 'buildZone', pos });
      this.closeOverlay();
    });
    this.overlayEl.querySelectorAll<HTMLButtonElement>('button[data-amenity]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.dispatch({ kind: 'buildAmenity', pos, amenity: btn.dataset.amenity as AmenityType });
        this.closeOverlay();
      });
    });
    document.getElementById('build-cancel')?.addEventListener('click', () => this.closeOverlay());
    this.overlayEl.classList.add('active');
  }

  /** Les aménagements au choix, humeur puis efficacité ; ceux qui n'ont pas la place disent pourquoi. */
  private amenityButtonsHtml(s: GameState, pos: GridPos, pole: ZoneType): string {
    const b = this.balance;
    const types = (Object.keys(b.amenities) as AmenityType[]).filter((t) => fitsPole(t, pole, b));
    const button = (type: AmenityType): string => {
      const { cost, size } = b.amenities[type];
      const cells = size[0] * size[1];
      const blocker = amenityBlocker(s, type, pos, b);
      const affordable = s.resources.cash >= cost;
      const note = blocker && affordable ? blocker : amenityEffect(type, POLE[pole].label, b);
      return `<button data-amenity="${type}" ${blocker ? 'disabled' : ''}>
        <strong>${AMENITY_LABEL[type]}</strong><small>${note}</small>
        <small>${cost} $ · ${plural(cells, 'case')}</small>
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

  /** Ouvre le menu de recrutement / gestion d'une zone cliquée. */
  openZoneMenu(zone: Zone, occupant: Employee | undefined): void {
    if (this.locked) return;
    this.zoneMenuZoneId = zone.id;
    const s = this.lastState;
    const b = this.balance;
    const zoneLabel = POLE[zone.type].label;

    if (occupant) {
      this.renderOccupiedZoneMenu(zone, occupant, zoneLabel);
    } else {
      this.renderRecruitMenu(zone, zoneLabel, s, b);
    }
  }

  private renderRecruitMenu(zone: Zone, zoneLabel: string, s: GameState | null, b: Balance): void {
    const popFull = s ? population(s) >= s.office.space : false;
    const cash = s?.resources.cash ?? 0;
    const brand = s?.resources.brand ?? 0;

    const p = b.profiles;

    const stagiaireCantAfford = cash < p.stagiaire.cashCost;
    const managerCantAfford = cash < p.manager.cashCost;
    const headOfCantAfford = cash < p.headOf.cashCost || brand < p.headOf.brandCost;

    const upgradeSection = zone.type === 'engineering' ? this.mvpUpgradeSectionHtml(s) : '';

    this.overlayEl.innerHTML = `
      <div class="modal">
        <h2>${zoneLabel} · Recruter</h2>
        <p>Poste vide — plus le niveau est élevé, plus la recrue reste longtemps :</p>
        <div class="options">
          <button class="profile-stagiaire" data-profile="stagiaire"
            ${popFull || stagiaireCantAfford ? 'disabled' : ''}>
            <strong>Stagiaire</strong> <span class="profile-mult">×0.5</span>
            <br><small>Demi-production · reste ~${formatStay(p.stagiaire.staySec)}</small>
            <span class="cost">${p.stagiaire.cashCost} $</span>
          </button>
          <button class="profile-manager" data-profile="manager"
            ${popFull || managerCantAfford ? 'disabled' : ''}>
            <strong>Manager</strong> <span class="profile-mult">×1.0</span>
            <br><small>Production nominale · reste ~${formatStay(p.manager.staySec)}</small>
            <span class="cost">${p.manager.cashCost} $</span>
          </button>
          <button class="profile-headof" data-profile="headOf"
            ${popFull || headOfCantAfford ? 'disabled' : ''}>
            <strong>Head of</strong> <span class="profile-mult">×2.0</span>
            <br><small>Double production · reste ~${formatStay(p.headOf.staySec)}</small>
            <span class="cost">${p.headOf.cashCost} $ + ${p.headOf.brandCost} ◆</span>
          </button>
          ${popFull ? '<p class="warn-inline">Plus de place dans les locaux</p>' : ''}
          ${upgradeSection}
          <button id="zone-rotate">Pivoter le bureau</button>
          <button id="zone-cancel">Annuler</button>
        </div>
      </div>
    `;

    this.overlayEl.querySelectorAll<HTMLButtonElement>('button[data-profile]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const profile = btn.dataset.profile as EmployeeProfile;
        if (this.zoneMenuZoneId !== null) {
          this.dispatch({ kind: 'recruit', profile, zoneId: this.zoneMenuZoneId });
        }
        this.closeOverlay();
      });
    });
    if (zone.type === 'engineering') this.wireMvpUpgradeTiers();
    // Le menu reste ouvert : on peut enchaîner plusieurs quarts de tour.
    document.getElementById('zone-rotate')?.addEventListener('click', () => {
      this.dispatch({ kind: 'rotate', id: zone.id });
    });
    document.getElementById('zone-cancel')?.addEventListener('click', () => this.closeOverlay());
    this.overlayEl.classList.add('active');
  }

  private renderOccupiedZoneMenu(zone: Zone, occupant: Employee, zoneLabel: string): void {
    const profileLabel = this.profileLabel(occupant.profile);
    const mult = occupant.productionMultiplier;
    const upgradeSection = zone.type === 'engineering' ? this.mvpUpgradeSectionHtml(this.lastState) : '';

    this.overlayEl.innerHTML = `
      <div class="modal">
        <h2>${zoneLabel} · ${profileLabel}</h2>
        <p>Production ×${mult}${occupant.salaryPerSec > 0 ? ` · Salaire ${occupant.salaryPerSec} $/s` : ''}</p>
        <div class="options">
          <button id="zone-free">Libérer l'employé → banc</button>
          ${upgradeSection}
          <button id="zone-cancel">Annuler</button>
        </div>
      </div>
    `;
    document.getElementById('zone-free')?.addEventListener('click', () => {
      this.dispatch({ kind: 'unassign', employeeId: occupant.id });
      this.closeOverlay();
    });
    if (zone.type === 'engineering') this.wireMvpUpgradeTiers();
    document.getElementById('zone-cancel')?.addEventListener('click', () => this.closeOverlay());
    this.overlayEl.classList.add('active');
  }

  /**
   * HTML d'une section "Améliorer le MVP" à injecter dans le menu d'une zone
   * Engineering (occupée OU vide). Chaque palier coûte de la TECH et ajoute
   * un bonus cumulatif au revenu par versement client (s'applique au-dessus
   * du revenu de base du MVP choisi).
   */
  private mvpUpgradeSectionHtml(s: GameState | null): string {
    if (!s) return '';
    const b = this.balance;
    const upgrades = b.product.upgrades;
    const level = s.flags.mvpUpgradeLevel;
    const launched = s.flags.mvpLaunched;
    const eff = launched ? effectiveRevenuePerPayment(s, b) : 0;

    const header = `
      <div style="border-top:1px solid var(--border);padding-top:8px;margin-top:2px;">
        <strong style="font-size:13px;">Améliorer le MVP</strong>
        <p style="margin:2px 0 6px;font-size:11px;color:var(--muted);">
          ${launched ? `Prix par versement actuel : ${money(eff)}` : 'Lancez d’abord le MVP pour acheter des paliers'}
        </p>
      </div>`;

    const tiers = upgrades.map((u, i) => {
      let label: string;
      let disabled: boolean;
      if (i < level) {
        label = `Palier ${i + 1} — Acquis ✓`;
        disabled = true;
      } else if (!launched || i > level) {
        label = `Palier ${i + 1} — ${i > level ? 'Verrouillé' : 'Indisponible'}`;
        disabled = true;
      } else {
        // i === level && launched : palier disponible à l'achat.
        label = `Palier ${i + 1} — Acheter`;
        disabled = s.resources.tech < u.techCost;
      }
      return `<button class="zone-eng" data-upgrade-tier="${i}" ${disabled ? 'disabled' : ''}>
        ${label} <span class="cost">${u.techCost} TECH · +${u.revenuePerPaymentBonus} $/versement</span>
      </button>`;
    }).join('');

    return header + tiers;
  }

  private wireMvpUpgradeTiers(): void {
    this.overlayEl.querySelectorAll<HTMLButtonElement>('button[data-upgrade-tier]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.dispatch({ kind: 'upgradeMvp' });
        this.closeOverlay();
      });
    });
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
        <p>Choisissez votre stratégie produit :</p>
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
      const { cash, tech } = b.rivalry.measures[type];
      const owned = s.measures.includes(type);
      const price = owned ? '✓' : tech > 0 ? `${tech} TECH` : money(cash);
      return `<li>
        <strong>${ATTACK_LABEL[type]}</strong><b>${percent(shield)}</b>
        <div class="gauge"><div style="width:${shield * 100}%"></div></div>
        <p>${attackRisk(type, b)}<br><em>${protectionAdvice(type, s, b)}</em></p>
        <button data-against="${type}" ${s.paused || measureBlocker(s, type, b) ? 'disabled' : ''} class="${owned ? 'owned' : ''}">${MEASURE_LABEL[type]}<span class="cost">${price}</span></button>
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
    this.zoneMenuZoneId = null;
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

    // BRAND avec son effet sur les Sales, et une alerte quand plus aucun Marketing ne l'entretient.
    const brandEl = this.value('v-brand');
    const decaying = isBrandDecaying(s);
    const salesBonus = Math.round((brandSalesMultiplier(s, b) - 1) * 100);
    brandEl.textContent = `${s.resources.brand.toFixed(1)}${salesBonus > 0 ? ` +${salesBonus} %` : ''}${decaying ? ' ↓' : ''}`;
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
    this.value('v-time').textContent = this.formatTime(s.elapsedSec);

    // Course — score des deux parties.
    const raceEl = this.value('v-race');
    const lead = s.clients.length - rival.clients.length;
    raceEl.textContent = `VOUS ${s.clients.length} · LUI ${rival.clients.length}`;
    raceEl.className = `value ${lead > 0 ? 'good' : lead < 0 ? 'bad' : ''}`;
    this.value('rival-level').textContent = LEVEL_LABEL[race.level];
    this.syncIncident(race);
    this.syncAttack(race);
    this.syncFloors(s, floor);

    // Boutons.
    const blocked = s.paused || this.locked;
    this.btnRotate.disabled = blocked || this.selectedZoneId === null;

    const team = recruits(s);
    const party = teamBuildingCost(s, b);
    const delighted = team.every((e) => moodLevel(moodOf(e, s, b)) >= b.happiness.max);
    const chosen = staffed(s, 'hr') > 0 ? team.find((e) => e.id === selectedEmployeeId) : undefined;
    this.raiseId = chosen?.id ?? null;
    if (chosen) {
      this.btnTeam.innerHTML = `Augmenter <span class="cost">${money(raiseCost(chosen, b) ?? 0)}</span>`;
      this.btnTeam.title = `Une prime pour ce ${this.profileLabel(chosen.profile)} : son humeur remonte au maximum.`;
      this.btnTeam.disabled = blocked || raiseBlocker(s, chosen, b) !== null;
    } else {
      this.btnTeam.innerHTML = `Team building${team.length > 0 ? ` <span class="cost">${money(party)}</span>` : ''}`;
      this.btnTeam.title = 'Remonte l’humeur de toutes vos recrues : elles restent plus longtemps.';
      this.btnTeam.disabled = blocked || delighted || s.resources.cash < party;
    }

    const shields = this.rivalAttacks.map((type) => shieldOf(s, type, b));
    const protection = shields.reduce((sum, shield) => sum + shield, 0) / shields.length;
    this.btnProtect.innerHTML = `Protection <span class="cost">${percent(protection)}</span>`;
    this.btnProtect.disabled = this.locked;

    if (s.flags.mvpLaunched) {
      this.btnMvp.innerHTML = 'MVP lancé ✓';
      this.btnMvp.disabled = true;
    } else {
      this.btnMvp.innerHTML = 'Lancer le MVP';
      this.btnMvp.disabled = blocked || !canLaunchMvp(s, b);
    }

    const next = nextFloor(s, b);
    if (next) {
      const garage = floorsOwned(s) === 0;
      const name = garage ? 'Immeuble' : `Étage ${floorsOwned(s) + 1}`;
      const price = `${money(next.cash)} + ${next.chargesPerSec} $/s`;
      const terms = s.clients.length < next.clients ? `dès ${plural(next.clients, 'client')}` : price;
      this.btnExpand.innerHTML = `${name} <span class="cost">${terms}</span>`;
      this.btnExpand.title = `${garage ? 'Emménager au premier étage' : 'Acheter un étage de plus'} : ${money(next.cash)}, puis ${next.chargesPerSec} $/s de charges.`;
      this.btnExpand.disabled = blocked || expandBlocker(s, b) !== null;
    } else {
      this.btnExpand.innerHTML = 'Immeuble complet ✓';
      this.btnExpand.title = '';
      this.btnExpand.disabled = true;
    }

    // Statut : pause > message flash > rien.
    if (s.paused && !s.gameOver) {
      this.statusEl.textContent = '⏸ PAUSE — observation seule (ESPACE pour reprendre)';
      this.statusEl.style.color = 'var(--accent)';
    } else if (performance.now() < this.flashUntil) {
      this.statusEl.textContent = `⚠ ${this.flashMsg}`;
      this.statusEl.style.color = 'var(--bad)';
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

  /** L'ascenseur : étages possédés, celui qu'on regarde, et les postes à pourvoir de chacun. */
  private syncFloors(s: GameState, current: number): void {
    const count = floorsOwned(s);
    const floors = Array.from({ length: count > 1 ? count : 0 }, (_, i) => count - 1 - i);
    const html = floors
      .map((floor) => {
        const vacant = s.zones.filter((z) => z.pos.floor === floor && z.assignedEmployeeId === null && z.buildSecondsRemaining === 0).length;
        const badge = vacant > 0 ? `<span class="vacant" title="${plural(vacant, 'poste')} à pourvoir">${vacant}</span>` : '';
        return `<button data-floor="${floor}" class="${floor === current ? 'picked' : ''}" aria-label="Étage ${floor + 1}">${floor + 1}${badge}</button>`;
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
