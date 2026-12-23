import { setTouchControls, touchControls } from '../services/TouchControls.ts';

export function mobileSettings(): HTMLElement {
  const panel = document.createElement('fieldset');
  panel.className = 'touch-preferences';
  panel.innerHTML = `<legend>Mobile controls</legend>
    <label>Move with
      <select aria-label="Movement joystick side">
        <option value="left">Left joystick</option>
        <option value="right">Right joystick</option>
      </select>
    </label>
    <p></p>`;
  const side = panel.querySelector('select')!;
  side.value = touchControls.side;
  const hint = panel.querySelector('p')!;
  const explain = () => {
    hint.textContent = 'Swipe on the ' + (side.value === 'left' ? 'right' : 'left') + ' to look around in first person.';
  };
  explain();
  side.onchange = () => {
    setTouchControls({ side: side.value === 'left' ? 'left' : 'right' });
    explain();
  };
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
