import type Phaser from 'phaser';

/** Les 5 niveaux de bonheur, du plus bas au plus haut. */
const FACES = [
  { label: 'Furieux', color: 0xe5484d, mouth: -1 },
  { label: 'Mécontent', color: 0xf0883e, mouth: -0.55 },
  { label: 'Neutre', color: 0xf2c230, mouth: 0 },
  { label: 'Content', color: 0xa3cf4b, mouth: 0.55 },
  { label: 'Ravi', color: 0x43b86c, mouth: 1 },
] as const;

const INK = 0x2b2523;

/** Géométrie commune au canvas et au HTML, pour un visage de rayon 1. */
const EYE = { x: 0.34, y: -0.2, r: 0.13 };
const MOUTH = { halfWidth: 0.46, y: 0.32, bend: 0.3, stroke: 0.15 };

/** Points de la bouche : une parabole, vers le bas (sourire) ou vers le haut. */
function mouthPoints(curve: number): { x: number; y: number }[] {
  return Array.from({ length: 9 }, (_, i) => {
    const t = i / 4 - 1;
    return { x: t * MOUTH.halfWidth, y: MOUTH.y + curve * MOUTH.bend * (0.5 - t * t) };
  });
}

/** Dessine un smiley sur le plateau. `level` va de 1 à 5. */
export function drawSmiley(g: Phaser.GameObjects.Graphics, x: number, y: number, r: number, level: number): void {
  const face = FACES[level - 1];
  g.fillStyle(face.color, 1).fillCircle(x, y, r);
  g.fillStyle(INK, 1);
  for (const side of [-1, 1]) g.fillCircle(x + side * EYE.x * r, y + EYE.y * r, EYE.r * r);
  g.lineStyle(MOUTH.stroke * r, INK, 1);
  g.strokePoints(mouthPoints(face.mouth).map((p) => ({ x: x + p.x * r, y: y + p.y * r })) as Phaser.Math.Vector2[]);
}

/** Le même smiley en HTML, à la hauteur du texte. */
export function smileyHtml(level: number): string {
  const face = FACES[level - 1];
  const eyes = [-1, 1].map((side) => `<circle cx="${side * EYE.x}" cy="${EYE.y}" r="${EYE.r}"/>`).join('');
  const mouth = mouthPoints(face.mouth).map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');
  return `<svg class="smiley" viewBox="-1 -1 2 2" role="img" aria-label="${face.label}">
    <circle r="1" fill="${hex(face.color)}"/><g fill="${hex(INK)}">${eyes}</g>
    <polyline points="${mouth}" fill="none" stroke="${hex(INK)}" stroke-width="${MOUTH.stroke}" stroke-linecap="round"/></svg>`;
}

const hex = (color: number): string => `#${color.toString(16).padStart(6, '0')}`;
