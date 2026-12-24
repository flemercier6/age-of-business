import Phaser from 'phaser';
import { BALANCE } from '../config/balance';
import type { Amenity, AmenityRotation } from '../core/amenity';
import type { GameState } from '../core/gamestate';
import { amenityPole } from '../core/selectors';
import { posEquals, type GridPos } from '../core/types';
import { AMENITY_LABEL, amenityEffect } from '../ui/amenityText';
import { Pill, pillFontSize } from './Pill';
import { drawProgress } from './progress';
import type { Projection } from './projection/Projection';
import { addSprite, ease, placeSprite } from './sprites';
import { COLORS, DEPTH, ROTATE_HOP, ZONE_DOT, ZONE_LABEL } from './theme';

interface AmenityView {
  /** Nom et effet, au survol. */
  pill: Pill;
  sprite: Phaser.GameObjects.Image;
  /** Un chantier par case occupée. */
  works: Phaser.GameObjects.Image[];
  progress: Phaser.GameObjects.Graphics;
  /** Avancement de l'apparition après les travaux : 0 → 1. */
  opened: number;
  rotation: AmenityRotation;
  /** Petit saut quand il pivote : 1 → 0. */
  hop: number;
}

/** Dessine les aménagements : en travaux, puis en service, avec leur effet au survol. */
export class AmenityRenderer {
  private views = new Map<number, AmenityView>();

  constructor(
    private scene: Phaser.Scene,
    private layer: Phaser.GameObjects.Layer,
  ) {}

  sync(
    state: GameState,
    floor: number,
    proj: Projection,
    zoom: number,
    hoveredTile: GridPos | null,
    deltaMs: number,
  ): void {
    const seen = new Set<number>();
    for (const amenity of state.amenities) {
      if (amenity.cells[0].floor !== floor) continue;
      seen.add(amenity.id);
      let view = this.views.get(amenity.id);
      if (!view) {
        view = this.createView(amenity);
        this.views.set(amenity.id, view);
      }
      const hovered = hoveredTile !== null && amenity.cells.some((c) => posEquals(c, hoveredTile));
      this.syncAmenity(state, amenity, view, proj, zoom, hovered, deltaMs);
    }
    for (const [id, v] of this.views) {
      if (seen.has(id)) continue;
      for (const o of [v.pill, v.sprite, ...v.works, v.progress]) o.destroy();
      this.views.delete(id);
    }
  }

  private createView(amenity: Amenity): AmenityView {
    const progress = this.scene.add.graphics();
    this.layer.add(progress);
    return {
      pill: new Pill(this.scene, this.layer),
      sprite: addSprite(this.scene, this.layer, `amenity_${amenity.type}_${amenity.rotation}`),
      works: amenity.cells.map(() => addSprite(this.scene, this.layer, 'build')),
      progress,
      opened: 0,
      rotation: amenity.rotation,
      hop: 0,
    };
  }

  private syncAmenity(
    state: GameState,
    amenity: Amenity,
    v: AmenityView,
    proj: Projection,
    zoom: number,
    hovered: boolean,
    deltaMs: number,
  ): void {
    const { type, cells, rotation } = amenity;
    const w = proj.itemWidth;
    const centers = cells.map((c) => proj.tileToScreen(c));
    const x = centers.reduce((sum, p) => sum + p.x, 0) / cells.length;
    const y = centers.reduce((sum, p) => sum + p.y, 0) / cells.length;
    const building = amenity.buildSecondsRemaining > 0;

    v.opened = ease(v.opened, building ? 0 : 1, deltaMs);
    if (rotation !== v.rotation) {
      v.rotation = rotation;
      v.hop = 1;
    }
    v.hop = ease(v.hop, 0, deltaMs, 90);

    // Trié sur sa case du fond : devant les postes derrière lui, derrière ceux de devant.
    const back = Math.min(...cells.map((c) => c.row + c.col));
    const front = Math.max(...cells.map((c) => c.row + c.col));
    placeSprite(v.sprite, `amenity_${type}_${rotation}`, x, y - v.hop * ROTATE_HOP * w * 0.22, w);
    v.sprite.setAlpha(v.opened).setDepth(DEPTH.amenity(back));
    v.works.forEach((img, i) => {
      placeSprite(img, 'build', centers[i].x, centers[i].y, w);
      img.setAlpha(1 - v.opened).setDepth(DEPTH.prop(cells[i].row + cells[i].col));
    });

    const pole = amenityPole(state, amenity);
    const { reach } = BALANCE.amenities[type];
    const local = pole !== null && (reach === 'pole' || reach === 'engineering');
    const dot = local ? ZONE_DOT[pole] : COLORS.sharedDot;
    v.pill.setVisible(hovered);
    if (hovered) {
      const label = `${AMENITY_LABEL[type]} · ${amenityEffect(type, pole ? ZONE_LABEL[pole] : '', BALANCE)}`;
      v.pill.sync(label, x, y - w * 0.34, pillFontSize(w, zoom), zoom, dot, null, false, DEPTH.pill(front) + 100);
    }

    v.progress.clear().setDepth(DEPTH.pill(front));
    if (building && amenity.buildTotalSec > 0) {
      const done = 1 - amenity.buildSecondsRemaining / amenity.buildTotalSec;
      drawProgress(v.progress, x, y - w * 0.3, w, done, dot);
    }
  }
}
