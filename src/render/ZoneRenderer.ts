import Phaser from 'phaser';
import type { GameState } from '../core/gamestate';
import type { GridPos, Rotation } from '../core/types';
import type { Zone } from '../core/zone';
import { Pill, pillFontSize } from './Pill';
import type { Projection } from './projection/Projection';
import { SEATS } from './spriteManifest';
import { addSprite, ease, placeSprite } from './sprites';
import { COLORS, DEPTH, EMPTY_DESK_ALPHA, ROTATE_HOP, ZONE_DOT, ZONE_LABEL } from './theme';

interface ZoneView {
  /** Nom du département, au survol d'un poste sans employé. */
  pill: Pill;
  build: Phaser.GameObjects.Image;
  /** Objet de métier : baie serveur, moodboard ou paperboard. */
  prop: Phaser.GameObjects.Image;
  chair: Phaser.GameObjects.Image;
  /** Dossier seul, affiché quand le poste est vu de dos : il passe devant l'employé. */
  chairBack: Phaser.GameObjects.Image;
  desk: Phaser.GameObjects.Image;
  progress: Phaser.GameObjects.Graphics;
  /** Opacités courantes, rapprochées de leur cible à chaque frame. */
  buildAlpha: number;
  furnitureAlpha: number;
  rotation: Rotation;
  /** Petit saut du mobilier quand il pivote : 1 → 0. */
  hop: number;
}

/**
 * Dessine les départements. Trois états lisibles d'un coup d'œil :
 * - en chantier : cartons, escabeau, barre de progression ;
 * - prêt mais vide : mobilier translucide ;
 * - occupé : mobilier plein et employé à son poste.
 */
export class ZoneRenderer {
  private views = new Map<number, ZoneView>();

  constructor(
    private scene: Phaser.Scene,
    private layer: Phaser.GameObjects.Layer,
  ) {}

  sync(state: GameState, proj: Projection, zoom: number, hoveredTile: GridPos | null, deltaMs: number): void {
    const seen = new Set<number>();
    for (const zone of state.zones) {
      seen.add(zone.id);
      let view = this.views.get(zone.id);
      if (!view) {
        view = this.createView(zone);
        this.views.set(zone.id, view);
      }
      const hovered = hoveredTile?.row === zone.pos.row && hoveredTile?.col === zone.pos.col;
      this.syncZone(zone, view, proj, zoom, hovered, deltaMs);
    }
    for (const [id, v] of this.views) {
      if (seen.has(id)) continue;
      for (const o of [v.pill, v.build, v.prop, v.chair, v.chairBack, v.desk, v.progress]) o.destroy();
      this.views.delete(id);
    }
  }

  private createView(zone: Zone): ZoneView {
    const progress = this.scene.add.graphics();
    this.layer.add(progress);
    return {
      pill: new Pill(this.scene, this.layer),
      build: addSprite(this.scene, this.layer, 'build'),
      prop: addSprite(this.scene, this.layer, `prop_${zone.type}`),
      chair: addSprite(this.scene, this.layer, `chair_${zone.type}_${zone.rotation}`),
      chairBack: addSprite(this.scene, this.layer, `back_${zone.type}_2`),
      desk: addSprite(this.scene, this.layer, `desk_${zone.type}_${zone.rotation}`),
      progress,
      buildAlpha: 0,
      furnitureAlpha: 0,
      rotation: zone.rotation,
      hop: 0,
    };
  }

  private syncZone(
    zone: Zone,
    v: ZoneView,
    proj: Projection,
    zoom: number,
    hovered: boolean,
    deltaMs: number,
  ): void {
    const { x, y } = proj.tileToScreen(zone.pos);
    const w = proj.tileWidth;
    const building = zone.buildSecondsRemaining > 0;
    const active = zone.assignedEmployeeId !== null;

    v.buildAlpha = ease(v.buildAlpha, building ? 1 : 0, deltaMs);
    v.furnitureAlpha = ease(v.furnitureAlpha, building ? 0 : active ? 1 : EMPTY_DESK_ALPHA, deltaMs);

    const { rotation } = zone;
    if (rotation !== v.rotation) {
      v.rotation = rotation;
      v.hop = 1;
    }
    v.hop = ease(v.hop, 0, deltaMs, 90);
    const lift = v.hop * ROTATE_HOP * w * 0.22;

    const d = zone.pos.row + zone.pos.col;
    const seat = SEATS[rotation];
    placeSprite(v.build, 'build', x, y, w);
    placeSprite(v.prop, `prop_${zone.type}`, x, y, w);
    placeSprite(v.chair, `chair_${zone.type}_${rotation}`, x + seat.dx * w, y + seat.dy * w - lift, w);
    v.chairBack.setVisible(rotation === 2 || rotation === 3);
    if (rotation === 2 || rotation === 3) {
      placeSprite(v.chairBack, `back_${zone.type}_${rotation}`, x + seat.dx * w, y + seat.dy * w - lift, w);
    }
    placeSprite(v.desk, `desk_${zone.type}_${rotation}`, x, y - lift, w);
    // La position change au déménagement : la profondeur se recalcule à chaque frame.
    v.build.setDepth(DEPTH.prop(d));
    v.prop.setDepth(DEPTH.prop(d));
    v.progress.setDepth(DEPTH.pill(d));
    v.chair.setDepth(DEPTH.station(d, 'chair', rotation));
    v.chairBack.setDepth(DEPTH.station(d, 'chairBack', rotation));
    v.desk.setDepth(DEPTH.station(d, 'desk', rotation));
    v.build.setAlpha(v.buildAlpha);
    for (const img of [v.prop, v.chair, v.chairBack, v.desk]) img.setAlpha(v.furnitureAlpha);

    const pillVisible = hovered && !active;
    v.pill.setVisible(pillVisible);
    if (pillVisible) {
      v.pill.sync(ZONE_LABEL[zone.type], x, y - w * 0.34, pillFontSize(w, zoom), zoom, ZONE_DOT[zone.type], false, DEPTH.pill(d) + 100);
    }

    v.progress.clear();
    if (building && zone.buildTotalSec > 0) {
      this.drawProgress(v.progress, zone, x, y - w * 0.3, w, 1 - zone.buildSecondsRemaining / zone.buildTotalSec);
    }
  }

  private drawProgress(g: Phaser.GameObjects.Graphics, zone: Zone, x: number, y: number, tileW: number, t: number): void {
    const w = tileW * 0.34;
    const h = tileW * 0.055;
    const pad = h * 0.28;
    const innerW = w - pad * 2;
    const innerH = h - pad * 2;
    g.fillStyle(COLORS.pill, 0.96);
    g.fillRoundedRect(x - w / 2, y - h / 2, w, h, h / 2);
    g.fillStyle(COLORS.progressTrack, 1);
    g.fillRoundedRect(x - innerW / 2, y - innerH / 2, innerW, innerH, innerH / 2);
    g.fillStyle(ZONE_DOT[zone.type], 1);
    g.fillRoundedRect(x - innerW / 2, y - innerH / 2, Math.max(innerH, innerW * t), innerH, innerH / 2);
  }
}
