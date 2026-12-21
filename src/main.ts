import { SoundManager } from './services/SoundManager.ts';
import './styles/common.css';
import './styles/gamelab.css';
import './styles/puzzle.css';
import './styles/district.css';
import './styles/common-arcade.css';
import './styles/sidebar.css';
import './styles/management.css';
import './styles/gamelab-launcher.css';
import './styles/management-overrides.css';
import { installGameIcons } from './ui/GameIcons.ts';
import { StartupUI } from './ui/StartupUI.ts';

window.addEventListener('DOMContentLoaded', () => {
  SoundManager.getInstance().attach();
  new StartupUI(async progress => {
    progress('Loading game engine');
    const { Game } = await import('./game/Game.ts');
    const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    const uiContainer = document.getElementById('ui-layer') as HTMLElement;
    if (!canvas || !uiContainer) throw new Error('Game containers are missing.');
    installGameIcons(uiContainer);
    const game = new Game(canvas, uiContainer);
    await game.start(progress);
  });
});
