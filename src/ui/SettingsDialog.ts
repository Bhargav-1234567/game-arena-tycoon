import { SoundManager } from '../services/SoundManager.ts';
import { SaveManager } from '../services/SaveManager.ts';
import { mobileSettings } from './MobileSettings.ts';
import { playerDialog } from './PlayerDialog.ts';
import { gamePrompt } from './GamePrompt.ts';
import './SettingsDialog.css';
import { accountControls } from './AccountControls.ts';

const key = 'gzt-tournament-display-v1';
export const tournamentDisplay = { status: true, commentary: true };
try {
  const saved = JSON.parse(localStorage.getItem(key) ?? '{}');
  tournamentDisplay.status = saved.status !== false;
  tournamentDisplay.commentary = saved.commentary !== false;
} catch { /* Preferences are optional on restricted devices. */ }

export function openSettings(save?: () => boolean): void {
  const sound = SoundManager.getInstance();
  const { dialog, body, select, attempt } = playerDialog('Settings', ['Audio', 'Controls', 'Tournament', 'Game']);
  dialog.classList.add('settings-dialog');
  const options = [['status', 'Live match status'], ['commentary', 'Commentary captions']] as const;
  body.innerHTML = `<div><h3>Sound levels</h3>
    <button class="player-primary" data-mute></button></div>
    <div></div>
    <div><h3>Tournament display</h3>${options.map(([id, label]) =>
      '<label>' + label + '<input type="checkbox" data-pref="' + id + '"></label>').join('')}</div>
    <div><h3>Game progress</h3>${save ? '<button data-save>Save progress</button> <button data-reset>Reset lounge</button><p role="status"></p>' :
      '<p>Enter your lounge to save or reset progress.</p>'}
    <p>Icons by Delapouite and Lorc, <a href="https://game-icons.net" target="_blank" rel="noopener noreferrer">game-icons.net</a>,
    licensed under <a href="https://creativecommons.org/licenses/by/3.0/" target="_blank" rel="noopener noreferrer">CC BY 3.0</a>. Colors and backgrounds modified.</p></div>`;
  body.children[1].append(mobileSettings());
  body.children[3].prepend(accountControls(save));
  const mute = body.querySelector<HTMLButtonElement>('[data-mute]')!;
  const refresh = () => { mute.textContent = sound.isMuted ? 'Unmute audio' : 'Mute audio'; };
  refresh();
  mute.onclick = () => { sound.toggleMute(); refresh(); };
  for (const category of ['music', 'effects'] as const) {
    const label = document.createElement('label');
    label.innerHTML = (category === 'music' ? 'Music' : 'Sound effects') + '<input type="range" min="0" max="100"><output></output>';
    const input = label.querySelector('input')!;
    input.value = String(Math.round(sound[`${category}Volume`] * 100));
    const display = () => { label.querySelector('output')!.value = input.value + '%'; };
    input.oninput = () => { sound.setVolume(category, input.valueAsNumber / 100); display(); };
    display();
    mute.before(label);
  }
  for (const [id] of options) {
    const box = body.querySelector<HTMLInputElement>('[data-pref=' + id + ']')!;
    box.checked = tournamentDisplay[id];
    box.onchange = () => {
      tournamentDisplay[id] = box.checked;
      attempt(() => localStorage.setItem(key, JSON.stringify(tournamentDisplay)));
    };
  }
  if (save) {
    body.querySelector<HTMLButtonElement>('[data-save]')!.onclick = () => attempt(() => {
      body.querySelector('[role=status]')!.textContent = save() ? 'Progress saved.' : 'Could not save. Finish placement and retry.';
    });
    body.querySelector<HTMLButtonElement>('[data-reset]')!.onclick = async () => {
      if (!await gamePrompt({
        title: 'Reset lounge?', message: 'This permanently deletes all your lounge progress.',
        action: 'Reset lounge', cancel: 'Cancel', danger: true,
      })) return;
      attempt(() => {
        SaveManager.getInstance().clear();
        window.location.reload();
      });
    };
  }
  select(0);
  dialog.showModal();
}
