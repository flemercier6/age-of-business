import type { Balance, RivalLevel } from '../config/balance';
import { advanceBlocker, AGE_LABEL, ageBlocker, AGES, nextAge, reached, type Age } from '../core/ages';
import type { Amenity } from '../core/amenity';
import type { Command } from '../core/commands';
import type { Employee } from '../core/employee';
import { roundBlocker, roundOffer } from '../core/funding';
import type { Departure, GameState, Strike } from '../core/gamestate';
import { space } from '../core/office';
import { playbook } from '../core/aiPlayer';
import type { Race, Side } from '../core/race';
import {
  amenityBlocker,
  averageMood,
  canLaunchMvp,
  chargesPerSec,
  clientPrice,
  effectiveRevenuePerPayment,
  expandBlocker,
  findSpot,
  fireBlocker,
  freeSpace,
  floorsOwned,
  headcountLimit,
  hirings,
  investorsShare,
  loanShare,
  nextPayment,
  isBrandDecaying,
  moodLevel,
  moodOf,
  netCashPerSec,
  nextFloor,
  poleBlocker,
  population,
  promotion,
  promotionBlocker,
  raiseBlocker,
  raiseCost,
  recruitBlocker,
  recruiters,
  recruits,
  revenuePerSec,
  runningCostPerSec,
  secondsToNextPayment,
  secondsToNextPayroll,
  severance,
  roleBlocker,
  staffed,
  teamBuildingCost,
  versionCost,
} from '../core/selectors';
import { marketShare } from '../core/victory';
import { nameOf } from '../render/theme';
import { loadLevel, saveLevel } from '../save';
import type { AmenityType, AttackType, EmployeeProfile, GridPos, ZoneType } from '../core/types';
import type { Zone } from '../core/zone';
import { fundingHtml } from './fundingMenu';
import { agePriceHtml, ageUnlocks, emblemHtml, FUNDING_LABEL } from './ageText';
import { AMENITY_LABEL, amenityEffect } from './amenityText';
import { ATTACK_LABEL, hitText, strikeText } from './attackText';
import { clock, formatStay, money, percent, plural, price } from './format';
import { INCIDENT_LABEL, incidentForecast, incidentOutcome } from './incidentText';
import { LEVEL_LABEL, LEVEL_STYLE, LEVELS } from './levelText';
import { morph } from './morph';
import { PersonCard, type PersonAction } from './PersonCard';
import { POLE, poleEffect, poleRole, POLES } from './poleText';
import { rivalryHtml } from './rivalryMenu';
import { smileyHtml } from './smiley';
import { endText, runningVictories, setbackText, victoryHtml, VICTORY_LABEL } from './victoryMenu';

/** Durée d'affichage du bilan d'un imprévu, et d'un coup bas que rien n'annonçait (secondes de jeu). */
const OUTCOME_SEC = 10;
const ATTACK_SEC = 15;

interface LiveMenu {
  /** Dernier contenu affiché. */
  html: string;
  /** Contenu actuel, ou null si le menu n'a plus lieu d'être. */
  render: () => string | null;
  click: (btn: HTMLButtonElement) => void;
  hover?: (btn: HTMLButtonElement) => void;
  input?: (field: HTMLInputElement) => void;
}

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
  private victoryEl: HTMLElement;
  private shownVictory = '';
  /** Ascenseur : un bouton par étage, au bord du plateau du joueur. */
  private floorsEl: HTMLElement;
  private shownFloors = '';
  private overlayEl: HTMLElement;
  /** Pastille de l'âge du joueur : elle ouvre le menu des âges. */
  private ageEl: HTMLButtonElement;
  private shownAge = '';
  /** Ce qui est déjà annoncé des deux entreprises, ou null tant que la partie n'est pas affichée. */
  private seen: Record<Side, { age: Age; listed: boolean; bids: boolean; setbacks: number }> | null = null;

  private btnMvp!: HTMLButtonElement;
  private btnExpand!: HTMLButtonElement;
  private btnTeam!: HTMLButtonElement;
  private btnRivalry!: HTMLButtonElement;
  private btnVictory!: HTMLButtonElement;
  private btnFund!: HTMLButtonElement;
  private btnRotate!: HTMLButtonElement;

  /** Bureau de l'employé sélectionné, cible du bouton « Pivoter ». */
  private selectedZoneId: number | null = null;
  /** Fiche de l'employé sélectionné. */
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

  /** Menu d'une case ou d'un bureau : il suit la partie tant qu'il est ouvert. */
  private live: LiveMenu | null = null;

  /** Montant du prêt choisi au curseur, ou null tant qu'on n'y a pas touché. */
  private loanCash: number | null = null;

  /** Cases que prendrait l'aménagement survolé dans le menu, à montrer sur le plateau. */
  preview: GridPos[] = [];

  /** Dernière partie synchronisée, et l'entreprise du joueur : les menus y lisent prix et conditions. */
  private lastRace: Race | null = null;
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
    this.victoryEl = document.createElement('div');
    this.victoryEl.id = 'hud-victory';
    this.attackEl.insertAdjacentElement('afterend', this.victoryEl);

    this.ageEl = document.getElementById('label-player') as HTMLButtonElement;
    this.ageEl.addEventListener('click', () => this.openAges());

    this.floorsEl = document.createElement('div');
    this.floorsEl.id = 'floors';
    document.getElementById('side-labels')!.insertAdjacentElement('afterend', this.floorsEl);
    this.floorsEl.addEventListener('click', (e) => {
      const btn = (e.target as HTMLElement).closest('button');
      if (btn) showFloor(Number(btn.dataset.floor));
    });

    top.innerHTML = `
      ${this.stat('CASH', 'v-cash')}
      ${this.stat('TECH', 'v-tech')}
      ${this.stat('BRAND', 'v-brand')}
      ${this.stat('CLIENTS', 'v-clients')}
      ${this.stat('ESPACE', 'v-space')}
      ${this.stat('ÉQUIPE', 'v-team')}
      ${this.stat('MORAL', 'v-morale')}
      ${this.stat('BURN /s', 'v-burn')}
      ${this.stat('REVENU /s', 'v-rev')}
      ${this.stat('INVESTISSEURS', 'v-investors')}
      ${this.stat('PRÊT', 'v-loan')}
      ${this.stat('SURVIE', 'v-time')}
      ${this.stat('MARCHÉ', 'v-race')}
    `;

    controls.innerHTML = `
      <button id="btn-mvp"></button>
      <button id="btn-expand"></button>
      <button id="btn-fund"></button>
      <button id="btn-team"></button>
      <button id="btn-rivalry"></button>
      <button id="btn-victory"></button>
      <button id="btn-rotate">Pivoter</button>
      <span class="hint">ESPACE = pause · ↑ ↓ = changer d’étage · R = pivoter · clic case libre = créer un pôle ou aménager · clic bureau vide = recruter · clic employé puis clic droit sur un bureau vide = déplacer</span>
    `;
    // Les barres changent de hauteur (téléphone, bandeaux) : fiche et menus se posent entre les deux.
    const badges = document.getElementById('side-labels')!;
    const measure = new ResizeObserver(() => {
      document.body.style.setProperty('--bar', `${controls.offsetHeight}px`);
      document.body.style.setProperty('--top', `${badges.offsetTop}px`);
    });
    measure.observe(controls);
    measure.observe(badges.parentElement!);
    this.btnMvp = document.getElementById('btn-mvp') as HTMLButtonElement;
    this.btnExpand = document.getElementById('btn-expand') as HTMLButtonElement;
    this.btnTeam = document.getElementById('btn-team') as HTMLButtonElement;

    this.btnRivalry = document.getElementById('btn-rivalry') as HTMLButtonElement;
    this.btnRivalry.title = 'Attaquer le concurrent, et se protéger de lui.';
    this.btnRivalry.addEventListener('click', () => this.openRivalry());
    this.btnVictory = document.getElementById('btn-victory') as HTMLButtonElement;
    this.btnVictory.title = 'Les quatre façons de gagner.';
    this.btnVictory.addEventListener('click', () => this.openVictories());

    this.btnFund = document.getElementById('btn-fund') as HTMLButtonElement;
    this.btnFund.addEventListener('click', () => this.openFunding());
    this.btnMvp.addEventListener('click', () => (this.lastState?.flags.mvpLaunched ? this.openUpgrades() : this.openMvpModal()));
    this.btnRotate = document.getElementById('btn-rotate') as HTMLButtonElement;
    this.btnExpand.addEventListener('click', () => this.dispatch({ kind: 'expand' }));
    this.btnTeam.addEventListener('click', () => this.dispatch({ kind: 'teamBuilding' }));
    this.person = new PersonCard(
      controls,
      (kind, employeeId) => this.dispatch({ kind, employeeId }),
      (role, employeeId) => this.dispatch({ kind: 'changeRole', employeeId, role }),
    );
    this.overlayEl.addEventListener('click', (e) => this.onLiveMenu(e, (menu, btn) => menu.click(btn)));
    this.overlayEl.addEventListener('mouseover', (e) => this.onLiveMenu(e, (menu, btn) => menu.hover?.(btn)));
    this.overlayEl.addEventListener('input', (e) => {
      this.live?.input?.(e.target as HTMLInputElement);
      this.syncLiveMenu();
    });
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

  /** Prévient le joueur : un bureau vient de se vider. */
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
    const last = loadLevel() ?? this.balance.competition.defaultLevel;
    const resume = saved
      ? `<button id="resume" class="picked"><strong>Reprendre la partie</strong>
          <small>${LEVEL_LABEL[saved.level]} · ${clock(saved.player.elapsedSec)} · ${plural(saved.player.clients.length, 'client')} contre ${saved.rival.clients.length}</small>
        </button>
        <h3>Ou nouvelle partie (elle remplace celle en cours)</h3>`
      : '<h3>Choisissez votre concurrent</h3>';
    this.locked = true;
    this.overlayEl.innerHTML = `
      <div class="modal">
        <h2>Age of Business</h2>
        <p>Quatre façons de gagner, les mêmes pour lui et pour vous : la faillite de l’autre, le monopole, la bourse ou le rachat. Comptez 30 à 60 minutes.</p>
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
      this.seen = null;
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

  /** Ouvre un menu qui se redessine quand la partie avance : prix devenu abordable, recruteur libéré... */
  private openLive(menu: LiveMenu): void {
    this.live = menu;
    this.preview = [];
    this.overlayEl.innerHTML = menu.html = menu.render() ?? '';
    this.overlayEl.classList.add('active');
  }

  private syncLiveMenu(): void {
    const menu = this.live;
    if (!menu) return;
    const html = menu.render();
    if (html === null) this.closeOverlay();
    else if (html !== menu.html) {
      menu.html = html;
      const fresh = document.createElement('div');
      fresh.innerHTML = html;
      morph(this.overlayEl.firstElementChild!, fresh.firstElementChild!);
    }
  }

  private onLiveMenu(e: Event, act: (menu: LiveMenu, btn: HTMLButtonElement) => void): void {
    const btn = (e.target as HTMLElement).closest('button');
    if (this.live && btn && !btn.disabled) act(this.live, btn);
  }

  /** Case libre : y créer un pôle, ou un aménagement. */
  openBuildMenu(pos: GridPos): void {
    if (this.locked || !this.lastState) return;
    this.openLive({
      html: '',
      render: () => this.buildMenuHtml(this.lastState!, pos),
      hover: ({ dataset }) => {
        const amenity = dataset.amenity as AmenityType | undefined;
        this.preview = amenity && this.lastState ? (findSpot(this.lastState, amenity, pos, this.balance)?.cells ?? []) : [];
      },
      click: ({ dataset }) => {
        if (dataset.pole) this.dispatch({ kind: 'buildZone', pos, pole: dataset.pole as ZoneType });
        else if (dataset.amenity) this.dispatch({ kind: 'buildAmenity', pos, amenity: dataset.amenity as AmenityType });
        this.closeOverlay();
      },
    });
  }

  private buildMenuHtml(s: GameState, pos: GridPos): string {
    const b = this.balance;
    const poles = POLES.map((type) => {
      const blocker = poleBlocker(s, type, b);
      return `<button data-pole="${type}" class="${POLE[type].css}" ${blocker ? 'disabled' : ''}>
        <strong>${POLE[type].label}</strong><small>${ageBlocker(s, b.zones[type].age) ?? poleEffect(type, b)}</small>
        <small>${b.zones[type].buildCost} $ · 1 case</small>
      </button>`;
    });
    return `
      <div class="modal side">
        <h2>Case libre</h2>
        <p>Espace libre : ${plural(freeSpace(s), 'case')} · Équipe : ${population(s)} sur ${headcountLimit(s, b)} au maximum</p>
        <div class="options">
          <h3>Créer un pôle : un bureau pour une personne</h3>
          <div class="amenities">${poles.join('')}</div>
          ${this.amenityButtonsHtml(s, pos)}
          <button id="build-cancel">Annuler</button>
        </div>
      </div>
    `;
  }

  /** Les aménagements au choix, humeur puis efficacité ; ceux qui n'ont pas la place disent pourquoi. */
  private amenityButtonsHtml(s: GameState, pos: GridPos): string {
    const b = this.balance;
    const types = Object.keys(b.amenities) as AmenityType[];
    const button = (type: AmenityType): string => {
      const { age, cost, size } = b.amenities[type];
      const blocker = amenityBlocker(s, type, pos, b);
      const affordable = s.resources.cash >= cost;
      const note = ageBlocker(s, age) ?? (blocker && affordable ? blocker : amenityEffect(type, b));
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
    const effect = amenityEffect(amenity.type, this.balance);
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

  /** Bureau vide : y installer quelqu'un de l'équipe, recruter, le pivoter ou le retirer. */
  openDeskMenu({ id, pos }: Zone): void {
    if (this.locked || !this.lastState) return;
    this.openLive({
      html: '',
      render: () => {
        const zone = this.lastState!.zones.find((z) => z.id === id);
        return zone && zone.assignedEmployeeId === null && !zone.hiring ? this.deskMenuHtml(this.lastState!, zone) : null;
      },
      click: ({ dataset }) => {
        // Le menu reste ouvert quand on pivote : on peut enchaîner plusieurs quarts de tour.
        if (dataset.desk === 'rotate') return this.dispatch({ kind: 'rotate', id });
        if (dataset.employee) this.dispatch({ kind: 'assign', employeeId: Number(dataset.employee), pos });
        else if (dataset.profile) this.dispatch({ kind: 'recruit', profile: dataset.profile as EmployeeProfile, zoneId: id });
        else if (dataset.desk === 'remove') this.dispatch({ kind: 'removeDesk', zoneId: id });
        this.closeOverlay();
      },
    });
  }

  private deskMenuHtml(s: GameState, zone: Zone): string {
    const b = this.balance;
    const output: Record<EmployeeProfile, string> = { stagiaire: 'Demi-production', manager: 'Production nominale', headOf: 'Double production' };
    const profiles = (Object.keys(b.profiles) as EmployeeProfile[]).map((profile) => {
      const { age, cashCost, brandCost, productionMultiplier, staySec, hiringSec } = b.profiles[profile];
      const note = ageBlocker(s, age) ?? `${output[profile]} · reste ~${formatStay(staySec)} · ${hiringSec} s pour recruter`;
      return `<button class="profile-${profile.toLowerCase()}" data-profile="${profile}" ${recruitBlocker(s, profile, b) ? 'disabled' : ''}>
        <strong>${this.profileLabel(profile)}</strong> <span class="profile-mult">×${productionMultiplier.toFixed(1)}</span>
        <br><small>${note}</small>
        <span class="cost">${cashCost} $${brandCost > 0 ? ` + ${brandCost} ◆` : ''}</span>
      </button>`;
    });
    const full = population(s) >= headcountLimit(s, b);
    const busy = hirings(s).length >= recruiters(s, b).length;
    const team = this.candidatesHtml(s, zone);
    return `
      <div class="modal side">
        <h2>Pôle ${POLE[zone.type].label} · Bureau vide</h2>
        <p>${poleRole(s, zone.type, b)}</p>
        <div class="options">
          ${team ? `<h3>Déplacer quelqu’un · ${b.roleChange.trainingSec} s de formation s’il change de métier</h3><div class="amenities">${team}</div>` : ''}
          <h3>Recruter · ${this.recruitersText(s)}</h3>
          ${full ? `<p class="warn-inline">Effectif maximum atteint : ${headcountLimit(s, b)}</p>` : ''}
          ${busy && !full ? '<p class="warn-inline">Tous vos recruteurs sont occupés</p>' : ''}
          ${profiles.join('')}
          <div class="row"><button data-desk="rotate">Pivoter</button><button data-desk="remove" title="Libère la case, sans remboursement">Retirer le bureau</button></div>
          <button data-desk="cancel">Annuler</button>
        </div>
      </div>
    `;
  }

  /** Qui peut venir à ce bureau : un bouton par sorte d'employé, ceux qui n'ont pas de bureau d'abord. */
  private candidatesHtml(s: GameState, zone: Zone): string {
    const groups = new Map<string, { e: Employee; from: ZoneType | null; count: number }>();
    for (const e of s.employees) {
      const from = s.zones.find((z) => z.id === e.assignedZoneId)?.type ?? null;
      if (from === zone.type) continue;
      const key = `${from} ${e.profile} ${e.isCeo} ${from ? '' : e.role}`;
      const group = groups.get(key);
      if (group) group.count += 1;
      else groups.set(key, { e, from, count: 1 });
    }
    return [...groups.values()]
      .sort((x, y) => Number(x.from !== null) - Number(y.from !== null))
      .map(({ e, from, count }) => {
        const place = from ? POLE[from].label : `Sans bureau${e.role ? ` · ${POLE[e.role].label}` : ''}`;
        return `<button data-employee="${e.id}" class="${from ? POLE[from].css : ''}">
          <strong>${nameOf(e)}${count > 1 ? ` <span class="count">${count}</span>` : ''}</strong>
          <small>${place}</small>
        </button>`;
      })
      .join('');
  }

  /** « CEO et RH : 1 recruteur libre sur 2 ». */
  private recruitersText(s: GameState): string {
    const count = recruiters(s, this.balance).length;
    const free = Math.max(0, count - hirings(s).length);
    return `${count > 1 ? 'CEO et RH' : 'CEO'} : ${plural(free, 'recruteur libre', 'recruteurs libres')} sur ${count}`;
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
        <p>Chaque client paie ${price(clientPrice(s, this.balance))}, toutes les ${this.balance.revenue.billingCycleSec} s${investorsShare(s) + loanShare(s) > 0 ? `, dont ${price(effectiveRevenuePerPayment(s, this.balance))} pour vous` : ''}.</p>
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

  /** Les coups bas : les porter au concurrent, et se protéger des siens. */
  openRivalry(): void {
    if (this.locked || !this.lastRace) return;
    this.openLive({
      html: '',
      render: () => {
        const { player, rival, level } = this.lastRace!;
        return rivalryHtml(player, rival, playbook(level, this.balance).attacks, this.balance);
      },
      click: ({ dataset }) => {
        if (dataset.attack) this.dispatch({ kind: 'attack', type: dataset.attack as AttackType });
        else if (dataset.against) this.dispatch({ kind: 'protect', against: dataset.against as AttackType });
        else this.closeOverlay();
      },
    });
  }

  /** Les quatre façons de gagner : conditions, avancement des deux entreprises, bourse et rachat. */
  openVictories(): void {
    if (this.locked || !this.lastRace) return;
    this.openLive({
      html: '',
      render: () => {
        const { player, rival, monopoly } = this.lastRace!;
        return victoryHtml(player, rival, monopoly, this.balance);
      },
      click: ({ id }) => {
        if (id === 'go-public') this.dispatch({ kind: 'goPublic' });
        else if (id === 'bid') this.dispatch({ kind: 'bid' });
        else this.closeOverlay();
      },
    });
  }

  closeOverlay(): void {
    this.preview = [];
    this.live = null;
    this.overlayEl.innerHTML = '';
    this.overlayEl.classList.remove('active');
  }

  /** `floor` : étage regardé par le joueur. */
  sync(race: Race, floor: number, selectedEmployeeId: number | null): void {
    const { player: s, rival } = race;
    this.lastRace = race;
    this.lastState = s;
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

    const free = freeSpace(s);
    const total = space(s.office);
    const spaceEl = this.value('v-space');
    spaceEl.textContent = `${total - free}/${total}`;
    spaceEl.className = `value ${free === 0 ? 'warn' : ''}`;

    const team = population(s);
    const limit = headcountLimit(s, b);
    const teamEl = this.value('v-team');
    teamEl.textContent = `${team}/${limit}`;
    teamEl.className = `value ${team >= limit ? 'warn' : ''}`;
    teamEl.title = this.recruitersText(s);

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
    const loanEl = this.value('v-loan');
    loanEl.parentElement!.hidden = !s.loan;
    if (s.loan) {
      loanEl.textContent = money(s.loan.due);
      loanEl.title = `Reste à rembourser : la banque prend ${percent(s.loan.share)} de ce que paie chaque client`;
    }
    this.value('v-time').textContent = clock(s.elapsedSec);

    const raceEl = this.value('v-race');
    const mine = marketShare(s, rival);
    raceEl.textContent = s.clients.length + rival.clients.length > 0 ? `VOUS ${percent(mine)} · LUI ${percent(1 - mine)}` : '–';
    raceEl.className = `value ${mine > 0.5 ? 'good' : mine < 0.5 && rival.clients.length > 0 ? 'bad' : ''}`;
    raceEl.title = `Vous : ${plural(s.clients.length, 'client')}. Concurrent : ${plural(rival.clients.length, 'client')}.`;
    this.value('rival-level').textContent = LEVEL_LABEL[race.level];
    this.syncAges(race);
    this.announceBoth(race);
    this.syncVictories(race);
    this.syncIncident(race);
    this.syncAttack(race);
    this.syncFloors(s, floor);

    this.syncLiveMenu();

    // Boutons.
    const blocked = s.paused || this.locked;
    this.btnRotate.disabled = blocked || this.selectedZoneId === null;

    const staff = recruits(s);
    const party = teamBuildingCost(s, b);
    const delighted = staff.every((e) => moodLevel(moodOf(e, s, b)) >= b.happiness.max);
    this.btnTeam.innerHTML = `Team building${staff.length > 0 ? ` <span class="cost">${money(party)}</span>` : ''}`;
    this.btnTeam.disabled = blocked || delighted || s.resources.cash < party;
    this.person.sync(this.locked || this.isMenuOpen() ? null : this.personActions(s, s.employees.find((e) => e.id === selectedEmployeeId)), s.paused);

    const wait = Math.ceil(s.strikeInSec);
    this.btnRivalry.innerHTML = `Concurrence${wait > 0 ? ` <span class="cost">${wait} s</span>` : ''}`;
    this.btnRivalry.disabled = this.btnVictory.disabled = this.locked;

    const upgrade = b.product.upgrades[s.flags.mvpUpgradeLevel];
    if (s.flags.mvpLaunched) {
      const open = (age: Age, cost: number): number => (reached(s, age) ? cost : Infinity);
      const cheapest = Math.min(open(b.product.versions.age, versionCost(s, b)), upgrade ? open(upgrade.age, upgrade.techCost) : Infinity);
      const terms = cheapest === Infinity ? 'au prochain âge' : `dès ${cheapest} TECH`;
      this.btnMvp.innerHTML = `<span class="wide-only">Améliorer le </span><span class="cap">produit</span> <span class="cost">${terms}</span>`;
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
      const terms = allowed ? `<span class="nowrap">${money(next.cash)}</span><span class="wide-only"> + ${next.chargesPerSec} $/s</span>` : expandBlocker(s, b);
      this.btnExpand.innerHTML = `${name} <span class="cost">${terms}</span>`;
      this.btnExpand.title = `${garage ? 'Emménager au premier étage' : 'Acheter un étage de plus'} : ${money(next.cash)}, puis ${next.chargesPerSec} $/s de charges.`;
      this.btnExpand.disabled = blocked || expandBlocker(s, b) !== null;
    } else {
      this.btnExpand.innerHTML = 'Immeuble complet ✓';
      this.btnExpand.title = '';
      this.btnExpand.disabled = true;
    }

    const offer = roundOffer(s, b);
    const ready = roundBlocker(s, b) ? '' : 'enough';
    const terms = offer ? `<span class="wide-only">${FUNDING_LABEL[s.age]} · </span><span class="nowrap">${money(offer.cash)}</span>` : 'Prêt bancaire';
    this.btnFund.innerHTML = `Financement <span class="cost ${ready}">${terms}</span>`;
    this.btnFund.disabled = this.locked;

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
          this.statusEl.textContent = `Paie dans ${nextSal}s (−${salaryTotal} $) · Clients dans ${nextPay}s (+${money(nextPayment(s, b))})`;
          this.statusEl.style.color = salaryTotal > s.resources.cash ? 'var(--bad)' : 'var(--warn)';
        } else {
          this.statusEl.textContent = `Prochain versement clients dans ${nextPay}s (+${money(nextPayment(s, b))})`;
          this.statusEl.style.color = 'var(--good)';
        }
      } else {
        this.statusEl.textContent = `Prochain versement clients dans ${nextPay}s (+${money(nextPayment(s, b))})`;
        this.statusEl.style.color = 'var(--good)';
      }
    } else {
      this.statusEl.textContent = '';
    }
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
  }

  /** Annonce ce qui vient de changer chez l'un ou l'autre : âge, bourse, rachat, victoire manquée. */
  private announceBoth({ player, rival }: Race): void {
    const look = (s: GameState) => ({ age: s.age, listed: s.listing !== null, bids: s.bid !== null, setbacks: s.setbacks.length });
    const was = this.seen;
    const now = (this.seen = { player: look(player), rival: look(rival) });
    if (!was) return;
    const news = (text: string): void => this.flash(text, 7000, true);
    if (was.player.age !== player.age) this.celebrate(player.age);
    if (was.rival.age !== rival.age) news(`Le concurrent entre dans l’${AGE_LABEL[rival.age]}`);
    if (now.rival.listed && !was.rival.listed) news('Le concurrent entre en bourse');
    if (now.rival.bids && !was.rival.bids) news('Le concurrent lance une offre de rachat sur votre entreprise');
    if (now.rival.setbacks > was.rival.setbacks) news(setbackText(rival.setbacks[rival.setbacks.length - 1], false));
    if (now.player.setbacks > was.player.setbacks) news(setbackText(player.setbacks[player.setbacks.length - 1], true));
  }

  /** Bandeau des victoires en marche, et rappel sur le bouton Victoire. */
  private syncVictories({ player, rival, monopoly }: Race): void {
    const lines = runningVictories(player, rival, monopoly, this.balance);
    const html = lines.map(({ mine, text }) => `<div class="${mine ? 'won' : ''}">${text}</div>`).join('');
    if (html === this.shownVictory && this.btnVictory.innerHTML) return;
    this.shownVictory = html;
    this.victoryEl.innerHTML = html;
    const danger = lines.some(({ mine }) => !mine);
    this.btnVictory.innerHTML = `Victoire${lines.length > 0 ? ` <span class="cost ${danger ? 'danger' : 'enough'}">${danger ? 'danger' : 'en cours'}</span>` : ''}`;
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
        ${roundOffer(s, b) && next ? `<p>La levée ${FUNDING_LABEL[s.age]} n’existe que pendant l’${AGE_LABEL[s.age]}.</p>` : ''}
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

  /** Levée de fonds de l'âge en cours et prêt bancaire, avec leurs conditions. */
  openFunding(): void {
    if (this.locked || !this.lastState) return;
    let amount = 0;
    this.openLive({
      html: '',
      render: () => {
        const s = this.lastState!;
        const { loanMax } = this.balance.ages[s.age];
        amount = Math.max(this.balance.loans.min, Math.min(this.loanCash ?? loanMax / 2, loanMax));
        return fundingHtml(s, amount, this.balance);
      },
      input: ({ valueAsNumber }) => (this.loanCash = valueAsNumber),
      click: ({ id }) => {
        if (id === 'fund-sign') this.dispatch({ kind: 'raiseFunds' });
        if (id === 'loan-sign') this.dispatch({ kind: 'borrow', cash: amount });
        this.closeOverlay();
      },
    });
  }

  /** Fiche d'un employé : qui il est, le métier qu'il fait, et ce que les RH peuvent décider pour une recrue. */
  private personActions(s: GameState, e: Employee | undefined): Parameters<PersonCard['sync']>[0] {
    if (!e) return null;
    const b = this.balance;
    const zone = s.zones.find((z) => z.id === e.assignedZoneId);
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
    const { cost, trainingSec } = b.roleChange;
    return {
      id: e.id,
      title: `${nameOf(e)} · ${zone ? POLE[zone.type].label : 'sans bureau'}`,
      mood: e.isCofounder ? null : moodLevel(moodOf(e, s, b)),
      role: zone?.type ?? null,
      roleNote: zone?.trainingSec ? `En formation : encore ${Math.ceil(zone.trainingSec)} s` : `${money(cost)}, puis ${trainingSec} s de formation`,
      roleBlockers: Object.fromEntries(POLES.map((type) => [type, roleBlocker(s, e, type, b)])) as Record<ZoneType, string | null>,
      actions: e.isCofounder ? null : actions,
    };
  }

  /** L'ascenseur : étages possédés, celui qu'on regarde, et les bureaux à pourvoir de chacun. */
  private syncFloors(s: GameState, current: number): void {
    const count = floorsOwned(s);
    const floors = Array.from({ length: count > 1 ? count : 0 }, (_, i) => count - 1 - i);
    const html = floors
      .map((floor) => {
        const vacant = s.zones.filter((z) => z.pos.floor === floor && z.assignedEmployeeId === null && !z.hiring && z.buildSecondsRemaining === 0).length;
        const badge = vacant > 0 ? `<span class="vacant" title="${plural(vacant, 'bureau', 'bureaux')} à pourvoir">${vacant}</span>` : '';
        const name = `Étage ${floor + 1}`;
        return `<button data-floor="${floor}" class="${floor === current ? 'picked' : ''}" aria-label="${name}" title="${name}">${floor + 1}${badge}</button>`;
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
      for (const type of ['outage', 'boom'] as const) {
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

  /** Bandeau des coups bas : ceux qui viennent de tomber, d'un côté ou de l'autre, puis ce qui en dure. */
  private syncAttack({ player: s, rival }: Race): void {
    const fresh = ({ strikes }: GameState): Strike | undefined => strikes.slice(-1).find(({ atSec }) => s.elapsedSec - atSec < ATTACK_SEC);
    const line = (won: boolean, text: string): string => `<div class="${won ? 'won' : ''}">${text}</div>`;
    const lines: string[] = [];
    const own = fresh(s);
    if (own) lines.push(line(own.impact > 0, `<strong>Votre attaque, ${ATTACK_LABEL[own.type].toLowerCase()} :</strong> ${strikeText(own)}`));
    const hit = fresh(rival);
    const lasting = (['brandBid', 'priceWar', 'lawsuit', 'smear', 'fakeDemos'] as const).filter((type) => s.effects[type] > 0);
    if (hit) lines.push(line(hit.impact === 0, `<strong>${ATTACK_LABEL[hit.type]} :</strong> ${hitText(hit)}`));
    else if (lasting.length > 0) lines.push(line(false, lasting.map((type) => `<strong>${ATTACK_LABEL[type]}</strong> encore ${Math.ceil(s.effects[type])} s`).join(' · ')));
    const html = lines.join('');
    if (html === this.shownAttack) return;
    this.shownAttack = html;
    this.attackEl.innerHTML = html;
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

  showRaceResult({ winner, victory, level, player, rival }: Race): void {
    this.locked = true;
    this.closeOverlay();
    const won = winner === 'player';
    this.overlayEl.innerHTML = `
      <div class="modal ${won ? 'win' : 'gameover'}">
        <h2>${won ? 'VICTOIRE' : 'DÉFAITE'} · ${VICTORY_LABEL[victory!]}</h2>
        <p>${endText(victory!, won)}</p>
        <p>Vous : ${plural(player.clients.length, 'client')} · Concurrent : ${plural(rival.clients.length, 'client')}<br>Niveau ${LEVEL_LABEL[level].toLowerCase()} · ${clock(player.elapsedSec)}</p>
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
}
