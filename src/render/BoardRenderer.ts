import Phaser from 'phaser';
import type { GameState } from '../core/gamestate';
import { floorCells } from '../core/office';
import { amenityAt, zoneAt } from '../core/selectors';
import { posEquals, type GridPos, type TilePos, type ZoneType } from '../core/types';
import type { Projection } from './projection/Projection';
import { STOREY, type SpriteKey } from './spriteManifest';
import { addSprite, ease, placeSprite } from './sprites';
import { COLORS, DEPTH, DPR, OUTSIDE_TINT, POLE_TILE_ALPHA, ZONE_DOT } from './theme';

type Pt = { x: number; y: number };

const lerp = (a: Pt, b: Pt, t: number): Pt => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });

/** Décor de chaque étage de l'immeuble, en boucle. */
const FLOOR_ROOMS: SpriteKey[] = ['room_office', 'room_loft', 'room_studio'];

/**
 * Dessine les alentours et la pièce (sol, murs, fenêtres, porte), images pré-rendues, puis la dalle
 * de couleur de chaque pôle, les repères des places libres et la surbrillance de la case survolée.
 *
 * Dans l'immeuble on regarde un étage à la fois : la pièce ne bouge pas à l'écran, c'est
 * la rue qui descend, et les façades des étages du dessous apparaissent sous la pièce.
 */
export class BoardRenderer {
  private outside: Phaser.GameObjects.Image;
  private storeys: Phaser.GameObjects.Image[] = [];
  /** Hauteur affichée, en étages : rejoint l'étage regardé comme un ascenseur. */
  private altitude = 0;
  private room: Phaser.GameObjects.Image;
  private marks: Phaser.GameObjects.Graphics;
  private outline: Phaser.GameObjects.Graphics;

  constructor(
    private scene: Phaser.Scene,
    private layer: Phaser.GameObjects.Layer,
  ) {
    this.outside = addSprite(scene, layer, 'outside_garage').setDepth(DEPTH.outside).setTint(OUTSIDE_TINT);
    this.room = addSprite(scene, layer, 'room_garage').setDepth(DEPTH.room);
    this.marks = scene.add.graphics().setDepth(DEPTH.floorMarks);
    this.outline = scene.add.graphics().setDepth(DEPTH.outline);
    layer.add([this.marks, this.outline]);
  }

  /** `floor` : étage regardé (0 = le premier, ou le garage). `preview` : cases du meuble en cours de choix. */
  sync(
    state: GameState,
    floor: number,
    proj: Projection,
    hoveredTile: GridPos | null,
    selectedId: number | null,
    preview: GridPos[],
    deltaMs: number,
  ): void {
    const { level } = state.office;
    const origin = proj.tileToScreen({ row: 0, col: 0 });
    const w = proj.tileWidth;
    this.altitude = ease(this.altitude, floor, deltaMs, 180);
    placeSprite(this.outside, `outside_${level}`, origin.x, origin.y + this.altitude * STOREY * w, w);
    this.syncStoreys(origin, w);
    placeSprite(this.room, level === 'garage' ? 'room_garage' : FLOOR_ROOMS[floor % FLOOR_ROOMS.length], origin.x, origin.y, w);

    this.marks.clear();
    this.outline.clear();
    for (const pos of floorCells(state.office, floor)) {
      const hovered = hoveredTile !== null && posEquals(hoveredTile, pos);
      const zone = zoneAt(state, pos);
      const amenity = zone ? undefined : amenityAt(state, pos);
      if (zone) this.drawPoleTile(proj, pos, zone.type);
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
    if (preview.length > 0) this.drawOutline(proj, preview, COLORS.sharedDot, 1, 0.45);
  }

  /** Façades sous la pièce, de la rue à l'étage regardé. */
  private syncStoreys(origin: Pt, w: number): void {
    const count = Math.ceil(this.altitude);
    for (let i = this.storeys.length; i < count; i++) {
      const img = addSprite(this.scene, this.layer, i === 0 ? 'storey_ground' : 'storey');
      this.storeys.push(img.setDepth(DEPTH.storey(i)).setTint(OUTSIDE_TINT));
    }
    this.storeys.forEach((img, i) => {
      img.setVisible(i < count);
      placeSprite(img, i === 0 ? 'storey_ground' : 'storey', origin.x, origin.y + (this.altitude - 1 - i) * STOREY * w, w);
    });
  }

  /** La case d'un pôle, à sa couleur : deux bureaux du même pôle côte à côte forment un seul espace. */
  private drawPoleTile(proj: Projection, pos: TilePos, type: ZoneType): void {
    this.marks.fillStyle(ZONE_DOT[type], POLE_TILE_ALPHA);
    this.marks.fillPoints(proj.tilePolygon(pos), true);
  }

  /** Place libre : toute la case, bord à bord avec ses voisines ; au survol, dalle claire et « + ». */
  private drawFreeTile(proj: Projection, pos: TilePos, hovered: boolean): void {
    const g = this.marks;
    const poly = proj.tilePolygon(pos);
    g.fillStyle(COLORS.floorMark, hovered ? 0.3 : 0.07);
    g.fillPoints(poly, true);
    g.lineStyle(Math.max(1.5, proj.tileWidth * 0.009), COLORS.floorMark, hovered ? 1 : 0.5);
    g.strokePoints(poly, true, true);
    if (hovered) {
      const c = proj.tileToScreen(pos);
      const mid = poly.map((p, i) => lerp(p, poly[(i + 1) % 4], 0.5));
      g.lineBetween(...this.segment(c, mid[0], mid[2]));
      g.lineBetween(...this.segment(c, mid[1], mid[3]));
    }
  }

  private segment(c: Pt, a: Pt, b: Pt): [number, number, number, number] {
    const p = lerp(c, a, 0.16);
    const q = lerp(c, b, 0.16);
    return [p.x, p.y, q.x, q.y];
  }

  /** Contour d'un rectangle de cases, rempli si `fill` > 0. */
  private drawOutline(proj: Projection, cells: TilePos[], color: number, alpha: number, fill = 0): void {
    const r = 0.5;
    const rows = cells.map((c) => c.row);
    const cols = cells.map((c) => c.col);
    const [top, bottom] = [Math.min(...rows) - r, Math.max(...rows) + r];
    const [left, right] = [Math.min(...cols) - r, Math.max(...cols) + r];
    const corners = [
      { row: top, col: left },
      { row: top, col: right },
      { row: bottom, col: right },
      { row: bottom, col: left },
    ].map((p) => proj.tileToScreen(p));
    if (fill > 0) this.outline.fillStyle(color, fill).fillPoints(corners, true);
    this.outline.lineStyle(Math.max(2 * DPR, proj.tileWidth * 0.018), color, alpha);
    this.outline.strokePoints(corners, true, true);
  }
}
