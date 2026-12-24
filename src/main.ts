import Phaser from 'phaser';
import './styles.css';
import { GameScene } from './render/GameScene';
import { CANVAS, COLORS, DPR } from './render/theme';

new Phaser.Game({
  type: Phaser.AUTO,
  parent: 'game',
  // Canvas en pixels physiques, ramené à la taille du viewport par CSS.
  scale: { mode: Phaser.Scale.NONE, width: CANVAS.width, height: CANVAS.height, zoom: 1 / DPR },
  backgroundColor: COLORS.background,
  scene: [GameScene],
  // Mipmaps : les sprites sont rendus bien plus grands qu'affichés.
  render: { pixelArt: false, antialias: true, mipmapFilter: 'LINEAR_MIPMAP_LINEAR' },
});
