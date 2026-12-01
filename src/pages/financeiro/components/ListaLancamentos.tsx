import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowDownLeft, ArrowUpRight, Clock, ListChecks, Receipt, Repeat, Search, Trash2, X } from "lucide-react";
import { CaixaSelecao } from "@/components/ui/CaixaSelecao";
import { CATEGORIA_POR_ID } from "@/constants/financeiro";
import { FORMA_POR_ID } from "@/constants/orcamentos";
import type { Lancamento } from "@/services/lancamentos.service";
import { cn } from "@/utils/classes";
import { dataAmigavel } from "@/utils/datas";
import { formatarReais } from "@/utils/dinheiro";

const SUAVE = [0.22, 1, 0.36, 1] as const;
type Filtro = "todos" | "entrada" | "saida";
const semAcento = (texto: string) => texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

interface ListaLancamentosProps {
  lancamentos: Lancamento[];
  carregando: boolean;
  rotuloPeriodo: string;
  aoEditar: (lancamento: Lancamento) => void;
  aoExcluir: (lista: Lancamento[]) => void;
}

/** Extrato do período, agrupado por dia, com busca e exclusão em massa. */
export function ListaLancamentos({ lancamentos, carregando, rotuloPeriodo, aoEditar, aoExcluir }: ListaLancamentosProps) {
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [busca, setBusca] = useState("");
  const [selecionando, setSelecionando] = useState(false);
  const [marcados, setMarcados] = useState<Set<string>>(new Set());

  const lista = useMemo(() => {
    const termo = semAcento(busca.trim());
    return lancamentos.filter(
      (item) =>
        (filtro === "todos" || item.tipo === filtro) &&
        (!termo || semAcento(`${item.descricao} ${item.pacienteNome} ${CATEGORIA_POR_ID.get(item.categoria)?.rotulo ?? ""} ${item.observacoes}`).includes(termo)),
    );
  }, [lancamentos, filtro, busca]);

  const grupos = useMemo(() => {
    const mapa = new Map<string, Lancamento[]>();
    for (const item of lista) mapa.set(item.data, [...(mapa.get(item.data) ?? []), item]);
    return [...mapa.entries()];
  }, [lista]);

  const escolhidos = lista.filter((item) => marcados.has(item.id));
  const todos = lista.length > 0 && escolhidos.length === lista.length;

  function alternar(id: string) {
    setMarcados((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }
  function sair() {
    setSelecionando(false);
    setMarcados(new Set());
  }

  const contagem = { todos: lancamentos.length, entrada: lancamentos.filter((item) => item.tipo === "entrada").length, saida: lancamentos.filter((item) => item.tipo === "saida").length };

  return (
    <section className="overflow-hidden rounded-3xl border border-borda bg-superficie/60">
      <div className="flex flex-wrap items-center gap-3 border-b border-borda px-4 py-3.5 sm:px-5">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-ouro/12 text-ouro">
          <Receipt className="size-4.5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold">Despesas e entradas avulsas</h3>
          <p className="truncate text-xs text-texto-suave">{rotuloPeriodo}</p>
        </div>
        <div className="flex w-full rounded-xl border border-borda bg-white/3 p-1 sm:w-auto" role="tablist" aria-label="Filtrar movimentações">
          {(
            [
              { id: "todos", rotulo: "Todas" },
              { id: "entrada", rotulo: "Entradas" },
              { id: "saida", rotulo: "Despesas" },
            ] as const
          ).map((opcao) => {
            const ativo = filtro === opcao.id;
            return (
              <button
                key={opcao.id}
                type="button"
                role="tab"
                aria-selected={ativo}
                onClick={() => setFiltro(opcao.id)}
                className={cn("relative flex-1 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold transition-colors sm:flex-none", ativo ? "text-texto" : "text-texto-suave hover:text-texto")}
              >
                {ativo && <motion.span layoutId="filtro-movimentos" transition={{ duration: 0.25, ease: SUAVE }} className="absolute inset-0 rounded-lg bg-white/8" />}
                <span className="relative">
                  {opcao.rotulo} <span className="text-texto-apagado tabular-nums">{contagem[opcao.id]}</span>
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 border-b border-borda px-4 py-2.5 sm:px-5">
        <label className="flex h-9 min-w-44 flex-1 items-center gap-2 rounded-xl border border-borda bg-white/3 px-3 transition focus-within:border-ouro/50">
          <Search className="size-4 text-texto-apagado" />
          <input value={busca} onChange={(evento) => setBusca(evento.target.value)} placeholder="Buscar descrição, paciente, categoria..." aria-label="Buscar movimentação" className="h-full min-w-0 flex-1 bg-transparent text-[13px] outline-none placeholder:text-texto-apagado" />
          {busca && (
            <button type="button" onClick={() => setBusca("")} aria-label="Limpar busca" className="text-texto-apagado hover:text-texto">
              <X className="size-3.5" />
            </button>
          )}
        </label>
        {selecionando && lista.length > 0 && (
          <CaixaSelecao checked={todos} onChange={() => setMarcados(todos ? new Set() : new Set(lista.map((item) => item.id)))} rotulo="Todas" className="px-1" />
        )}
        <AnimatePresence>
          {escolhidos.length > 0 && (
            <motion.button
              type="button"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              onClick={() => {
                aoExcluir(escolhidos);
                sair();
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-perigo/90 px-3 text-[12.5px] font-semibold text-white transition hover:bg-perigo"
            >
              <Trash2 className="size-4" /> Excluir {escolhidos.length}
            </motion.button>
          )}
        </AnimatePresence>
        <button
          type="button"
          onClick={() => (selecionando ? sair() : setSelecionando(true))}
          className={cn("inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-[12.5px] font-semibold transition", selecionando ? "border-ouro/40 bg-ouro/10 text-ouro" : "border-borda bg-white/3 text-texto-suave hover:text-texto")}
        >
          {selecionando ? <X className="size-4" /> : <ListChecks className="size-4" />} {selecionando ? "Cancelar" : "Selecionar"}
        </button>
      </div>

      {carregando ? (
        <div className="space-y-3 p-5">
          {[0, 1, 2, 3].map((indice) => (
            <div key={indice} className="h-11 animate-pulse rounded-xl bg-white/4" />
          ))}
        </div>
      ) : grupos.length === 0 ? (
        <div className="grid place-items-center px-6 py-14 text-center">
          <Receipt className="size-8 text-texto-apagado" />
          <p className="mt-2 text-[13.5px] font-semibold">{lancamentos.length === 0 ? "Nenhum lançamento neste período" : "Nada encontrado"}</p>
          <p className="text-[12px] text-texto-apagado">{lancamentos.length === 0 ? "Registre as despesas da clínica (e entradas fora de orçamento) para ver o lucro real." : "Tente outra busca ou filtro."}</p>
        </div>
      ) : (
        <div>
          {grupos.map(([data, itens]) => {
            const saldo = itens.reduce((soma, item) => soma + (item.tipo === "entrada" ? item.valorCentavos : -item.valorCentavos), 0);
            return (
              <div key={data}>
                <div className="sticky top-0 z-10 flex items-center justify-between border-b border-borda bg-superficie/95 px-4 py-1.5 text-[11px] font-bold tracking-[0.12em] text-texto-apagado uppercase backdrop-blur sm:px-5">
                  <span>{dataAmigavel(data)}</span>
                  <span className={cn("tracking-normal tabular-nums", saldo < 0 ? "text-perigo" : "text-texto-suave")}>
                    {saldo >= 0 ? "+" : "−"} {formatarReais(Math.abs(saldo))}
                  </span>
                </div>
                <ul>
                  <AnimatePresence initial={false}>
                    {itens.map((item) => {
                      const entrada = item.tipo === "entrada";
                      const categoria = CATEGORIA_POR_ID.get(item.categoria);
                      const forma = FORMA_POR_ID.get(item.forma);
                      const marcado = marcados.has(item.id);
                      return (
                        <motion.li
                          key={item.id}
                          layout="position"
                          initial={{ opacity: 0 }}
                          animate={{ opacity: 1 }}
                          exit={{ opacity: 0, x: -24, transition: { duration: 0.2 } }}
                          className={cn("flex items-center gap-3 border-b border-borda px-4 py-3 transition-colors last:border-0 sm:px-5", marcado ? "bg-ouro/6" : "hover:bg-white/2")}
                        >
                          {selecionando && <CaixaSelecao checked={marcado} onChange={() => alternar(item.id)} rotulo={`Selecionar ${item.descricao}`} rotuloOculto />}
                          <button type="button" onClick={() => (selecionando ? alternar(item.id) : aoEditar(item))} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                            <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", entrada ? "bg-sucesso/10 text-sucesso" : "bg-perigo/10 text-perigo")}>
                              {entrada ? <ArrowDownLeft className="size-4" /> : <ArrowUpRight className="size-4" />}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="flex items-center gap-1.5">
                                <span className="truncate text-[13.5px] font-semibold">{item.descricao}</span>
                                {item.grupoId && <Repeat className="size-3 shrink-0 text-ouro" aria-label="Despesa mensal" />}
                                {!item.pago && (
                                  <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-aviso/12 px-1.5 py-px text-[10.5px] font-semibold text-aviso">
                                    <Clock className="size-2.5" /> a pagar
                                  </span>
                                )}
                              </span>
                              <span className="block truncate text-[11.5px] text-texto-apagado">
                                {[categoria?.rotulo, forma?.rotulo, entrada && item.pacienteNome && !item.descricao.includes(item.pacienteNome) ? item.pacienteNome : ""].filter(Boolean).join(" · ")}
                              </span>
                            </span>
                            <span className={cn("shrink-0 text-[14px] font-bold tabular-nums", entrada ? "text-texto" : "text-perigo")}>
                              {entrada ? "+" : "−"} {formatarReais(item.valorCentavos)}
                            </span>
                          </button>
                        </motion.li>
                      );
                    })}
                  </AnimatePresence>
                </ul>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
