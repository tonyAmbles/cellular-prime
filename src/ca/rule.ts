// Rule model: outer-totalistic (birth/survival/states) and linear/additive GF(2) rules.

export type NeighborhoodType = 'moore' | 'vonneumann';

export interface TotalisticRule {
  type: 'totalistic';
  /** Neighbor counts (of alive cells) that cause a dead cell to be born. */
  birth: number[];
  /** Neighbor counts that let an alive cell survive. */
  survival: number[];
  /** Total states: 2 = binary; >2 adds refractory "decay" states after death. */
  states: number;
  neighborhood: NeighborhoodType;
  radius: number;
}

export interface LinearRule {
  type: 'linear';
  /**
   * GF(2) additive rule: next(cell) = XOR of state bits at these offsets.
   * May include [0,0,0] to make the cell's own state part of the sum.
   */
  offsets: [number, number, number][];
}

export type Rule = TotalisticRule | LinearRule;

export function neighborhoodOffsets(
  neighborhood: NeighborhoodType,
  radius: number
): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (let dz = -radius; dz <= radius; dz++) {
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx === 0 && dy === 0 && dz === 0) continue;
        if (neighborhood === 'vonneumann' && Math.abs(dx) + Math.abs(dy) + Math.abs(dz) > radius)
          continue;
        out.push([dx, dy, dz]);
      }
    }
  }
  return out;
}

export function ruleOffsets(rule: Rule): [number, number, number][] {
  return rule.type === 'totalistic'
    ? neighborhoodOffsets(rule.neighborhood, rule.radius)
    : rule.offsets;
}

/** Parse "4,6,8-10" into [4,6,8,9,10]. Returns sorted unique counts. */
export function parseCounts(text: string): number[] {
  const set = new Set<number>();
  for (const part of text.split(',')) {
    const p = part.trim();
    if (!p) continue;
    const m = p.match(/^(\d+)\s*-\s*(\d+)$/);
    if (m) {
      const a = parseInt(m[1], 10);
      const b = parseInt(m[2], 10);
      for (let v = Math.min(a, b); v <= Math.max(a, b); v++) set.add(v);
    } else if (/^\d+$/.test(p)) {
      set.add(parseInt(p, 10));
    } else {
      throw new Error(`Cannot parse count "${p}"`);
    }
  }
  return [...set].sort((a, b) => a - b);
}

/** Format [4,6,8,9,10] as "4,6,8-10". */
export function formatCounts(counts: number[]): string {
  const sorted = [...new Set(counts)].sort((a, b) => a - b);
  const parts: string[] = [];
  let i = 0;
  while (i < sorted.length) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j] + 1) j++;
    parts.push(j - i >= 1 ? (j - i === 1 ? `${sorted[i]},${sorted[j]}` : `${sorted[i]}-${sorted[j]}`) : `${sorted[i]}`);
    i = j + 1;
  }
  return parts.join(',');
}

export type SeedSpec =
  | { type: 'random'; density: number }
  | { type: 'single' }
  | { type: 'cluster'; radius: number; density: number };

export interface Preset {
  name: string;
  rule: Rule;
  seed: SeedSpec;
  size?: number;
}

const FACE_OFFSETS: [number, number, number][] = [
  [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
];

export const PRESETS: Preset[] = [
  {
    name: '445 (classic 3D Life)',
    rule: { type: 'totalistic', birth: [4], survival: [4], states: 5, neighborhood: 'moore', radius: 1 },
    seed: { type: 'cluster', radius: 5, density: 0.3 },
  },
  {
    name: 'Amoeba',
    rule: {
      type: 'totalistic',
      birth: parseCounts('5-7,12-13,15'),
      survival: parseCounts('9-26'),
      states: 5,
      neighborhood: 'moore',
      radius: 1,
    },
    seed: { type: 'cluster', radius: 6, density: 0.45 },
  },
  {
    name: 'Pyroclastic',
    rule: {
      type: 'totalistic',
      birth: parseCounts('6-8'),
      survival: parseCounts('4-7'),
      states: 10,
      neighborhood: 'moore',
      radius: 1,
    },
    seed: { type: 'cluster', radius: 4, density: 0.35 },
  },
  {
    name: 'Clouds',
    rule: {
      type: 'totalistic',
      birth: parseCounts('13-14,17-19'),
      survival: parseCounts('13-26'),
      states: 2,
      neighborhood: 'moore',
      radius: 1,
    },
    seed: { type: 'random', density: 0.5 },
  },
  {
    name: 'Crystal growth (von Neumann)',
    rule: {
      type: 'totalistic',
      birth: parseCounts('1,3'),
      survival: parseCounts('0-6'),
      states: 2,
      neighborhood: 'vonneumann',
      radius: 1,
    },
    seed: { type: 'single' },
  },
  {
    name: 'XOR faces (GF(2) Fredkin)',
    rule: { type: 'linear', offsets: [...FACE_OFFSETS] },
    seed: { type: 'single' },
  },
  {
    name: 'XOR faces + self (GF(2))',
    rule: { type: 'linear', offsets: [[0, 0, 0], ...FACE_OFFSETS] },
    seed: { type: 'single' },
  },
  {
    name: 'XOR full Moore (GF(2) replicator)',
    rule: { type: 'linear', offsets: neighborhoodOffsets('moore', 1) },
    seed: { type: 'cluster', radius: 2, density: 0.5 },
  },
];
