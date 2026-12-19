// Edit these controls to tune every equipment light in one place.
export const EQUIPMENT_LIGHTING = {
  intensity: 1.2, // Global multiplier. 1 is the previous brightness.
  spread: 1.15, // Global footprint multiplier. 1 is the previous area.
  officeLampPower: 1.8, // Local desk lamp, using an existing light slot.
  color: null as number | null, // Set a hex color such as 0xffcf8f to override every tint.
  colors: {
    pc: 0xffcf8f,
    console: 0xc59aff,
    stream: 0x82dfff,
    vr: 0x8bdfff,
    recreation: 0x8bdfff,
    vending: 0xffd3a0,
    seating: 0xffd29a,
    arcade: 0xb8ddff,
    office: 0xffdfa8,
    tournament: 0xaacfff,
  },
  period: {
    day: { underglow: .035, sources: .03 },
    evening: { underglow: .35, sources: .13 },
    night: { underglow: .55, sources: .22 },
  },
};
