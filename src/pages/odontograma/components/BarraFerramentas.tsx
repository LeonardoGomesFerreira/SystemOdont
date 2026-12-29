import { motion } from "motion/react";
import { Building2, CalendarDays, ChevronDown, MousePointer2, Stethoscope, X } from "lucide-react";
import { COR_CONDICAO, CONDICAO_POR_ID, CONDICOES, ESTADOS, type CondicaoId, type Denticao, type Estado } from "@/constants/odontograma";
import { cn } from "@/utils/classes";
import { hojeIso } from "@/utils/datas";
import type { ProcedimentoEscolhido } from "../marcacoes";
import { SeletorProcedimento } from "./SeletorProcedimento";

const SUAVE = [0.22, 1, 0.36, 1] as const;

/** Atalhos de teclado: 1..8 = condições · 9 = procedimento. */
export const TECLAS_FERRAMENTAS = ["1", "2", "3", "4", "5", "6", "7", "8"];
export const TECLA_PROCEDIMENTO = "9";

interface BarraFerramentasProps {
  ferramenta: CondicaoId | null;
  estado: Estado;
  denticao: Denticao;
  procedimento: ProcedimentoEscolhido | null;
  /** Data do "feito" ("AAAA-MM-DD"). */
  dataFeito: string;
  externo: boolean;
  seletorAberto: boolean;
  aoFerramenta: (ferramenta: CondicaoId | null) => void;
  aoEstado: (estado: Estado) => void;
  aoDenticao: (denticao: Denticao) => void;
  aoProcedimento: (procedimento: ProcedimentoEscolhido) => void;
  aoDataFeito: (data: string) => void;
  aoExterno: (externo: boolean) => void;
  aoAbrirSeletor: (aberto: boolean) => void;
}

/** Barra de cima: "pincéis" (condições e procedimento), a fazer/feito (com a data) e a dentição. */
export function BarraFerramentas(props: BarraFerramentasProps) {
  const { ferramenta, estado, denticao, procedimento, dataFeito, externo, seletorAberto, aoFerramenta, aoEstado, aoDenticao, aoProcedimento, aoDataFeito, aoExterno, aoAbrirSeletor } = props;
  const semEstado = ferramenta !== null && CONDICAO_POR_ID.get(ferramenta)?.semEstado;
  const procedimentoAtivo = ferramenta === "procedimento" && procedimento;
  const visualProcedimento = COR_CONDICAO.procedimento;
  const hoje = hojeIso();
  const anterior = dataFeito < hoje;

  return (
    <div className="space-y-3 rounded-2xl border border-borda bg-superficie/80 p-3 backdrop-blur-sm">
      {/* Condições + procedimento */}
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
          const visual = COR_CONDICAO[condicao.id];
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
              <Icone className={cn("size-4", !ativa && visual.texto)} />
              {condicao.nome}
              <kbd className={cn("rounded px-1 text-[9.5px] font-bold", ativa ? "bg-black/20" : "bg-white/6 text-texto-apagado")}>{TECLAS_FERRAMENTAS[indice]}</kbd>
            </motion.button>
          );
        })}

        <span className="mx-1 h-6 w-px bg-borda" aria-hidden />

        {/* Procedimento do catálogo */}
        <div className="flex items-center">
          <SeletorProcedimento
            aberto={seletorAberto}
            aoAbrir={aoAbrirSeletor}
            aoEscolher={(escolhido) => {
              aoProcedimento(escolhido);
              aoFerramenta("procedimento");
            }}
            titulo="Procedimento para marcar nos dentes"
          >
            <motion.button
              type="button"
              whileTap={{ scale: 0.97 }}
              aria-pressed={Boolean(procedimentoAtivo)}
              title={`Qualquer procedimento dos Serviços ou digitado — tecla ${TECLA_PROCEDIMENTO}`}
              className={cn(
                "inline-flex h-9 max-w-64 items-center gap-1.5 border px-2.5 text-[12.5px] font-semibold transition-colors",
                procedimentoAtivo ? "rounded-l-xl" : "rounded-xl",
                procedimentoAtivo
                  ? cn(visualProcedimento.borda, visualProcedimento.fundo, visualProcedimento.texto, "shadow-lg shadow-black/30")
                  : "border-dashed border-ouro/40 bg-ouro/5 text-ouro hover:bg-ouro/10",
              )}
            >
              <Stethoscope className="size-4 shrink-0" />
              <span className="truncate">{procedimentoAtivo ? procedimento.nome : "Procedimento"}</span>
              <ChevronDown className="size-3.5 shrink-0 opacity-70" />
              {!procedimentoAtivo && <kbd className="rounded bg-white/6 px-1 text-[9.5px] font-bold text-texto-apagado">{TECLA_PROCEDIMENTO}</kbd>}
            </motion.button>
          </SeletorProcedimento>
          {procedimentoAtivo && (
            <button
              type="button"
              onClick={() => aoFerramenta(null)}
              aria-label="Parar de marcar este procedimento"
              title="Parar (Esc)"
              className={cn("grid h-9 w-8 place-items-center rounded-r-xl border border-l-0 transition hover:brightness-125", visualProcedimento.borda, visualProcedimento.fundo, visualProcedimento.texto)}
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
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
                <span className={cn("relative size-2.5 rounded-full", ESTADOS[opcao].ponto)} />
                <span className="relative">{opcao === "planejado" ? "A fazer" : "Feito / concluído"}</span>
              </button>
            );
          })}
          <kbd className="mr-1 ml-0.5 rounded bg-white/6 px-1 text-[9.5px] font-bold text-texto-apagado">F</kbd>
        </div>

        {/* Feito: quando e onde (para lançar tratamentos anteriores) */}
        {estado === "realizado" && !semEstado && (
          <motion.div initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.2, ease: SUAVE }} className="flex flex-wrap items-center gap-1.5">
            <label
              className={cn(
                "inline-flex h-10 items-center gap-2 rounded-xl border px-2.5 text-[12.5px] font-semibold transition focus-within:ring-4 focus-within:ring-estado-feito/10",
                anterior ? "border-estado-feito/40 bg-estado-feito/10 text-estado-feito" : "border-borda bg-white/3 text-texto-suave",
              )}
              title="Data em que foi feito — escolha uma data antiga para lançar um tratamento anterior"
            >
              <CalendarDays className="size-4" />
              Feito em
              <input
                type="date"
                value={dataFeito}
                max={hoje}
                onChange={(evento) => aoDataFeito(evento.target.value && evento.target.value <= hoje ? evento.target.value : hoje)}
                className="h-7 rounded-md bg-transparent px-1 text-[12.5px] font-semibold text-texto tabular-nums scheme-dark outline-none"
              />
            </label>
            {anterior && (
              <button type="button" onClick={() => aoDataFeito(hoje)} className="h-10 rounded-xl px-2.5 text-[12px] font-semibold text-texto-apagado transition hover:bg-white/6 hover:text-texto">
                Hoje
              </button>
            )}
            <button
              type="button"
              role="switch"
              aria-checked={externo}
              onClick={() => aoExterno(!externo)}
              title="Foi feito em outro consultório (histórico do paciente)"
              className={cn(
                "inline-flex h-10 items-center gap-2 rounded-xl border px-2.5 text-[12.5px] font-semibold transition",
                externo ? "border-estado-feito/40 bg-estado-feito/10 text-estado-feito" : "border-borda bg-white/3 text-texto-suave hover:border-borda-forte hover:text-texto",
              )}
            >
              <Building2 className="size-4" />
              Outro consultório
              <span className={cn("relative h-4 w-7 rounded-full transition-colors", externo ? "bg-estado-feito" : "bg-white/15")}>
                <motion.span layout transition={{ duration: 0.2, ease: SUAVE }} className={cn("absolute top-0.5 size-3 rounded-full bg-white", externo ? "right-0.5" : "left-0.5")} />
              </span>
            </button>
          </motion.div>
        )}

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
