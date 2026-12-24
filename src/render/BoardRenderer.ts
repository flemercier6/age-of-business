import Phaser from 'phaser';
import type { GameState } from '../core/gamestate';
import { zoneAt } from '../core/selectors';
import type { GridPos } from '../core/types';
import type { Projection } from './projection/Projection';
import { addSprite, placeSprite } from './sprites';
import { COLORS, DEPTH, DPR } from './theme';

type Pt = { x: number; y: number };

const lerp = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/**
 * Dessine la pièce (sol, murs, décor : une image pré-rendue par bureau), les
 * repères au sol des cases libres et la surbrillance de la case survolée.
 */
export class BoardRenderer {
  private room: Phaser.GameObjects.Image;
  private marks: Phaser.GameObjects.Graphics;
  private outline: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer) {
    this.room = addSprite(scene, layer, 'room_garage').setDepth(DEPTH.room);
    this.marks = scene.add.graphics().setDepth(DEPTH.floorMarks);
    this.outline = scene.add.graphics().setDepth(DEPTH.outline);
    layer.add([this.marks, this.outline]);
  }

  sync(state: GameState, proj: Projection, hoveredTile: GridPos | null, selectedId: number | null): void {
    const origin = proj.tileToScreen({ row: 0, col: 0 });
    placeSprite(this.room, `room_${state.office.level}`, origin.x, origin.y, proj.tileWidth);

    this.marks.clear();
    this.outline.clear();
    const { rows, cols } = state.office;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const pos = { row, col };
        const hovered = hoveredTile?.row === row && hoveredTile?.col === col;
        const zone = zoneAt(state, pos);
        if (!zone) {
          this.drawFreeTile(proj, pos, hovered);
        } else if (selectedId !== null && zone.assignedEmployeeId === selectedId) {
          this.drawOutline(proj, pos, COLORS.selection, 1);
        } else if (hovered) {
          this.drawOutline(proj, pos, COLORS.floorMark, 0.9);
        }
      }
    }
  }

  /** Case libre : quatre équerres au sol ; au survol, dalle claire et « + ». */
  private drawFreeTile(proj: Projection, pos: GridPos, hovered: boolean): void {
    const g = this.marks;
    const c = proj.tileToScreen(pos);
    const poly = proj.tilePolygon(pos).map((p) => lerp(c, p, 0.92));

    g.fillStyle(COLORS.floorMark, hovered ? 0.3 : 0.08);
    g.fillPoints(poly, true);
    g.lineStyle(Math.max(1, proj.tileWidth * 0.006), COLORS.floorMark, hovered ? 0.6 : 0.22);
    g.strokePoints(poly, true, true);
    g.lineStyle(Math.max(1.5, proj.tileWidth * 0.013), COLORS.floorMark, hovered ? 1 : 0.7);
    poly.forEach((p, i) => {
      const prev = lerp(p, poly[(i + 3) % 4], 0.16);
      const next = lerp(p, poly[(i + 1) % 4], 0.16);
      g.strokePoints([prev, p, next], false, false);
    });
    if (hovered) {
      const mid = poly.map((p, i) => lerp(p, poly[(i + 1) % 4], 0.5));
      g.lineBetween(...this.segment(c, mid[0], mid[2]));
      g.lineBetween(...this.segment(c, mid[1], mid[3]));
    }
  }

  private segment(c: Pt, a: Pt, b: Pt): [number, number, number, number] {
    const p = lerp(c, a, 0.24);
    const q = lerp(c, b, 0.24);
    return [p.x, p.y, q.x, q.y];
  }

  private drawOutline(proj: Projection, pos: GridPos, color: number, alpha: number): void {
    const c = proj.tileToScreen(pos);
    this.outline.lineStyle(Math.max(2 * DPR, proj.tileWidth * 0.018), color, alpha);
    this.outline.strokePoints(proj.tilePolygon(pos).map((p) => lerp(c, p, 0.92)), true, true);
  }
}
