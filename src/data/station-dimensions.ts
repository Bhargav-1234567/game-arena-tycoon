export interface ComponentDimensions {
  w: number;
  d: number;
  h: number;
}

export interface DeskSurfaceBounds {
  frontZ: number;    // Usable front edge of tabletop surface where keyboard & mouse sit
  backZ: number;     // Usable rear edge where monitor stand sits
  rightX: number;    // Right-side anchor position for PC tower
  maxRightX: number; // Absolute perimeter bound on the right so PC never hangs off
  surfaceY: number;  // Tabletop height (0.720m)
}

// Usable desktop area and component anchors
export const DESK_SURFACES: Record<number, DeskSurfaceBounds> = {
  1: { frontZ: 0.32, backZ: -0.30, rightX: 0.46, maxRightX: 0.65, surfaceY: 0.720 },
  2: { frontZ: 0.38, backZ: -0.32, rightX: 0.50, maxRightX: 0.72, surfaceY: 0.720 },
  3: { frontZ: 0.35, backZ: -0.32, rightX: 0.54, maxRightX: 0.78, surfaceY: 0.720 },
  4: { frontZ: 0.28, backZ: -0.36, rightX: 0.55, maxRightX: 0.78, surfaceY: 0.720 }
};

export const CHAIR_DIMS: Record<number, ComponentDimensions> = {
  1: { w: 0.544, d: 0.609, h: 0.850 },
  2: { w: 0.539, d: 0.631, h: 0.950 },
  3: { w: 0.584, d: 0.548, h: 1.060 },
  4: { w: 0.844, d: 0.747, h: 1.180 }
};

export const MONITOR_DIMS: Record<number, ComponentDimensions> = {
  1: { w: 0.480, d: 0.147, h: 0.363 },
  2: { w: 0.580, d: 0.198, h: 0.525 },
  3: { w: 0.700, d: 0.182, h: 0.609 },
  4: { w: 0.880, d: 0.218, h: 0.645 }
};

export const KEYBOARD_DIMS: Record<number, ComponentDimensions> = {
  1: { w: 0.400, d: 0.141, h: 0.023 },
  2: { w: 0.460, d: 0.165, h: 0.023 },
  3: { w: 0.520, d: 0.195, h: 0.020 },
  4: { w: 0.580, d: 0.214, h: 0.030 }
};

export const MOUSE_DIMS: Record<number, ComponentDimensions> = {
  1: { w: 0.065, d: 0.110, h: 0.027 },
  2: { w: 0.072, d: 0.125, h: 0.044 },
  3: { w: 0.084, d: 0.140, h: 0.094 },
  4: { w: 0.101, d: 0.155, h: 0.133 }
};

export const PC_DIMS: Record<number, ComponentDimensions> = {
  1: { w: 0.202, d: 0.422, h: 0.420 },
  2: { w: 0.179, d: 0.433, h: 0.460 },
  3: { w: 0.230, d: 0.426, h: 0.500 },
  4: { w: 0.242, d: 0.390, h: 0.550 }
};

export const SPEAKER_DIMS: Record<number, ComponentDimensions> = {
  1: { w: 0.123, d: 0.087, h: 0.160 },
  2: { w: 0.096, d: 0.069, h: 0.200 },
  3: { w: 0.106, d: 0.081, h: 0.240 },
  4: { w: 0.156, d: 0.123, h: 0.280 }
};

