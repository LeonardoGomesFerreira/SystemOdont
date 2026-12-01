import { motion } from "motion/react";
import { MousePointer2 } from "lucide-react";
import { CONDICAO_POR_ID, CONDICOES, ESTADOS, type CondicaoId, type Denticao, type Estado } from "@/constants/odontograma";
import { cn } from "@/utils/classes";

const SUAVE = [0.22, 1, 0.36, 1] as const;

/** Atalhos de teclado das ferramentas: 1..9 e 0. */
export const TECLAS_FERRAMENTAS = ["1", "2", "3", "4", "5", "6", "7", "8", "9", "0"];

interface BarraFerramentasProps {
  ferramenta: CondicaoId | null;
  estado: Estado;
  denticao: Denticao;
  aoFerramenta: (ferramenta: CondicaoId | null) => void;
  aoEstado: (estado: Estado) => void;
  aoDenticao: (denticao: Denticao) => void;
}

/** Barra de cima: "pincéis" (condições), a fazer/feito e o tipo de dentição. */
export function BarraFerramentas({ ferramenta, estado, denticao, aoFerramenta, aoEstado, aoDenticao }: BarraFerramentasProps) {
  const semEstado = ferramenta !== null && CONDICAO_POR_ID.get(ferramenta)?.semEstado;

  return (
    <div className="space-y-3 rounded-2xl border border-borda bg-superficie/80 p-3 backdrop-blur-sm">
      {/* Condições */}
      <div className="flex flex-wrap items-center gap-1.5">
        <button
          type="button"
          onClick={() => aoFerramenta(null)}
          aria-pressed={ferramenta === null}
          title="Só selecionar dentes (Esc)"
          className={cn(
            "inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-[12.5px] font-semibold transition",
            ferramenta === null ? "border-ouro/40 bg-ouro/12 text-ouro" : "border-borda bg-white/3 text-texto-suave hover:border-borda-forte hover:text-texto",
          )}
        >
          <MousePointer2 className="size-4" /> Selecionar
        </button>
        <span className="mx-1 h-6 w-px bg-borda" aria-hidden />
        {CONDICOES.map((condicao, indice) => {
          const Icone = condicao.icone;
          const ativa = ferramenta === condicao.id;
          const visual = ESTADOS[condicao.semEstado ? "realizado" : estado];
          return (
            <motion.button
              key={condicao.id}
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => aoFerramenta(ativa ? null : condicao.id)}
              aria-pressed={ativa}
              title={`${condicao.dica} — tecla ${TECLAS_FERRAMENTAS[indice]}`}
              className={cn(
                "relative inline-flex h-9 items-center gap-1.5 rounded-xl border px-2.5 text-[12.5px] font-semibold transition-colors",
                ativa ? cn(visual.borda, visual.fundo, visual.texto, "shadow-lg shadow-black/30") : "border-borda bg-white/3 text-texto-suave hover:border-borda-forte hover:text-texto",
              )}
            >
              <Icone className="size-4" />
              {condicao.nome}
              <kbd className={cn("rounded px-1 text-[9.5px] font-bold", ativa ? "bg-black/20" : "bg-white/6 text-texto-apagado")}>{TECLAS_FERRAMENTAS[indice]}</kbd>
            </motion.button>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-3">
        {/* A fazer / Feito */}
        <div className={cn("flex items-center gap-1 rounded-xl border border-borda bg-white/3 p-1 transition-opacity", semEstado && "pointer-events-none opacity-40")} role="radiogroup" aria-label="Estado">
          {(["planejado", "realizado"] as const).map((opcao) => {
            const ativo = estado === opcao;
            return (
              <button
                key={opcao}
                type="button"
                role="radio"
                aria-checked={ativo}
                onClick={() => aoEstado(opcao)}
                title="Tecla F alterna"
                className={cn("relative inline-flex items-center gap-2 rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition-colors", ativo ? ESTADOS[opcao].texto : "text-texto-suave hover:text-texto")}
              >
                {ativo && <motion.span layoutId="estado-odontograma" transition={{ duration: 0.25, ease: SUAVE }} className={cn("absolute inset-0 rounded-lg border", ESTADOS[opcao].fundo, ESTADOS[opcao].borda)} />}
                <span className={cn("relative size-2.5 rounded-full", opcao === "planejado" ? "bg-perigo" : "bg-info")} />
                <span className="relative">{opcao === "planejado" ? "A fazer" : "Feito / existente"}</span>
              </button>
            );
          })}
          <kbd className="mr-1 ml-0.5 rounded bg-white/6 px-1 text-[9.5px] font-bold text-texto-apagado">F</kbd>
        </div>

        {/* Dentição */}
        <div className="ml-auto flex items-center gap-1 rounded-xl border border-borda bg-white/3 p-1" role="radiogroup" aria-label="Dentição">
          {(
            [
              { valor: "idade", rotulo: "Pela idade", dica: "Mostra os dentes que o paciente tem na idade dele" },
              { valor: "permanente", rotulo: "Permanente", dica: "Os 32 dentes permanentes" },
              { valor: "decidua", rotulo: "Decídua", dica: "Os 20 dentes de leite" },
            ] as const
          ).map((opcao) => {
            const ativo = denticao === opcao.valor;
            return (
              <button
                key={opcao.valor}
                type="button"
                role="radio"
                aria-checked={ativo}
                onClick={() => aoDenticao(opcao.valor)}
                title={opcao.dica}
                className={cn("relative rounded-lg px-3 py-1.5 text-[12.5px] font-semibold transition-colors", ativo ? "text-fundo" : "text-texto-suave hover:text-texto")}
              >
                {ativo && <motion.span layoutId="denticao-odontograma" transition={{ duration: 0.25, ease: SUAVE }} className="absolute inset-0 rounded-lg bg-ouro" />}
                <span className="relative">{opcao.rotulo}</span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
