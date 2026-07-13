# Prime-Structure Search Notes (Part 2, bounded)

**TL;DR: negative result, as expected.** No above-chance prime correlation exists in any of the
18 additive GF(2) rule configurations tested. Every statistically "significant" overlap with the
primes is fully explained by the orbits being short-periodic and primes avoiding small divisors —
i.e. the tests rediscovered "primes are odd" and "primes aren't multiples of 3", nothing more.
Search stopped after one full pass, per the agreed hard-stop conditions (~15 minutes of wall
time, 18 of the ≤20 config budget).

## What was tried

Script: [`scripts/prime-search.mjs`](scripts/prime-search.mjs) (plain Node, mirrors the
visualizer's `stepLinear` in `src/ca/engine.ts`). Run with `node scripts/prime-search.mjs`.

- **Rule class:** linear/additive CA over GF(2) — next state = XOR of a fixed offset set —
  because these are the one family where long-run behavior is algebraically analyzable rather
  than brute-force territory.
- **Rules (6):** XOR of face neighbors; faces + self; full Moore-26; Moore-26 + self; the three
  positive axis shifts (`axes3`, a 3D rule-90 analog); axes3 + self (rule-150 analog).
- **Grids (3):** toroidal 5³, 7³, 8³ (odd prime, odd prime, power of two — deliberately different
  arithmetic character). 6 × 3 = **18 configs**.
- **Protocol:** single center-cell seed, T = 1250 generations (covers the first 204 primes).
  Observables, all fixed in advance:
  1. `refOn` — generations where the seed cell is ON,
  2. `popMax` — strict local maxima of total population,
  3. `popUp` — strict population increases.
- **Test:** overlap of each event set with primes ≤ 1250 under a hypergeometric null, two-sided
  z-test; Bonferroni threshold |z| ≥ 3.31 for α = 0.05 over the 54 tests.

## What was found

Fifteen of 54 tests exceeded the Bonferroni threshold — and every one of them is an artifact of
short periodicity, not prime structure:

| Signal | What the event set actually was | Why it "correlates" |
|---|---|---|
| z = +15.5 (`popUp`, three configs at 8³) | exactly the odd generations (624 of 1249) | all primes except 2 are odd |
| z = −10.9 (`popUp`/`popMax`, three rules at 5³) | exactly the multiples of 3 | primes avoid multiples of 3 |
| z = ±6.1 (`refOn`, axes3 rules at 7³) | multiples of 7, or their complement | primes avoid multiples of 7 |
| z = +9.0, +5.0, −5.9, … | unions of residue classes mod the orbit period | same story |

The root cause is visible in the cycle-detection column of the script output: **every single
orbit fell into a cycle of period 3–15 within the first few generations** (period 3 or 15 on 5³,
period 7 on 7³, period 4 or 8 — or outright extinction, by nilpotency — on 8³). A periodic event
set is a union of residue classes, and the only way a union of residue classes mod p can beat
chance against the primes is by including or excluding the classes divisible by small factors.
That is information about divisibility by 2, 3, and 7 — not about primality.

Configs where the pattern simply died (8³ non-self rules: the map is nilpotent on a
power-of-two torus, everything cancels over GF(2) by generation 4–16) produced empty or
near-empty event sets and z ≈ 0.

## Why the algebraic angle didn't help (one-paragraph guess)

A linear CA's global update is a linear map A over GF(2)^(N³), so every orbit is eventually
periodic with period equal to the multiplicative order of A on the orbit — a quantity determined
by the factorization of x^N − 1 over GF(2), i.e. by the *grid size*, not by anything that could
encode a sieve. Any fixed observable of such an orbit (population, a reference cell, extrema) is
therefore an eventually periodic sequence, and the primes are provably not eventually periodic —
their density decays like 1/ln t, while any periodic event set has constant density. So the best
any additive rule can ever do against the primes is match residue classes (primes are odd, avoid
multiples of 3, …), which is exactly — and only — what the experiment found. Larger grids would
stretch the periods into the hundreds without changing this: the obstruction is structural, not a
matter of search breadth. This is consistent with the literature: the CA prime generators that do
exist (Fischer 1965, Korec 1997/98) work by explicitly wiring a sieve of Eratosthenes into a 1D
automaton's transition table, not by prime structure emerging from a simple local rule.

## Where it stopped

Hard-stop condition met: one full honest pass of the planned protocol, all 18 configs, no
above-chance signal beyond divisibility artifacts. Not continued into non-linear rule space —
that's brute force with no analyzable structure, which was the agreed sign to stop.
