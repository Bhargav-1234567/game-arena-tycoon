import { SoundManager } from './services/SoundManager.ts';
import { SHOW_PROGRESS_BARS } from './data/Presentation.ts';
import './styles/progress-visibility.css';
import './styles/common.css';
import './styles/gamelab.css';
import './styles/puzzle.css';
import './styles/district.css';
import './styles/common-arcade.css';
import './styles/sidebar.css';
import './styles/management.css';
import './styles/gamelab-launcher.css';
import './styles/management-overrides.css';
import './styles/arcade-store.css';
import './styles/upgrade-icons.css';
import './styles/UpgradModels.css';
import './styles/DialogCloseButton.css';
import './styles/GameLabWorkspace.css';
import './styles/GameLabLandscape.css';
import './styles/CityRushScreen.css';
import './styles/GameChoice.css';
import './styles/GamePrompt.css';
import { installGameChoices } from './ui/GameChoice.ts';
import { installGameIcons } from './ui/GameIcons.ts';
import { StartupUI } from './ui/StartupUI.ts';
import { internet } from './services/InternetConnection.ts';
import { installConnectionScreen } from './ui/ConnectionScreen.ts';
import { Capacitor } from '@capacitor/core';

installGameChoices();

document.documentElement.classList.toggle('hide-progress-bars', !SHOW_PROGRESS_BARS);

window.addEventListener('DOMContentLoaded', async () => {
  installConnectionScreen();
  await internet.wait();
  if (import.meta.env.PROD && !Capacitor.isNativePlatform() && 'serviceWorker' in navigator) {
    void navigator.serviceWorker.register('/connection-worker.js').catch(() => {
      console.warn('The offline startup screen could not be registered.');
    });
  }
  SoundManager.getInstance().attach();
  new StartupUI(async (progress, destination) => {
    progress('Loading game engine');
    const { Game } = await import('./game/Game.ts');
    await internet.wait();
    const canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
    const uiContainer = document.getElementById('ui-layer') as HTMLElement;
    if (!canvas || !uiContainer) throw new Error('Game containers are missing.');
    installGameIcons(uiContainer);
    const game = new Game(canvas, uiContainer);
    await game.start(progress);
    if (destination !== 'lounge') requestAnimationFrame(() => {
      if (destination === 'manage') game.statsModal.open();
      else game.workshopUI.open(destination);
    });
  });
});
