import Phaser from 'phaser';
import { COLORS, DPR, LABEL_FONT } from './theme';

/** Taille de police (à l'écran) d'une étiquette, selon la largeur de case affichée. */
export const pillFontSize = (tileWidth: number, zoom: number): number =>
  Phaser.Math.Clamp(tileWidth * zoom * 0.07, 9 * DPR, 13 * DPR);

/** Étiquette blanche arrondie avec pastille de couleur, posée au-dessus d'un poste. */
export class Pill {
  private g: Phaser.GameObjects.Graphics;
  private text: Phaser.GameObjects.Text;
  private drawnKey = '';

  constructor(scene: Phaser.Scene, layer: Phaser.GameObjects.Layer) {
    this.g = scene.add.graphics();
    this.text = scene.add
      .text(0, 0, '', { fontFamily: LABEL_FONT, fontStyle: '600', color: COLORS.pillText })
      .setOrigin(0, 0.5);
    layer.add([this.g, this.text]);
  }

  /**
   * (x, y) = pointe de l'étiquette, juste au-dessus de la tête. `fontSize` est
   * une taille à l'ÉCRAN : le zoom est compensé, l'étiquette reste donc nette
   * et discrète quand on s'approche.
   */
  sync(
    label: string,
    x: number,
    y: number,
    fontSize: number,
    zoom: number,
    dot: number,
    selected: boolean,
    depth: number,
  ): void {
    const size = Math.round(fontSize);
    const key = `${label}|${size}|${dot}|${selected}`;
    const h = size * 1.75;
    const dotR = size * 0.26;
    const tip = size * 0.32;
    if (key !== this.drawnKey) {
      this.drawnKey = key;
      this.text.setText(label).setFontSize(size).setColor(selected ? COLORS.pillTextSelected : COLORS.pillText);
      const w = this.text.width + size * 2.05;
      const g = this.g;
      g.clear();
      g.fillStyle(0x000000, 0.18);
      g.fillRoundedRect(-w / 2, -h - tip + size * 0.14, w, h, h / 2);
      g.fillStyle(selected ? COLORS.selection : COLORS.pill, 1);
      g.fillRoundedRect(-w / 2, -h - tip, w, h, h / 2);
      g.fillTriangle(-tip, -tip - 1, tip, -tip - 1, 0, 0);
      g.fillStyle(selected ? COLORS.pill : dot, 1);
      g.fillCircle(-w / 2 + size * 0.85, -h / 2 - tip, dotR);
    }
    const w = this.text.width + size * 2.05;
    const k = 1 / zoom;
    this.g.setPosition(x, y).setScale(k).setDepth(depth);
    this.text
      .setPosition(x + (size * 1.35 - w / 2) * k, y - (h / 2 + tip) * k)
      .setScale(k)
      .setDepth(depth + 1);
  }

  setVisible(visible: boolean): void {
    this.g.setVisible(visible);
    this.text.setVisible(visible);
  }

  destroy(): void {
    this.g.destroy();
    this.text.destroy();
  }
}
