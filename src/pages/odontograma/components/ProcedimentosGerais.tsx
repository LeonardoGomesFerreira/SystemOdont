/**
 * Procedimentos da boca toda ou de uma arcada (limpeza, clareamento ou
 * qualquer procedimento dos Serviços). Ficam acima do mapa dos dentes.
 *
 * Usam o estado da barra: "A fazer" ou "Feito" (com a data, para lançar
 * tratamentos anteriores).
 */
import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Plus, Trash2 } from "lucide-react";
import { COR_CONDICAO, CONDICAO_POR_ID, ESTADOS, PROCEDIMENTO, PROCEDIMENTOS_GERAIS, REGIOES, type CondicaoId, type Estado, type Regiao } from "@/constants/odontograma";
import type { Marcacao } from "@/services/odontogramas.service";
import { isoParaDataBr } from "@/utils/brasil";
import { cn } from "@/utils/classes";
import { marcacoesGerais, nomeDaMarcacao, ordenarMarcacoes, quandoDaMarcacao, type ProcedimentoEscolhido } from "../marcacoes";
import { SeletorProcedimento } from "./SeletorProcedimento";

const SUAVE = [0.22, 1, 0.36, 1] as const;

interface ProcedimentosGeraisProps {
  marcacoes: Marcacao[];
  estado: Estado;
  aoLancar: (condicao: CondicaoId, regiao: Regiao, procedimento?: ProcedimentoEscolhido) => void;
  aoAlternarEstado: (marcacao: Marcacao) => void;
  aoRemover: (marcacao: Marcacao) => void;
}

export function ProcedimentosGerais({ marcacoes, estado, aoLancar, aoAlternarEstado, aoRemover }: ProcedimentosGeraisProps) {
  const [regiao, setRegiao] = useState<Regiao>("boca");
  const [seletorAberto, setSeletorAberto] = useState(false);
  const gerais = ordenarMarcacoes(marcacoesGerais(marcacoes));
  const visual = ESTADOS[estado];

  return (
    <div className="rounded-xl border border-borda bg-white/2 p-2.5">
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="mr-1 text-[11px] font-bold tracking-[0.14em] text-texto-apagado uppercase">Geral</span>

        {/* Onde */}
        <div className="flex items-center gap-0.5 rounded-lg border border-borda bg-white/3 p-0.5" role="radiogroup" aria-label="Região">
          {(Object.keys(REGIOES) as Regiao[]).map((opcao) => {
            const ativa = regiao === opcao;
            return (
              <button
                key={opcao}
                type="button"
                role="radio"
                aria-checked={ativa}
                onClick={() => setRegiao(opcao)}
                className={cn("relative rounded-md px-2 py-1 text-[11.5px] font-semibold transition-colors", ativa ? "text-texto" : "text-texto-apagado hover:text-texto")}
              >
                {ativa && <motion.span layoutId="regiao-geral" transition={{ duration: 0.2, ease: SUAVE }} className="absolute inset-0 rounded-md bg-white/10" />}
                <span className="relative">{REGIOES[opcao].nome}</span>
              </button>
            );
          })}
        </div>

        {/* O que lançar */}
        {PROCEDIMENTOS_GERAIS.map((condicao) => {
          const Icone = condicao.icone;
          return (
            <motion.button
              key={condicao.id}
              type="button"
              whileTap={{ scale: 0.95 }}
              onClick={() => aoLancar(condicao.id, regiao)}
              title={`${condicao.dica} — ${REGIOES[regiao].nome.toLowerCase()} (${visual.curto.toLowerCase()})`}
              className={cn("inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-semibold transition hover:brightness-125", COR_CONDICAO[condicao.id].borda, COR_CONDICAO[condicao.id].fundo, COR_CONDICAO[condicao.id].texto)}
            >
              <Icone className="size-3.5" />
              {condicao.nome}
            </motion.button>
          );
        })}
        <SeletorProcedimento
          aberto={seletorAberto}
          aoAbrir={setSeletorAberto}
          aoEscolher={(procedimento) => aoLancar("procedimento", regiao, procedimento)}
          titulo={`Procedimento · ${REGIOES[regiao].nome.toLowerCase()}`}
          dente={0}
        >
          <button type="button" className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-dashed border-ouro/40 px-2.5 text-[12px] font-semibold text-ouro transition hover:bg-ouro/10">
            <Plus className="size-3.5" /> Outro procedimento
          </button>
        </SeletorProcedimento>
        <span className="ml-auto hidden text-[11px] text-texto-apagado lg:inline">
          Vai como <b className={visual.texto}>{visual.curto.toLowerCase()}</b>
        </span>
      </div>

      {/* O que já está lançado */}
      <AnimatePresence initial={false}>
        {gerais.length > 0 && (
          <motion.ul initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="mt-2 flex flex-wrap gap-1.5 overflow-hidden">
            <AnimatePresence initial={false}>
              {gerais.map((marcacao) => {
                const Icone = (CONDICAO_POR_ID.get(marcacao.condicao) ?? PROCEDIMENTO).icone;
                const cor = ESTADOS[marcacao.estado];
                return (
                  <motion.li
                    key={marcacao.id}
                    layout="position"
                    initial={{ opacity: 0, scale: 0.9 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.9, transition: { duration: 0.12 } }}
                    className={cn("inline-flex items-center gap-1.5 rounded-lg border bg-white/3 py-1 pr-1 pl-2", COR_CONDICAO[marcacao.condicao].borda, marcacao.estado === "planejado" && "border-dashed")}
                    title={quandoDaMarcacao(marcacao, isoParaDataBr) || undefined}
                  >
                    <Icone className={cn("size-3.5", COR_CONDICAO[marcacao.condicao].texto)} />
                    <span className="text-[12px] font-semibold">{nomeDaMarcacao(marcacao)}</span>
                    <span className="text-[11px] text-texto-apagado">{REGIOES[marcacao.regiao ?? "boca"].nome}</span>
                    {marcacao.estado === "realizado" && marcacao.realizadaEm && <span className="text-[11px] text-texto-apagado tabular-nums">· {isoParaDataBr(marcacao.realizadaEm)}</span>}
                    <button
                      type="button"
                      onClick={() => aoAlternarEstado(marcacao)}
                      title="Trocar entre a fazer e feito"
                      className={cn("ml-0.5 rounded-md border px-1.5 py-0.5 text-[10.5px] font-bold transition hover:brightness-125", cor.borda, cor.fundo, cor.texto)}
                    >
                      {cor.curto}
                    </button>
                    <button
                      type="button"
                      onClick={() => aoRemover(marcacao)}
                      aria-label={`Remover ${nomeDaMarcacao(marcacao)}`}
                      className="grid size-6 place-items-center rounded-md text-texto-apagado transition hover:bg-perigo/12 hover:text-perigo"
                    >
                      <Trash2 className="size-3" />
                    </button>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}
