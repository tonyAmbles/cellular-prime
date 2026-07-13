/** Sieve of Eratosthenes: flags[i] = 1 if i is prime, for i in [0, n). */
export function primeFlags(n: number): Uint8Array {
  const flags = new Uint8Array(n);
  if (n > 2) flags.fill(1, 2);
  for (let p = 2; p * p < n; p++) {
    if (!flags[p]) continue;
    for (let q = p * p; q < n; q += p) flags[q] = 0;
  }
  return flags;
}
