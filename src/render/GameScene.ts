import Phaser from 'phaser';
import { BALANCE } from '../config/balance';
import { applyCommand, type Command } from '../core/commands';
import type { GameState } from '../core/gamestate';
import { createRace, stepRace, type Race } from '../core/race';
import { clearRace, loadRace, saveRace } from '../save';
import { Hud } from '../ui/Hud';
import { AmenityRenderer } from './AmenityRenderer';
import { BoardRenderer } from './BoardRenderer';
import { EmployeeRenderer } from './EmployeeRenderer';
import { InputController } from './InputController';
import type { Projection } from './projection/Projection';
import { IsoProjection } from './projection/IsoProjection';
import { preloadSprites } from './sprites';
import { AI_W, CANVAS, COLORS, computeBoardLayout, DPR, HUD_BOT_H, HUD_TOP_H, LABEL_FONT, PLAYER_W } from './theme';
import { ZoneRenderer } from './ZoneRenderer';
import { usable } from '../core/office';
import type { GridPos, OfficeLevel } from '../core/types';

/** Au-delà, les sprites pré-rendus deviennent flous. */
const MAX_ZOOM = 3;
const MIN_ZOOM = 0.5;
/** Rattrapage maximal quand l'onglet a pris du retard. */
const MAX_STEPS_PER_FRAME = 10;
const SAVE_EVERY_MS = 5000;

export class GameScene extends Phaser.Scene {
  /** Partie affichée. Elle n'avance qu'une fois lancée depuis le menu de départ. */
  private race!: Race;
  private started = false;
  private saveTimer = 0;

  // Projections
  private projection!: Projection;
  private aiProjection!: Projection;
  private layoutLevel: OfficeLevel | null = null;
  private aiLayoutLevel: OfficeLevel | null = null;

  /**
   * Une caméra par usage, chacune limitée à son calque : le zoom et le
   * déplacement du joueur n'affectent ni le plateau du concurrent ni le banc.
   */
  private aiCamera!: Phaser.Cameras.Scene2D.Camera;

  // Simulation
  private accumulator = 0;

  // Player renderers (left side)
  private board!: BoardRenderer;
  private zones!: ZoneRenderer;
  private amenities!: AmenityRenderer;
  private employeesR!: EmployeeRenderer;

  // Renderers du concurrent (à droite)
  private aiBoard!: BoardRenderer;
  private aiZones!: ZoneRenderer;
  private aiAmenities!: AmenityRenderer;
  private aiEmployeesR!: EmployeeRenderer;

  private controller!: InputController;
  private hud!: Hud;

  // Pan / zoom
  private isPanning = false;
  private panStartX = 0;
  private panStartY = 0;
  private prevPinchDist = 0;
  private prevPinchMidX = 0;
  private prevPinchMidY = 0;
  private readonly PAN_THRESHOLD = 6 * DPR;

  private hoveredTile: GridPos | null = null;
  /** Étage regardé par le joueur, 0 = le premier (ou le garage). */
  private floor = 0;

  constructor() {
    super('game');
  }

  preload(): void {
    const loading = this.add
      .text(CANVAS.width / 2, CANVAS.height / 2, '', {
        fontFamily: LABEL_FONT,
        fontSize: `${14 * DPR}px`,
        color: COLORS.benchLabel,
      })
      .setOrigin(0.5);
    this.load.on('progress', (p: number) => loading.setText(`Aménagement des bureaux… ${Math.round(p * 100)} %`));
    this.load.once('complete', () => loading.destroy());
    preloadSprites(this);
  }

  create(): void {
    const playerLayer = this.add.layer();
    const aiLayer = this.add.layer();
    const uiLayer = this.add.layer();
    this.setupCameras(playerLayer, aiLayer, uiLayer);

    this.race = createRace(BALANCE.competition.defaultLevel, BALANCE);

    // --- Renderers du joueur (à gauche) ---
    this.ensureProjection();
    this.board = new BoardRenderer(this, playerLayer);
    this.zones = new ZoneRenderer(this, playerLayer);
    this.amenities = new AmenityRenderer(this, playerLayer);
    this.employeesR = new EmployeeRenderer(this, playerLayer, uiLayer);

    // --- Renderers du concurrent (à droite, sans banc) ---
    this.ensureAiProjection();
    this.aiBoard = new BoardRenderer(this, aiLayer);
    this.aiZones = new ZoneRenderer(this, aiLayer);
    this.aiAmenities = new AmenityRenderer(this, aiLayer);
    this.aiEmployeesR = new EmployeeRenderer(this, aiLayer, null);

    // --- HUD & InputController ---
    this.hud = new Hud((cmd) => this.dispatch(cmd), (floor) => this.showFloor(floor), BALANCE);
    this.controller = new InputController(
      this,
      () => this.state,
      (cmd) => this.dispatch(cmd),
      this.hud,
      (x, y) => this.pickTile(x, y),
      this.employeesR,
    );

    // --- Séparateur vertical ---
    const divider = this.add.graphics();
    divider.lineStyle(DPR, COLORS.divider, 0.7);
    divider.lineBetween(PLAYER_W, HUD_TOP_H, PLAYER_W, CANVAS.height - HUD_BOT_H);
    uiLayer.add(divider);

    // Désactive menu contextuel et zoom navigateur sur pinch.
    this.game.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    this.game.canvas.addEventListener('wheel', (e) => { if (e.ctrlKey) e.preventDefault(); }, { passive: false });

    this.setupCameraInput();
    // Sur un curseur (montant d'un prêt), les flèches le font bouger au lieu de changer d'étage.
    const go = (step: number) => () => document.activeElement instanceof HTMLInputElement || this.showFloor(this.floor + step);
    this.input.keyboard?.on('keydown-UP', go(1));
    this.input.keyboard?.on('keydown-DOWN', go(-1));

    const saved = loadRace();
    this.hud.openStartMenu(saved, (level) => {
      this.race = level || !saved ? createRace(level ?? BALANCE.competition.defaultLevel, BALANCE) : saved;
      this.started = true;
      saveRace(this.race);
    });
    // Fermeture ou rechargement de la page : on garde la partie là où elle en est.
    window.addEventListener('pagehide', () => this.autosave());
  }

  private get state(): GameState {
    return this.race.player;
  }

  private get aiState(): GameState {
    return this.race.rival;
  }

  private autosave(): void {
    if (this.started && !this.race.winner) saveRace(this.race);
  }

  private setupCameras(
    playerLayer: Phaser.GameObjects.Layer,
    aiLayer: Phaser.GameObjects.Layer,
    uiLayer: Phaser.GameObjects.Layer,
  ): void {
    const player = this.cameras.main.setViewport(0, 0, PLAYER_W, CANVAS.height);
    this.aiCamera = this.cameras.add(PLAYER_W, 0, AI_W, CANVAS.height);
    const ui = this.cameras.add(0, 0, CANVAS.width, CANVAS.height);

    // camera.ignore(layer) ne masque que les enfants DÉJÀ présents ; le filtre
    // posé sur le calque lui-même vaut aussi pour ceux ajoutés plus tard.
    playerLayer.cameraFilter = this.aiCamera.id | ui.id;
    aiLayer.cameraFilter = player.id | ui.id;
    uiLayer.cameraFilter = player.id | this.aiCamera.id;
  }

  private dispatch(cmd: Command): void {
    const res = applyCommand(this.state, cmd, BALANCE, this.aiState);
    if (!res.ok && res.reason) this.hud.flash(res.reason);
    // Nouvel étage : on y monte tout de suite.
    if (res.ok && cmd.kind === 'expand') this.showFloor(this.state.office.floors - 1);
  }

  /** Regarde un étage, parmi ceux qu'on possède. */
  private showFloor(floor: number): void {
    this.floor = Phaser.Math.Clamp(floor, 0, this.state.office.floors - 1);
  }

  private ensureProjection(): void {
    const level = this.state.office.level;
    if (level === this.layoutLevel) return;
    this.projection = this.createProjection(level, PLAYER_W);
    if (this.layoutLevel !== null) {
      // Déménagement : on recadre sur le nouveau bureau, en fondu.
      this.cameras.main.setZoom(1).setScroll(0, 0).fadeIn(600);
    }
    this.layoutLevel = level;
  }

  private ensureAiProjection(): void {
    const level = this.aiState.office.level;
    if (level === this.aiLayoutLevel) return;
    this.aiProjection = this.createProjection(level, AI_W);
    if (this.aiLayoutLevel !== null) this.aiCamera.fadeIn(600);
    this.aiLayoutLevel = level;
  }

  /** Chaque plateau est cadré dans la largeur de sa propre caméra. */
  private createProjection(level: OfficeLevel, width: number): Projection {
    const l = computeBoardLayout(level, width);
    return new IsoProjection(l.originX, l.originY, l.tileWidth, l.tileHeight, l.itemWidth);
  }

  /** Point ÉCRAN → case utilisable (personnage d'abord, sinon le sol), ou null. */
  private pickTile(screenX: number, screenY: number): GridPos | null {
    const world = this.cameras.main.getWorldPoint(screenX, screenY);
    const { floor } = this;
    const pos = this.employeesR.characterHitTest(this.state, floor, this.projection, world.x, world.y) ?? {
      floor,
      ...this.projection.screenToTile(world.x, world.y),
    };
    return usable(this.state.office, pos) ? pos : null;
  }

  private setupCameraInput(): void {
    const cam = this.cameras.main;
    this.input.addPointer(2);

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (p.x > PLAYER_W) return; // plateau du concurrent — ignorer
      if (p.rightButtonDown()) {
        this.controller.handleRightClick(p.x, p.y);
        return;
      }
      this.panStartX = p.x;
      this.panStartY = p.y;
      this.isPanning = false;
    });

    this.input.on('pointermove', (p: Phaser.Input.Pointer) => {
      if (!p.isDown || this.input.pointer2.isDown) return;
      const dx = p.x - this.panStartX;
      const dy = p.y - this.panStartY;
      if (!this.isPanning && (Math.abs(dx) > this.PAN_THRESHOLD || Math.abs(dy) > this.PAN_THRESHOLD)) {
        this.isPanning = true;
      }
      if (this.isPanning) {
        cam.scrollX -= (p.x - p.prevPosition.x) / cam.zoom;
        cam.scrollY -= (p.y - p.prevPosition.y) / cam.zoom;
      }
    });

    this.input.on('pointerup', (p: Phaser.Input.Pointer) => {
      if (!p.rightButtonReleased() && !this.isPanning) {
        this.controller.handleClick(p.x, p.y);
      }
      if (!this.input.pointer2.isDown) {
        this.isPanning = false;
        this.prevPinchDist = 0;
        this.prevPinchMidX = 0;
        this.prevPinchMidY = 0;
      }
    });

    // Pinch trackpad (ctrlKey) → zoom ; deux doigts scroll → pan.
    this.input.on('wheel', (p: Phaser.Input.Pointer, _go: unknown, dx: number, dy: number) => {
      const native = p.event as WheelEvent;
      if (native.ctrlKey) {
        const factor = dy > 0 ? 1 / 1.1 : 1.1;
        const newZoom = Phaser.Math.Clamp(cam.zoom * factor, MIN_ZOOM, MAX_ZOOM);
        const world = cam.getWorldPoint(p.x, p.y);
        cam.zoom = newZoom;
        const worldAfter = cam.getWorldPoint(p.x, p.y);
        cam.scrollX += world.x - worldAfter.x;
        cam.scrollY += world.y - worldAfter.y;
      } else {
        cam.scrollX += (dx * DPR) / cam.zoom;
        cam.scrollY += (dy * DPR) / cam.zoom;
      }
    });
  }

  private handlePinch(): void {
    const p1 = this.input.pointer1;
    const p2 = this.input.pointer2;
    if (p1.isDown && p2.isDown) {
      const dist = Phaser.Math.Distance.Between(p1.x, p1.y, p2.x, p2.y);
      const midX = (p1.x + p2.x) / 2;
      const midY = (p1.y + p2.y) / 2;
      const cam = this.cameras.main;

      if (this.prevPinchDist > 0 && dist > 0) {
        const worldMid = cam.getWorldPoint(this.prevPinchMidX, this.prevPinchMidY);
        const newZoom = Phaser.Math.Clamp(cam.zoom * (dist / this.prevPinchDist), MIN_ZOOM, MAX_ZOOM);
        cam.zoom = newZoom;
        cam.scrollX = worldMid.x - midX / newZoom;
        cam.scrollY = worldMid.y - midY / newZoom;
      }

      this.prevPinchDist = dist;
      this.prevPinchMidX = midX;
      this.prevPinchMidY = midY;
      this.isPanning = true;
    } else {
      this.prevPinchDist = 0;
      this.prevPinchMidX = 0;
      this.prevPinchMidY = 0;
    }
  }

  private updateHoveredTile(): void {
    const ptr = this.input.activePointer;
    // Rien n'est survolé chez le concurrent, ni quand la souris est sur un menu ou une barre.
    if (ptr.x > PLAYER_W || !this.input.isOver) {
      this.hoveredTile = null;
      return;
    }
    this.hoveredTile = this.pickTile(ptr.x, ptr.y);
  }

  /** Fait avancer la partie par pas fixes, l'enregistre, et annonce son issue. */
  private advance(deltaMs: number): void {
    const { race } = this;
    if (race.winner) return;
    const stepMs = BALANCE.simulation.fixedStepMs;
    this.accumulator = Math.min(this.accumulator + deltaMs, stepMs * MAX_STEPS_PER_FRAME);
    for (; this.accumulator >= stepMs; this.accumulator -= stepMs) stepRace(race, stepMs / 1000, BALANCE);

    this.saveTimer += deltaMs;
    if (this.saveTimer >= SAVE_EVERY_MS) {
      this.saveTimer = 0;
      this.autosave();
    }
    if (race.winner) {
      this.hud.showRaceResult(race);
      clearRace();
    }
  }

  override update(_time: number, deltaMs: number): void {
    this.handlePinch();
    this.ensureProjection();
    this.ensureAiProjection();
    this.updateHoveredTile();

    if (this.started) this.advance(deltaMs);

    // Synchronisation des renderers.
    this.controller.forgetDeparted();
    const selected = this.controller.selectedEmployeeId;
    const zoom = this.cameras.main.zoom;
    const { floor } = this;
    this.board.sync(this.state, floor, this.projection, this.hoveredTile, selected, this.hud.preview, deltaMs);
    this.zones.sync(this.state, floor, this.projection, zoom, this.hoveredTile, deltaMs);
    this.amenities.sync(this.state, floor, this.projection, zoom, this.hoveredTile, deltaMs);
    // La pause n'existe que chez le joueur, mais elle arrête aussi les employés du concurrent.
    const working = !this.state.paused && !this.race.winner;
    this.employeesR.sync(this.state, floor, this.projection, zoom, this.hoveredTile, selected, deltaMs, working);
    this.hud.sync(this.race, floor, selected);

    // Du concurrent, on voit son dernier étage : sa tour grandit avec lui.
    const top = this.aiState.office.floors - 1;

    this.aiBoard.sync(this.aiState, top, this.aiProjection, null, null, [], deltaMs);
    this.aiZones.sync(this.aiState, top, this.aiProjection, 1, null, deltaMs);
    this.aiAmenities.sync(this.aiState, top, this.aiProjection, 1, null, deltaMs);
    this.aiEmployeesR.sync(this.aiState, top, this.aiProjection, 1, null, null, deltaMs, working);
  }
}
