import { motion } from "motion/react";
import { Check } from "lucide-react";
import { cn } from "@/utils/classes";

interface ProgressoEtapasProps {
  etapas: readonly string[];
  atual: number;
}

const SUAVE = [0.22, 1, 0.36, 1] as const;

/** Linha de etapas do cadastro: bolinhas numeradas ligadas por uma barra que enche. */
export function ProgressoEtapas({ etapas, atual }: ProgressoEtapasProps) {
  return (
    <ol className="flex items-start">
      {etapas.map((nome, indice) => {
        const feita = indice < atual;
        const ativa = indice === atual;
        return (
          <li key={nome} className={cn("flex items-start", indice < etapas.length - 1 && "flex-1")}>
            <div className="flex w-16 flex-col items-center gap-1.5">
              <motion.span
                className={cn(
                  "grid size-7 place-items-center rounded-full text-xs font-bold transition-colors duration-300",
                  feita && "bg-linear-to-br from-ouro to-ouro-escuro text-fundo",
                  ativa && "bg-ouro/15 text-ouro ring-2 ring-ouro",
                  !feita && !ativa && "bg-white/6 text-texto-apagado ring-1 ring-white/10",
                )}
                animate={ativa ? { scale: [1, 1.12, 1] } : { scale: 1 }}
                transition={{ duration: 0.4 }}
              >
                {feita ? <Check className="size-3.5" strokeWidth={3} aria-hidden /> : indice + 1}
              </motion.span>
              <span
                className={cn(
                  "text-center text-[10.5px] leading-tight font-medium transition-colors",
                  ativa ? "text-texto" : "text-texto-apagado",
                )}
              >
                {nome}
              </span>
            </div>

            {indice < etapas.length - 1 && (
              <div className="mt-3.5 h-0.5 flex-1 overflow-hidden rounded-full bg-white/8">
                <motion.div
                  className="h-full rounded-full bg-linear-to-r from-ouro to-ciano"
                  initial={false}
                  animate={{ width: feita ? "100%" : "0%" }}
                  transition={{ duration: 0.45, ease: SUAVE }}
                />
              </div>
            )}
          </li>
        );
      })}
    </ol>
  );
}
