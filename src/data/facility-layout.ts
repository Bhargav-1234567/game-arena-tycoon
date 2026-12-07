export type FacilityType = 'sofa' | 'vending' | 'arcade' | 'vr';

export interface FacilityLayout {
  halfWidth: number;
  halfDepth: number;
  entry: [number, number]; // Local X/Z on the walkable floor
  oppositeEntry?: boolean; // Racing seats can be entered from either side.
  seat?: [number, number, number]; // Local X, cushion height, Z
  controls?: [number, number]; // Wrist height and forward reach from the visitor
}

// Sofa measurements match the imported meshes. Machine dimensions also drive the built-in model geometry.
export const FACILITY_LAYOUTS: Record<FacilityType, FacilityLayout[]> = {
  sofa: [
    { halfWidth: .750, halfDepth: .284, entry: [0, .66], seat: [0, .246, .05] },
    { halfWidth: .875, halfDepth: .337, entry: [0, .71], seat: [0, .340, .08] },
    { halfWidth: 1.025, halfDepth: .717, entry: [-.55, 1.07], seat: [-.55, .40, -.19] },
    { halfWidth: 1.175, halfDepth: .865, entry: [.84, 1.22], seat: [.84, .391, -.03] }
  ],
  vending: [
    { halfWidth: .42, halfDepth: .30, entry: [.19, .65], controls: [1.12, .34] },
    { halfWidth: .44, halfDepth: .32, entry: [.19, .67], controls: [1.14, .34] },
    { halfWidth: .45, halfDepth: .34, entry: [.19, .69], controls: [1.16, .34] },
    { halfWidth: .46, halfDepth: .35, entry: [.19, .70], controls: [1.18, .34] },
    { halfWidth: .485, halfDepth: .37, entry: [.19, .72], controls: [1.20, .34] }
  ],
  vr: Array.from({ length: 5 }, () => ({ halfWidth: 1.05, halfDepth: 1.18, entry: [0, 1.54] })),
  arcade: [
    { halfWidth: .335, halfDepth: .34, entry: [0, .69], controls: [1.04, .37] },
    { halfWidth: .43, halfDepth: .36, entry: [0, .71], controls: [1.07, .37] },
    { halfWidth: .46, halfDepth: .38, entry: [0, .73], controls: [.92, .37] },
    { halfWidth: .42, halfDepth: .69, entry: [-.79, .34], oppositeEntry: true, seat: [0, .46, .34], controls: [.86, .42] },
    { halfWidth: .48, halfDepth: .74, entry: [-.84, .34], oppositeEntry: true, seat: [0, .47, .34], controls: [.89, .42] }
  ]
};
