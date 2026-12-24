import Phaser from 'phaser';
import type { Command } from '../core/commands';
import type { GameState } from '../core/gamestate';
import { amenityAt, employeeAt, zoneAt } from '../core/selectors';
import type { GridPos } from '../core/types';
import type { Hud } from '../ui/Hud';
import type { EmployeeRenderer } from './EmployeeRenderer';
import { CANVAS, PLAYER_W } from './theme';

/**
 * Traduit les entrées en Command.
 * - Clic gauche  : sélectionner un employé / ouvrir un menu — jamais d'assignation.
 * - Clic droit   : assigner l'employé sélectionné à la zone sous le curseur.
 * - R            : pivoter le poste ou l'aménagement survolé (à défaut, celui de l'employé sélectionné).
 * - ESPACE       : pause.
 * GameScene filtre drag vs clic et appelle handleClick / handleRightClick.
 */
export class InputController {
  selectedEmployeeId: number | null = null;

  constructor(
    scene: Phaser.Scene,
    private getState: () => GameState,
    private dispatch: (cmd: Command) => void,
    private hud: Hud,
    /** Point écran → case de la grille du joueur, ou null hors grille. */
    private pickTile: (screenX: number, screenY: number) => GridPos | null,
    private employees: EmployeeRenderer,
  ) {
    const kb = scene.input.keyboard;
    if (kb) {
      kb.addCapture('SPACE');
      kb.on('keydown-SPACE', () => {
        if (!this.state.gameOver && !this.hud.isModalLocked()) this.state.paused = !this.state.paused;
      });
      kb.on('keydown-R', () => {
        const p = scene.input.activePointer;
        this.rotateAt(p.x, p.y);
      });
    }
  }

  private get state(): GameState {
    return this.getState();
  }

  /** Clic gauche confirmé (pas un drag). */
  handleClick(screenX: number, screenY: number): void {
    if (!this.guardCommon(screenX, screenY)) return;

    // Banc en espace écran — prioritaire sur la grille.
    const benchHit = this.employees.benchHitTest(screenX, screenY);
    if (benchHit?.kind === 'employee') {
      this.selectedEmployeeId = benchHit.id;
      return;
    }
    if (benchHit?.kind === 'bench') {
      if (this.selectedEmployeeId !== null) {
        const emp = this.state.employees.find((e) => e.id === this.selectedEmployeeId);
        if (emp && emp.assignedZoneId !== null) {
          this.dispatch({ kind: 'unassign', employeeId: emp.id });
        }
      }
      this.selectedEmployeeId = null;
      return;
    }

    const pos = this.pickTile(screenX, screenY);
    if (!pos) {
      this.selectedEmployeeId = null;
      return;
    }
    this.handleGridLeftClick(pos);
  }

  /** Clic droit — assigne l'employé sélectionné à la case visée. */
  handleRightClick(screenX: number, screenY: number): void {
    if (!this.guardCommon(screenX, screenY)) return;

    const pos = this.pickTile(screenX, screenY);
    if (pos && this.selectedEmployeeId !== null) {
      const zone = zoneAt(this.state, pos);
      if (zone) this.dispatch({ kind: 'assign', employeeId: this.selectedEmployeeId, pos });
    }
    this.selectedEmployeeId = null;
  }

  /** Pivote le poste ou l'aménagement sous le curseur, ou celui de l'employé sélectionné. */
  private rotateAt(screenX: number, screenY: number): void {
    if (this.hud.isMenuOpen()) return;
    const pos = screenX <= PLAYER_W ? this.pickTile(screenX, screenY) : null;
    const target =
      (pos && (zoneAt(this.state, pos) ?? amenityAt(this.state, pos))) ??
      this.state.zones.find((z) => this.selectedEmployeeId !== null && z.assignedEmployeeId === this.selectedEmployeeId);
    if (target) this.dispatch({ kind: 'rotate', id: target.id });
  }

  /** Désélectionne un employé qui vient de quitter l'entreprise. */
  forgetDeparted(): void {
    if (!this.state.employees.some((e) => e.id === this.selectedEmployeeId)) this.selectedEmployeeId = null;
  }

  // ---- Private helpers ----

  /** Vérifie les conditions bloquantes communes aux deux types de clic. Retourne false si bloqué. */
  private guardCommon(screenX: number, screenY: number): boolean {
    if (screenX < 0 || screenX > CANVAS.width || screenY < 0 || screenY > CANVAS.height) return false;
    if (screenX > PLAYER_W) return false; // plateau du concurrent — ignorer
    if (this.state.gameOver) return false;
    if (this.hud.isMenuOpen()) {
      if (!this.hud.isModalLocked()) this.hud.closeOverlay();
      return false;
    }
    if (this.state.paused) {
      this.selectedEmployeeId = null;
      return false;
    }
    return true;
  }

  private handleGridLeftClick(pos: GridPos): void {
    // Employé sélectionné : le clic gauche déselectionne (le clic droit assigne).
    if (this.selectedEmployeeId !== null) {
      this.selectedEmployeeId = null;
      return;
    }

    const occupant = employeeAt(this.state, pos);
    if (occupant) {
      this.selectedEmployeeId = occupant.id;
      return;
    }

    const zone = zoneAt(this.state, pos);
    if (zone) {
      if (zone.buildSecondsRemaining > 0) {
        this.hud.flash(`En construction — encore ${Math.ceil(zone.buildSecondsRemaining)}s`);
        return;
      }
      const emp = zone.assignedEmployeeId !== null
        ? this.state.employees.find((e) => e.id === zone.assignedEmployeeId)
        : undefined;
      this.hud.openZoneMenu(zone, emp);
      return;
    }

    const amenity = amenityAt(this.state, pos);
    if (amenity) this.hud.openAmenityMenu(amenity);
    else this.hud.openBuildMenu(pos);
  }
}
