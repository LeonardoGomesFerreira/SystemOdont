import type { ReactNode } from "react";
import { cn } from "@/utils/classes";

/** Mini desenho de um símbolo da legenda (mesmo traço do mapa). */
function Simbolo({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={cn("size-4 shrink-0", className)} aria-hidden>
      {children}
    </svg>
  );
}

const ITENS: { rotulo: string; desenho: ReactNode }[] = [
  { rotulo: "Extração", desenho: <path d="M3 3 L13 13 M13 3 L3 13" className="stroke-perigo" strokeWidth={2.2} strokeLinecap="round" /> },
  { rotulo: "Canal", desenho: <><path d="M5 15 C5 8 7 2 8 1 C9 2 11 8 11 15 Z" className="fill-white/6 stroke-borda-forte" strokeWidth={0.8} /><path d="M8 13 L8 4" className="stroke-perigo" strokeWidth={2} strokeLinecap="round" /></> },
  { rotulo: "Coroa", desenho: <path d="M3 4 C2 8 3 12 5 14 L11 14 C13 12 14 8 13 4 Z" className="fill-info/35 stroke-info" strokeWidth={1.4} /> },
  { rotulo: "Implante", desenho: <path d="M6 15 L6 4 L8 2 L10 4 L10 15 M4.5 6 H11.5 M4.5 9 H11.5 M4.5 12 H11.5" className="fill-none stroke-info" strokeWidth={1.3} strokeLinecap="round" /> },
  { rotulo: "Fratura", desenho: <path d="M1.5 7 L5 11 L8 5 L11 11 L14.5 7" className="fill-none stroke-perigo" strokeWidth={1.8} strokeLinejoin="round" strokeLinecap="round" /> },
  { rotulo: "Prótese / ponte", desenho: <path d="M1 8 H15" className="stroke-info" strokeWidth={3} strokeLinecap="round" /> },
  { rotulo: "Selante", desenho: <><rect x="2" y="2" width="12" height="12" rx="2" fill="url(#hachura-planejado)" className="stroke-borda-forte" strokeWidth={0.8} /></> },
  { rotulo: "Ausente", desenho: <rect x="3" y="3" width="10" height="10" rx="2.5" className="fill-none stroke-texto-apagado" strokeDasharray="2 2" strokeWidth={1.2} /> },
  { rotulo: "Ainda vai nascer", desenho: <circle cx="8" cy="8" r="3" className="fill-sucesso/70" /> },
  { rotulo: "Tem anotação", desenho: <circle cx="8" cy="8" r="3" className="fill-ouro" /> },
];

/** Legenda do odontograma com os mesmos desenhos do mapa. */
export function LegendaOdontograma() {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-borda pt-3 text-[11.5px] text-texto-suave">
      <span className="inline-flex items-center gap-1.5 font-semibold">
        <span className="size-2.5 rounded-sm bg-perigo" /> A fazer
      </span>
      <span className="inline-flex items-center gap-1.5 font-semibold">
        <span className="size-2.5 rounded-sm bg-info" /> Feito / existente
      </span>
      <span className="h-4 w-px bg-borda" aria-hidden />
      {ITENS.map((item) => (
        <span key={item.rotulo} className="inline-flex items-center gap-1.5">
          <Simbolo>{item.desenho}</Simbolo>
          {item.rotulo}
        </span>
      ))}
      <span className="ml-auto hidden text-texto-apagado 2xl:inline">Arraste para marcar vários · 1–0 escolhe · F alterna · Ctrl+Z desfaz</span>
    </div>
  );
}
