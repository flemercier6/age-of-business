import Phaser from 'phaser';
import type { Employee } from '../core/employee';
import type { GameState } from '../core/gamestate';
import { BALANCE } from '../config/balance';
import { expectedStaySec, moodLevel, moodOf, poachTargets, unassignedEmployees } from '../core/selectors';
import { drawSmiley } from '../ui/smiley';
import { posEquals, type GridPos, type Rotation, type ZoneType } from '../core/types';
import { formatStay } from '../ui/format';
import { Pill, pillFontSize } from './Pill';
import type { Projection } from './projection/Projection';
import { SEATS } from './spriteManifest';
import { addSprite, benchKey, characterKey, ease, placeSprite } from './sprites';
import {
  CANVAS,
  COLORS,
  DEPTH,
  DPR,
  HUD_BOT_H,
  LABEL_FONT,
  LAYOUT,
  LEAVE_MS,
  PLAYER_W,
  PROFILE_LABEL,
  ROTATE_HOP,
  ZONE_DOT,
  ZONE_LABEL,
} from './theme';

export type BenchHit = { kind: 'employee'; id: number } | { kind: 'bench' } | null;

interface Seated {
  img: Phaser.GameObjects.Image;
  pill: Pill;
  zoneId: number;
  rotation: Rotation;
  /** 1 = vient d'arriver (au-dessus du siège), 0 = assis. */
  arriving: number;
}

/** Sous cette largeur à l'écran (itemWidth × zoom), les étiquettes se gêneraient : on ne
 *  garde que celles du personnage survolé ou sélectionné. */
const MIN_TILE_FOR_LABELS = 118 * DPR;

/**
 * Dessine les employés :
 * - assignés     : assis à leur bureau, dans l'espace monde ;
 * - non assignés : debout sur le « banc », fixe en bas du plateau joueur.
 */
export class EmployeeRenderer {
  private seated = new Map<number, Seated>();
  private benched = new Map<number, Phaser.GameObjects.Image>();
  private benchG: Phaser.GameObjects.Graphics | null = null;
  private benchLabel: Phaser.GameObjects.Text | null = null;
  private benchSlots: { id: number; x: number; y: number; w: number; h: number }[] = [];
  private benchRect: Phaser.Geom.Rectangle | null = null;
  private clockMs = 0;

  /** @param benchLayer calque fixe à l'écran ; null = pas de banc (plateau du concurrent). */
  constructor(
    private scene: Phaser.Scene,
    private layer: Phaser.GameObjects.Layer,
    private benchLayer: Phaser.GameObjects.Layer | null,
  ) {
    if (!benchLayer) return;
    this.benchG = scene.add.graphics().setDepth(0);
    this.benchLabel = scene.add
      .text(0, 0, '', { fontFamily: LABEL_FONT, fontSize: `${10 * DPR}px`, color: COLORS.benchLabel })
      .setOrigin(0.5, 0.5)
      .setDepth(1);
    benchLayer.add([this.benchG, this.benchLabel]);
  }

  sync(
    state: GameState,
    floor: number,
    proj: Projection,
    zoom: number,
    hoveredTile: GridPos | null,
    selectedId: number | null,
    deltaMs: number,
  ): void {
    if (!state.paused && !state.gameOver) this.clockMs += deltaMs;
    this.syncSeated(state, floor, proj, zoom, hoveredTile, selectedId, deltaMs);
    this.syncBench(state, selectedId);
  }

  private syncSeated(
    state: GameState,
    floor: number,
    proj: Projection,
    zoom: number,
    hoveredTile: GridPos | null,
    selectedId: number | null,
    deltaMs: number,
  ): void {
    const byId = new Map(state.employees.map((e) => [e.id, e]));
    const w = proj.itemWidth;
    const allLabels = w * zoom >= MIN_TILE_FOR_LABELS;
    const seen = new Set<number>();
    const courted = new Set(state.threat?.type === 'poach' ? poachTargets(state, BALANCE).map((e) => e.id) : []);

    for (const zone of state.zones) {
      if (zone.pos.floor !== floor) continue;
      const emp = zone.assignedEmployeeId === null ? undefined : byId.get(zone.assignedEmployeeId);
      if (!emp) continue;
      seen.add(emp.id);

      let v = this.seated.get(emp.id);
      if (!v) {
        v = {
          img: addSprite(this.scene, this.layer, characterKey(emp.profile, zone.type, zone.rotation)),
          pill: new Pill(this.scene, this.layer),
          zoneId: zone.id,
          rotation: zone.rotation,
          arriving: 1,
        };
        this.seated.set(emp.id, v);
      } else if (v.zoneId !== zone.id) {
        v.zoneId = zone.id;
        v.rotation = zone.rotation;
        v.arriving = 1;
      } else if (v.rotation !== zone.rotation) {
        v.rotation = zone.rotation;
        v.arriving = ROTATE_HOP;
      }
      v.arriving = ease(v.arriving, 0, deltaMs, 90);

      const d = zone.pos.row + zone.pos.col;
      const c = proj.tileToScreen(zone.pos);
      const seat = SEATS[zone.rotation];
      const x = c.x + seat.dx * w;
      const y = c.y + seat.dy * w - v.arriving * w * 0.22;
      placeSprite(v.img, characterKey(emp.profile, zone.type, zone.rotation), x, y, w);
      // Respiration légère, décalée d'un employé à l'autre.
      v.img.scaleY *= 1 + 0.016 * Math.sin(this.clockMs / 330 + emp.id * 1.7);
      v.img.setAlpha(1 - v.arriving).setDepth(DEPTH.station(d, 'character', zone.rotation));

      const selected = emp.id === selectedId;
      const hovered = hoveredTile !== null && posEquals(hoveredTile, zone.pos);
      const mood = emp.isCofounder ? null : moodLevel(moodOf(emp, state, BALANCE));
      const approached = courted.has(emp.id);
      const named = allLabels || selected || hovered || approached;
      // Cases trop petites pour les noms : le joueur garde au moins les smileys.
      v.pill.setVisible(named || (mood !== null && this.benchLayer !== null));
      const depth = DEPTH.pill(d) + (selected || hovered || approached ? 100 : 0);
      const name = PROFILE_LABEL[emp.profile] + (approached ? ' · approché !' : '') + (hovered ? this.hoverDetails(emp, zone.type) : '');
      const label = named ? name : '';
      const size = pillFontSize(w, zoom);
      // Un employé furieux s'agite : il peut partir d'une seconde à l'autre.
      const shake = mood === 1 && !state.paused ? (Math.sin(this.clockMs / 55) * size * 0.1) / zoom : 0;
      v.pill.sync(label, x + shake, y - w * 0.245, size, zoom, ZONE_DOT[zone.type], mood, selected || approached, depth);
    }

    for (const [id, v] of this.seated) {
      if (seen.has(id)) continue;
      v.pill.destroy();
      if (byId.has(id)) v.img.destroy();
      else this.fadeAway(v.img, w); // a quitté l'entreprise
      this.seated.delete(id);
    }
  }

  /** Au survol, l'étiquette précise le département et la durée de présence probable. */
  private hoverDetails(emp: Employee, zoneType: ZoneType): string {
    const stay = expectedStaySec(emp.profile, emp.happiness, BALANCE);
    return ` · ${ZONE_LABEL[zoneType]}` + (stay === Infinity ? '' : ` · reste ~${formatStay(stay)}`);
  }

  /** Départ : la figurine s'envole en s'effaçant. */
  private fadeAway(img: Phaser.GameObjects.Image, itemWidth: number): void {
    this.scene.tweens.add({
      targets: img,
      y: img.y - itemWidth * 0.3,
      alpha: 0,
      duration: LEAVE_MS,
      ease: 'Quad.easeIn',
      onComplete: () => img.destroy(),
    });
  }

  /**
   * Case du personnage touché par un point MONDE, ou null. Une tête dépasse sur
   * la case située derrière : sans ce test, cliquer dessus viserait la mauvaise.
   */
  characterHitTest(state: GameState, floor: number, proj: Projection, x: number, y: number): GridPos | null {
    const w = proj.itemWidth;
    let best: GridPos | null = null;
    for (const { pos, assignedEmployeeId, rotation } of state.zones) {
      if (assignedEmployeeId === null || pos.floor !== floor) continue;
      const c = proj.tileToScreen(pos);
      const seat = SEATS[rotation];
      const dx = (x - (c.x + seat.dx * w)) / (w * 0.065);
      const dy = (y - (c.y + seat.dy * w - w * 0.105)) / (w * 0.1);
      if (dx * dx + dy * dy > 1) continue;
      if (!best || pos.row + pos.col > best.row + best.col) best = pos;
    }
    return best;
  }

  private syncBench(state: GameState, selectedId: number | null): void {
    const g = this.benchG;
    const label = this.benchLabel;
    if (!g || !label || !this.benchLayer) return;
    g.clear();
    this.benchSlots = [];
    this.benchRect = null;

    const free = unassignedEmployees(state);
    // Un employé en poste est sélectionné : le banc sert de cible pour le libérer.
    const canRelease = selectedId !== null && !free.some((e) => e.id === selectedId);
    const visible = free.length > 0 || canRelease;
    label.setVisible(visible);
    if (visible) this.drawBench(state, g, label, free, selectedId, canRelease);

    const freeIds = new Set(free.map((e) => e.id));
    for (const [id, img] of this.benched) {
      if (freeIds.has(id)) continue;
      img.destroy();
      this.benched.delete(id);
    }
  }

  private drawBench(
    state: GameState,
    g: Phaser.GameObjects.Graphics,
    label: Phaser.GameObjects.Text,
    free: Employee[],
    selectedId: number | null,
    canRelease: boolean,
  ): void {
    const boardW = PLAYER_W;
    const slot = Math.min(LAYOUT.benchSlot, (boardW - LAYOUT.margin * 4) / Math.max(1, free.length));
    const h = LAYOUT.benchHeight - 8 * DPR;
    const labelH = 16 * DPR;
    label.setText(canRelease ? 'Cliquer ici pour libérer' : 'À placer');
    const w = Math.max(free.length * slot, label.width) + 20 * DPR;
    const x0 = boardW / 2 - w / 2;
    const y0 = CANVAS.height - HUD_BOT_H - LAYOUT.benchHeight;
    this.benchRect = new Phaser.Geom.Rectangle(x0, y0, w, h);

    g.fillStyle(COLORS.bench, 0.88);
    g.fillRoundedRect(x0, y0, w, h, 12 * DPR);
    g.lineStyle(DPR, canRelease ? COLORS.selection : COLORS.floorMark, canRelease ? 0.9 : 0.16);
    g.strokeRoundedRect(x0, y0, w, h, 12 * DPR);
    label.setPosition(boardW / 2, y0 + h - labelH / 2 - 1 * DPR);

    const areaH = h - labelH;
    let x = boardW / 2 - ((free.length - 1) * slot) / 2;
    for (const emp of free) {
      const slotX = x - slot / 2;
      if (emp.id === selectedId) {
        g.fillStyle(COLORS.selection, 0.28);
        g.fillRoundedRect(slotX + 2 * DPR, y0 + 4 * DPR, slot - 4 * DPR, areaH - 4 * DPR, 9 * DPR);
        g.lineStyle(2 * DPR, COLORS.selection, 1);
        g.strokeRoundedRect(slotX + 2 * DPR, y0 + 4 * DPR, slot - 4 * DPR, areaH - 4 * DPR, 9 * DPR);
      }
      let img = this.benched.get(emp.id);
      if (!img) {
        img = addSprite(this.scene, this.benchLayer!, benchKey(emp.profile)).setDepth(2);
        this.benched.set(emp.id, img);
      }
      // Une figurine occupe environ 0,26 × 0,17 largeur de case.
      placeSprite(img, benchKey(emp.profile), x, y0 + areaH - 5 * DPR, Math.min(areaH / 0.26, slot / 0.17));
      if (!emp.isCofounder) {
        const faceR = Math.min(slot, areaH) * 0.13;
        drawSmiley(g, slotX + slot - faceR * 1.7, y0 + faceR * 1.9, faceR, moodLevel(moodOf(emp, state, BALANCE)));
      }
      this.benchSlots.push({ id: emp.id, x: slotX, y: y0, w: slot, h });
      x += slot;
    }
  }

  /** Teste si un point ÉCRAN touche un employé du banc, ou le banc lui-même. */
  benchHitTest(x: number, y: number): BenchHit {
    if (!this.benchRect?.contains(x, y)) return null;
    for (const s of this.benchSlots) {
      if (x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h) return { kind: 'employee', id: s.id };
    }
    return { kind: 'bench' };
  }
}
