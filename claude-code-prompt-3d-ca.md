# Project: 3D Cellular Automata Visualizer + Bounded Prime-Structure Exploration

## Priority order (do not reorder)

1. **Build the visualizer.** This is the real deliverable. It must work, look good, and be finished.
2. **Only after the visualizer is functional and committed**, spend a strictly time-boxed session
   attempting the prime-structure search described in Part 2. Treat this as a fun side-quest with a
   near-certain negative result, not a core requirement.

If you're ever unsure which to work on, work on the visualizer.

---

## Part 1: 3D Cellular Automata Visualizer (the actual goal)

Build a web app that lets me define, run, and *see* 3D cellular automata evolve over time.

### Core features
- 3D voxel grid (start with something like 16³–32³, configurable) rendered with WebGL (Three.js is fine).
- Orbit camera controls (rotate/zoom/pan) so I can inspect the volume from any angle.
- Step/play/pause/reset controls, plus adjustable simulation speed.
- Rule editor: support at least
  - **Outer-totalistic rules** on Moore and von Neumann neighborhoods (birth/survival counts, à la 3D Conway variants like "3D Life" / "Amoeba" rules).
  - **Linear/additive rules over GF(2)**: cell update = XOR of a configurable subset of neighbor states. This matters for Part 2 — make sure the rule editor can express a linear/additive rule directly (e.g. a neighbor-mask + XOR toggle), not just birth/survival counts.
- Adjustable grid size, boundary conditions (wrap/toroidal vs. fixed/null boundary), and neighborhood radius.
- Seed/initial-state options: random density slider, single-cell seed, load-from-file, and a way to paint an initial state by hand if reasonably easy.
- A way to save/load a rule + initial state as JSON so I can share interesting configurations.
- Visual clarity is important: use opacity/color to distinguish live cells by state or by "age" (generations survived), since dense 3D voxel grids get visually noisy fast. A slice view (view a single 2D cross-section at adjustable depth) would help a lot alongside the full 3D view.
- Performance: this should run smoothly in-browser for grids up to at least 32³. If that's not achievable with naive per-cell JS, use typed arrays / a compute approach (WebGL fragment shader or WebGPU compute if you judge it worthwhile) rather than quietly shipping something slow.

### Nice-to-haves if time allows (do not let these block finishing core features)
- Highlight/mark cells whose linear index (in some fixed traversal order) is prime, as a toggle-able overlay — this gives me an easy way to eyeball whether any rule produces prime-correlated structure without doing real analysis.
- Export current frame as an image, or record a short GIF/video of a run.
- A handful of built-in preset rules (classic 3D Life variants, a couple of interesting linear/additive rules) so the app isn't a blank slate on first load.

### Tech
Use whatever stack you think is right for a clean, maintainable single-page app (Vite + vanilla JS/TS + Three.js is a reasonable default; React is fine too if you prefer). No backend needed — this should run entirely client-side. Keep it a single coherent project, not a pile of one-off scripts.

**Stop and consider this part done when:** I can load the app, pick a rule (including at least one linear/additive GF(2) rule), watch it evolve in 3D, rotate the camera, and save/load a config. Polish beyond that is welcome but optional.

---

## Part 2: Bounded exploration — can any 3D CA rule expose prime structure?

### Context, so you don't re-derive this from scratch
Real CA-based prime generators (Fischer 1965, Korec 1997/1998, later small-state variants) are all
**1D and work by explicitly encoding a sieve of Eratosthenes** into the automaton's states and
transitions. Nobody has found a rule — 1D, 2D, or 3D — where prime structure emerges "for free"
from a simple local rule, and there's decent reason (computational irreducibility arguments) to
suspect it may not exist in any compact rule table. Naive brute-force search over 3D rule space is
not feasible and I don't want you to attempt it.

The one semi-promising angle: **linear/additive CA over GF(2) or GF(p)** are analyzable
algebraically (they're linear maps over a finite-dimensional vector space), rather than needing
brute-force simulation to understand their long-run behavior. Period, orbit structure, and rank can
be computed from the rule's transition matrix / associated polynomial instead of just simulated.
That's the one place a non-exhaustive, reasoned search is actually possible.

### What I want you to actually try (bounded)
1. Implement the linear/additive GF(2) rule class (you'll need this for the visualizer anyway —
   reuse it).
2. For a modest set of small, structured 3D additive rules (e.g. XOR of a small fixed neighbor
   offset pattern, on a toroidal grid of a few small sizes), compute or simulate:
   - The sequence of "generation numbers" at which some simple, fixed observable (e.g. total live
     cell count, or state of a fixed reference cell) changes / resets / hits a local extremum.
   - Compare that sequence against the actual list of primes below some small bound (e.g. first
     100–200 primes) using ordinary statistical comparison — not eyeballing.
3. If nothing shows above-chance correlation after this pass, **write up what you tried and why it
   didn't work, and stop.** Do not expand the search space, do not try "just one more rule family,"
   do not brute-force arbitrary non-linear rules "just in case."

### Hard stop conditions — follow these literally
Stop working on Part 2 and produce a short writeup if **any** of the following happens first:
- You've spent more than **2 hours of wall-clock working time** on Part 2 specifically.
- You've tested more than **~20 distinct rule configurations**.
- You find yourself wanting to brute-force search arbitrary (non-linear) rule space. That's a
  concrete sign to stop, not push through — it means the structured/algebraic approach didn't pan
  out and further effort is very unlikely to be worth the compute/credits.
- You've completed one full honest pass of step 1–2 above, regardless of outcome.

When you stop, write a short `PRIME_SEARCH_NOTES.md` covering: which rules you tried, what you
measured, what you found (almost certainly "no correlation"), and, if you have one, a one-paragraph
guess at why the algebraic structure didn't help. I'd genuinely rather have an honest "didn't find
anything, here's why" than a stretched-out search that eats credits chasing a very long shot.

### Explicit permission to give up
This part of the task is a long-shot experiment, not a spec. If your assessment at any point is
"this isn't going anywhere," you have my explicit permission to stop early, say so, and move on. I
will not be disappointed by a negative result — I will be annoyed by an open-ended search that
burns time and credits past the bounds above.

---

## Final deliverable checklist
- [ ] Working 3D CA visualizer app, runnable locally (include simple run instructions in a README).
- [ ] Rule editor supports both outer-totalistic and linear/additive GF(2) rules.
- [ ] `PRIME_SEARCH_NOTES.md` summarizing the bounded Part 2 attempt, however it turned out.
- [ ] Nothing left half-finished in a broken state — if a nice-to-have didn't make it, just omit it
      rather than leaving stubbed/broken code in the repo.
