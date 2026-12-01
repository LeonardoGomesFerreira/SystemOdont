import { motion } from "motion/react";
import type { LucideIcon } from "lucide-react";
import { cn } from "@/utils/classes";
import { formatarReais } from "@/utils/dinheiro";

const SUAVE = [0.22, 1, 0.36, 1] as const;

export interface FatiaDistribuicao {
  id: string;
  rotulo: string;
  icone: LucideIcon;
  valor: number;
}

interface DistribuicaoProps {
  titulo: string;
  subtitulo: string;
  icone: LucideIcon;
  /** Cor da bolinha do título (ex.: "bg-perigo/12 text-perigo"). */
  cor: string;
  /** Cor das barras (uma só, a mesma da série no gráfico). */
  barra: string;
  itens: FatiaDistribuicao[];
  vazio: string;
  /** Valores do período anterior (por id): mostra se subiu ou desceu. */
  anterior?: Map<string, number>;
  /** Despesa: subir é ruim (fica vermelho). */
  subirEhRuim?: boolean;
}

/** Ranking em barras horizontais: onde o dinheiro foi (ou por onde entrou). */
export function Distribuicao({ titulo, subtitulo, icone: Icone, cor, barra, itens, vazio, anterior, subirEhRuim = false }: DistribuicaoProps) {
  const ordenados = [...itens].filter((item) => item.valor > 0).sort((a, b) => b.valor - a.valor);
  const total = ordenados.reduce((soma, item) => soma + item.valor, 0);
  const maior = ordenados[0]?.valor ?? 1;

  return (
    <section className="min-w-0 rounded-3xl border border-borda bg-superficie/60 p-4 sm:p-5">
      <div className="flex items-start gap-3">
        <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", cor)}>
          <Icone className="size-4.5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold">{titulo}</h3>
          <p className="text-xs text-texto-suave">{subtitulo}</p>
        </div>
        {total > 0 && <span className="shrink-0 text-[13px] font-bold tabular-nums">{formatarReais(total)}</span>}
      </div>

      {ordenados.length === 0 ? (
        <p className="mt-6 mb-3 text-center text-[12.5px] text-texto-apagado">{vazio}</p>
      ) : (
        <ul className="mt-4 space-y-3">
          {ordenados.slice(0, 6).map((item, indice) => {
            const ItemIcone = item.icone;
            const porcento = Math.round((item.valor / total) * 100);
            const antes = anterior?.get(item.id) ?? 0;
            const mudanca = anterior && antes > 0 ? Math.round(((item.valor - antes) / antes) * 100) : null;
            const ruim = mudanca !== null && mudanca !== 0 && (mudanca > 0) === subirEhRuim;
            return (
              <li key={item.id}>
                <div className="mb-1 flex items-center gap-2 text-[12.5px]">
                  <ItemIcone className="size-3.5 shrink-0 text-texto-apagado" />
                  <span className="min-w-0 flex-1 truncate text-texto-suave">{item.rotulo}</span>
                  {anterior && (
                    <span
                      title={antes > 0 ? `Antes: ${formatarReais(antes)}` : "Não teve no período anterior"}
                      className={cn("rounded-full px-1.5 text-[10.5px] font-semibold tabular-nums", mudanca === null ? "bg-white/5 text-texto-apagado" : mudanca === 0 ? "text-texto-apagado" : ruim ? "bg-perigo/10 text-perigo" : "bg-sucesso/10 text-sucesso")}
                    >
                      {mudanca === null ? "novo" : mudanca === 0 ? "=" : `${mudanca > 0 ? "▲" : "▼"} ${Math.abs(mudanca)}%`}
                    </span>
                  )}
                  <span className="text-[11.5px] text-texto-apagado tabular-nums">{porcento}%</span>
                  <span className="w-24 text-right font-semibold tabular-nums">{formatarReais(item.valor)}</span>
                </div>
                <div className="h-1.5 overflow-hidden rounded-full bg-white/5">
                  <motion.div
                    className={cn("h-full rounded-full", barra)}
                    initial={{ width: 0 }}
                    animate={{ width: `${(item.valor / maior) * 100}%` }}
                    transition={{ duration: 0.7, delay: indice * 0.06, ease: SUAVE }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
