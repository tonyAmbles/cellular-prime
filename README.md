# Cellular Prime — 3D Cellular Automata Visualizer

A browser-based visualizer for 3D cellular automata: define a rule, seed the grid, and watch it
evolve as a voxel volume you can orbit, slice, and paint.

## Run it

```sh
npm install
npm run dev
```

Then open the printed URL (default <http://localhost:5173>). No backend — everything runs
client-side.

`npm run build` produces a static production build in `dist/`.

## Features

- **3D voxel rendering** (Three.js instanced meshes) with orbit/zoom/pan camera. Smooth up to 64³.
- **Two rule families:**
  - **Outer-totalistic** — birth/survival neighbor counts (ranges like `4,6,8-10`), 2–16 states
    (extra states are refractory decay states), Moore or von Neumann neighborhood, radius 1–2.
  - **Linear / additive over GF(2)** — the next state is the XOR of any subset of the 3×3×3
    neighborhood (including optionally the cell itself), chosen via a checkbox mask.
- **Grid options:** size 16–64 per side, toroidal (wrap) or fixed (dead-edge) boundary.
- **Seeding:** random fill with density slider, single center cell, center cluster, or paint cells
  by hand on the slice view (pause first, click/drag to toggle). "Use current state as seed" makes
  Reset return to whatever is on screen now.
- **Slice view:** a 2D cross-section along X, Y, or Z at an adjustable depth, drawn alongside the
  3D view. Doubles as the paint surface.
- **Coloring:** by state (live cells cyan, decay states fade from orange to purple) or by age
  (generations survived, cool → warm).
- **Prime-index overlay:** toggle to highlight live cells whose linear index (`x + N·(y + N·z)`)
  is prime, in magenta — a quick way to eyeball prime-correlated structure.
- **Save/load:** the full configuration (rule, grid size, boundary, and exact cell state) as a
  JSON file, so interesting finds are shareable.
- **Presets:** classic 3D Life "445", Amoeba, Pyroclastic, Clouds, von Neumann crystal growth,
  and three GF(2) XOR rules (face-neighbor Fredkin, faces + self, full Moore replicator).

## Fun sanity check

Load the "XOR faces (GF(2) Fredkin)" preset on the default 32³ wrapped grid and let it run: the
single seed grows into replicating copies, and at generation 16 the whole grid goes *empty*. That
is not a bug — on a torus whose side divides a power of two, that rule is nilpotent (shifts by ±16
coincide mod 32, so every term cancels in pairs over GF(2)).

## Project layout

```
src/
  ca/rule.ts       rule types, neighborhoods, count parsing, presets
  ca/engine.ts     the simulation core (flat typed arrays, interior fast path)
  ca/config.ts     JSON (de)serialization of rule + grid + cell state
  render/voxels.ts Three.js instanced-mesh voxel view
  ui/slice.ts      2D cross-section view + painting
  primes.ts        sieve for the prime-index overlay
  main.ts          UI wiring and the main loop
```

See [PRIME_SEARCH_NOTES.md](PRIME_SEARCH_NOTES.md) for the (bounded, honest) side experiment on
whether small additive 3D CA rules expose any prime structure.
