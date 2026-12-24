import { smileyHtml } from './smiley';

/** Ce que les RH peuvent décider pour une recrue ; chacune est aussi une commande du jeu. */
export type PersonAction = 'raise' | 'promote' | 'fire';

interface PersonView {
  id: number;
  title: string;
  mood: number;
  actions: Record<PersonAction, { label: string; price: string; note: string; blocker: string | null }>;
}

const ACTIONS: PersonAction[] = ['raise', 'promote', 'fire'];

/**
 * Fiche de la recrue sélectionnée, posée au-dessus de la barre du bas. Le plateau reste
 * jouable derrière : on peut toujours la réassigner d'un clic droit.
 */
export class PersonCard {
  private root = document.createElement('div');
  private title = document.createElement('h2');
  private buttons = {} as Record<PersonAction, { btn: HTMLButtonElement; label: Text; price: HTMLElement; note: HTMLElement }>;
  private shown: PersonView | null = null;
  /** Licencier demande deux clics : le premier arme le bouton. */
  private confirming = false;

  constructor(controls: HTMLElement, act: (kind: PersonAction, employeeId: number) => void) {
    this.root.id = 'person';
    this.root.hidden = true;
    this.root.append(this.title);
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
      this.title.innerHTML = `${smileyHtml(view.mood)}${view.title}`;
    }
    this.shown = view;
    this.root.hidden = !view;
    if (!view) return;
    for (const kind of ACTIONS) {
      const { btn, label, price, note } = this.buttons[kind];
      const action = view.actions[kind];
      const confirm = kind === 'fire' && this.confirming;
      label.data = confirm ? 'Confirmer ?' : action.label;
      price.textContent = action.price;
      note.textContent = action.blocker ?? action.note;
      btn.disabled = paused || action.blocker !== null;
      btn.classList.toggle('confirm', confirm);
    }
  }
}
