import Phaser from 'phaser';
import { BALANCE } from '../config/balance';
import type { GameState } from '../core/gamestate';
import { posEquals, type GridPos, type Rotation } from '../core/types';
import type { Zone } from '../core/zone';
import { Pill, pillFontSize } from './Pill';
import { drawProgress } from './progress';
import type { Projection } from './projection/Projection';
import { SEATS } from './spriteManifest';
import { addSprite, ease, placeSprite } from './sprites';
import { DEPTH, EMPTY_DESK_ALPHA, ROTATE_HOP, ZONE_DOT, ZONE_LABEL } from './theme';

interface ZoneView {
  /** Nom du pôle, au survol d'un bureau sans employé. */
  pill: Pill;
  build: Phaser.GameObjects.Image;
  /** Objet de métier : baie serveur, moodboard ou paperboard. */
  prop: Phaser.GameObjects.Image;
  chair: Phaser.GameObjects.Image;
  /** Dossier seul, affiché quand le bureau est vu de dos : il passe devant l'employé. */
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
 * Dessine les pôles. Trois états lisibles d'un coup d'œil :
 * - en chantier : cartons, escabeau, barre de progression ;
 * - prêt mais vide : mobilier translucide, avec une barre si une recrue est en route ;
 * - occupé : mobilier plein et employé à son bureau, avec une barre s'il apprend le métier.
 */
export class ZoneRenderer {
  private views = new Map<number, ZoneView>();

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
    for (const zone of state.zones) {
      if (zone.pos.floor !== floor) continue;
      seen.add(zone.id);
      let view = this.views.get(zone.id);
      if (!view) {
        view = this.createView(zone);
        this.views.set(zone.id, view);
      }
      const hovered = hoveredTile !== null && posEquals(hoveredTile, zone.pos);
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
    const w = proj.itemWidth;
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
      const label = ZONE_LABEL[zone.type] + (zone.hiring ? ' · recrutement en cours' : '');
      v.pill.sync(label, x, y - w * 0.34, pillFontSize(w, zoom), zoom, ZONE_DOT[zone.type], null, false, DEPTH.pill(d) + 100);
    }

    v.progress.clear();
    const bar = (left: number, total: number, top: number): void => drawProgress(v.progress, x, y - w * top, w, 1 - left / total, ZONE_DOT[zone.type]);
    if (building) bar(zone.buildSecondsRemaining, zone.buildTotalSec, 0.3);
    else if (zone.hiring) bar(zone.hiring.secondsRemaining, zone.hiring.totalSec, 0.3);
    else if (zone.trainingSec > 0) bar(zone.trainingSec, BALANCE.roleChange.trainingSec, 0.02);
  }
}
