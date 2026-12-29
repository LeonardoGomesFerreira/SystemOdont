import type { ReactNode } from "react";
import { cn } from "@/utils/classes";
import { SinalEstado } from "./SinalEstado";

/** Mini desenho de um símbolo da legenda (mesmo traço do mapa). */
function Simbolo({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <svg viewBox="0 0 16 16" className={cn("size-4 shrink-0", className)} aria-hidden>
      {children}
    </svg>
  );
}

/** Cada condição com a sua cor e o seu desenho (os mesmos do mapa). */
const CONDICOES_LEGENDA: { rotulo: string; desenho: ReactNode }[] = [
  { rotulo: "Cárie", desenho: <rect x="2.5" y="2.5" width="11" height="11" rx="2.5" className="fill-cond-carie" /> },
  { rotulo: "Restauração", desenho: <rect x="2.5" y="2.5" width="11" height="11" rx="2.5" className="fill-cond-restauracao" /> },
  { rotulo: "Selante", desenho: <rect x="2.5" y="2.5" width="11" height="11" rx="2.5" className="fill-cond-selante" /> },
  { rotulo: "Endodontia", desenho: <><path d="M5 15 C5 8 7 2 8 1 C9 2 11 8 11 15 Z" className="fill-white/6 stroke-borda-forte" strokeWidth={0.8} /><path d="M8 13 L8 4" className="stroke-cond-endodontia" strokeWidth={2} strokeLinecap="round" /></> },
  { rotulo: "Prótese", desenho: <path d="M3 4 C2 8 3 12 5 14 L11 14 C13 12 14 8 13 4 Z" className="fill-cond-protese/30 stroke-cond-protese" strokeWidth={1.4} /> },
  { rotulo: "Implante", desenho: <path d="M6 15 L6 4 L8 2 L10 4 L10 15 M4.5 6 H11.5 M4.5 9 H11.5 M4.5 12 H11.5" className="fill-none stroke-cond-implante" strokeWidth={1.3} strokeLinecap="round" /> },
  { rotulo: "Ausente", desenho: <rect x="3" y="3" width="10" height="10" rx="2.5" className="fill-none stroke-cond-ausente" strokeDasharray="2 2" strokeWidth={1.2} /> },
  { rotulo: "Extração", desenho: <path d="M3 3 L13 13 M13 3 L3 13" className="stroke-cond-extracao" strokeWidth={2.2} strokeLinecap="round" /> },
  { rotulo: "Procedimento", desenho: <><rect x="3" y="3" width="10" height="10" rx="2.5" className="fill-cond-procedimento" /><path d="M8 5.5 V10.5 M5.5 8 H10.5" className="stroke-white" strokeWidth={1.5} strokeLinecap="round" /></> },
];

function Grupo({ titulo, children }: { titulo: string; children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5">
      <span className="text-[10px] font-bold tracking-[0.14em] text-texto-apagado uppercase">{titulo}</span>
      {children}
    </div>
  );
}

/** Legenda do odontograma em três partes: estado, condições e símbolos. */
export function LegendaOdontograma() {
  return (
    <div className="space-y-2 border-t border-borda pt-3 text-[11.5px] text-texto-suave">
      <div className="flex flex-wrap items-center gap-x-6 gap-y-2">
        <Grupo titulo="Estado">
          <span className="inline-flex items-center gap-1.5 font-semibold text-texto">
            <SinalEstado estado="planejado" /> A fazer
          </span>
          <span className="inline-flex items-center gap-1.5 font-semibold text-texto">
            <SinalEstado estado="realizado" /> Feito
          </span>
        </Grupo>
        <Grupo titulo="Desenho">
          <span className="inline-flex items-center gap-1.5" title="Na cor da condição">
            <Simbolo>
              <rect x="2.5" y="2.5" width="11" height="11" rx="2.5" className="fill-texto-suave" />
            </Simbolo>
            Cheio = feito
          </span>
          <span className="inline-flex items-center gap-1.5" title="Na cor da condição">
            <Simbolo>
              <defs>
                <pattern id="legenda-a-fazer" width="3.5" height="3.5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
                  <line x1="0" y1="0" x2="0" y2="3.5" strokeWidth="1.8" className="stroke-texto-suave" />
                </pattern>
              </defs>
              <rect x="2.5" y="2.5" width="11" height="11" rx="2.5" fill="url(#legenda-a-fazer)" className="stroke-texto-suave" strokeDasharray="2.4 1.6" strokeWidth={1} />
            </Simbolo>
            Listrado / tracejado = a fazer
          </span>
          <span className="inline-flex items-center gap-1.5">
            <Simbolo>
              <rect x="4" y="2.5" width="8" height="11" rx="1.6" className="fill-white/8 stroke-texto-suave" strokeWidth={1} />
              <path d="M6 6 H10 M6 8.5 H10 M6 11 H8.5" className="stroke-texto-suave" strokeWidth={1} strokeLinecap="round" />
            </Simbolo>
            Observação
          </span>
        </Grupo>
      </div>
      <Grupo titulo="Condições">
        {CONDICOES_LEGENDA.map((item) => (
          <span key={item.rotulo} className="inline-flex items-center gap-1.5">
            <Simbolo>{item.desenho}</Simbolo>
            {item.rotulo}
          </span>
        ))}
        <span className="ml-auto hidden text-texto-apagado 2xl:inline">Arraste para marcar vários · 1–9 escolhe · F alterna · Ctrl+Z desfaz</span>
      </Grupo>
    </div>
  );
}
