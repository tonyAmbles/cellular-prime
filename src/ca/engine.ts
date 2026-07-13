import { type Rule, type SeedSpec, ruleOffsets } from './rule';

export type Boundary = 'wrap' | 'fixed';

/**
 * 3D cellular automaton on a cubic grid of side `size`, stored in flat typed
 * arrays indexed as i = x + size*(y + size*z).
 *
 * Totalistic rules: alive = state (states-1); states between 0 and max are
 * refractory decay states that count as neither alive neighbors nor empty.
 * Linear rules: binary GF(2); next state = XOR of state bits at rule offsets.
 */
export class Engine {
  readonly size: number;
  boundary: Boundary;
  rule: Rule;

  cells: Uint8Array;
  /** Generations survived per currently-on cell (for age coloring). */
  age: Uint16Array;
  generation = 0;
  population = 0;

  private nextCells: Uint8Array;
  private nextAge: Uint16Array;
  private seedSnapshot: Uint8Array;

  private offsets: [number, number, number][] = [];
  private linOffsets: Int32Array = new Int32Array(0);
  private margin = 0;

  constructor(size: number, rule: Rule, boundary: Boundary) {
    this.size = size;
    this.boundary = boundary;
    this.rule = rule;
    const n = size * size * size;
    this.cells = new Uint8Array(n);
    this.nextCells = new Uint8Array(n);
    this.age = new Uint16Array(n);
    this.nextAge = new Uint16Array(n);
    this.seedSnapshot = new Uint8Array(n);
    this.computeOffsets();
  }

  setRule(rule: Rule): void {
    this.rule = rule;
    this.computeOffsets();
    if (rule.type === 'totalistic') {
      // Clamp any states that exceed the new rule's maximum.
      const max = rule.states - 1;
      for (let i = 0; i < this.cells.length; i++) {
        if (this.cells[i] > max) this.cells[i] = max;
      }
    } else {
      for (let i = 0; i < this.cells.length; i++) this.cells[i] = this.cells[i] > 0 ? 1 : 0;
    }
    this.recountPopulation();
  }

  private computeOffsets(): void {
    this.offsets = ruleOffsets(this.rule);
    const s = this.size;
    this.linOffsets = new Int32Array(this.offsets.length);
    let m = 0;
    for (let k = 0; k < this.offsets.length; k++) {
      const [dx, dy, dz] = this.offsets[k];
      this.linOffsets[k] = dx + s * (dy + s * dz);
      m = Math.max(m, Math.abs(dx), Math.abs(dy), Math.abs(dz));
    }
    this.margin = m;
  }

  get aliveState(): number {
    return this.rule.type === 'totalistic' ? this.rule.states - 1 : 1;
  }

  clear(): void {
    this.cells.fill(0);
    this.age.fill(0);
    this.generation = 0;
    this.population = 0;
  }

  applySeed(seed: SeedSpec): void {
    this.clear();
    const s = this.size;
    const alive = this.aliveState;
    if (seed.type === 'single') {
      const c = s >> 1;
      this.setCell(c, c, c, alive);
    } else if (seed.type === 'random') {
      for (let i = 0; i < this.cells.length; i++) {
        if (Math.random() < seed.density) this.cells[i] = alive;
      }
    } else {
      const c = (s - 1) / 2;
      const r = seed.radius;
      for (let z = 0; z < s; z++) {
        for (let y = 0; y < s; y++) {
          for (let x = 0; x < s; x++) {
            if (
              Math.abs(x - c) <= r && Math.abs(y - c) <= r && Math.abs(z - c) <= r &&
              Math.random() < seed.density
            ) {
              this.cells[x + s * (y + s * z)] = alive;
            }
          }
        }
      }
    }
    this.recountPopulation();
    this.snapshotSeed();
  }

  setCell(x: number, y: number, z: number, value: number): void {
    const i = x + this.size * (y + this.size * z);
    const was = this.cells[i];
    this.cells[i] = value;
    this.age[i] = value > 0 ? 1 : 0;
    if (was > 0 !== value > 0) this.population += value > 0 ? 1 : -1;
  }

  getCell(x: number, y: number, z: number): number {
    return this.cells[x + this.size * (y + this.size * z)];
  }

  /** Remember the current grid as the state that `reset()` restores. */
  snapshotSeed(): void {
    this.seedSnapshot.set(this.cells);
  }

  reset(): void {
    this.cells.set(this.seedSnapshot);
    this.age.fill(0);
    this.generation = 0;
    this.recountPopulation();
  }

  recountPopulation(): void {
    let p = 0;
    for (let i = 0; i < this.cells.length; i++) if (this.cells[i] > 0) p++;
    this.population = p;
  }

  /** Load raw cell states (e.g. from a saved file) and treat them as the seed. */
  loadCells(data: Uint8Array, generation = 0): void {
    if (data.length !== this.cells.length) throw new Error('Grid size mismatch');
    this.cells.set(data);
    this.age.fill(0);
    this.generation = generation;
    this.recountPopulation();
    this.snapshotSeed();
  }

  step(): void {
    if (this.rule.type === 'linear') this.stepLinear();
    else this.stepTotalistic(this.rule.birth, this.rule.survival, this.rule.states);
    // Swap buffers.
    [this.cells, this.nextCells] = [this.nextCells, this.cells];
    [this.age, this.nextAge] = [this.nextAge, this.age];
    this.generation++;
  }

  private stepTotalistic(birth: number[], survival: number[], states: number): void {
    const s = this.size;
    const cells = this.cells;
    const next = this.nextCells;
    const age = this.age;
    const nAge = this.nextAge;
    const lin = this.linOffsets;
    const offs = this.offsets;
    const nOff = lin.length;
    const maxS = states - 1;
    const wrap = this.boundary === 'wrap';
    const m = this.margin;
    const hi = s - m;

    // Lookup tables: is count a birth/survival count?
    const birthLut = new Uint8Array(nOff + 1);
    for (const b of birth) if (b <= nOff) birthLut[b] = 1;
    const survLut = new Uint8Array(nOff + 1);
    for (const v of survival) if (v <= nOff) survLut[v] = 1;

    let pop = 0;
    let i = 0;
    for (let z = 0; z < s; z++) {
      const zInterior = z >= m && z < hi;
      for (let y = 0; y < s; y++) {
        const yzInterior = zInterior && y >= m && y < hi;
        for (let x = 0; x < s; x++, i++) {
          const cur = cells[i];
          // Refractory states decay unconditionally; no neighbor count needed.
          if (cur > 0 && cur < maxS) {
            const nv = cur - 1;
            next[i] = nv;
            nAge[i] = 0;
            if (nv > 0) pop++;
            continue;
          }
          let count = 0;
          if (yzInterior && x >= m && x < hi) {
            for (let k = 0; k < nOff; k++) {
              if (cells[i + lin[k]] === maxS) count++;
            }
          } else if (wrap) {
            for (let k = 0; k < nOff; k++) {
              const o = offs[k];
              const nx = (x + o[0] + s) % s;
              const ny = (y + o[1] + s) % s;
              const nz = (z + o[2] + s) % s;
              if (cells[nx + s * (ny + s * nz)] === maxS) count++;
            }
          } else {
            for (let k = 0; k < nOff; k++) {
              const o = offs[k];
              const nx = x + o[0];
              const ny = y + o[1];
              const nz = z + o[2];
              if (nx < 0 || nx >= s || ny < 0 || ny >= s || nz < 0 || nz >= s) continue;
              if (cells[nx + s * (ny + s * nz)] === maxS) count++;
            }
          }
          if (cur === maxS) {
            if (survLut[count]) {
              next[i] = maxS;
              nAge[i] = age[i] < 65535 ? age[i] + 1 : 65535;
              pop++;
            } else {
              const nv = maxS - 1;
              next[i] = nv;
              nAge[i] = 0;
              if (nv > 0) pop++;
            }
          } else {
            // cur === 0
            if (birthLut[count]) {
              next[i] = maxS;
              nAge[i] = 1;
              pop++;
            } else {
              next[i] = 0;
              nAge[i] = 0;
            }
          }
        }
      }
    }
    this.population = pop;
  }

  private stepLinear(): void {
    const s = this.size;
    const cells = this.cells;
    const next = this.nextCells;
    const age = this.age;
    const nAge = this.nextAge;
    const lin = this.linOffsets;
    const offs = this.offsets;
    const nOff = lin.length;
    const wrap = this.boundary === 'wrap';
    const m = this.margin;
    const hi = s - m;

    let pop = 0;
    let i = 0;
    for (let z = 0; z < s; z++) {
      const zInterior = z >= m && z < hi;
      for (let y = 0; y < s; y++) {
        const yzInterior = zInterior && y >= m && y < hi;
        for (let x = 0; x < s; x++, i++) {
          let parity = 0;
          if (yzInterior && x >= m && x < hi) {
            for (let k = 0; k < nOff; k++) parity ^= cells[i + lin[k]] & 1;
          } else if (wrap) {
            for (let k = 0; k < nOff; k++) {
              const o = offs[k];
              const nx = (x + o[0] + s) % s;
              const ny = (y + o[1] + s) % s;
              const nz = (z + o[2] + s) % s;
              parity ^= cells[nx + s * (ny + s * nz)] & 1;
            }
          } else {
            for (let k = 0; k < nOff; k++) {
              const o = offs[k];
              const nx = x + o[0];
              const ny = y + o[1];
              const nz = z + o[2];
              if (nx < 0 || nx >= s || ny < 0 || ny >= s || nz < 0 || nz >= s) continue;
              parity ^= cells[nx + s * (ny + s * nz)] & 1;
            }
          }
          next[i] = parity;
          if (parity) {
            nAge[i] = cells[i] ? (age[i] < 65535 ? age[i] + 1 : 65535) : 1;
            pop++;
          } else {
            nAge[i] = 0;
          }
        }
      }
    }
    this.population = pop;
  }
}
