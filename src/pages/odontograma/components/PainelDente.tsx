import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Building2, BrushCleaning, CalendarDays, ChevronLeft, ChevronRight, NotebookPen, Plus, Stethoscope, Trash2, X } from "lucide-react";
import { COR_CONDICAO, CONDICAO_POR_ID, CONDICOES, ESTADOS, ehSuperior, grupoDoDente, letraDaFace, NOME_GRUPO, nomeDoDente, PROCEDIMENTO, type CondicaoId, type Estado, type Face } from "@/constants/odontograma";
import type { Marcacao } from "@/services/odontogramas.service";
import { isoParaDataBr } from "@/utils/brasil";
import { cn } from "@/utils/classes";
import { formatarReais } from "@/utils/dinheiro";
import { valorDaMarcacao } from "@/pages/orcamentos/itens";
import { useServicos } from "@/stores/servicos.store";
import { hojeIso } from "@/utils/datas";
import { marcacoesDoDente, nomeDaMarcacao, ORDEM_FACES, quandoDaMarcacao, type ProcedimentoEscolhido } from "../marcacoes";
import { Coroa, DefinicoesSvg, DenteAnatomico } from "./MapaDentes";
import { SeletorProcedimento } from "./SeletorProcedimento";
import { SinalEstado } from "./SinalEstado";

/** O que dá para editar numa marcação pelo painel. */
export type EdicaoMarcacao = Partial<Pick<Marcacao, "observacao" | "realizadaEm" | "externo">>;

interface PainelDenteProps {
  dente: number;
  marcacoes: Marcacao[];
  nota: string;
  ferramenta: CondicaoId | null;
  estado: Estado;
  aoPintarFace: (face: Face, inicio: boolean) => void;
  aoEscolherFerramenta: (condicao: CondicaoId) => void;
  /** Marca/desmarca uma condição do dente inteiro (endodontia, prótese...). */
  aoAplicarNoDente: (condicao: CondicaoId) => void;
  /** Lança um procedimento dos Serviços (ou digitado) neste dente. */
  aoAplicarProcedimento: (procedimento: ProcedimentoEscolhido) => void;
  aoAlternarEstado: (marcacao: Marcacao) => void;
  aoEditar: (marcacao: Marcacao, edicao: EdicaoMarcacao) => void;
  aoRemover: (marcacao: Marcacao) => void;
  aoNota: (texto: string) => void;
  aoLimpar: () => void;
  aoNavegar: (passo: -1 | 1) => void;
  aoFechar: () => void;
}

/** Painel lateral com tudo de um dente: faces grandes, marcações e observação. */
export function PainelDente({
  dente,
  marcacoes,
  nota,
  ferramenta,
  estado,
  aoPintarFace,
  aoEscolherFerramenta,
  aoAplicarNoDente,
  aoAplicarProcedimento,
  aoAlternarEstado,
  aoEditar,
  aoRemover,
  aoNota,
  aoLimpar,
  aoNavegar,
  aoFechar,
}: PainelDenteProps) {
  const { servicos } = useServicos();
  const doDente = marcacoesDoDente(marcacoes, dente);
  const ferramentaDeFace = ferramenta !== null && CONDICAO_POR_ID.get(ferramenta)?.alvo === "face";
  const [seletorAberto, setSeletorAberto] = useState(false);
  const hoje = hojeIso();

  return (
    <div className="flex h-full flex-col">
      {/* Topo */}
      <div className="flex items-start gap-3 border-b border-borda px-4 py-3.5">
        <motion.span
          key={dente}
          initial={{ scale: 0.7, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="grid size-12 shrink-0 place-items-center rounded-2xl border border-ouro/35 bg-ouro/10 text-lg font-bold text-ouro tabular-nums"
        >
          {dente}
        </motion.span>
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-bold tracking-[0.14em] text-texto-apagado uppercase">Dente</p>
          <p className="text-sm leading-snug font-semibold">{nomeDoDente(dente)}</p>
          <span className="mt-1 inline-flex items-center rounded-full border border-ciano/30 bg-ciano/10 px-2 py-px text-[10.5px] font-semibold text-ciano" title={NOME_GRUPO[grupoDoDente(dente)].dentes}>
            Dente {NOME_GRUPO[grupoDoDente(dente)].singular}
          </span>
        </div>
        <div className="flex gap-1">
          <BotaoIcone rotulo="Dente anterior (←)" aoClicar={() => aoNavegar(-1)}>
            <ChevronLeft className="size-4" />
          </BotaoIcone>
          <BotaoIcone rotulo="Próximo dente (→)" aoClicar={() => aoNavegar(1)}>
            <ChevronRight className="size-4" />
          </BotaoIcone>
          <BotaoIcone rotulo="Fechar (Esc)" aoClicar={aoFechar}>
            <X className="size-4" />
          </BotaoIcone>
        </div>
      </div>

      <div className="barra-fina flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {/* Dente desenhado + faces grandes */}
        <div className="flex items-center gap-3">
          <svg viewBox="-2 -2 40 62" className="h-32 w-auto shrink-0" aria-hidden>
            <g transform={ehSuperior(dente) ? undefined : "translate(0 58) scale(1 -1)"}>
              <DenteAnatomico dente={dente} marcacoes={marcacoes} />
            </g>
          </svg>
          <svg viewBox="-3 -3 42 42" className="size-32 shrink-0" aria-label={`Faces do dente ${dente}`}>
            <DefinicoesSvg />
            <Coroa dente={dente} marcacoes={marcacoes} ferramenta={ferramenta} estado={estado} aoFace={aoPintarFace} comLetras />
          </svg>
        </div>
        <div>
          <p className="text-[12px] leading-relaxed text-texto-suave">
            {ferramentaDeFace ? (
              <>
                Clique nas faces para marcar <b className={ESTADOS[estado].texto}>{CONDICAO_POR_ID.get(ferramenta)?.nome.toLowerCase()}</b> ({ESTADOS[estado].curto.toLowerCase()}).
              </>
            ) : (
              <>
                Escolha abaixo. Cárie, restauração e selante se pintam clicando nas faces. Vai como <b className={ESTADOS[estado].texto}>{ESTADOS[estado].curto.toLowerCase()}</b>{" "}
                (troque na barra de cima).
              </>
            )}
          </p>
        </div>

        {/* Condições rápidas */}
        <div className="grid grid-cols-2 gap-1.5">
          {CONDICOES.map((condicao) => {
            const Icone = condicao.icone;
            const marcada = doDente.find((marcacao) => marcacao.condicao === condicao.id);
            const ativa = ferramenta === condicao.id;
            return (
              <button
                key={condicao.id}
                type="button"
                onClick={() => (condicao.alvo === "face" ? aoEscolherFerramenta(condicao.id) : aoAplicarNoDente(condicao.id))}
                title={condicao.dica}
                className={cn(
                  "flex items-center gap-2 rounded-xl border px-2.5 py-2 text-left text-[12.5px] font-semibold transition",
                  marcada
                    ? cn(COR_CONDICAO[condicao.id].borda, COR_CONDICAO[condicao.id].fundo, COR_CONDICAO[condicao.id].texto, marcada.estado === "planejado" && "border-dashed")
                    : ativa
                      ? "border-ouro/40 bg-ouro/10 text-ouro"
                      : "border-borda bg-white/2 text-texto-suave hover:border-borda-forte hover:text-texto",
                )}
              >
                <Icone className={cn("size-4 shrink-0", !marcada && !ativa && COR_CONDICAO[condicao.id].texto)} />
                <span className="truncate">{condicao.nome}</span>
                {condicao.alvo === "face" && <span className="ml-auto text-[10px] font-medium opacity-60">faces</span>}
              </button>
            );
          })}
          <SeletorProcedimento aberto={seletorAberto} aoAbrir={setSeletorAberto} aoEscolher={aoAplicarProcedimento} titulo={`Procedimento no dente ${dente}`} align="end" dente={dente}>
            <button
              type="button"
              className="col-span-2 flex items-center gap-2 rounded-xl border border-dashed border-ouro/40 bg-ouro/5 px-2.5 py-2 text-left text-[12.5px] font-semibold text-ouro transition hover:bg-ouro/10"
            >
              <Stethoscope className="size-4 shrink-0" />
              <span className="flex-1">Outro procedimento (Serviços)</span>
              <Plus className="size-4" />
            </button>
          </SeletorProcedimento>
        </div>

        {/* Marcações deste dente */}
        <div>
          <p className="mb-2 text-[11px] font-bold tracking-[0.14em] text-texto-apagado uppercase">Marcações · {doDente.length}</p>
          {doDente.length === 0 ? (
            <p className="rounded-xl border border-dashed border-sucesso/25 bg-sucesso/5 px-3 py-3 text-[12.5px] text-sucesso">Dente hígido — nada marcado.</p>
          ) : (
            <ul className="space-y-2">
              <AnimatePresence initial={false}>
                {doDente.map((marcacao) => {
                  const condicao = CONDICAO_POR_ID.get(marcacao.condicao) ?? PROCEDIMENTO;
                  const Icone = condicao.icone;
                  const visual = ESTADOS[marcacao.estado];
                  const cor = COR_CONDICAO[marcacao.condicao];
                  const faces = ORDEM_FACES.filter((face) => marcacao.faces.includes(face)).map((face) => letraDaFace(face, dente));
                  return (
                    <motion.li
                      key={marcacao.id}
                      layout="position"
                      initial={{ opacity: 0, x: 10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -10, transition: { duration: 0.15 } }}
                      className={cn("rounded-xl border bg-white/2 p-2.5", cor.borda, marcacao.estado === "planejado" && "border-dashed")}
                    >
                      <div className="flex items-center gap-2">
                        <span className={cn("grid size-8 shrink-0 place-items-center rounded-lg", cor.fundo, cor.texto)}>
                          <Icone className="size-4" />
                        </span>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-[13px] font-semibold" title={nomeDaMarcacao(marcacao)}>
                            {nomeDaMarcacao(marcacao)}
                            {faces.length > 0 && <span className="ml-1.5 font-mono text-[11.5px] text-texto-suave">{faces.join(" ")}</span>}
                          </p>
                          <p className="flex items-center gap-1.5 text-[11px] text-texto-apagado">
                            {!condicao.semEstado && <SinalEstado estado={marcacao.estado} />}
                            {quandoDaMarcacao(marcacao, isoParaDataBr)}
                            {valorDaMarcacao(marcacao, servicos) > 0 && <span className="ml-auto font-semibold text-texto-suave tabular-nums">{formatarReais(valorDaMarcacao(marcacao, servicos))}</span>}
                          </p>
                        </div>
                        {!condicao.semEstado && (
                          <button
                            type="button"
                            onClick={() => aoAlternarEstado(marcacao)}
                            title="Trocar entre a fazer e feito"
                            className={cn("rounded-lg border px-2 py-1 text-[11px] font-bold transition hover:brightness-125", visual.borda, visual.fundo, visual.texto)}
                          >
                            {visual.curto}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => aoRemover(marcacao)}
                          aria-label="Remover marcação"
                          title="Remover"
                          className="grid size-7 place-items-center rounded-lg text-texto-apagado transition hover:bg-perigo/12 hover:text-perigo"
                        >
                          <Trash2 className="size-3.5" />
                        </button>
                      </div>
                      {marcacao.estado === "realizado" && !condicao.semEstado && (
                        <div className="mt-2 flex flex-wrap items-center gap-1.5">
                          <label className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-borda bg-white/3 px-2 text-[11.5px] font-semibold text-texto-suave" title="Data em que foi feito (pode ser antiga)">
                            <CalendarDays className="size-3.5 text-estado-feito" />
                            <input
                              type="date"
                              value={marcacao.realizadaEm}
                              max={hoje}
                              onChange={(evento) => aoEditar(marcacao, { realizadaEm: evento.target.value && evento.target.value <= hoje ? evento.target.value : hoje })}
                              aria-label="Feito em"
                              className="h-6 bg-transparent text-[12px] text-texto tabular-nums scheme-dark outline-none"
                            />
                          </label>
                          <button
                            type="button"
                            role="switch"
                            aria-checked={marcacao.externo}
                            onClick={() => aoEditar(marcacao, { externo: !marcacao.externo })}
                            className={cn(
                              "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2 text-[11.5px] font-semibold transition",
                              marcacao.externo ? "border-estado-feito/40 bg-estado-feito/10 text-estado-feito" : "border-borda bg-white/3 text-texto-apagado hover:text-texto",
                            )}
                          >
                            <Building2 className="size-3.5" /> Outro consultório
                          </button>
                        </div>
                      )}
                      <input
                        value={marcacao.observacao}
                        onChange={(evento) => aoEditar(marcacao, { observacao: evento.target.value })}
                        maxLength={120}
                        placeholder="Observação (opcional)"
                        className="mt-2 h-8 w-full rounded-lg border border-borda bg-white/3 px-2.5 text-[12.5px] text-texto transition outline-none placeholder:text-texto-apagado focus:border-ciano/60"
                      />
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
          )}
        </div>

        {/* Observação do dente */}
        <label className="block">
          <span className="mb-1.5 flex items-center gap-1.5 text-[11px] font-bold tracking-[0.14em] text-texto-apagado uppercase">
            <NotebookPen className="size-3.5" /> Observação do dente
          </span>
          <textarea
            value={nota}
            onChange={(evento) => aoNota(evento.target.value)}
            rows={2}
            maxLength={300}
            placeholder="Ex.: sensível ao frio; mobilidade grau 1"
            className="w-full resize-none rounded-xl border border-borda-forte bg-white/3 px-3 py-2 text-[13px] text-texto transition outline-none placeholder:text-texto-apagado focus:border-ciano/60 focus:ring-4 focus:ring-ciano/10"
          />
        </label>
      </div>

      {doDente.length > 0 && (
        <div className="border-t border-borda px-4 py-3">
          <button
            type="button"
            onClick={aoLimpar}
            className="inline-flex h-10 w-full items-center justify-center gap-2 rounded-xl border border-borda-forte bg-white/3 text-[13px] font-semibold text-texto-suave transition hover:border-perigo/40 hover:bg-perigo/8 hover:text-perigo"
          >
            <BrushCleaning className="size-4" /> Limpar este dente
          </button>
        </div>
      )}
    </div>
  );
}

function BotaoIcone({ rotulo, aoClicar, children }: { rotulo: string; aoClicar: () => void; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={aoClicar}
      aria-label={rotulo}
      title={rotulo}
      className="grid size-8 place-items-center rounded-lg border border-borda bg-white/3 text-texto-suave transition hover:bg-white/8 hover:text-texto"
    >
      {children}
    </button>
  );
}
