// EvoForge core: genomes, selection, crossover, mutation, fitness.
// A genome is the tiny "brain" of one bot: when to jump, how hard,
// when to duck, and how cautious it is. Evolution does the rest.

export interface Genome {
  jumpDistance: number; // px before a spike where it decides to jump (40..320)
  jumpPower: number; // upward velocity strength (0.7..1.5)
  duckDistance: number; // px before a drone where it ducks (30..300)
  caution: number; // 0..1, earlier reactions for tall obstacles
  hue: number; // colour gene 0..360
}

export const GENE_RANGES: Record<keyof Genome, [number, number]> = {
  jumpDistance: [40, 320],
  jumpPower: [0.7, 1.5],
  duckDistance: [30, 300],
  caution: [0, 1],
  hue: [0, 360],
};

export function clamp(v: number, lo: number, hi: number) {
  return Math.min(hi, Math.max(lo, v));
}

export function randomGenome(rng: () => number = Math.random): Genome {
  return {
    jumpDistance: 40 + rng() * 280,
    jumpPower: 0.7 + rng() * 0.8,
    duckDistance: 30 + rng() * 270,
    caution: rng(),
    hue: Math.floor(rng() * 360),
  };
}

export function mutate(g: Genome, rate: number, rng: () => number = Math.random): Genome {
  const out = { ...g };
  (Object.keys(GENE_RANGES) as (keyof Genome)[]).forEach((k) => {
    if (rng() < rate) {
      const [lo, hi] = GENE_RANGES[k];
      const span = hi - lo;
      // gaussian-ish nudge (average of 3 uniforms), occasionally a big jump
      const nudge = ((rng() + rng() + rng()) / 3 - 0.5) * span * (rng() < 0.08 ? 0.9 : 0.35);
      out[k] = clamp(out[k] + nudge, lo, hi);
    }
  });
  return out;
}

export function crossover(a: Genome, b: Genome, rng: () => number = Math.random): Genome {
  const pick = (x: number, y: number) => (rng() < 0.5 ? x : y);
  // blend numeric genes sometimes so children can land between parents
  const blend = (x: number, y: number) => (rng() < 0.35 ? x + (y - x) * rng() : pick(x, y));
  return {
    jumpDistance: blend(a.jumpDistance, b.jumpDistance),
    jumpPower: blend(a.jumpPower, b.jumpPower),
    duckDistance: blend(a.duckDistance, b.duckDistance),
    caution: blend(a.caution, b.caution),
    hue: pick(a.hue, b.hue),
  };
}

/** Tournament selection: sample k, keep the fittest. */
export function tournament(
  pop: Genome[],
  fitness: number[],
  k: number,
  rng: () => number = Math.random
): Genome {
  let best = Math.floor(rng() * pop.length);
  for (let i = 1; i < k; i++) {
    const idx = Math.floor(rng() * pop.length);
    if (fitness[idx] > fitness[best]) best = idx;
  }
  return pop[best];
}

export interface EvolveResult {
  next: Genome[];
  bestIndex: number;
  bestFitness: number;
  avgFitness: number;
  elite: Genome;
}

/** Build the next generation: keep the elite, breed the rest. */
export function evolvePopulation(
  pop: Genome[],
  fitness: number[],
  mutationRate: number,
  rng: () => number = Math.random
): EvolveResult {
  const n = pop.length;
  let bestIndex = 0;
  for (let i = 1; i < n; i++) if (fitness[i] > fitness[bestIndex]) bestIndex = i;
  const avgFitness = fitness.reduce((s, f) => s + f, 0) / Math.max(1, n);
  const elite = { ...pop[bestIndex] };
  const next: Genome[] = [{ ...elite }];
  // second slot: a lightly mutated clone of the champion
  if (n > 1) next.push(mutate(elite, Math.min(0.6, mutationRate * 0.7), rng));
  while (next.length < n) {
    const p1 = tournament(pop, fitness, 4, rng);
    const p2 = tournament(pop, fitness, 4, rng);
    next.push(mutate(crossover(p1, p2, rng), mutationRate, rng));
  }
  return { next, bestIndex, bestFitness: fitness[bestIndex], avgFitness, elite };
}

/** Fitness rewards surviving distance and cleared obstacles. */
export function fitnessScore(distance: number, cleared: number, survivedWholeGen: boolean) {
  return Math.round(distance + cleared * 120 + (survivedWholeGen ? 500 : 0));
}

export function describeGenome(g: Genome): string {
  const jump = g.jumpDistance < 110 ? "last-second jumper" : g.jumpDistance < 200 ? "balanced jumper" : "early jumper";
  const duck = g.duckDistance < 90 ? "cool under drones" : g.duckDistance < 190 ? "steady ducker" : "ducks from far away";
  const power = g.jumpPower > 1.25 ? "huge hops" : g.jumpPower > 0.95 ? "springy hops" : "small hops";
  return `${jump}, ${duck}, ${power}`;
}

export function genomeToJson(g: Genome, generation: number, fitness: number) {
  return JSON.stringify({ app: "EvoForge", generation, fitness, genome: g }, null, 2);
}

export function parseGenomeJson(text: string): Genome | null {
  try {
    const data = JSON.parse(text);
    const g = data.genome ?? data;
    const keys = Object.keys(GENE_RANGES) as (keyof Genome)[];
    for (const k of keys) if (typeof g[k] !== "number" || Number.isNaN(g[k])) return null;
    const out = {} as Genome;
    keys.forEach((k) => {
      const [lo, hi] = GENE_RANGES[k];
      out[k] = clamp(g[k], lo, hi);
    });
    return out;
  } catch {
    return null;
  }
}
