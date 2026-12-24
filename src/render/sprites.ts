import Phaser from 'phaser';
import type { EmployeeProfile, Rotation, ZoneType } from '../core/types';
import { SPRITES, type SpriteKey } from './spriteManifest';

/** Charge tous les sprites pré-rendus (public/assets, générés par tools/art). */
export function preloadSprites(scene: Phaser.Scene): void {
  for (const key of Object.keys(SPRITES)) scene.load.image(key, `assets/${key}.webp`);
}

export function addSprite(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer, key: SpriteKey): Phaser.GameObjects.Image {
  const img = scene.add.image(0, 0, key);
  layer.add(img);
  return img;
}

/** Pose un sprite pour que son point d'ancrage au sol tombe sur (x, y). `unit` : `itemWidth` pour
 *  le mobilier et les employés, `tileWidth` pour les locaux. */
export function placeSprite(
  img: Phaser.GameObjects.Image,
  key: SpriteKey,
  x: number,
  y: number,
  unit: number,
): void {
  const m = SPRITES[key];
  if (img.texture.key !== key) img.setTexture(key);
  img.setOrigin(m.ax, m.ay).setPosition(x, y).setDisplaySize(m.size * unit, m.size * unit);
}

type Profile = EmployeeProfile | 'cofounder';

/**
 * Figurine d'un employé en poste : le métier donne sa couleur et sa tenue, le
 * profil l'objet posé au bout de la goutte. Réaffecté, il change de tenue.
 */
export function characterKey(profile: Profile, job: ZoneType, rotation: Rotation): SpriteKey {
  return `char_${profile}_${job}_${rotation}`;
}

/** Figurine d'un employé sans poste (sur le banc) : pas encore de métier. */
export function benchKey(profile: Profile): SpriteKey {
  return `char_${profile}_neutral_0`;
}

/** Rapproche `value` de `target` de façon fluide, quel que soit le framerate. */
export function ease(value: number, target: number, deltaMs: number, tauMs = 120): number {
  const next = target + (value - target) * Math.exp(-deltaMs / tauMs);
  return Math.abs(next - target) < 0.002 ? target : next;
}
