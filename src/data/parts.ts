export const PART_SLOTS = ['cpu', 'gpu', 'ram', 'ssd', 'psu', 'cooling'] as const;
export type PartSlot = typeof PART_SLOTS[number];

export interface HardwarePart {
  id: string;
  slot: PartSlot;
  name: string;
  tier: number;
  detail: string;
  image: string;
}

export const SLOT_LABELS: Record<PartSlot, string> = {
  cpu: 'Processor', gpu: 'Graphics card', ram: 'Memory kit',
  ssd: 'Storage', psu: 'Power supply', cooling: 'Cooling'
};

const MODELS: Record<PartSlot, { folder: string; names: string[]; specs: string[] }> = {
  cpu: { folder: 'Process', names: ['CoreBolt C3', 'CoreBolt C5', 'CoreBolt C7', 'CoreBolt C9', 'CoreBolt X12'],
    specs: ['3 cores', '5 cores', '7 cores', '9 cores', '12 cores'] },
  gpu: { folder: 'GPU', names: ['PixelSpark G1', 'PixelSpark G2', 'PixelSpark G3', 'PixelSpark G4', 'PixelSpark G5 Ultra'],
    specs: ['2 GB VRAM', '4 GB VRAM', '8 GB VRAM', '12 GB VRAM', '16 GB VRAM'] },
  ram: { folder: 'RAM', names: ['QuickMem 4GB', 'QuickMem 8GB', 'QuickMem 16GB', 'QuickMem 32GB', 'QuickMem 64GB RGB'],
    specs: ['4 GB', '8 GB', '16 GB', '32 GB', '64 GB RGB'] },
  ssd: { folder: 'ssd', names: ['SpeedVault 128GB', 'SpeedVault 256GB', 'SpeedVault 512GB', 'SpeedVault 1TB NVMe', 'SpeedVault 2TB HyperSSD'],
    specs: ['128 GB SATA', '256 GB SATA', '512 GB NVMe', '1 TB NVMe', '2 TB NVMe'] },
  psu: { folder: 'PSU', names: ['PowerCore 400W', 'PowerCore 500W', 'PowerCore 650W Bronze', 'PowerCore 850W Gold', 'PowerCore 1200W Platinum'],
    specs: ['400 W', '500 W', '650 W Bronze', '850 W Gold', '1200 W Platinum'] },
  cooling: { folder: 'fan', names: ['AeroSpin 80', 'AeroSpin 120', 'AeroSpin RGB 120', 'AeroSpin Turbo 140', 'AeroSpin Infinity 140'],
    specs: ['80 mm', '120 mm', '120 mm RGB', '140 mm Turbo', '140 mm Infinity'] },
};

export const HARDWARE_PARTS: HardwarePart[] = [1, 2, 3, 4, 5].flatMap((tier) =>
  PART_SLOTS.map((slot) => {
    const { folder, names, specs } = MODELS[slot];
    const name = names[tier - 1];
    return { id: `${slot}_t${tier}`, slot, tier, name, detail: specs[tier - 1],
      image: encodeURI(`/PC internal/${folder}/${name}.png`) };
  })
);

export function getPart(id: string): HardwarePart {
  const part = HARDWARE_PARTS.find((entry) => entry.id === id);
  if (!part) throw new Error('Unknown hardware part.');
  return part;
}
