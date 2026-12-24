import Phaser from 'phaser';
import type { GameState } from '../core/gamestate';
import { poleAt } from '../core/office';
import { amenityAt, zoneAt } from '../core/selectors';
import type { GridPos } from '../core/types';
import type { Projection } from './projection/Projection';
import { addSprite, placeSprite } from './sprites';
import { CARPET_ALPHA, COLORS, DEPTH, DPR } from './theme';

type Pt = { x: number; y: number };

const lerp = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/**
 * Dessine la pièce (sol, murs, décor) et les tapis des pôles, deux images
 * pré-rendues par bureau, puis les repères des places libres et la surbrillance
 * de la case survolée.
 */
export class BoardRenderer {
  private room: Phaser.GameObjects.Image;
  private carpet: Phaser.GameObjects.Image;
  private marks: Phaser.GameObjects.Graphics;
  private outline: Phaser.GameObjects.Graphics;

  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer) {
    this.room = addSprite(scene, layer, 'room_garage').setDepth(DEPTH.room);
    this.carpet = addSprite(scene, layer, 'carpet_garage').setDepth(DEPTH.carpet);
    this.marks = scene.add.graphics().setDepth(DEPTH.floorMarks);
    this.outline = scene.add.graphics().setDepth(DEPTH.outline);
    layer.add([this.marks, this.outline]);
  }

  sync(state: GameState, proj: Projection, hoveredTile: GridPos | null, selectedId: number | null): void {
    const origin = proj.tileToScreen({ row: 0, col: 0 });
    placeSprite(this.room, `room_${state.office.level}`, origin.x, origin.y, proj.itemWidth);
    placeSprite(this.carpet, `carpet_${state.office.level}`, origin.x, origin.y, proj.itemWidth);
    this.carpet.setAlpha(CARPET_ALPHA[state.office.level]);

    this.marks.clear();
    this.outline.clear();
    const { rows, cols } = state.office;
    for (let row = 0; row < rows; row++) {
      for (let col = 0; col < cols; col++) {
        const pos = { row, col };
        if (!poleAt(state.office, pos)) continue; // allée
        const hovered = hoveredTile?.row === row && hoveredTile?.col === col;
        const zone = zoneAt(state, pos);
        const amenity = zone ? undefined : amenityAt(state, pos);
        if (amenity) {
          if (hovered) this.drawOutline(proj, amenity.cells, COLORS.floorMark, 0.9);
        } else if (!zone) {
          this.drawFreeTile(proj, pos, hovered);
        } else if (selectedId !== null && zone.assignedEmployeeId === selectedId) {
          this.drawOutline(proj, [pos], COLORS.selection, 1);
        } else if (hovered) {
          this.drawOutline(proj, [pos], COLORS.floorMark, 0.9);
        }
      }
    }
  }

  /** Place libre : quatre équerres sur le tapis ; au survol, dalle claire et « + ». */
  private drawFreeTile(proj: Projection, pos: GridPos, hovered: boolean): void {
    const g = this.marks;
    // Décalée vers le fond : le nom du pôle est écrit sur le bord avant du tapis.
    const { row, col } = { row: pos.row - 0.07, col: pos.col };
    const c = proj.tileToScreen({ row, col });
    const r = 0.31;
    const poly = [
      { row: row - r, col: col - r },
      { row: row - r, col: col + r },
      { row: row + r, col: col + r },
      { row: row + r, col: col - r },
    ].map((p) => proj.tileToScreen(p));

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

  /** Contour d'un rectangle de cases. */
  private drawOutline(proj: Projection, cells: GridPos[], color: number, alpha: number): void {
    const r = 0.46;
    const rows = cells.map((c) => c.row);
    const cols = cells.map((c) => c.col);
    const [top, bottom] = [Math.min(...rows) - r, Math.max(...rows) + r];
    const [left, right] = [Math.min(...cols) - r, Math.max(...cols) + r];
    const corners = [
      { row: top, col: left },
      { row: top, col: right },
      { row: bottom, col: right },
      { row: bottom, col: left },
    ];
    this.outline.lineStyle(Math.max(2 * DPR, proj.tileWidth * 0.018), color, alpha);
    this.outline.strokePoints(corners.map((p) => proj.tileToScreen(p)), true, true);
  }
}
