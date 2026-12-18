import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "EvoForge — Evolve AI Creatures in Your Browser",
  description: "Watch a population of AI bots learn to survive through evolution: genetic algorithm with selection, crossover and mutation, live on canvas. Free, no sign-up.",
  keywords: ["genetic algorithm","evolution simulation","AI","machine learning","neuroevolution"],
  openGraph: { title: "EvoForge — Nobody programmed these bots to survive", description: "Genetic algorithm lab: bots evolve smarter every generation, live in your browser.", type: "website" },
};
export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (<html lang="en"><body className="bg-[#0a0a14] text-slate-100 antialiased">{children}</body></html>);
}
