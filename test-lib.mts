import { randomGenome, mutate, crossover, evolvePopulation, fitnessScore, parseGenomeJson, genomeToJson, GENE_RANGES } from "./lib/evo.ts";
let pass=0, fail=0; const ok=(c:boolean,n:string)=>{c?pass++:(fail++,console.log("FAIL",n))};
// seeded rng
let seed=42; const rng=()=>{seed=(seed*1103515245+12345)%2147483648;return seed/2147483648};
for(let i=0;i<200;i++){const g=randomGenome(rng); for(const k of Object.keys(GENE_RANGES) as any[]){const [lo,hi]=GENE_RANGES[k as keyof typeof GENE_RANGES]; if(g[k as keyof typeof g]<lo||g[k as keyof typeof g]>hi) ok(false,"range "+k)}}
ok(true,"genomes in range");
const g=randomGenome(rng); const m0=mutate(g,0,rng); ok(JSON.stringify(m0)===JSON.stringify(g),"zero mutation = clone");
for(let i=0;i<200;i++){const m=mutate(g,1,rng); for(const k of Object.keys(GENE_RANGES) as any[]){const [lo,hi]=GENE_RANGES[k as keyof typeof GENE_RANGES]; if(m[k as keyof typeof m]<lo||m[k as keyof typeof m]>hi) ok(false,"mut range")}}
ok(true,"mutation stays in range");
const a=randomGenome(rng), b=randomGenome(rng), c=crossover(a,b,rng);
ok(c.hue===a.hue||c.hue===b.hue,"crossover hue from parent");
ok(fitnessScore(1000,5,false)===1600,"fitness math");
ok(fitnessScore(1000,5,true)===2100,"fitness survivor bonus");
const pop=Array.from({length:30},()=>randomGenome(rng));
const fit=pop.map((_,i)=>i*10);
const r=evolvePopulation(pop,fit,0.25,rng);
ok(r.next.length===30,"population size preserved");
ok(r.bestIndex===29 && r.bestFitness===290,"best found");
ok(JSON.stringify(r.next[0])===JSON.stringify(pop[29]),"elite preserved exactly");
ok(Math.abs(r.avgFitness-145)<0.01,"avg fitness");
const json=genomeToJson(pop[3],7,1234); const back=parseGenomeJson(json);
ok(!!back && Math.abs(back!.jumpDistance-pop[3].jumpDistance)<1e-9,"genome json roundtrip");
ok(parseGenomeJson("not json")===null,"bad json rejected");
ok(parseGenomeJson('{"genome":{"jumpDistance":"x"}}')===null,"bad genome rejected");
// evolution improves a toy problem: fitness = closeness of jumpDistance to 180
let p2=Array.from({length:60},()=>randomGenome(rng));
const fitOf=(pop:any[])=>pop.map(g=>1000-Math.abs(g.jumpDistance-180)*3);
const firstBest=Math.max(...fitOf(p2));
for(let gen=0;gen<25;gen++){p2=evolvePopulation(p2,fitOf(p2),0.25,rng).next}
const lastBest=Math.max(...fitOf(p2));
console.log("toy evolution best:",firstBest.toFixed(0),"->",lastBest.toFixed(0));
ok(lastBest>firstBest,"evolution improves fitness over generations");
ok(lastBest>940,"evolution gets close to optimum");
console.log(`${pass} passed, ${fail} failed`); if(fail)process.exit(1);
