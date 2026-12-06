export interface PeripheralUpgrade {
  level: number;
  id: string;
  name: string;
  model: string;
  price: number;
  bonus: number;
  description: string;
}

export const keyboardUpgrades: PeripheralUpgrade[] = [
  { level: 1, id: 'kb_lvl1', name: 'Membrane Office Keyboard', model: 'builtin:station-keyboard-1', price: 30, bonus: 5, description: 'Basic USB membrane keyboard.' },
  { level: 2, id: 'kb_lvl2', name: 'RGB Backlit Keyboard', model: 'builtin:station-keyboard-2', price: 80, bonus: 15, description: 'Single-zone LED gaming keyboard.' },
  { level: 3, id: 'kb_lvl3', name: 'Mechanical Blue Switches', model: 'builtin:station-keyboard-3', price: 160, bonus: 30, description: 'Tactile clicky mechanical switches with PBT keycaps.' },
  { level: 4, id: 'kb_lvl4', name: 'Custom Hall-Effect Magnetic', model: 'builtin:station-keyboard-4', price: 320, bonus: 55, description: 'Rapid trigger magnetic switch keyboard for instant actuation.' }
];

export const mouseUpgrades: PeripheralUpgrade[] = [
  { level: 1, id: 'mouse_lvl1', name: 'Optical Office Mouse', model: 'builtin:station-mouse-1', price: 20, bonus: 5, description: 'Standard optical mouse.' },
  { level: 2, id: 'mouse_lvl2', name: 'Gaming Mouse 6400 DPI', model: 'builtin:station-mouse-2', price: 60, bonus: 15, description: 'Ergonomic shape with side thumb buttons.' },
  { level: 3, id: 'mouse_lvl3', name: 'Ultralight Honeycomb 16K', model: 'builtin:station-mouse-3', price: 120, bonus: 30, description: '58g ultralight perforated shell with flawless sensor.' },
  { level: 4, id: 'mouse_lvl4', name: 'Wireless 8000Hz Esports Mouse', model: 'builtin:station-mouse-4', price: 240, bonus: 50, description: 'Hyper-polling wireless esports mouse with optical switches.' }
];

export const speakerUpgrades: PeripheralUpgrade[] = [
  { level: 1, id: 'spk_lvl1', name: 'USB Stereo Speakers', model: 'builtin:station-speaker-1', price: 40, bonus: 5, description: 'Compact stereo desktop speakers.' },
  { level: 2, id: 'spk_lvl2', name: 'RGB Gaming Soundbar', model: 'builtin:station-speaker-2', price: 95, bonus: 15, description: 'Under-monitor soundbar with bass radiator.' },
  { level: 3, id: 'spk_lvl3', name: 'Hi-Fi Studio Monitors', model: 'builtin:station-speaker-3', price: 220, bonus: 35, description: 'Wooden enclosure studio monitors with crystal highs.' },
  { level: 4, id: 'spk_lvl4', name: 'Surround Sound Tower Audio', model: 'builtin:station-speaker-4', price: 500, bonus: 65, description: 'High-power audiophile sound system with subwoofer.' }
];

export const headphoneUpgrades: PeripheralUpgrade[] = [
  { level: 1, id: 'headphones_lvl1', name: 'Wired Stereo Headset', model: 'builtin:station-headphones-1', price: 50, bonus: 0, description: 'Padded headset with a desktop stand.' },
  { level: 2, id: 'headphones_lvl2', name: 'RGB Gaming Headset', model: 'builtin:station-headphones-2', price: 125, bonus: 6, description: 'Closed-back cups with illuminated trim.' },
  { level: 3, id: 'headphones_lvl3', name: 'Studio Tournament Headset', model: 'builtin:station-headphones-3', price: 280, bonus: 14, description: 'Wide headband and a directional boom microphone.' },
  { level: 4, id: 'headphones_lvl4', name: 'Wireless Spatial Headset', model: 'builtin:station-headphones-4', price: 520, bonus: 24, description: 'Wireless headset with spatial audio and an illuminated charging stand.' }
];

