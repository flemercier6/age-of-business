import type Phaser from 'phaser';
import { COLORS } from './theme';

/** Barre d'avancement d'un chantier, centrée sur (x, y). `t` va de 0 à 1. */
export function drawProgress(
  g: Phaser.GameObjects.Graphics,
  x: number,
  y: number,
  itemWidth: number,
  t: number,
  color: number,
): void {
  const w = itemWidth * 0.34;
  const h = itemWidth * 0.055;
  const pad = h * 0.28;
  const innerW = w - pad * 2;
  const innerH = h - pad * 2;
  g.fillStyle(COLORS.pill, 0.96);
  g.fillRoundedRect(x - w / 2, y - h / 2, w, h, h / 2);
  g.fillStyle(COLORS.progressTrack, 1);
  g.fillRoundedRect(x - innerW / 2, y - innerH / 2, innerW, innerH, innerH / 2);
  g.fillStyle(color, 1);
  g.fillRoundedRect(x - innerW / 2, y - innerH / 2, Math.max(innerH, innerW * t), innerH, innerH / 2);
}
