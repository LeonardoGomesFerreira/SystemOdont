import { useEffect, useState, type KeyboardEvent, type ReactNode } from "react";
import { Dialog } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import { ArrowDownLeft, ArrowUpRight, Check, CircleCheck, Clock, PencilLine, Repeat, Trash2, X } from "lucide-react";
import { CampoData } from "@/components/ui/CampoData";
import { CampoReais } from "@/components/ui/CampoReais";
import { CATEGORIAS, somarMeses, type TipoLancamento } from "@/constants/financeiro";
import { FORMAS_PAGAMENTO } from "@/constants/orcamentos";
import { SeletorPaciente } from "@/pages/agenda/components/SeletorPaciente";
import { atualizarLancamento, atualizarVarios, criarLancamento, criarLancamentos, novoGrupo, type DadosLancamento, type Lancamento } from "@/services/lancamentos.service";
import { useLancamentos } from "@/stores/lancamentos.store";
import { usePacientes } from "@/stores/pacientes.store";
import { cn } from "@/utils/classes";
import { hojeIso, somarDias } from "@/utils/datas";
import { formatarReais } from "@/utils/dinheiro";
import { notificar } from "@/utils/notificar";

const SUAVE = [0.22, 1, 0.36, 1] as const;

const VAZIO: DadosLancamento = {
  tipo: "entrada",
  descricao: "",
  valorCentavos: 0,
  data: hojeIso(),
  forma: "pix",
  categoria: "consulta",
  pacienteId: null,
  pacienteNome: "",
  observacoes: "",
  pago: true,
  grupoId: null,
};

const MESES_REPETIR = [3, 6, 12, 24];

interface FormLancamentoProps {
  aberto: boolean;
  lancamento: Lancamento | null;
  /** Começo de um novo (ex.: nova despesa). */
  inicio?: Partial<DadosLancamento>;
  aoFechar: () => void;
  aoSalvo: (id: string) => void;
  /** Excluir (com "Desfazer" na página). */
  aoExcluir: (lista: Lancamento[]) => void;
}

/** Registrar uma entrada (recebimento) ou uma despesa. */
export function FormLancamento({ aberto, lancamento, inicio, aoFechar, aoSalvo, aoExcluir }: FormLancamentoProps) {
  const { pacientes } = usePacientes();
  const todos = useLancamentos((estado) => estado.lancamentos);
  const [dados, setDados] = useState<DadosLancamento>(VAZIO);
  const [erros, setErros] = useState<{ valor?: string; descricao?: string }>({});
  const [repetir, setRepetir] = useState(false);
  const [meses, setMeses] = useState(12);
  const [aplicarProximas, setAplicarProximas] = useState(true);

  // As repetições seguintes desta despesa (mesmo grupo, datas depois desta)
  const proximas = lancamento?.grupoId ? todos.filter((item) => item.grupoId === lancamento.grupoId && item.data > lancamento.data) : [];

  useEffect(() => {
    if (!aberto) return;
    if (lancamento) {
      const { id: _id, criadoEm: _criado, ...resto } = lancamento;
      setDados(resto);
    } else {
      const tipo = inicio?.tipo ?? "entrada";
      setDados({ ...VAZIO, data: hojeIso(), categoria: tipo === "saida" ? "materiais" : "consulta", ...inicio });
    }
    setErros({});
    setRepetir(false);
    setMeses(12);
    setAplicarProximas(true);
  }, [aberto, lancamento, inicio]);

  const mudar = (parcial: Partial<DadosLancamento>) => setDados((atual) => ({ ...atual, ...parcial }));
  const entrada = dados.tipo === "entrada";

  function trocarTipo(tipo: TipoLancamento) {
    if (tipo === dados.tipo) return;
    mudar({ tipo, categoria: tipo === "saida" ? "materiais" : "consulta", ...(tipo === "saida" ? { pacienteId: null, pacienteNome: "" } : {}) });
  }

  function salvar() {
    const novos: typeof erros = {};
    if (dados.valorCentavos <= 0) novos.valor = "Informe o valor.";
    const descricao = dados.descricao.trim() || (entrada && dados.pacienteNome ? `Recebimento · ${dados.pacienteNome}` : "");
    if (!descricao) novos.descricao = entrada ? "Descreva a entrada (ou escolha o paciente)." : "Descreva a despesa (ex.: Resina Z350).";
    setErros(novos);
    if (Object.keys(novos).length > 0) return;

    const final = { ...dados, descricao, observacoes: dados.observacoes.trim() };
    const falhou = (erro: unknown) => notificar.falha(erro, "Não consegui salvar");
    let id: string;
    let detalhe = formatarReais(final.valorCentavos);
    if (lancamento) {
      id = lancamento.id;
      atualizarLancamento(id, final).catch(falhou);
      // Mudou o valor do aluguel? Vale também para os próximos meses
      if (proximas.length > 0 && aplicarProximas) {
        const { descricao: d, valorCentavos, categoria, forma, observacoes } = final;
        atualizarVarios(proximas.map((item) => item.id), { descricao: d, valorCentavos, categoria, forma, observacoes }).catch(falhou);
        detalhe += ` · e nas ${proximas.length} próximas`;
      }
    } else if (!entrada && repetir) {
      const grupoId = novoGrupo();
      const serie = Array.from({ length: meses }, (_, indice) => ({ ...final, grupoId, data: somarMeses(final.data, indice), pago: indice === 0 ? final.pago : false }));
      const criados = criarLancamentos(serie);
      id = criados.ids[0]!;
      criados.gravacao.catch(falhou);
      detalhe = `${formatarReais(final.valorCentavos)} por mês · ${meses} meses`;
    } else {
      const criado = criarLancamento(final);
      id = criado.id;
      criado.gravacao.catch(falhou);
    }
    notificar.sucesso(lancamento ? "Lançamento atualizado" : entrada ? "Entrada registrada" : repetir ? "Despesa mensal criada" : final.pago ? "Despesa registrada" : "Conta a pagar registrada", {
      descricao: `${descricao} · ${detalhe}`,
      icone: entrada ? ArrowDownLeft : repetir ? Repeat : ArrowUpRight,
    });
    aoSalvo(id);
    aoFechar();
  }

  function teclas(evento: KeyboardEvent) {
    if ((evento.ctrlKey || evento.metaKey) && (evento.key === "Enter" || evento.key.toLowerCase() === "s")) {
      evento.preventDefault();
      salvar();
    }
  }

  const categorias = CATEGORIAS[dados.tipo];
  const cor = entrada ? "sucesso" : "perigo";

  return (
    <Dialog.Root open={aberto} onOpenChange={(valor) => !valor && aoFechar()}>
      <AnimatePresence>
        {aberto && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm" />
            </Dialog.Overlay>
            <Dialog.Content asChild aria-describedby={undefined} onKeyDown={teclas}>
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 14 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 8 }}
                transition={{ duration: 0.24, ease: SUAVE }}
                className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-1rem)] w-[min(34rem,calc(100vw-1rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-clip rounded-3xl border border-borda-forte bg-elevado shadow-2xl shadow-black/60"
              >
                <div aria-hidden className={cn("pointer-events-none absolute -top-24 -right-16 size-64 rounded-full blur-3xl transition-colors duration-500", entrada ? "bg-sucesso/10" : "bg-perigo/10")} />

                <div className="relative flex items-center gap-3 border-b border-borda px-5 py-4 sm:px-6">
                  <span className={cn("grid size-10 shrink-0 place-items-center rounded-2xl border transition-colors", entrada ? "border-sucesso/30 bg-sucesso/12 text-sucesso" : "border-perigo/30 bg-perigo/12 text-perigo")}>
                    {lancamento ? <PencilLine className="size-5" /> : entrada ? <ArrowDownLeft className="size-5" /> : <ArrowUpRight className="size-5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <Dialog.Title className="text-lg font-semibold tracking-tight">{lancamento ? "Editar lançamento" : entrada ? "Nova entrada avulsa" : "Nova despesa"}</Dialog.Title>
                    <p className="truncate text-xs text-texto-suave">{entrada ? "Fora de orçamento (orçamento aprovado já entra sozinho)." : "Gasto da clínica."} Ctrl+S salva.</p>
                  </div>
                  <Dialog.Close aria-label="Fechar" className="grid size-9 place-items-center rounded-xl border border-borda bg-white/3 text-texto-suave transition hover:bg-white/8 hover:text-texto">
                    <X className="size-4" />
                  </Dialog.Close>
                </div>

                <div className="relative min-h-0 flex-1 space-y-5 overflow-y-auto px-5 py-5 sm:px-6">
                  {/* Tipo */}
                  {!lancamento && (
                    <div className="grid grid-cols-2 gap-1 rounded-2xl border border-borda bg-white/3 p-1" role="radiogroup" aria-label="Tipo">
                      {(
                        [
                          { tipo: "entrada", rotulo: "Entrada", icone: ArrowDownLeft, fundo: "bg-sucesso" },
                          { tipo: "saida", rotulo: "Despesa", icone: ArrowUpRight, fundo: "bg-perigo" },
                        ] as const
                      ).map((opcao) => {
                        const ativo = dados.tipo === opcao.tipo;
                        return (
                          <button
                            key={opcao.tipo}
                            type="button"
                            role="radio"
                            aria-checked={ativo}
                            onClick={() => trocarTipo(opcao.tipo)}
                            className={cn("relative flex h-10 items-center justify-center gap-2 rounded-xl text-[13.5px] font-semibold transition-colors", ativo ? "text-fundo" : "text-texto-suave hover:text-texto")}
                          >
                            {ativo && <motion.span layoutId="tipo-lancamento" transition={{ duration: 0.25, ease: SUAVE }} className={cn("absolute inset-0 rounded-xl", opcao.fundo)} />}
                            <opcao.icone className="relative size-4" />
                            <span className="relative">{opcao.rotulo}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <CampoReais valor={dados.valorCentavos} aoMudar={(valorCentavos) => (mudar({ valorCentavos }), setErros((atual) => ({ ...atual, valor: undefined })))} rotulo="Valor" rotuloVisivel tamanho="grande" erro={erros.valor} autoFocus />

                  {entrada && (
                    <SeletorPaciente
                      pacientes={pacientes}
                      valor={dados.pacienteId ?? ""}
                      aoEscolher={(paciente) => mudar({ pacienteId: paciente?.id ?? null, pacienteNome: paciente?.nome ?? "" })}
                    />
                  )}

                  <div>
                    <label htmlFor="descricao-lancamento" className="mb-1.5 block text-[13px] font-medium text-texto-suave">
                      Descrição {entrada && dados.pacienteNome && <span className="text-texto-apagado">(opcional)</span>}
                    </label>
                    <input
                      id="descricao-lancamento"
                      value={dados.descricao}
                      onChange={(evento) => (mudar({ descricao: evento.target.value }), setErros((atual) => ({ ...atual, descricao: undefined })))}
                      maxLength={120}
                      placeholder={entrada ? "Ex.: Consulta de avaliação" : "Ex.: Resina Z350, conta de luz..."}
                      className={cn("h-11 w-full rounded-xl border bg-white/4 px-3.5 text-[14px] outline-none placeholder:text-texto-apagado focus:border-ouro/50 focus:ring-4 focus:ring-ouro/10", erros.descricao ? "border-perigo/60" : "border-borda-forte")}
                    />
                    {erros.descricao && <p className="mt-1.5 text-[12px] font-medium text-perigo">{erros.descricao}</p>}
                  </div>

                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <CampoData
                        rotulo={entrada ? "Data" : dados.pago ? "Data do pagamento" : "Vencimento"}
                        formato="iso"
                        valor={dados.data}
                        max={somarDias(hojeIso(), 366)}
                        atalhos={[]}
                        aoMudar={(data) => data && mudar({ data })}
                      />
                      <div className="mt-2 flex gap-1.5">
                        {(dados.tipo === "saida" && !dados.pago
                          ? [
                              { rotulo: "Hoje", valor: hojeIso() },
                              { rotulo: "Em 7 dias", valor: somarDias(hojeIso(), 7) },
                              { rotulo: "Em 30 dias", valor: somarDias(hojeIso(), 30) },
                            ]
                          : [
                              { rotulo: "Hoje", valor: hojeIso() },
                              { rotulo: "Ontem", valor: somarDias(hojeIso(), -1) },
                            ]
                        ).map((opcao) => (
                          <Chip key={opcao.rotulo} ativo={dados.data === opcao.valor} aoClicar={() => mudar({ data: opcao.valor })}>
                            {opcao.rotulo}
                          </Chip>
                        ))}
                      </div>
                    </div>
                    <div>
                      <p className="mb-1.5 text-[13px] font-medium text-texto-suave">Forma</p>
                      <div className="flex flex-wrap gap-1.5">
                        {FORMAS_PAGAMENTO.map((forma) => (
                          <Chip key={forma.id} ativo={dados.forma === forma.id} aoClicar={() => mudar({ forma: forma.id })}>
                            <forma.icone className="size-3.5" /> {forma.rotulo}
                          </Chip>
                        ))}
                      </div>
                    </div>
                  </div>

                  {/* Despesa: paga ou a pagar */}
                  {!entrada && (
                    <div>
                      <p className="mb-1.5 text-[13px] font-medium text-texto-suave">Situação</p>
                      <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Situação da despesa">
                        {(
                          [
                            { pago: true, rotulo: "Já paga", icone: CircleCheck, classe: "border-sucesso/40 bg-sucesso/10 text-sucesso" },
                            { pago: false, rotulo: "A pagar", icone: Clock, classe: "border-aviso/40 bg-aviso/10 text-aviso" },
                          ] as const
                        ).map((opcao) => {
                          const ativo = dados.pago === opcao.pago;
                          return (
                            <button
                              key={opcao.rotulo}
                              type="button"
                              role="radio"
                              aria-checked={ativo}
                              onClick={() => mudar({ pago: opcao.pago })}
                              className={cn("inline-flex h-10 items-center justify-center gap-2 rounded-xl border text-[13px] font-semibold transition", ativo ? opcao.classe : "border-borda bg-white/2 text-texto-apagado hover:text-texto-suave")}
                            >
                              <opcao.icone className="size-4" /> {opcao.rotulo}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {/* Repetir todo mês (aluguel, salários, internet...) */}
                  {!entrada && !lancamento && (
                    <div className={cn("rounded-2xl border p-3.5 transition-colors", repetir ? "border-ouro/35 bg-ouro/6" : "border-borda bg-white/2")}>
                      <label className="flex cursor-pointer items-center gap-3">
                        <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl transition-colors", repetir ? "bg-ouro/15 text-ouro" : "bg-white/5 text-texto-apagado")}>
                          <Repeat className="size-4" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="block text-[13.5px] font-semibold">Repetir todo mês</span>
                          <span className="block text-[12px] text-texto-suave">Para aluguel, salários, internet... Os próximos meses entram como "a pagar".</span>
                        </span>
                        <button
                          type="button"
                          role="switch"
                          aria-checked={repetir}
                          aria-label="Repetir todo mês"
                          onClick={() => setRepetir((atual) => !atual)}
                          className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", repetir ? "bg-ouro" : "bg-white/12")}
                        >
                          <motion.span layout transition={{ type: "spring", stiffness: 500, damping: 32 }} className={cn("absolute top-0.5 size-5 rounded-full bg-white shadow", repetir ? "right-0.5" : "left-0.5")} />
                        </button>
                      </label>
                      <AnimatePresence initial={false}>
                        {repetir && (
                          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden">
                            <div className="flex flex-wrap items-center gap-1.5 pt-3 pl-12">
                              <span className="mr-1 text-[12px] text-texto-suave">Por</span>
                              {MESES_REPETIR.map((quantidade) => (
                                <Chip key={quantidade} ativo={meses === quantidade} aoClicar={() => setMeses(quantidade)}>
                                  {quantidade} meses
                                </Chip>
                              ))}
                            </div>
                            {dados.valorCentavos > 0 && (
                              <p className="pt-2 pl-12 text-[12px] text-texto-apagado">
                                {meses}× {formatarReais(dados.valorCentavos)} = <b className="text-texto-suave">{formatarReais(dados.valorCentavos * meses)}</b>, até {new Date(`${somarMeses(dados.data, meses - 1)}T12:00`).toLocaleDateString("pt-BR", { month: "long", year: "numeric" })}
                              </p>
                            )}
                          </motion.div>
                        )}
                      </AnimatePresence>
                    </div>
                  )}

                  {/* Editando uma despesa mensal */}
                  {proximas.length > 0 && (
                    <label className="flex cursor-pointer items-start gap-3 rounded-2xl border border-ouro/30 bg-ouro/6 p-3.5">
                      <input type="checkbox" checked={aplicarProximas} onChange={(evento) => setAplicarProximas(evento.target.checked)} className="mt-0.5 size-4.5 shrink-0 cursor-pointer accent-ouro" />
                      <span className="text-[12.5px] text-texto-suave">
                        <b className="text-texto">Despesa mensal.</b> Aplicar descrição, valor, categoria e forma também às <b className="text-texto">{proximas.length} próximas</b> (as datas e a situação de cada uma continuam iguais).
                      </span>
                    </label>
                  )}

                  <div>
                    <p className="mb-1.5 text-[13px] font-medium text-texto-suave">Categoria</p>
                    <div className="flex flex-wrap gap-1.5">
                      {categorias.map((categoria) => (
                        <Chip key={categoria.id} ativo={dados.categoria === categoria.id} aoClicar={() => mudar({ categoria: categoria.id })}>
                          <categoria.icone className="size-3.5" /> {categoria.rotulo}
                        </Chip>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label htmlFor="obs-lancamento" className="mb-1.5 block text-[13px] font-medium text-texto-suave">
                      Observações <span className="text-texto-apagado">(opcional)</span>
                    </label>
                    <textarea
                      id="obs-lancamento"
                      value={dados.observacoes}
                      onChange={(evento) => mudar({ observacoes: evento.target.value })}
                      rows={2}
                      maxLength={500}
                      placeholder="Ex.: nota fiscal 1234, fornecedor..."
                      className="w-full resize-none rounded-xl border border-borda-forte bg-white/4 px-3.5 py-2.5 text-[13.5px] outline-none placeholder:text-texto-apagado focus:border-ouro/50 focus:ring-4 focus:ring-ouro/10"
                    />
                  </div>
                </div>

                <div className="relative flex flex-wrap items-center justify-end gap-2 border-t border-borda px-5 py-4 sm:px-6">
                  {lancamento && (
                    <div className="mr-auto flex flex-wrap gap-1">
                      <button
                        type="button"
                        onClick={() => {
                          aoExcluir([lancamento]);
                          aoFechar();
                        }}
                        className="inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold text-perigo transition hover:bg-perigo/10"
                      >
                        <Trash2 className="size-4" /> {proximas.length > 0 ? "Só esta" : "Excluir"}
                      </button>
                      {proximas.length > 0 && (
                        <button
                          type="button"
                          onClick={() => {
                            aoExcluir([lancamento, ...proximas]);
                            aoFechar();
                          }}
                          className="inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold text-perigo/80 transition hover:bg-perigo/10 hover:text-perigo"
                        >
                          Excluir esta e as {proximas.length} próximas
                        </button>
                      )}
                    </div>
                  )}
                  <button type="button" onClick={aoFechar} className="h-11 rounded-xl px-4 text-[13px] font-semibold text-texto-suave transition hover:text-texto">
                    Cancelar
                  </button>
                  <motion.button
                    type="button"
                    whileTap={{ scale: 0.97 }}
                    onClick={salvar}
                    className={cn("inline-flex h-11 items-center gap-2 rounded-xl px-5 text-[13.5px] font-semibold text-fundo shadow-lg transition hover:brightness-110", cor === "sucesso" ? "bg-sucesso shadow-sucesso/20" : "bg-perigo shadow-perigo/20")}
                  >
                    <Check className="size-4" /> {lancamento ? "Salvar" : entrada ? "Registrar entrada" : repetir ? `Criar ${meses} meses` : "Registrar despesa"}
                  </motion.button>
                </div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

function Chip({ children, ativo, aoClicar }: { children: ReactNode; ativo: boolean; aoClicar: () => void }) {
  return (
    <button
      type="button"
      onClick={aoClicar}
      aria-pressed={ativo}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12px] font-semibold transition",
        ativo ? "border-ouro/45 bg-ouro/12 text-ouro-claro" : "border-borda bg-white/3 text-texto-suave hover:border-borda-forte hover:text-texto",
      )}
    >
      {children}
    </button>
  );
}