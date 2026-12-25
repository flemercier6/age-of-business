import type Phaser from 'phaser';
import type { EmployeeProfile, Rotation, ZoneType } from '../core/types';
import { STEPS } from './spriteManifest';
import { addSprite, armKey, characterKey, faceKey, placeSprite, spinKey } from './sprites';
import { DEPTH } from './theme';

type Img = Phaser.GameObjects.Image;

/** Façon de travailler de chaque métier : balancement du corps, et bavardage. */
const STYLE: Record<ZoneType, { sway: number; swayMs: number; nod: number; nodMs: number; talk: number }> = {
  // Il hoche la tête au rythme de son casque, sans un mot.
  engineering: { sway: 0.03, swayMs: 560, nod: 0.024, nodMs: 95, talk: 0 },
  marketing: { sway: 0.06, swayMs: 330, nod: 0.028, nodMs: 165, talk: 0.7 },
  sales: { sway: 0.05, swayMs: 430, nod: 0.024, nodMs: 140, talk: 0.75 },
  hr: { sway: 0.035, swayMs: 640, nod: 0.02, nodMs: 210, talk: 0.35 },
  // Il suit sa pièce des yeux, en marmonnant ses comptes.
  finance: { sway: 0.03, swayMs: 700, nod: 0.022, nodMs: 180, talk: 0.25 },
};

/** Durées des yeux fermés et d'un demi-tour d'hélice, en ms. */
const BLINK_MS = 130;
const SPIN_MS = 260;

const wave = (t: number, period: number, phase = 0): number => Math.sin(t / period + phase);
const step = (level: number, steps: number): number => Math.round(Math.min(1, Math.max(0, level)) * (steps - 1));

/** Frappe au clavier : les deux mains alternent, avec un rythme un peu irrégulier. */
const typing = (t: number, hand: 0 | 1): number => Math.max(0, wave(t + 90 * wave(t, 610), 52, hand * Math.PI));

/** Geste ample de la main droite : lent, jamais deux fois tout à fait pareil. */
const gesture = (t: number, period: number): number => 0.5 + 0.5 * wave(t, period, 0.9 * wave(t, period * 2.7));

/** Pièce lancée en l'air puis rattrapée, avec un temps d'arrêt dans la main. */
const toss = (t: number): number => {
  const flight = Math.min(1, (t % 1150) / 780);
  return 4 * flight * (1 - flight);
};

/** Hauteur de la main droite, de 0 à 1. */
const RIGHT_HAND: Record<ZoneType, (t: number) => number> = {
  engineering: (t) => typing(t, 1),
  sales: (t) => gesture(t, 230),
  marketing: (t) => gesture(t, 300),
  hr: (t) => gesture(t, 520),
  finance: toss,
};

/**
 * Un employé assis à son poste, animé en continu : il tape au clavier, se balance, cligne des
 * yeux, parle, et fait le geste de son métier. Tout découle de l'horloge `t` : elle s'arrête
 * avec la partie, et les employés s'arrêtent avec elle.
 */
export class Worker {
  private readonly body: Img;
  private readonly face: Img;
  private readonly arms: readonly [Img, Img];
  private readonly spin: Img;
  /** Décalage propre à chacun, pour que personne ne bouge en même temps que son voisin. */
  private readonly offsetMs: number;

  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer, id: number) {
    this.body = addSprite(scene, layer, 'char_manager_sales_0');
    this.face = addSprite(scene, layer, 'face_manager_sales_0');
    this.arms = [addSprite(scene, layer, 'arm_l_sales_0'), addSprite(scene, layer, 'arm_r_sales_0')];
    this.spin = addSprite(scene, layer, 'spin_0');
    this.offsetMs = (id * 1637) % 9973;
  }

  /** @param d row + col de la case ; `w` = unité de taille du mobilier. */
  sync(
    profile: EmployeeProfile | 'cofounder',
    job: ZoneType,
    rotation: Rotation,
    d: number,
    x: number,
    y: number,
    w: number,
    alpha: number,
    clockMs: number,
  ): void {
    const t = clockMs + this.offsetMs;
    const { sway, swayMs, nod, nodMs, talk } = STYLE[job];

    // Corps, visage et hélice ne font qu'un : même place, même inclinaison.
    const angle = sway * wave(t, swayMs, 0.7 * wave(t, swayMs * 3.1));
    const stretch = 1 + nod * wave(t, nodMs);
    const attach = (img: Img): void => {
      img.setRotation(angle).setAlpha(alpha);
      img.scaleY *= stretch;
      img.scaleX /= stretch;
    };
    placeSprite(this.body, characterKey(profile, job, rotation), x, y, w);
    attach(this.body);
    this.body.setDepth(DEPTH.station(d, 'character', rotation));

    const expression = this.expression(t, talk);
    const seen = expression !== null && (rotation === 0 || rotation === 1); // de dos, pas de visage
    this.face.setVisible(seen);
    if (seen) {
      placeSprite(this.face, faceKey(profile, job, rotation), x, y, w, expression);
      attach(this.face);
      this.face.setDepth(DEPTH.station(d, 'overlay', rotation));
    }

    this.spin.setVisible(profile === 'stagiaire');
    if (profile === 'stagiaire') {
      placeSprite(this.spin, spinKey(rotation), x, y, w, Math.floor((t / SPIN_MS) * STEPS.spin) % STEPS.spin);
      attach(this.spin);
      this.spin.setDepth(DEPTH.station(d, 'overlay', rotation));
    }

    const lifts = [typing(t, 0), RIGHT_HAND[job](t)];
    this.arms.forEach((img, i) => {
      placeSprite(img, armKey(i === 0 ? 'l' : 'r', job, rotation), x, y, w, step(lifts[i], STEPS.arm));
      img.setAlpha(alpha).setDepth(DEPTH.station(d, 'arms', rotation));
    });
  }

  /** Étape du visage : 0 = yeux fermés, 1 = bouche ouverte, null = au repos. */
  private expression(t: number, talk: number): number | null {
    if (t % (2300 + (this.offsetMs % 1900)) < BLINK_MS) return 0;
    const speaking = 0.5 + 0.5 * wave(t, 1300, wave(t, 2900)) < talk;
    return speaking && wave(t, 62, 1.4 * wave(t, 210)) > 0.1 ? 1 : null;
  }

  parts(): Img[] {
    return [this.body, this.face, ...this.arms, this.spin];
  }

  destroy(): void {
    for (const img of this.parts()) img.destroy();
  }
}
