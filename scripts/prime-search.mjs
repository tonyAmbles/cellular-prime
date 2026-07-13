// Part 2: bounded search for prime structure in small additive GF(2) 3D CA.
//
// For each (rule, toroidal grid size) config: seed a single center cell, run
// T generations, extract "event" generation sets from simple fixed
// observables, and test overlap with the set of primes <= T using a
// hypergeometric null (positions 2..T, two-sided z-test).
//
// This mirrors the linear-rule stepping logic in src/ca/engine.ts
// (stepLinear), reimplemented standalone so it runs under plain Node.

const T = 1250; // covers the first 204 primes

// --- primes ---------------------------------------------------------------
function primeFlags(n) {
  const f = new Uint8Array(n + 1);
  f.fill(1, 2);
  for (let p = 2; p * p <= n; p++) {
    if (!f[p]) continue;
    for (let q = p * p; q <= n; q += p) f[q] = 0;
  }
  return f;
}
const isPrime = primeFlags(T);

// --- GF(2) CA -------------------------------------------------------------
function stepLinear(cells, next, N, offsets) {
  let i = 0;
  for (let z = 0; z < N; z++) {
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++, i++) {
        let p = 0;
        for (const [dx, dy, dz] of offsets) {
          const nx = (x + dx + N) % N;
          const ny = (y + dy + N) % N;
          const nz = (z + dz + N) % N;
          p ^= cells[nx + N * (ny + N * nz)];
        }
        next[i] = p;
      }
    }
  }
}

// --- rules ------------------------------------------------------------------
const FACES = [
  [1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1],
];
const MOORE = [];
for (let dz = -1; dz <= 1; dz++)
  for (let dy = -1; dy <= 1; dy++)
    for (let dx = -1; dx <= 1; dx++)
      if (dx || dy || dz) MOORE.push([dx, dy, dz]);
const AXES = [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
const SELF = [[0, 0, 0]];

const RULES = [
  { name: 'faces', offsets: FACES },
  { name: 'faces+self', offsets: [...SELF, ...FACES] },
  { name: 'moore26', offsets: MOORE },
  { name: 'moore26+self', offsets: [...SELF, ...MOORE] },
  { name: 'axes3', offsets: AXES },
  { name: 'axes3+self', offsets: [...SELF, ...AXES] },
];
const SIZES = [5, 7, 8];

// --- statistics -------------------------------------------------------------
// Overlap of event set E with primes P inside positions [2, T]:
// hypergeometric null (choose |E| of n positions at random).
function overlapTest(events, tMax) {
  const n = tMax - 1; // positions 2..T
  let K = 0;
  for (let t = 2; t <= tMax; t++) if (isPrime[t]) K++;
  const E = events.filter((t) => t >= 2 && t <= tMax);
  const k = E.length;
  let X = 0;
  for (const t of E) if (isPrime[t]) X++;
  if (k === 0 || k === n) return { k, X, mu: (k * K) / n, z: 0 };
  const mu = (k * K) / n;
  const v = ((k * K) / n) * (1 - K / n) * ((n - k) / (n - 1));
  const z = v > 0 ? (X - mu) / Math.sqrt(v) : 0;
  return { k, X, mu, z };
}

// --- run --------------------------------------------------------------------
function runConfig(rule, N) {
  const n3 = N * N * N;
  let cells = new Uint8Array(n3);
  let next = new Uint8Array(n3);
  const c = N >> 1;
  const centerIdx = c + N * (c + N * c);
  cells[centerIdx] = 1;

  const pop = new Int32Array(T + 1);
  const refOn = [];
  pop[0] = 1;

  // Cycle detection via state-string hashing.
  const seen = new Map();
  seen.set(cells.join(''), 0);
  let cycleStart = -1;
  let cycleLen = -1;

  for (let t = 1; t <= T; t++) {
    stepLinear(cells, next, N, rule.offsets);
    [cells, next] = [next, cells];
    let p = 0;
    for (let i = 0; i < n3; i++) p += cells[i];
    pop[t] = p;
    if (cells[centerIdx]) refOn.push(t);
    if (cycleLen < 0) {
      const key = cells.join('');
      if (seen.has(key)) {
        cycleStart = seen.get(key);
        cycleLen = t - cycleStart;
      } else {
        seen.set(key, t);
      }
    }
  }

  // Event sets from the population sequence.
  const popMax = []; // strict local maxima
  const popUp = []; // strict increases
  for (let t = 1; t <= T; t++) {
    if (t >= 2 && t < T && pop[t] > pop[t - 1] && pop[t] > pop[t + 1]) popMax.push(t);
    if (pop[t] > pop[t - 1]) popUp.push(t);
  }

  return { refOn, popMax, popUp, cycleStart, cycleLen, finalPop: pop[T] };
}

const results = [];
let configs = 0;
for (const rule of RULES) {
  for (const N of SIZES) {
    configs++;
    const r = runConfig(rule, N);
    for (const [obs, events] of [
      ['refOn', r.refOn],
      ['popMax', r.popMax],
      ['popUp', r.popUp],
    ]) {
      const s = overlapTest(events, T);
      results.push({
        rule: rule.name, N, obs,
        events: s.k, hits: s.X, expected: +s.mu.toFixed(2), z: +s.z.toFixed(3),
        cycle: r.cycleLen > 0 ? `${r.cycleLen}@${r.cycleStart}` : 'none<=T',
        finalPop: r.finalPop,
      });
    }
  }
}

results.sort((a, b) => Math.abs(b.z) - Math.abs(a.z));
console.log(`configs tested: ${configs}, tests: ${results.length}`);
console.log(`Bonferroni threshold for alpha=0.05 over ${results.length} tests: |z| >= ${(
  // two-sided normal quantile via bisection on erfc
  (() => {
    const erfc = (x) => {
      // Abramowitz-Stegun 7.1.26
      const t = 1 / (1 + 0.3275911 * Math.abs(x));
      const y = t * (0.254829592 + t * (-0.284496736 + t * (1.421413741 + t * (-1.453152027 + t * 1.061405429)))) * Math.exp(-x * x);
      return x >= 0 ? y : 2 - y;
    };
    const target = 0.05 / results.length;
    let lo = 0, hi = 10;
    for (let i = 0; i < 60; i++) {
      const mid = (lo + hi) / 2;
      if (erfc(mid / Math.SQRT2) > target) lo = mid; else hi = mid;
    }
    return (lo + hi) / 2;
  })()
).toFixed(2)}`);
console.log('\nAll tests, sorted by |z|:');
console.table(results);
