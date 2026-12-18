# 🧬 EvoForge — Evolve AI Creatures in Your Browser

**Live demo:** https://evoforge-dilawars-projects-825d5766.vercel.app/

Nobody programmed these bots to survive. Each bot has a tiny random "brain" (a genome):
when to jump, how hard to hop, when to duck under drones. The survivors breed,
their genes cross over and mutate, and generation by generation the population
learns to survive — a real genetic algorithm running live on canvas.

## Features

- **Live evolution** — up to 150 bots per generation, spikes to jump, drones to duck
- **Real genetic algorithm** — tournament selection, crossover, mutation, elitism
- **Fitness chart** — best vs average fitness across generations
- **Controls** — simulation speed (1×–8×), population size, mutation rate, difficulty
- **Champion genome** — copy/download the best bot's genome as JSON, paste it back to reseed evolution
- **Zero backend** — everything runs client-side, no API keys, nothing uploaded

## Tech stack

- Next.js 14 (App Router) + React 18
- TypeScript
- Tailwind CSS
- Canvas 2D for the simulation

## Run locally

```bash
npm install
npm run dev
```

Then open http://localhost:3000.

## How it works

Each genome has five genes: `jumpDistance`, `jumpPower`, `duckDistance`, `caution`, and `hue`.
Fitness = distance survived + 120 per obstacle cleared (+500 for surviving a whole generation).
The champion is preserved exactly (elitism); the rest of the next generation is bred by
tournament selection, blended crossover, and gaussian-style mutation. See `lib/evo.ts`.

Built as part of a daily build-in-public portfolio series.
