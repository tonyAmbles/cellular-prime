// Save/load a full configuration (rule + grid settings + cell state) as JSON.

import type { Boundary, Engine } from './engine';
import type { Rule } from './rule';

export interface SavedConfig {
  app: 'cellular-prime';
  version: 1;
  size: number;
  boundary: Boundary;
  rule: Rule;
  generation: number;
  /** Base64-encoded raw Uint8Array of cell states, length size³. */
  cells: string;
}

function toBase64(bytes: Uint8Array): string {
  let bin = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    bin += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(bin);
}

function fromBase64(b64: string): Uint8Array {
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

export function serializeConfig(engine: Engine): string {
  const cfg: SavedConfig = {
    app: 'cellular-prime',
    version: 1,
    size: engine.size,
    boundary: engine.boundary,
    rule: engine.rule,
    generation: engine.generation,
    cells: toBase64(engine.cells),
  };
  return JSON.stringify(cfg);
}

export function parseConfig(json: string): { config: SavedConfig; cells: Uint8Array } {
  const cfg = JSON.parse(json) as SavedConfig;
  if (cfg.app !== 'cellular-prime') throw new Error('Not a cellular-prime config file');
  if (cfg.version !== 1) throw new Error(`Unsupported config version ${cfg.version}`);
  if (cfg.rule.type !== 'totalistic' && cfg.rule.type !== 'linear') {
    throw new Error('Unknown rule type in config');
  }
  const cells = fromBase64(cfg.cells);
  if (cells.length !== cfg.size ** 3) throw new Error('Cell data does not match grid size');
  return { config: cfg, cells };
}
