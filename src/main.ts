import Phaser from 'phaser';
import { GameScene } from './GameScene';
import { renderMenu } from './ui';
import { audio } from './audio';
import { recordRun, type Profile } from './profiles';

const menu = document.getElementById('menu')!;
const root = document.getElementById('menuRoot')!;
let game: Phaser.Game | null = null;

function showMenu() {
  audio.setMusic(false);
  if (game) game.scene.stop('Game');
  menu.classList.remove('hidden');
  renderMenu(root, play);
}

function play(profile: Profile) {
  audio.unlock();
  menu.classList.add('hidden');
  if (!game) {
    game = new Phaser.Game({
      type: Phaser.AUTO,
      parent: 'game',
      width: 960,
      height: 540,
      backgroundColor: '#1b1f27',
      pixelArt: true,
      scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
      scene: [],
    });
    game.events.on('ss-run-ended', (s: { profileId: string; seconds: number; pesos: number }) => recordRun(s.profileId, s.seconds, s.pesos));
    game.events.on('ss-again', () => { game!.scene.start('Game', { profile: lastProfile }); });
    game.events.on('ss-menu', () => showMenu());
    game.scene.add('Game', GameScene, true, { profile });
  } else {
    game.scene.start('Game', { profile });
  }
  lastProfile = profile;
}
let lastProfile: Profile;

showMenu();
