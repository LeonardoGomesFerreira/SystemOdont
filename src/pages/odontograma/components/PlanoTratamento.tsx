import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CheckCheck, ClipboardCheck, FileText, History, ListChecks, Trash2, X } from "lucide-react";
import { useNavigate } from "react-router";
import { CaixaSelecao } from "@/components/ui/CaixaSelecao";
import { COR_CONDICAO, CONDICAO_POR_ID, ESTADOS, letraDaFace, PROCEDIMENTO, REGIOES, type Estado } from "@/constants/odontograma";
import type { Marcacao } from "@/services/odontogramas.service";
import { isoParaDataBr } from "@/utils/brasil";
import { cn } from "@/utils/classes";
import { formatarReais } from "@/utils/dinheiro";
import { valorDaMarcacao } from "@/pages/orcamentos/itens";
import { useServicos } from "@/stores/servicos.store";
import { SinalEstado } from "./SinalEstado";
import { nomeDaMarcacao, nomeDoLugar, ORDEM_FACES, ordenarMarcacoes, quandoDaMarcacao } from "../marcacoes";

const SUAVE = [0.22, 1, 0.36, 1] as const;

interface PlanoTratamentoProps {
  marcacoes: Marcacao[];
  aoSelecionarDente: (dente: number) => void;
  aoDefinirEstado: (ids: Set<string>, estado: Estado) => void;
  aoExcluir: (ids: Set<string>) => void;
  /** Mostra o botão "Orçamento" (orçamento do odontograma, só com os procedimentos lançados). */
  pacienteId?: string;
}

/** Lista do que falta fazer e do que já foi feito, com ações em massa. */
export function PlanoTratamento({ marcacoes, aoSelecionarDente, aoDefinirEstado, aoExcluir, pacienteId }: PlanoTratamentoProps) {
  const navegar = useNavigate();
  const [aba, setAba] = useState<Estado>("planejado");
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const { servicos } = useServicos();
  const valores = useMemo(() => new Map(marcacoes.map((marcacao) => [marcacao.id, valorDaMarcacao(marcacao, servicos)])), [marcacoes, servicos]);

  const lista = useMemo(
    () => ordenarMarcacoes(marcacoes.filter((marcacao) => (CONDICAO_POR_ID.get(marcacao.condicao)?.semEstado ? aba === "realizado" : marcacao.estado === aba))),
    [marcacoes, aba],
  );
  const aFazer = marcacoes.filter((marcacao) => marcacao.estado === "planejado" && !CONDICAO_POR_ID.get(marcacao.condicao)?.semEstado).length;
  const feitos = marcacoes.length - aFazer;

  const marcadosVisiveis = lista.filter((marcacao) => selecionados.has(marcacao.id));
  const somaDe = (itens: Marcacao[]) => itens.reduce((soma, marcacao) => soma + (valores.get(marcacao.id) ?? 0), 0);
  const totalLista = somaDe(lista.filter((marcacao) => !marcacao.externo));
  const semValor = lista.filter((marcacao) => !CONDICAO_POR_ID.get(marcacao.condicao)?.semEstado && !marcacao.externo && !valores.get(marcacao.id)).length;
  const todos = lista.length > 0 && marcadosVisiveis.length === lista.length;
  const alguns = marcadosVisiveis.length > 0 && !todos;

  function trocarAba(nova: Estado) {
    setAba(nova);
    setSelecionados(new Set());
  }

  function alternar(id: string) {
    setSelecionados((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }

  function executar(acao: (ids: Set<string>) => void) {
    acao(new Set(marcadosVisiveis.map((marcacao) => marcacao.id)));
    setSelecionados(new Set());
  }

  return (
    <div className="flex h-full flex-col">
      <div className="border-b border-borda px-4 pt-4 pb-3">
        <div className="flex items-center gap-2">
          <p className="flex flex-1 items-center gap-2 text-sm font-semibold">
            <ListChecks className="size-4.5 text-ouro" /> Plano de tratamento
          </p>
          {pacienteId && aFazer > 0 && (
            <button
              type="button"
              onClick={() => navegar(`/orcamentos?novo=odontograma&paciente=${pacienteId}`)}
              title="Orçamento do odontograma: só o paciente e os procedimentos lançados, com os valores dos Serviços"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-ouro/35 bg-ouro/10 px-2.5 text-[12px] font-semibold text-ouro transition hover:bg-ouro/16"
            >
              <FileText className="size-3.5" /> Orçamento
            </button>
          )}
        </div>
        <p className="mt-0.5 text-[12px] text-texto-apagado">Clique num dente do mapa para ver os detalhes dele.</p>

        <div className="mt-3 grid grid-cols-2 gap-1 rounded-xl border border-borda bg-white/3 p-1" role="tablist">
          {(
            [
              { valor: "planejado", rotulo: "A fazer", total: aFazer, icone: ClipboardCheck },
              { valor: "realizado", rotulo: "Feitos", total: feitos, icone: History },
            ] as const
          ).map((opcao) => {
            const ativa = aba === opcao.valor;
            const Icone = opcao.icone;
            return (
              <button
                key={opcao.valor}
                type="button"
                role="tab"
                aria-selected={ativa}
                onClick={() => trocarAba(opcao.valor)}
                className={cn("relative flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-[12.5px] font-semibold transition-colors", ativa ? "text-texto" : "text-texto-suave hover:text-texto")}
              >
                {ativa && <motion.span layoutId="aba-plano" transition={{ duration: 0.25, ease: SUAVE }} className="absolute inset-0 rounded-lg bg-white/8" />}
                <Icone className="relative size-3.5" />
                <span className="relative">{opcao.rotulo}</span>
                <span className={cn("relative rounded-full px-1.5 text-[10.5px] font-bold tabular-nums", ESTADOS[opcao.valor].fundo, ESTADOS[opcao.valor].texto)}>{opcao.total}</span>
              </button>
            );
          })}
        </div>
      </div>

      {lista.length === 0 ? (
        <div className="grid flex-1 place-items-center px-6 py-10 text-center">
          <div>
            <span className={cn("mx-auto grid size-12 place-items-center rounded-2xl", ESTADOS[aba].fundo, ESTADOS[aba].texto)}>
              {aba === "planejado" ? <ClipboardCheck className="size-5" /> : <History className="size-5" />}
            </span>
            <p className="mt-3 text-sm font-semibold">{aba === "planejado" ? "Nada a fazer" : "Nada feito ainda"}</p>
            <p className="mt-1 text-[12px] text-texto-suave">
              {aba === "planejado"
                ? "Escolha uma condição ou procedimento na barra e clique nos dentes. Vermelho = a fazer."
                : "Para lançar o que já foi feito antes, escolha “Feito / existente” na barra, a data e clique nos dentes."}
            </p>
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-2.5 border-b border-borda bg-white/2 px-4 py-2">
            <CaixaSelecao
              rotulo={todos ? "Desmarcar todos" : "Selecionar todos"}
              rotuloOculto
              checked={todos}
              ref={(elemento) => {
                if (elemento) elemento.indeterminate = alguns;
              }}
              onChange={() => setSelecionados(todos ? new Set() : new Set(lista.map((marcacao) => marcacao.id)))}
            />
            <span className="text-[11px] font-bold tracking-[0.14em] text-texto-apagado uppercase">
              {lista.length} {lista.length === 1 ? "item" : "itens"}
            </span>
            <span className="ml-auto text-right leading-tight">
              <span className="block text-[13px] font-bold text-ouro-claro tabular-nums">{formatarReais(totalLista)}</span>
              {semValor > 0 && (
                <span className="block text-[10.5px] font-medium text-aviso" title="Cadastre o valor em Serviços para entrar no total">
                  {semValor} sem valor
                </span>
              )}
            </span>
          </div>
          <ul className="barra-fina flex-1 divide-y divide-borda overflow-y-auto">
            <AnimatePresence initial={false}>
              {lista.map((marcacao) => {
                const condicao = CONDICAO_POR_ID.get(marcacao.condicao) ?? PROCEDIMENTO;
                const Icone = condicao.icone;
                const nome = nomeDaMarcacao(marcacao);
                const geral = marcacao.dente === 0;
                const marcado = selecionados.has(marcacao.id);
                const faces = ORDEM_FACES.filter((face) => marcacao.faces.includes(face)).map((face) => letraDaFace(face, marcacao.dente));
                return (
                  <motion.li
                    key={marcacao.id}
                    layout="position"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: -20, transition: { duration: 0.15 } }}
                    className={cn("group flex items-center gap-2.5 px-4 py-2.5 transition-colors", marcado ? "bg-ouro/6" : "hover:bg-white/3")}
                  >
                    <CaixaSelecao rotulo={`Selecionar ${nome} ${geral ? "(geral)" : `do dente ${marcacao.dente}`}`} rotuloOculto checked={marcado} onChange={() => alternar(marcacao.id)} />
                    <button
                      type="button"
                      onClick={() => !geral && aoSelecionarDente(marcacao.dente)}
                      className={cn("flex min-w-0 flex-1 items-center gap-2.5 text-left", geral && "cursor-default")}
                      title={nomeDoLugar(marcacao)}
                    >
                      <span
                        className={cn(
                          "grid size-9 shrink-0 place-items-center rounded-lg border font-bold tabular-nums",
                          geral ? "text-[9.5px] tracking-wide uppercase" : "text-[12px]",
                          COR_CONDICAO[marcacao.condicao].borda,
                          COR_CONDICAO[marcacao.condicao].fundo,
                          COR_CONDICAO[marcacao.condicao].texto,
                          marcacao.estado === "planejado" && "border-dashed",
                        )}
                      >
                        {geral ? REGIOES[marcacao.regiao ?? "boca"].curto : marcacao.dente}
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-1.5 truncate text-[13px] font-semibold">
                          <Icone className={cn("size-3.5 shrink-0", COR_CONDICAO[marcacao.condicao].texto)} />
                          <span className="truncate">{nome}</span>
                          {faces.length > 0 && <span className="font-mono text-[11.5px] font-normal text-texto-suave">{faces.join(" ")}</span>}
                        </span>
                        <span className="flex items-center gap-1.5 truncate text-[11.5px] text-texto-apagado">
                          {!condicao.semEstado && <SinalEstado estado={marcacao.estado} />}
                          {marcacao.observacao || (marcacao.estado === "realizado" ? quandoDaMarcacao(marcacao, isoParaDataBr) : nomeDoLugar(marcacao))}
                        </span>
                      </span>
                    </button>
                    {!condicao.semEstado && (
                      <span className={cn("shrink-0 text-[12px] font-semibold tabular-nums", marcacao.externo ? "text-texto-apagado line-through" : valores.get(marcacao.id) ? "text-texto-suave" : "text-texto-apagado")} title={marcacao.externo ? "Feito em outro consultório (não entra no total)" : undefined}>
                        {valores.get(marcacao.id) ? formatarReais(valores.get(marcacao.id)!) : "—"}
                      </span>
                    )}
                    {!condicao.semEstado && (
                      <button
                        type="button"
                        onClick={() => aoDefinirEstado(new Set([marcacao.id]), marcacao.estado === "planejado" ? "realizado" : "planejado")}
                        title={marcacao.estado === "planejado" ? "Marcar como feito" : "Voltar para a fazer"}
                        aria-label={marcacao.estado === "planejado" ? "Marcar como feito" : "Voltar para a fazer"}
                        className={cn(
                          "grid size-8 shrink-0 place-items-center rounded-lg opacity-0 transition group-hover:opacity-100 focus-visible:opacity-100",
                          marcacao.estado === "planejado" ? "text-estado-feito hover:bg-estado-feito/12" : "text-estado-fazer hover:bg-estado-fazer/12",
                        )}
                      >
                        <CheckCheck className="size-4" />
                      </button>
                    )}
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        </>
      )}

      {/* Ações em massa */}
      <AnimatePresence>
        {marcadosVisiveis.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.22, ease: SUAVE }}
            className="flex items-center gap-1.5 border-t border-borda-forte bg-elevado px-3 py-2.5"
          >
            <span className="mr-auto pl-1 text-[13px] font-semibold">
              <span className="text-ouro tabular-nums">{marcadosVisiveis.length}</span> {marcadosVisiveis.length === 1 ? "item" : "itens"}
              <span className="ml-1.5 font-normal text-texto-apagado tabular-nums">{formatarReais(somaDe(marcadosVisiveis))}</span>
            </span>
            <button
              type="button"
              onClick={() => executar((ids) => aoDefinirEstado(ids, aba === "planejado" ? "realizado" : "planejado"))}
              className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-[12.5px] font-semibold transition",
                aba === "planejado" ? "bg-estado-feito/12 text-estado-feito hover:bg-estado-feito/20" : "text-texto-suave hover:bg-white/8 hover:text-texto",
              )}
            >
              <CheckCheck className="size-4" /> {aba === "planejado" ? "Feito" : "A fazer"}
            </button>
            <button
              type="button"
              onClick={() => executar(aoExcluir)}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-perigo/12 px-3 text-[12.5px] font-semibold text-perigo transition hover:bg-perigo/20"
            >
              <Trash2 className="size-4" /> Excluir
            </button>
            <button
              type="button"
              onClick={() => setSelecionados(new Set())}
              aria-label="Limpar seleção"
              className="grid size-9 place-items-center rounded-xl text-texto-apagado transition hover:bg-white/8 hover:text-texto"
            >
              <X className="size-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
