import Phaser from 'phaser';
import { BALANCE } from '../config/balance';
import { applyCommand, type Command } from '../core/commands';
import { aiDecide } from '../core/aiPlayer';
import { createInitialState, type GameState } from '../core/gamestate';
import { tick } from '../core/simulation';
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
import { poleAt } from '../core/office';
import type { GridPos, OfficeLevel } from '../core/types';

/** Au-delà, les sprites pré-rendus deviennent flous. */
const MAX_ZOOM = 3;
const MIN_ZOOM = 0.5;

export class GameScene extends Phaser.Scene {
  // States
  private state!: GameState;
  private aiState!: GameState;

  // Projections
  private projection!: Projection;
  private aiProjection!: Projection;
  private layoutLevel: OfficeLevel | null = null;
  private aiLayoutLevel: OfficeLevel | null = null;

  /**
   * Une caméra par usage, chacune limitée à son calque : le zoom et le
   * déplacement du joueur n'affectent ni le plateau IA ni le banc.
   */
  private aiCamera!: Phaser.Cameras.Scene2D.Camera;

  // Simulation
  private accumulator = 0;
  private aiDecideTimer = 0;

  // Player renderers (left side)
  private board!: BoardRenderer;
  private zones!: ZoneRenderer;
  private amenities!: AmenityRenderer;
  private employeesR!: EmployeeRenderer;

  // AI renderers (right side)
  private aiBoard!: BoardRenderer;
  private aiZones!: ZoneRenderer;
  private aiEmployeesR!: EmployeeRenderer;

  private controller!: InputController;
  private hud!: Hud;

  // Race
  private raceWinner: 'player' | 'ai' | null = null;

  // Pan / zoom
  private isPanning = false;
  private panStartX = 0;
  private panStartY = 0;
  private prevPinchDist = 0;
  private prevPinchMidX = 0;
  private prevPinchMidY = 0;
  private readonly PAN_THRESHOLD = 6 * DPR;

  private hoveredTile: GridPos | null = null;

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

    // --- État joueur + renderers (à gauche) ---
    this.state = createInitialState(BALANCE);
    this.ensureProjection();
    this.board = new BoardRenderer(this, playerLayer);
    this.zones = new ZoneRenderer(this, playerLayer);
    this.amenities = new AmenityRenderer(this, playerLayer);
    this.employeesR = new EmployeeRenderer(this, playerLayer, uiLayer);

    // --- État IA + renderers (à droite, sans banc) ---
    this.aiState = createInitialState(BALANCE);
    this.ensureAiProjection();
    this.aiBoard = new BoardRenderer(this, aiLayer);
    this.aiZones = new ZoneRenderer(this, aiLayer);
    this.aiEmployeesR = new EmployeeRenderer(this, aiLayer, null);

    // --- HUD & InputController ---
    this.hud = new Hud((cmd) => this.dispatch(cmd), BALANCE);
    this.controller = new InputController(
      this,
      this.state,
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
    const res = applyCommand(this.state, cmd, BALANCE);
    if (!res.ok && res.reason) this.hud.flash(res.reason);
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

  /** Point ÉCRAN → case d'un pôle (personnage d'abord, sinon le sol), ou null. */
  private pickTile(screenX: number, screenY: number): GridPos | null {
    const world = this.cameras.main.getWorldPoint(screenX, screenY);
    const pos =
      this.employeesR.characterHitTest(this.state, this.projection, world.x, world.y) ??
      this.projection.screenToTile(world.x, world.y);
    return poleAt(this.state.office, pos) ? pos : null; // rien à faire dans les allées
  }

  private setupCameraInput(): void {
    const cam = this.cameras.main;
    this.input.addPointer(2);

    this.input.on('pointerdown', (p: Phaser.Input.Pointer) => {
      if (p.x > PLAYER_W) return; // zone IA — ignorer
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
    if (ptr.x > PLAYER_W) {
      this.hoveredTile = null;
      return;
    }
    this.hoveredTile = this.pickTile(ptr.x, ptr.y);
  }

  override update(_time: number, deltaMs: number): void {
    this.handlePinch();
    this.ensureProjection();
    this.ensureAiProjection();
    this.updateHoveredTile();

    if (this.raceWinner === null && !this.state.paused && !this.state.gameOver) {
      this.accumulator += deltaMs;
      this.aiDecideTimer += deltaMs;

      const stepMs = BALANCE.simulation.fixedStepMs;
      let guard = 0;
      while (this.accumulator >= stepMs && guard < 10) {
        tick(this.state, stepMs / 1000, BALANCE);
        if (!this.aiState.gameOver) tick(this.aiState, stepMs / 1000, BALANCE);
        this.accumulator -= stepMs;
        guard++;
        if (this.state.gameOver) break;
      }

      // Décision IA à intervalle régulier.
      const decideMs = BALANCE.competition.ai.decisionIntervalSec * 1000;
      if (this.aiDecideTimer >= decideMs && !this.aiState.gameOver) {
        this.aiDecideTimer -= decideMs;
        aiDecide(this.aiState, BALANCE);
      }
    }

    // Vérification de la condition de victoire.
    const WIN = BALANCE.competition.winClients;
    if (this.raceWinner === null && !this.state.gameOver) {
      if (this.state.clients.length >= WIN) {
        this.raceWinner = 'player';
        this.hud.showRaceResult('player', this.state, this.aiState);
      } else if (this.aiState.clients.length >= WIN) {
        this.raceWinner = 'ai';
        this.hud.showRaceResult('ai', this.state, this.aiState);
      }
    }

    // Synchronisation des renderers.
    this.controller.forgetDeparted();
    const selected = this.controller.selectedEmployeeId;
    const zoom = this.cameras.main.zoom;
    this.board.sync(this.state, this.projection, this.hoveredTile, selected);
    this.zones.sync(this.state, this.projection, zoom, this.hoveredTile, deltaMs);
    this.amenities.sync(this.state, this.projection, zoom, this.hoveredTile, deltaMs);
    this.employeesR.sync(this.state, this.projection, zoom, this.hoveredTile, selected, deltaMs);
    this.hud.sync(this.state, this.aiState, selected);

    this.aiBoard.sync(this.aiState, this.aiProjection, null, null);
    this.aiZones.sync(this.aiState, this.aiProjection, 1, null, deltaMs);
    this.aiEmployeesR.sync(this.aiState, this.aiProjection, 1, null, null, deltaMs);
  }
}
