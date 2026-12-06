export const LOUNGE_FINISHES = {
  entrance: { label: 'Entrance', price: 600, tiers: ['Framed glass doors', 'Tinted storefront', 'Sliding glass doors', 'Canopy entrance', 'Illuminated automatic entrance'] },
  walls: { label: 'Wall finishes', price: 450, tiers: ['Painted walls', 'Two-tone cladding', 'Acoustic panels', 'Timber slats', 'Lit acoustic walls'] },
  lighting: { label: 'Lighting', price: 350, tiers: ['Entry downlights', 'Wall sconces', 'Wall track lights', 'Accent strips', 'Zoned lighting'] },
  cooling: { label: 'Air conditioning', price: 500, tiers: ['Wall split unit', 'Dual split units', 'Cassette air conditioning', 'Exposed ductwork', 'Ducted cooling and thermostat'] },
  decor: { label: 'Display wall', price: 300, tiers: ['Framed print', 'Poster display', 'Backlit poster cases', 'Trophy shelf', 'Illuminated trophy wall'] },
} as const;

export type LoungeFinish = keyof typeof LOUNGE_FINISHES;
export type LoungeDesign = Partial<Record<LoungeFinish, number>>;
export const LOUNGE_FINISH_KEYS = Object.keys(LOUNGE_FINISHES) as LoungeFinish[];
