import { setTouchControls, touchControls } from '../services/TouchControls.ts';

export function mobileSettings(sideControl: 'select' | 'segmented' = 'select'): HTMLElement {
  const panel = document.createElement('fieldset');
  panel.className = 'touch-preferences';
  panel.innerHTML = `<legend>Mobile controls</legend>${sideControl === 'segmented' ? `
    <div class="touch-side-control">
      <span id="management-joystick-label">Move with</span>
      <div class="touch-side-choices" role="group" aria-labelledby="management-joystick-label">
        <button type="button" data-touch-side="left" aria-pressed="false">Left Joystick</button>
        <button type="button" data-touch-side="right" aria-pressed="false">Right Joystick</button>
      </div>
    </div>` : `<label>Move with
      <select aria-label="Movement joystick side">
        <option value="left">Left joystick</option>
        <option value="right">Right joystick</option>
      </select>
    </label>`}
    <p></p>`;
  const side = panel.querySelector('select');
  if (side) side.value = touchControls.side;
  const choices = panel.querySelectorAll<HTMLButtonElement>('[data-touch-side]');
  const hint = panel.querySelector('p')!;
  const explain = () => {
    hint.textContent = 'Swipe on the ' + (touchControls.side === 'left' ? 'right' : 'left') + ' to look around in first person.';
    choices.forEach(button => {
      button.setAttribute('aria-pressed', String(button.dataset.touchSide === touchControls.side));
    });
  };
  explain();
  if (side) side.onchange = () => {
    setTouchControls({ side: side.value === 'left' ? 'left' : 'right' });
    explain();
  };
  choices.forEach(button => {
    button.onclick = () => {
      setTouchControls({ side: button.dataset.touchSide === 'left' ? 'left' : 'right' });
      explain();
    };
  });
  for (const [key, title] of [['movement', 'Joystick sensitivity'], ['look', 'Look sensitivity']] as const) {
    const label = document.createElement('label');
    const slider = document.createElement('input');
    const value = document.createElement('output');
    label.className = 'touch-slider';
    slider.type = 'range';
    slider.min = '50';
    slider.max = '200';
    slider.step = '5';
    slider.value = String(touchControls[key]);
    slider.setAttribute('aria-label', title);
    const display = () => {
      value.value = slider.value + '%';
      slider.setAttribute('aria-valuetext', value.value);
    };
    display();
    slider.oninput = () => {
      setTouchControls({ [key]: slider.valueAsNumber });
      display();
    };
    label.append(title, value, slider);
    panel.append(label);
  }
  return panel;
}
