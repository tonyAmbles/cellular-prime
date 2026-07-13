import './style.css';
import { Engine, type Boundary } from './ca/engine';
import {
  PRESETS,
  formatCounts,
  parseCounts,
  type LinearRule,
  type Rule,
  type SeedSpec,
} from './ca/rule';
import { parseConfig, serializeConfig } from './ca/config';
import { VoxelView, type ColorMode } from './render/voxels';
import { SliceView, type Axis } from './ui/slice';
import { primeFlags } from './primes';

const $ = <T extends HTMLElement>(id: string): T => {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing element #${id}`);
  return el as T;
};

// ---------------------------------------------------------------------------
// App state

let engine = new Engine(32, PRESETS[0].rule, 'wrap');
let lastSeed: SeedSpec = PRESETS[0].seed;
let running = false;
let stepsPerSec = 10;
let stepAccumulator = 0;
let lastTime = performance.now();
let dirty = true;

let colorMode: ColorMode = 'state';
let primeOverlay = false;
let primeCache: { size: number; flags: Uint8Array } | null = null;

const view = new VoxelView($('three-canvas') as HTMLCanvasElement);
view.setGridSize(engine.size);

const slice = new SliceView(
  $('slice-canvas') as HTMLCanvasElement,
  () => engine.size,
  (x, y, z) => engine.getCell(x, y, z)
);
slice.getAliveState = () => engine.aliveState;
slice.onPaint = (cell, value) => {
  engine.setCell(cell.x, cell.y, cell.z, value);
  dirty = true;
};

function primesForCurrentGrid(): Uint8Array {
  const n3 = engine.size ** 3;
  if (!primeCache || primeCache.size !== n3) {
    primeCache = { size: n3, flags: primeFlags(n3) };
  }
  return primeCache.flags;
}

function statesOfRule(rule: Rule): number {
  return rule.type === 'totalistic' ? rule.states : 2;
}

function redraw(): void {
  view.update(
    engine.cells,
    engine.age,
    statesOfRule(engine.rule),
    colorMode,
    primeOverlay ? primesForCurrentGrid() : null
  );
  slice.draw(statesOfRule(engine.rule));
  $('hud').textContent = `gen ${engine.generation} · pop ${engine.population}`;
}

// ---------------------------------------------------------------------------
// Simulation controls

const playBtn = $('btn-play') as HTMLButtonElement;

function setRunning(r: boolean): void {
  running = r;
  stepAccumulator = 0;
  playBtn.textContent = r ? 'Pause' : 'Play';
}

playBtn.addEventListener('click', () => setRunning(!running));
$('btn-step').addEventListener('click', () => {
  setRunning(false);
  engine.step();
  dirty = true;
});
$('btn-reset').addEventListener('click', () => {
  setRunning(false);
  engine.reset();
  dirty = true;
});
$('btn-clear').addEventListener('click', () => {
  setRunning(false);
  engine.clear();
  engine.snapshotSeed();
  dirty = true;
});

const speedInput = $('speed') as HTMLInputElement;
speedInput.addEventListener('input', () => {
  stepsPerSec = parseInt(speedInput.value, 10);
  $('speed-label').textContent = String(stepsPerSec);
});

// ---------------------------------------------------------------------------
// Grid controls

const sizeSelect = $('grid-size') as HTMLSelectElement;
const boundarySelect = $('boundary') as HTMLSelectElement;
const depthInput = $('slice-depth') as HTMLInputElement;

function rebuildEngine(size: number, boundary: Boundary, rule: Rule): void {
  engine = new Engine(size, rule, boundary);
  view.setGridSize(size);
  depthInput.max = String(size - 1);
  if (parseInt(depthInput.value, 10) >= size) depthInput.value = String(size >> 1);
  slice.depth = parseInt(depthInput.value, 10);
  $('depth-label').textContent = depthInput.value;
  engine.applySeed(lastSeed);
  dirty = true;
}

sizeSelect.addEventListener('change', () => {
  setRunning(false);
  rebuildEngine(parseInt(sizeSelect.value, 10), engine.boundary, engine.rule);
});

boundarySelect.addEventListener('change', () => {
  engine.boundary = boundarySelect.value as Boundary;
});

// ---------------------------------------------------------------------------
// Rule editor

const ruleTypeSelect = $('rule-type') as HTMLSelectElement;
const totalisticEditor = $('totalistic-editor');
const linearEditor = $('linear-editor');
const birthInput = $('birth') as HTMLInputElement;
const survivalInput = $('survival') as HTMLInputElement;
const statesInput = $('states') as HTMLInputElement;
const neighborhoodSelect = $('neighborhood') as HTMLSelectElement;
const radiusSelect = $('radius') as HTMLSelectElement;
const ruleError = $('rule-error');

ruleTypeSelect.addEventListener('change', () => {
  const linear = ruleTypeSelect.value === 'linear';
  totalisticEditor.hidden = linear;
  linearEditor.hidden = !linear;
});

// Linear mask editor: three z-layers of 3x3 toggleable cells.
const maskContainer = $('linear-mask');
const maskCells = new Map<string, HTMLElement>();
for (const dz of [-1, 0, 1]) {
  const layer = document.createElement('div');
  layer.className = 'mask-layer';
  const title = document.createElement('div');
  title.className = 'layer-title';
  title.textContent = `z ${dz > 0 ? '+1' : dz}`;
  layer.appendChild(title);
  const grid = document.createElement('div');
  grid.className = 'mask-grid';
  for (const dy of [1, 0, -1]) {
    for (const dx of [-1, 0, 1]) {
      const cell = document.createElement('div');
      cell.className = 'mask-cell';
      if (dx === 0 && dy === 0 && dz === 0) {
        cell.classList.add('center');
        cell.title = 'The cell itself';
      } else {
        cell.title = `(${dx}, ${dy}, ${dz})`;
      }
      cell.addEventListener('click', () => cell.classList.toggle('on'));
      maskCells.set(`${dx},${dy},${dz}`, cell);
      grid.appendChild(cell);
    }
  }
  layer.appendChild(grid);
  maskContainer.appendChild(layer);
}

function maskToOffsets(): [number, number, number][] {
  const out: [number, number, number][] = [];
  for (const [key, cell] of maskCells) {
    if (cell.classList.contains('on')) {
      const [dx, dy, dz] = key.split(',').map(Number);
      out.push([dx, dy, dz]);
    }
  }
  return out;
}

function offsetsToMask(offsets: [number, number, number][]): void {
  for (const cell of maskCells.values()) cell.classList.remove('on');
  for (const [dx, dy, dz] of offsets) {
    maskCells.get(`${dx},${dy},${dz}`)?.classList.add('on');
  }
}

function ruleToUi(rule: Rule): void {
  ruleTypeSelect.value = rule.type;
  totalisticEditor.hidden = rule.type === 'linear';
  linearEditor.hidden = rule.type !== 'linear';
  if (rule.type === 'totalistic') {
    birthInput.value = formatCounts(rule.birth);
    survivalInput.value = formatCounts(rule.survival);
    statesInput.value = String(rule.states);
    neighborhoodSelect.value = rule.neighborhood;
    radiusSelect.value = String(rule.radius);
  } else {
    // Only radius-1 offsets are editable in the mask UI; larger ones survive
    // in the rule itself but are not shown.
    offsetsToMask(rule.offsets.filter((o) => o.every((c) => Math.abs(c) <= 1)));
  }
}

function ruleFromUi(): Rule {
  if (ruleTypeSelect.value === 'linear') {
    const offsets = maskToOffsets();
    if (offsets.length === 0) throw new Error('Select at least one neighbor to XOR.');
    return { type: 'linear', offsets } satisfies LinearRule;
  }
  const states = parseInt(statesInput.value, 10);
  if (!(states >= 2 && states <= 16)) throw new Error('States must be between 2 and 16.');
  return {
    type: 'totalistic',
    birth: parseCounts(birthInput.value),
    survival: parseCounts(survivalInput.value),
    states,
    neighborhood: neighborhoodSelect.value === 'vonneumann' ? 'vonneumann' : 'moore',
    radius: parseInt(radiusSelect.value, 10),
  };
}

$('btn-apply-rule').addEventListener('click', () => {
  try {
    const rule = ruleFromUi();
    engine.setRule(rule);
    ruleError.hidden = true;
    dirty = true;
  } catch (err) {
    ruleError.textContent = (err as Error).message;
    ruleError.hidden = false;
  }
});

// Presets
const presetSelect = $('preset') as HTMLSelectElement;
{
  const placeholder = document.createElement('option');
  placeholder.textContent = '— choose a preset —';
  placeholder.value = '';
  presetSelect.appendChild(placeholder);
  PRESETS.forEach((p, i) => {
    const opt = document.createElement('option');
    opt.value = String(i);
    opt.textContent = p.name;
    presetSelect.appendChild(opt);
  });
}

presetSelect.addEventListener('change', () => {
  if (presetSelect.value === '') return;
  const preset = PRESETS[parseInt(presetSelect.value, 10)];
  setRunning(false);
  lastSeed = preset.seed;
  ruleToUi(preset.rule);
  engine.setRule(preset.rule);
  engine.applySeed(preset.seed);
  ruleError.hidden = true;
  dirty = true;
});

// ---------------------------------------------------------------------------
// Seeding

const densityInput = $('density') as HTMLInputElement;
densityInput.addEventListener('input', () => {
  $('density-label').textContent = (parseInt(densityInput.value, 10) / 100).toFixed(2);
});

function seedAndRemember(seed: SeedSpec): void {
  setRunning(false);
  lastSeed = seed;
  engine.applySeed(seed);
  dirty = true;
}

$('btn-seed-random').addEventListener('click', () =>
  seedAndRemember({ type: 'random', density: parseInt(densityInput.value, 10) / 100 })
);
$('btn-seed-single').addEventListener('click', () => seedAndRemember({ type: 'single' }));
$('btn-seed-cluster').addEventListener('click', () =>
  seedAndRemember({
    type: 'cluster',
    radius: Math.max(2, engine.size >> 3),
    density: parseInt(densityInput.value, 10) / 100,
  })
);
$('btn-snapshot').addEventListener('click', () => {
  engine.snapshotSeed();
});

// ---------------------------------------------------------------------------
// View controls

const colorModeSelect = $('color-mode') as HTMLSelectElement;
colorModeSelect.addEventListener('change', () => {
  colorMode = colorModeSelect.value as ColorMode;
  dirty = true;
});

const primeCheckbox = $('prime-overlay') as HTMLInputElement;
primeCheckbox.addEventListener('change', () => {
  primeOverlay = primeCheckbox.checked;
  dirty = true;
});

const sliceAxisSelect = $('slice-axis') as HTMLSelectElement;
sliceAxisSelect.addEventListener('change', () => {
  slice.axis = parseInt(sliceAxisSelect.value, 10) as Axis;
  dirty = true;
});

depthInput.addEventListener('input', () => {
  slice.depth = parseInt(depthInput.value, 10);
  $('depth-label').textContent = depthInput.value;
  dirty = true;
});

// ---------------------------------------------------------------------------
// Save / load

$('btn-save').addEventListener('click', () => {
  const blob = new Blob([serializeConfig(engine)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `ca-config-${Date.now()}.json`;
  a.click();
  URL.revokeObjectURL(a.href);
});

const fileInput = $('file-input') as HTMLInputElement;
$('btn-load').addEventListener('click', () => fileInput.click());
fileInput.addEventListener('change', async () => {
  const file = fileInput.files?.[0];
  fileInput.value = '';
  if (!file) return;
  try {
    const { config, cells } = parseConfig(await file.text());
    setRunning(false);
    rebuildEngine(config.size, config.boundary, config.rule);
    engine.loadCells(cells, config.generation);
    boundarySelect.value = config.boundary;
    if ([...sizeSelect.options].some((o) => o.value === String(config.size))) {
      sizeSelect.value = String(config.size);
    }
    ruleToUi(config.rule);
    dirty = true;
  } catch (err) {
    alert(`Could not load config: ${(err as Error).message}`);
  }
});

// ---------------------------------------------------------------------------
// Main loop

function tick(now: number): void {
  const dt = Math.min(0.25, (now - lastTime) / 1000);
  lastTime = now;
  if (running) {
    stepAccumulator += dt * stepsPerSec;
    let steps = Math.floor(stepAccumulator);
    stepAccumulator -= steps;
    // Don't let a slow frame snowball into a burst of catch-up steps.
    steps = Math.min(steps, 4);
    for (let k = 0; k < steps; k++) engine.step();
    if (steps > 0) dirty = true;
  }
  if (dirty) {
    redraw();
    dirty = false;
  }
  view.renderFrame();
  requestAnimationFrame(tick);
}

// Initial setup: apply the default preset's seed and go.
presetSelect.value = '0';
ruleToUi(PRESETS[0].rule);
engine.applySeed(lastSeed);
depthInput.max = String(engine.size - 1);
depthInput.value = String(engine.size >> 1);
slice.depth = engine.size >> 1;
$('depth-label').textContent = depthInput.value;
requestAnimationFrame(tick);
