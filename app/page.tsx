"use client";
import { useEffect, useRef, useState } from "react";
import {
  Genome, randomGenome, evolvePopulation, fitnessScore,
  describeGenome, genomeToJson, parseGenomeJson, mutate,
} from "../lib/evo";

type Obstacle = { x: number; type: "spike" | "drone"; w: number; h: number; passed: Set<number> };
type Bot = {
  g: Genome; y: number; vy: number; alive: boolean; ducking: boolean;
  cleared: number; diedAt: number; lane: number;
};

const W = 960, H = 420, GROUND = 352, BOT_X = 150;
const GEN_SECONDS = 40;

interface Stats {
  generation: number; alive: number; total: number; bestEver: number;
  lastBest: number; lastAvg: number; distance: number; speed: number;
  history: { gen: number; best: number; avg: number }[];
  champion: Genome | null; championFitness: number;
}

export default function Home() {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [running, setRunning] = useState(true);
  const [simSpeed, setSimSpeed] = useState(2);
  const [popSize, setPopSize] = useState(60);
  const [mutation, setMutation] = useState(0.25);
  const [difficulty, setDifficulty] = useState<"easy" | "normal" | "hard">("normal");
  const [msg, setMsg] = useState("");
  const [stats, setStats] = useState<Stats>({
    generation: 1, alive: 60, total: 60, bestEver: 0, lastBest: 0, lastAvg: 0,
    distance: 0, speed: 0, history: [], champion: null, championFitness: 0,
  });

  const sim = useRef({
    bots: [] as Bot[], obstacles: [] as Obstacle[], generation: 1,
    distance: 0, time: 0, spawnIn: 1.2, bestEver: 0,
    history: [] as Stats["history"], champion: null as Genome | null,
    championFitness: 0, lastBest: 0, lastAvg: 0, flash: "",
  });
  const cfg = useRef({ running, simSpeed, popSize, mutation, difficulty });
  cfg.current = { running, simSpeed, popSize, mutation, difficulty };

  function freshBots(genomes: Genome[]): Bot[] {
    return genomes.map((g, i) => ({
      g, y: 0, vy: 0, alive: true, ducking: false, cleared: 0, diedAt: 0,
      lane: (i % 7) - 3,
    }));
  }

  function reset(seedChampion?: Genome) {
    const s = sim.current;
    const n = cfg.current.popSize;
    let genomes = Array.from({ length: n }, () => randomGenome());
    if (seedChampion) {
      genomes[0] = seedChampion;
      for (let i = 1; i < Math.min(n, 16); i++) genomes[i] = mutate(seedChampion, 0.3);
    }
    s.bots = freshBots(genomes);
    s.obstacles = []; s.generation = 1; s.distance = 0; s.time = 0;
    s.spawnIn = 1.4; s.bestEver = 0; s.history = []; s.lastBest = 0; s.lastAvg = 0;
    s.champion = seedChampion ?? null; s.championFitness = 0; s.flash = "";
  }

  function nextGeneration() {
    const s = sim.current;
    const fitness = s.bots.map((b) =>
      fitnessScore(b.alive ? s.distance : b.diedAt, b.cleared, b.alive));
    const result = evolvePopulation(s.bots.map((b) => b.g), fitness, cfg.current.mutation);
    s.history = [...s.history.slice(-39),
      { gen: s.generation, best: Math.round(result.bestFitness), avg: Math.round(result.avgFitness) }];
    s.lastBest = Math.round(result.bestFitness);
    s.lastAvg = Math.round(result.avgFitness);
    if (result.bestFitness > s.bestEver) {
      s.bestEver = Math.round(result.bestFitness);
      s.champion = result.elite; s.championFitness = Math.round(result.bestFitness);
    }
    s.flash = `Generation ${s.generation} done — best fitness ${Math.round(result.bestFitness).toLocaleString()}. Breeding generation ${s.generation + 1}…`;
    s.generation += 1;
    // resize population if the user changed it
    let genomes = result.next;
    const want = cfg.current.popSize;
    while (genomes.length < want) genomes.push(mutate(result.elite, 0.4));
    genomes = genomes.slice(0, want);
    s.bots = freshBots(genomes);
    s.obstacles = []; s.distance = 0; s.time = 0; s.spawnIn = 1.4;
  }

  function step(dt: number) {
    const s = sim.current;
    const diff = cfg.current.difficulty;
    const baseSpeed = diff === "easy" ? 300 : diff === "hard" ? 430 : 360;
    const speed = baseSpeed + Math.min(260, s.time * 7) + (s.generation - 1) * 4;
    s.time += dt;
    s.distance += speed * dt;

    s.spawnIn -= dt;
    if (s.spawnIn <= 0) {
      const droneChance = diff === "easy" ? 0.3 : diff === "hard" ? 0.45 : 0.38;
      const type = Math.random() < droneChance ? "drone" : "spike";
      s.obstacles.push({
        x: W + 40, type,
        w: type === "spike" ? 26 + Math.random() * 22 : 44,
        h: type === "spike" ? 34 + Math.random() * 30 : 26,
        passed: new Set(),
      });
      const gap = diff === "easy" ? 1.5 : diff === "hard" ? 0.95 : 1.2;
      s.spawnIn = gap * (0.75 + Math.random() * 0.6) * (360 / speed) + 0.35;
    }
    s.obstacles.forEach((o) => (o.x -= speed * dt));
    s.obstacles = s.obstacles.filter((o) => o.x > -80);

    s.bots.forEach((b, bi) => {
      if (!b.alive) return;
      // find nearest obstacle ahead
      let nearest: Obstacle | null = null;
      for (const o of s.obstacles) {
        if (o.x + o.w > BOT_X - 10 && (!nearest || o.x < nearest.x)) nearest = o;
      }
      b.ducking = false;
      if (nearest) {
        const dist = nearest.x - BOT_X;
        if (nearest.type === "spike" && b.y === 0) {
          const trigger = b.g.jumpDistance + b.g.caution * (nearest.h - 34) * 1.6;
          if (dist <= trigger && dist > -10) b.vy = 780 * b.g.jumpPower;
        }
        if (nearest.type === "drone" && b.y === 0 && dist <= b.g.duckDistance && dist > -50) {
          b.ducking = true;
        }
      }
      if (b.vy !== 0 || b.y > 0) {
        b.y += b.vy * dt;
        b.vy -= 2100 * dt;
        if (b.y <= 0) { b.y = 0; b.vy = 0; }
      }
      // collisions + cleared counting
      const botH = b.ducking ? 22 : 40;
      const botTop = GROUND - b.y - botH;
      for (const o of s.obstacles) {
        const overlapX = o.x < BOT_X + 16 && o.x + o.w > BOT_X - 16;
        if (overlapX) {
          if (o.type === "spike") {
            if (b.y < o.h - 8) { b.alive = false; b.diedAt = s.distance; }
          } else {
            const droneBottom = GROUND - 34; // drone hovers; standing bot head hits it
            if (botTop < droneBottom && b.y < 60) { b.alive = false; b.diedAt = s.distance; }
          }
        }
        if (o.x + o.w < BOT_X - 16 && !o.passed.has(bi)) {
          o.passed.add(bi); b.cleared += 1;
        }
      }
    });

    const alive = s.bots.filter((b) => b.alive).length;
    if (alive === 0 || s.time >= GEN_SECONDS) nextGeneration();
    return { alive, speed };
  }

  function draw() {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    const s = sim.current;
    // sky
    const grad = ctx.createLinearGradient(0, 0, 0, H);
    grad.addColorStop(0, "#0b1026"); grad.addColorStop(0.7, "#141b3d"); grad.addColorStop(1, "#1b1440");
    ctx.fillStyle = grad; ctx.fillRect(0, 0, W, H);
    // stars / grid dots
    ctx.fillStyle = "rgba(148,163,255,0.5)";
    for (let i = 0; i < 60; i++) {
      const x = ((i * 173 - s.distance * 0.08) % W + W) % W;
      const y = (i * 67) % 240 + 12;
      ctx.fillRect(x, y, 2, 2);
    }
    // distant mountains
    ctx.fillStyle = "rgba(76,64,160,0.35)";
    ctx.beginPath(); ctx.moveTo(0, GROUND);
    for (let x = 0; x <= W; x += 40) {
      const y = GROUND - 60 - Math.abs(Math.sin((x + s.distance * 0.25) * 0.008)) * 90;
      ctx.lineTo(x, y);
    }
    ctx.lineTo(W, GROUND); ctx.closePath(); ctx.fill();
    // ground
    ctx.fillStyle = "#0e2a22"; ctx.fillRect(0, GROUND, W, H - GROUND);
    ctx.fillStyle = "#34d399"; ctx.fillRect(0, GROUND, W, 3);
    ctx.fillStyle = "rgba(52,211,153,0.35)";
    for (let x = -((s.distance * 1) % 48); x < W; x += 48) ctx.fillRect(x, GROUND + 14, 26, 3);

    // obstacles
    for (const o of s.obstacles) {
      if (o.type === "spike") {
        ctx.fillStyle = "#f43f5e";
        const spikes = Math.max(2, Math.round(o.w / 14));
        for (let i = 0; i < spikes; i++) {
          const sx = o.x + (o.w / spikes) * i;
          ctx.beginPath();
          ctx.moveTo(sx, GROUND); ctx.lineTo(sx + o.w / spikes / 2, GROUND - o.h);
          ctx.lineTo(sx + o.w / spikes, GROUND); ctx.closePath(); ctx.fill();
        }
      } else {
        const dy = GROUND - 34 - o.h + Math.sin(s.time * 6 + o.x * 0.02) * 3;
        ctx.fillStyle = "#f59e0b";
        ctx.beginPath(); ctx.ellipse(o.x + o.w / 2, dy + o.h / 2, o.w / 2, o.h / 2, 0, 0, Math.PI * 2); ctx.fill();
        ctx.fillStyle = "#111827";
        ctx.beginPath(); ctx.arc(o.x + o.w / 2 - 6, dy + o.h / 2, 4, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = "rgba(245,158,11,0.7)"; ctx.lineWidth = 3;
        ctx.beginPath(); ctx.moveTo(o.x + 2, dy - 4); ctx.lineTo(o.x + o.w - 2, dy - 4); ctx.stroke();
      }
    }

    // bots (dead ones fade as ghosts on the ground)
    const sorted = [...s.bots].sort((a, b) => Number(a.alive) - Number(b.alive));
    for (const b of sorted) {
      const x = BOT_X + b.lane * 7;
      const botH = b.ducking ? 22 : 40;
      const top = GROUND - b.y - botH;
      ctx.globalAlpha = b.alive ? 0.92 : 0.13;
      ctx.fillStyle = `hsl(${b.g.hue} 85% 62%)`;
      ctx.beginPath();
      const r = 9;
      ctx.roundRect(x - 16, top, 32, botH, r); ctx.fill();
      // eye
      ctx.fillStyle = "#0b1026";
      ctx.beginPath(); ctx.arc(x + 7, top + (b.ducking ? 9 : 14), 4.5, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = "#fff";
      ctx.beginPath(); ctx.arc(x + 8.5, top + (b.ducking ? 7.5 : 12.5), 1.6, 0, Math.PI * 2); ctx.fill();
      // feet
      if (b.alive && b.y === 0 && !b.ducking) {
        ctx.fillStyle = `hsl(${b.g.hue} 85% 45%)`;
        const stride = Math.sin(s.time * 18 + b.lane) * 6;
        ctx.fillRect(x - 12 + stride, GROUND - 5, 9, 5);
        ctx.fillRect(x + 3 - stride, GROUND - 5, 9, 5);
      }
      ctx.globalAlpha = 1;
    }

    // HUD
    ctx.fillStyle = "rgba(255,255,255,0.92)";
    ctx.font = "bold 20px system-ui, sans-serif";
    ctx.fillText(`Generation ${s.generation}`, 18, 34);
    ctx.font = "15px system-ui, sans-serif";
    ctx.fillStyle = "rgba(226,232,255,0.85)";
    const alive = s.bots.filter((b) => b.alive).length;
    ctx.fillText(`${alive} / ${s.bots.length} bots alive · distance ${Math.round(s.distance).toLocaleString()}`, 18, 58);
    if (s.flash) {
      ctx.fillStyle = "rgba(52,211,153,0.95)";
      ctx.font = "bold 15px system-ui, sans-serif";
      ctx.fillText(s.flash, 18, H - 16);
    }
  }

  useEffect(() => {
    reset();
    let raf = 0; let last = performance.now(); let statTimer = 0;
    const loop = (now: number) => {
      const dtReal = Math.min(0.05, (now - last) / 1000);
      last = now;
      let alive = sim.current.bots.filter((b) => b.alive).length;
      let speed = 0;
      if (cfg.current.running) {
        const steps = cfg.current.simSpeed;
        for (let i = 0; i < steps; i++) {
          const r = step(dtReal);
          alive = r.alive; speed = r.speed;
        }
      }
      draw();
      statTimer += dtReal;
      if (statTimer > 0.25) {
        statTimer = 0;
        const s = sim.current;
        setStats({
          generation: s.generation, alive, total: s.bots.length,
          bestEver: s.bestEver, lastBest: s.lastBest, lastAvg: s.lastAvg,
          distance: Math.round(s.distance), speed: Math.round(speed),
          history: s.history, champion: s.champion, championFitness: s.championFitness,
        });
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function copyChampion() {
    if (!stats.champion) { setMsg("No champion yet — let a generation finish first."); return; }
    navigator.clipboard.writeText(genomeToJson(stats.champion, stats.generation, stats.championFitness));
    setMsg("Champion genome copied as JSON. Paste it back any time to reseed evolution.");
  }
  function downloadChampion() {
    if (!stats.champion) { setMsg("No champion yet — let a generation finish first."); return; }
    const blob = new Blob([genomeToJson(stats.champion, stats.generation, stats.championFitness)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob); a.download = "evoforge-champion.json"; a.click();
    URL.revokeObjectURL(a.href);
  }
  function importChampion(text: string) {
    const g = parseGenomeJson(text);
    if (!g) { setMsg("That JSON is not a valid EvoForge genome."); return; }
    reset(g); setRunning(true);
    setMsg("Champion imported — evolution reseeded from its genome.");
  }

  const maxHist = Math.max(1, ...stats.history.map((h) => h.best));

  return (
    <main className="mx-auto max-w-6xl px-4 py-8">
      <header className="mb-6 text-center">
        <p className="text-sm font-semibold uppercase tracking-[0.3em] text-emerald-300">Genetic algorithm · live in your browser</p>
        <h1 className="mt-2 text-4xl font-extrabold sm:text-5xl">🧬 EvoForge</h1>
        <p className="mx-auto mt-3 max-w-2xl text-slate-300">
          Nobody programmed these bots to survive. Each one has a tiny random “brain” — when to jump,
          when to duck, how hard to hop. The survivors breed, mutate, and get smarter every generation.
          Watch evolution learn in real time.
        </p>
      </header>

      <div className="overflow-hidden rounded-2xl border border-indigo-400/30 shadow-2xl shadow-indigo-950/60">
        <canvas ref={canvasRef} width={W} height={H} className="block h-auto w-full" />
      </div>

      <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
        {[
          ["Generation", String(stats.generation)],
          ["Bots alive", `${stats.alive} / ${stats.total}`],
          ["Best fitness ever", stats.bestEver.toLocaleString()],
          ["Last gen best / avg", stats.lastBest ? `${stats.lastBest.toLocaleString()} / ${stats.lastAvg.toLocaleString()}` : "—"],
        ].map(([label, value]) => (
          <div key={label} className="rounded-xl border border-white/10 bg-white/5 p-4 text-center">
            <div className="text-2xl font-bold text-emerald-300">{value}</div>
            <div className="mt-1 text-xs uppercase tracking-wider text-slate-400">{label}</div>
          </div>
        ))}
      </div>

      <section className="mt-6 grid gap-4 lg:grid-cols-5">
        <div className="rounded-2xl border border-white/10 bg-white/5 p-5 lg:col-span-2">
          <h2 className="mb-4 text-lg font-bold">Evolution controls</h2>
          <div className="flex flex-wrap gap-2">
            <button onClick={() => setRunning(!running)} className="rounded-lg bg-emerald-500 px-4 py-2 font-semibold text-emerald-950 hover:bg-emerald-400">
              {running ? "⏸ Pause" : "▶ Resume"}
            </button>
            <button onClick={() => { reset(); setRunning(true); setMsg("Fresh random population. Evolution starts from zero."); }}
              className="rounded-lg bg-white/10 px-4 py-2 font-semibold hover:bg-white/20">↺ Restart evolution</button>
            {[1, 2, 4, 8].map((s) => (
              <button key={s} onClick={() => setSimSpeed(s)}
                className={`rounded-lg px-3 py-2 font-semibold ${simSpeed === s ? "bg-indigo-500 text-white" : "bg-white/10 hover:bg-white/20"}`}>
                {s}×
              </button>
            ))}
          </div>

          <label className="mt-5 block text-sm text-slate-300">
            Population size: <b className="text-white">{popSize}</b> bots
            <input type="range" min={20} max={150} step={10} value={popSize}
              onChange={(e) => setPopSize(Number(e.target.value))} className="mt-1 w-full accent-emerald-400" />
            <span className="text-xs text-slate-500">Applies from the next generation.</span>
          </label>

          <label className="mt-4 block text-sm text-slate-300">
            Mutation rate: <b className="text-white">{Math.round(mutation * 100)}%</b>
            <input type="range" min={0.02} max={0.8} step={0.01} value={mutation}
              onChange={(e) => setMutation(Number(e.target.value))} className="mt-1 w-full accent-emerald-400" />
            <span className="text-xs text-slate-500">Low = fine-tuning. High = wild experiments (and chaos).</span>
          </label>

          <div className="mt-4">
            <span className="text-sm text-slate-300">World difficulty</span>
            <div className="mt-2 flex gap-2">
              {(["easy", "normal", "hard"] as const).map((d) => (
                <button key={d} onClick={() => setDifficulty(d)}
                  className={`rounded-lg px-4 py-2 font-semibold capitalize ${difficulty === d ? "bg-rose-500 text-white" : "bg-white/10 hover:bg-white/20"}`}>
                  {d}
                </button>
              ))}
            </div>
          </div>
          {msg && <p className="mt-4 rounded-lg bg-emerald-400/10 p-3 text-sm text-emerald-200">{msg}</p>}
        </div>

        <div className="rounded-2xl border border-white/10 bg-white/5 p-5 lg:col-span-3">
          <h2 className="text-lg font-bold">Fitness over generations</h2>
          <p className="mb-3 text-sm text-slate-400">Best bot (emerald) vs average bot (indigo) each generation. Evolution should climb.</p>
          {stats.history.length === 0 ? (
            <p className="py-10 text-center text-slate-500">First generation still running — the chart appears when it ends.</p>
          ) : (
            <div className="flex h-40 items-end gap-1">
              {stats.history.map((h) => (
                <div key={h.gen} className="group relative flex flex-1 items-end gap-[2px]" title={`Gen ${h.gen}: best ${h.best}, avg ${h.avg}`}>
                  <div className="w-1/2 rounded-t bg-emerald-400" style={{ height: `${Math.max(3, (h.best / maxHist) * 100)}%` }} />
                  <div className="w-1/2 rounded-t bg-indigo-400/70" style={{ height: `${Math.max(3, (h.avg / maxHist) * 100)}%` }} />
                </div>
              ))}
            </div>
          )}

          <div className="mt-5 border-t border-white/10 pt-4">
            <h3 className="font-bold">🏆 Champion genome</h3>
            {stats.champion ? (
              <>
                <p className="mt-1 text-sm text-slate-300">
                  Fitness <b className="text-emerald-300">{stats.championFitness.toLocaleString()}</b> · {describeGenome(stats.champion)} ·
                  jumps at {Math.round(stats.champion.jumpDistance)}px, ducks at {Math.round(stats.champion.duckDistance)}px,
                  hop power {stats.champion.jumpPower.toFixed(2)}×
                </p>
                <div className="mt-3 flex flex-wrap gap-2">
                  <button onClick={copyChampion} className="rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold hover:bg-white/20">Copy genome JSON</button>
                  <button onClick={downloadChampion} className="rounded-lg bg-white/10 px-4 py-2 text-sm font-semibold hover:bg-white/20">Download .json</button>
                </div>
              </>
            ) : (
              <p className="mt-1 text-sm text-slate-400">No champion yet — the best bot of the first finished generation takes the crown.</p>
            )}
            <textarea
              placeholder="Paste a champion genome JSON here to reseed evolution from it…"
              className="mt-3 h-20 w-full rounded-lg border border-white/10 bg-black/30 p-3 text-sm text-slate-200 placeholder:text-slate-500"
              onPaste={(e) => {
                const text = e.clipboardData.getData("text");
                if (text.trim().startsWith("{")) { e.preventDefault(); importChampion(text); }
              }}
            />
          </div>
        </div>
      </section>

      <section className="mt-6 grid gap-4 sm:grid-cols-3">
        {[
          ["1 · Random brains", "Generation 1 is pure guesswork: every bot jumps and ducks at random distances. Most die fast — that's the point."],
          ["2 · Survival of the fittest", "Fitness = distance survived + obstacles cleared. The best bots are picked by tournament selection to become parents."],
          ["3 · Crossover + mutation", "Children mix their parents' genes, with random mutations. Small lucky tweaks compound — a few generations in, bots look trained."],
        ].map(([t, d]) => (
          <div key={t} className="rounded-2xl border border-white/10 bg-white/5 p-5">
            <h3 className="font-bold text-emerald-300">{t}</h3>
            <p className="mt-2 text-sm leading-relaxed text-slate-300">{d}</p>
          </div>
        ))}
      </section>

      <section className="mt-6 rounded-2xl border border-white/10 bg-white/5 p-5">
        <h2 className="text-lg font-bold">Try this</h2>
        <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-slate-300">
          <li>Run at <b>8× speed</b> for a minute — watch the fitness chart climb as generations turn over.</li>
          <li>Crank <b>mutation to 80%</b>: progress collapses. Drop it to <b>5%</b>: progress stalls. Evolution needs balance.</li>
          <li>Switch to <b>Hard</b> mid-run — a champion tuned for Easy suddenly looks mortal. New world, new selection pressure.</li>
          <li>Copy the champion genome, restart, then paste it back — evolution reseeds from your best bot.</li>
        </ul>
        <p className="mt-4 text-xs text-slate-500">
          Built with Next.js, TypeScript and Canvas. The genetic algorithm (tournament selection, crossover,
          mutation, elitism) runs entirely in your browser — no servers, no API keys, nothing uploaded.
        </p>
      </section>

      <footer className="py-8 text-center text-sm text-slate-500">
        EvoForge · Day 50 of building in public · Genetic algorithms, visualised
      </footer>
    </main>
  );
}
