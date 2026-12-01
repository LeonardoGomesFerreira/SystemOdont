import { useEffect, useMemo, useState } from "react";
import { AlertDialog } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import { NotebookPen, PencilLine, Plus, Search, SearchX, Stethoscope, Trash2, X } from "lucide-react";
import { CaixaSelecao } from "@/components/ui/CaixaSelecao";
import { IconeDente } from "@/components/ui/IconeDente";
import { nomeDoDente } from "@/constants/odontograma";
import { excluirEvolucoes, restaurarEvolucoes, type Evolucao } from "@/services/evolucoes.service";
import type { Paciente } from "@/services/pacientes.service";
import { useEvolucoes } from "@/stores/evolucoes.store";
import { cn } from "@/utils/classes";
import { deIso } from "@/utils/datas";
import { notificar } from "@/utils/notificar";
import { tempoDesde } from "@/utils/relativo";
import { plural } from "@/utils/texto";
import { FormEvolucao } from "./FormEvolucao";

const SUAVE = [0.22, 1, 0.36, 1] as const;

const semAcento = (texto: string) => texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

interface AbaEvolucaoProps {
  paciente: Paciente;
  /** Veio do botão "Nova evolução" de outra aba: já abre o formulário. */
  abrirNova: boolean;
  aoAbriuNova: () => void;
}

/** A linha do tempo do tratamento: o que foi feito em cada atendimento. */
export function AbaEvolucao({ paciente, abrirNova, aoAbriuNova }: AbaEvolucaoProps) {
  const { carregando, evolucoes } = useEvolucoes();
  const [form, setForm] = useState<{ aberto: boolean; evolucao: Evolucao | null }>({ aberto: false, evolucao: null });
  const [busca, setBusca] = useState("");
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [paraExcluir, setParaExcluir] = useState<Evolucao[] | null>(null);
  const [destaque, setDestaque] = useState<string | null>(null);

  useEffect(() => {
    if (!abrirNova) return;
    setForm({ aberto: true, evolucao: null });
    aoAbriuNova();
  }, [abrirNova]);

  useEffect(() => {
    if (!destaque) return;
    const tempo = window.setTimeout(() => setDestaque(null), 2200);
    return () => window.clearTimeout(tempo);
  }, [destaque]);

  const doPaciente = useMemo(() => evolucoes.filter((evolucao) => evolucao.pacienteId === paciente.id), [evolucoes, paciente.id]);

  const filtradas = useMemo(() => {
    const termo = semAcento(busca.trim());
    if (!termo) return doPaciente;
    return doPaciente.filter((evolucao) => semAcento(`${evolucao.procedimentos.join(" ")} ${evolucao.descricao} ${evolucao.dentes.join(" ")}`).includes(termo));
  }, [doPaciente, busca]);

  // Agrupa por mês: "novembro de 2026"
  const grupos = useMemo(() => {
    const mapa = new Map<string, Evolucao[]>();
    for (const evolucao of filtradas) {
      const chave = evolucao.data.slice(0, 7);
      mapa.set(chave, [...(mapa.get(chave) ?? []), evolucao]);
    }
    return [...mapa.entries()].map(([chave, itens]) => ({
      chave,
      titulo: deIso(`${chave}-01`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" }),
      itens,
    }));
  }, [filtradas]);

  const marcadas = filtradas.filter((evolucao) => selecionados.has(evolucao.id));
  const todas = filtradas.length > 0 && marcadas.length === filtradas.length;

  function alternar(id: string) {
    setSelecionados((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }

  function excluir(lista: Evolucao[]) {
    excluirEvolucoes(lista).catch((erro: unknown) => notificar.falha(erro, "Não consegui excluir"));
    setSelecionados(new Set());
    notificar.desfazer({
      titulo: lista.length === 1 ? "Evolução excluída" : `${lista.length} evoluções excluídas`,
      descricao: lista.length === 1 ? `${deIso(lista[0]!.data).toLocaleDateString("pt-BR")} · ${paciente.nome}` : paciente.nome,
      aoDesfazer: () => restaurarEvolucoes(lista),
      textoDesfeito: lista.length === 1 ? "Evolução de volta!" : "Evoluções de volta!",
    });
  }

  return (
    <div className="space-y-4">
      {/* Barra: nova + busca */}
      <div className="flex flex-wrap items-center gap-2.5">
        {!form.aberto && (
          <button
            type="button"
            onClick={() => setForm({ aberto: true, evolucao: null })}
            className="group inline-flex h-11 items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-4.5 text-sm font-semibold text-fundo shadow-lg shadow-ouro/25 transition hover:brightness-110 active:scale-[0.98]"
          >
            <Plus className="size-4.5 transition-transform group-hover:rotate-90" strokeWidth={2.4} /> Nova evolução
          </button>
        )}
        {doPaciente.length > 0 && (
          <div className="group relative min-w-56 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-texto-apagado transition-colors group-focus-within:text-ciano" />
            <input
              value={busca}
              onChange={(evento) => setBusca(evento.target.value)}
              onKeyDown={(evento) => evento.key === "Escape" && setBusca("")}
              placeholder="Buscar por procedimento, dente ou anotação..."
              aria-label="Buscar evolução"
              className="h-11 w-full rounded-xl border border-borda-forte bg-white/3 pr-10 pl-10 text-sm text-texto transition outline-none placeholder:text-texto-apagado focus:border-ciano/60 focus:bg-white/5 focus:ring-4 focus:ring-ciano/10"
            />
            {busca && (
              <button type="button" aria-label="Limpar busca" onClick={() => setBusca("")} className="absolute top-1/2 right-2.5 grid size-7 -translate-y-1/2 place-items-center rounded-lg text-texto-apagado transition hover:bg-white/8 hover:text-texto">
                <X className="size-4" />
              </button>
            )}
          </div>
        )}
      </div>

      <AnimatePresence>
        {form.aberto && (
          <FormEvolucao
            key={form.evolucao?.id ?? "nova"}
            paciente={paciente}
            evolucao={form.evolucao}
            aoFechar={() => setForm({ aberto: false, evolucao: null })}
            aoSalvo={setDestaque}
          />
        )}
      </AnimatePresence>

      {/* Linha do tempo */}
      {carregando ? (
        <div className="space-y-3">
          {Array.from({ length: 3 }, (_, indice) => (
            <div key={indice} className="h-24 animate-pulse rounded-2xl border border-borda bg-white/3" />
          ))}
        </div>
      ) : doPaciente.length === 0 ? (
        !form.aberto && (
          <div className="grid place-items-center gap-3 rounded-2xl border border-dashed border-borda-forte bg-superficie/60 px-6 py-14 text-center">
            <span className="grid size-14 place-items-center rounded-2xl border border-ouro/30 bg-ouro/10 text-ouro">
              <NotebookPen className="size-6" />
            </span>
            <p className="text-sm font-semibold">Nenhuma evolução ainda</p>
            <p className="max-w-sm text-[12.5px] text-texto-suave">
              Registre aqui o que foi feito em cada atendimento. Ao marcar itens do odontograma como “feitos”, eles entram aqui sozinhos.
            </p>
          </div>
        )
      ) : filtradas.length === 0 ? (
        <div className="grid place-items-center gap-2 rounded-2xl border border-borda bg-superficie/60 px-6 py-10 text-center">
          <SearchX className="size-5 text-texto-suave" />
          <p className="text-sm font-semibold">Nada encontrado para “{busca}”</p>
        </div>
      ) : (
        <div className="space-y-6">
          <div className="flex items-center gap-2.5 px-1">
            <CaixaSelecao
              rotulo={todas ? "Desmarcar todas" : "Selecionar todas"}
              rotuloOculto
              checked={todas}
              ref={(elemento) => {
                if (elemento) elemento.indeterminate = marcadas.length > 0 && !todas;
              }}
              onChange={() => setSelecionados(todas ? new Set() : new Set(filtradas.map((evolucao) => evolucao.id)))}
            />
            <span className="text-[11px] font-bold tracking-[0.14em] text-texto-apagado uppercase">{plural(filtradas.length, "registro")}</span>
          </div>

          {grupos.map((grupo) => (
            <section key={grupo.chave}>
              <h4 className="mb-3 pl-1 text-[12px] font-bold tracking-[0.14em] text-texto-apagado uppercase">{grupo.titulo}</h4>
              <ol className="relative space-y-3 border-l border-borda-forte pl-6 sm:ml-5">
                <AnimatePresence initial={false}>
                  {grupo.itens.map((evolucao, indice) => {
                    const data = deIso(evolucao.data);
                    const marcada = selecionados.has(evolucao.id);
                    return (
                      <motion.li
                        key={evolucao.id}
                        layout="position"
                        initial={{ opacity: 0, x: -10 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: -20, transition: { duration: 0.18 } }}
                        transition={{ duration: 0.3, delay: Math.min(indice, 8) * 0.03, ease: SUAVE }}
                        className="group relative"
                      >
                        {/* Ponto na linha */}
                        <span
                          className={cn(
                            "absolute top-5 -left-7.75 size-3.5 rounded-full border-2 border-fundo",
                            evolucao.origem === "odontograma" ? "bg-info" : "bg-ouro",
                            destaque === evolucao.id && "animate-ping",
                          )}
                        />
                        <div
                          className={cn(
                            "flex gap-3 rounded-2xl border p-3.5 transition-colors sm:gap-4 sm:p-4",
                            marcada ? "border-ouro/40 bg-ouro/6" : "border-borda bg-superficie/80 hover:border-borda-forte",
                            destaque === evolucao.id && "border-sucesso/40 bg-sucesso/6",
                          )}
                        >
                          <CaixaSelecao rotulo="Selecionar evolução" rotuloOculto checked={marcada} onChange={() => alternar(evolucao.id)} className="mt-1 self-start" />

                          {/* Data */}
                          <div className="grid w-12 shrink-0 place-items-center self-start rounded-xl border border-borda bg-white/3 py-1.5 text-center">
                            <span className="text-lg leading-none font-bold tabular-nums">{data.getDate()}</span>
                            <span className="text-[10px] font-bold text-texto-apagado uppercase">{data.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")}</span>
                          </div>

                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {evolucao.procedimentos.length > 0 ? (
                                evolucao.procedimentos.map((procedimento) => (
                                  <span key={procedimento} className="inline-flex items-center gap-1 rounded-lg border border-ouro/25 bg-ouro/8 px-2 py-0.5 text-[12.5px] font-semibold text-ouro-claro">
                                    <Stethoscope className="size-3" /> {procedimento}
                                  </span>
                                ))
                              ) : (
                                <span className="text-[13px] font-semibold">Anotação</span>
                              )}
                              {evolucao.origem === "odontograma" && (
                                <span className="inline-flex items-center gap-1 rounded-full border border-info/30 bg-info/10 px-2 py-0.5 text-[10.5px] font-bold text-info">
                                  <IconeDente className="size-3" /> do odontograma
                                </span>
                              )}
                            </div>
                            {evolucao.descricao && <p className="mt-2 text-[13.5px] leading-relaxed whitespace-pre-line text-texto-suave">{evolucao.descricao}</p>}
                            <div className="mt-2 flex flex-wrap items-center gap-1.5 text-[11.5px] text-texto-apagado">
                              {evolucao.dentes.map((dente) => (
                                <span key={dente} title={nomeDoDente(dente)} className="rounded-md border border-ciano/25 bg-ciano/8 px-1.5 py-px font-bold text-ciano tabular-nums">
                                  {dente}
                                </span>
                              ))}
                              <span>
                                {data.toLocaleDateString("pt-BR", { weekday: "long" })} · {tempoDesde(data)}
                              </span>
                            </div>
                          </div>

                          <div className="flex shrink-0 flex-col gap-1 self-start opacity-0 transition group-hover:opacity-100 focus-within:opacity-100">
                            <button
                              type="button"
                              onClick={() => setForm({ aberto: true, evolucao })}
                              aria-label="Editar"
                              title="Editar"
                              className="grid size-8 place-items-center rounded-lg text-texto-apagado transition hover:bg-ouro/12 hover:text-ouro"
                            >
                              <PencilLine className="size-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setParaExcluir([evolucao])}
                              aria-label="Excluir"
                              title="Excluir"
                              className="grid size-8 place-items-center rounded-lg text-texto-apagado transition hover:bg-perigo/12 hover:text-perigo"
                            >
                              <Trash2 className="size-4" />
                            </button>
                          </div>
                        </div>
                      </motion.li>
                    );
                  })}
                </AnimatePresence>
              </ol>
            </section>
          ))}
        </div>
      )}

      {/* Ações em massa */}
      <AnimatePresence>
        {marcadas.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.96 }}
            transition={{ duration: 0.28, ease: SUAVE }}
            className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1.5 rounded-2xl border border-borda-forte bg-elevado/95 p-1.5 pl-4 shadow-2xl shadow-black/60 backdrop-blur-xl"
          >
            <span className="mr-2 text-sm font-semibold whitespace-nowrap">
              <span className="text-ouro tabular-nums">{marcadas.length}</span> {marcadas.length === 1 ? "selecionada" : "selecionadas"}
            </span>
            <button type="button" onClick={() => setParaExcluir(marcadas)} className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-perigo/12 px-3 text-[13px] font-semibold text-perigo transition hover:bg-perigo/20">
              <Trash2 className="size-4" /> Excluir
            </button>
            <button type="button" onClick={() => setSelecionados(new Set())} aria-label="Limpar seleção" className="grid size-9 place-items-center rounded-xl text-texto-apagado transition hover:bg-white/8 hover:text-texto">
              <X className="size-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Confirmação */}
      <AlertDialog.Root open={paraExcluir !== null} onOpenChange={(aberto) => !aberto && setParaExcluir(null)}>
        <AnimatePresence>
          {paraExcluir && (
            <AlertDialog.Portal forceMount>
              <AlertDialog.Overlay asChild>
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-60 bg-black/60 backdrop-blur-sm" />
              </AlertDialog.Overlay>
              <AlertDialog.Content asChild>
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.2, ease: SUAVE }}
                  className="fixed top-1/2 left-1/2 z-60 w-[min(24rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-borda-forte bg-elevado p-6 shadow-2xl shadow-black/60"
                >
                  <span className="grid size-12 place-items-center rounded-2xl border border-perigo/25 bg-perigo/10 text-perigo">
                    <Trash2 className="size-5" />
                  </span>
                  <AlertDialog.Title className="mt-4 text-lg font-semibold tracking-tight">
                    {paraExcluir.length === 1 ? "Excluir esta evolução?" : `Excluir ${paraExcluir.length} evoluções?`}
                  </AlertDialog.Title>
                  <AlertDialog.Description className="mt-1 text-sm text-texto-suave">
                    O registro some do prontuário. Logo depois, você ainda pode desfazer pela notificação.
                    <span className="mt-2 block text-xs text-texto-apagado">O odontograma não muda.</span>
                  </AlertDialog.Description>
                  <div className="mt-6 flex gap-3">
                    <AlertDialog.Cancel className="h-11 flex-1 rounded-xl border border-borda-forte bg-white/3 text-sm font-semibold transition hover:bg-white/6">Cancelar</AlertDialog.Cancel>
                    <AlertDialog.Action onClick={() => excluir(paraExcluir)} className="h-11 flex-1 rounded-xl bg-perigo text-sm font-semibold text-white shadow-lg shadow-perigo/25 transition hover:brightness-110">
                      Excluir
                    </AlertDialog.Action>
                  </div>
                </motion.div>
              </AlertDialog.Content>
            </AlertDialog.Portal>
          )}
        </AnimatePresence>
      </AlertDialog.Root>
    </div>
  );
}
