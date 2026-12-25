import type { ZoneType } from '../core/types';
import { POLE, POLES } from './poleText';
import { smileyHtml } from './smiley';

/** Ce que les RH peuvent décider pour une recrue ; chacune est aussi une commande du jeu. */
export type PersonAction = 'raise' | 'promote' | 'fire';

interface PersonView {
  id: number;
  title: string;
  /** Humeur de 1 à 5, ou null pour un cofondateur : la sienne ne bouge pas. */
  mood: number | null;
  /** Métier actuel, ou null sans bureau : on ne peut alors pas en changer d'ici. */
  role: ZoneType | null;
  roleNote: string;
  roleBlockers: Record<ZoneType, string | null>;
  /** null pour un cofondateur. */
  actions: Record<PersonAction, { label: string; price: string; note: string; blocker: string | null }> | null;
}

const ACTIONS: PersonAction[] = ['raise', 'promote', 'fire'];

/**
 * Fiche de l'employé sélectionné, posée au-dessus de la barre du bas. Le plateau reste
 * jouable derrière : on peut toujours le déplacer d'un clic droit.
 */
export class PersonCard {
  private root = document.createElement('div');
  private title = document.createElement('h2');
  private roles = document.createElement('div');
  private roleButtons = {} as Record<ZoneType, HTMLButtonElement>;
  private roleNote = document.createElement('small');
  private buttons = {} as Record<PersonAction, { btn: HTMLButtonElement; label: Text; price: HTMLElement; note: HTMLElement }>;
  private shown: PersonView | null = null;
  /** Licencier demande deux clics : le premier arme le bouton. */
  private confirming = false;

  constructor(
    controls: HTMLElement,
    act: (kind: PersonAction, employeeId: number) => void,
    changeRole: (role: ZoneType, employeeId: number) => void,
  ) {
    this.root.id = 'person';
    this.root.hidden = true;
    this.roles.className = 'roles';
    const title = document.createElement('small');
    title.textContent = 'Changer de rôle';
    this.roles.append(title);
    for (const type of POLES) {
      const btn = document.createElement('button');
      btn.dataset.role = type;
      btn.className = POLE[type].css;
      btn.textContent = POLE[type].label;
      btn.addEventListener('click', () => this.shown && changeRole(type, this.shown.id));
      this.roleButtons[type] = btn;
      this.roles.append(btn);
    }
    this.roles.append(this.roleNote);
    this.root.append(this.title, this.roles);
    for (const kind of ACTIONS) {
      const btn = document.createElement('button');
      btn.dataset.action = kind;
      const label = document.createTextNode('');
      const price = document.createElement('span');
      price.className = 'cost';
      const note = document.createElement('small');
      btn.append(label, price, note);
      btn.addEventListener('click', () => {
        if (!this.shown) return;
        if (kind === 'fire' && !this.confirming) {
          this.confirming = true;
          return;
        }
        this.confirming = false;
        act(kind, this.shown.id);
      });
      this.buttons[kind] = { btn, label, price, note };
      this.root.append(btn);
    }
    controls.insertAdjacentElement('beforebegin', this.root);
  }

  /** `view` null : personne n'est sélectionné, ou un menu est ouvert. */
  sync(view: PersonView | null, paused: boolean): void {
    if (view?.id !== this.shown?.id) this.confirming = false;
    if (view && (view.title !== this.shown?.title || view.mood !== this.shown.mood)) {
      this.title.innerHTML = `${view.mood === null ? '' : smileyHtml(view.mood)}${view.title}`;
    }
    this.shown = view;
    this.root.hidden = !view;
    if (!view) return;
    this.syncRoles(view, paused);
    for (const kind of ACTIONS) {
      const { btn, label, price, note } = this.buttons[kind];
      const action = view.actions?.[kind];
      btn.hidden = !action;
      if (!action) continue;
      const confirm = kind === 'fire' && this.confirming;
      label.data = confirm ? 'Confirmer ?' : action.label;
      price.textContent = action.price;
      note.textContent = action.blocker ?? action.note;
      btn.disabled = paused || action.blocker !== null;
      btn.classList.toggle('confirm', confirm);
    }
  }

  private syncRoles({ role, roleNote, roleBlockers }: PersonView, paused: boolean): void {
    this.roles.hidden = role === null;
    this.roleNote.textContent = roleNote;
    for (const type of POLES) {
      const btn = this.roleButtons[type];
      btn.classList.toggle('current', type === role);
      btn.disabled = paused || roleBlockers[type] !== null;
      btn.title = roleBlockers[type] ?? '';
    }
  }
}
