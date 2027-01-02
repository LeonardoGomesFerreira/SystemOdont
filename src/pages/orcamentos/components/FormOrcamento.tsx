import { useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { AlertDialog, Dialog } from "radix-ui";
import { animate, AnimatePresence, motion, Reorder, useDragControls } from "motion/react";
import {
  CalendarClock,
  CalendarDays,
  Check,
  CircleDollarSign,
  ClipboardList,
  FilePlus2,
  FileDown,
  FileText,
  GripVertical,
  Minus,
  PencilLine,
  Percent,
  Plus,
  Printer,
  Search,
  Send,
  Sparkles,
  Stethoscope,
  Trash2,
  UserRound,
  X,
} from "lucide-react";
import { IconeDente } from "@/components/ui/IconeDente";
import { useNavigate } from "react-router";
import { CONDICAO_POR_ID, grupoDoDente, NOME_GRUPO, nomeDoDente, REGIOES } from "@/constants/odontograma";
import {
  calcularTotais,
  DICA_STATUS,
  foiFechado,
  FORMAS_PAGAMENTO,
  FORMA_POR_ID,
  numeroDoOrcamento,
  recebimentoDe,
  SITUACOES,
  situacaoDe,
  textoPagamento,
  TODOS_STATUS,
  valorLiquidoDoItem,
  type Desconto,
  type ItemOrcamento,
  type Pagamento,
  type StatusOrcamento,
  type TipoOrcamento,
} from "@/constants/orcamentos";
import { SeletorPaciente } from "@/pages/agenda/components/SeletorPaciente";
import { ordenarMarcacoes } from "@/pages/odontograma/marcacoes";
import { atualizarOrcamento, criarOrcamento, novaValidade, type DadosOrcamento, type Orcamento } from "@/services/orcamentos.service";
import type { Paciente } from "@/services/pacientes.service";
import { useOdontogramas } from "@/stores/odontogramas.store";
import { usePacientes } from "@/stores/pacientes.store";
import { usePerfil } from "@/stores/perfil.store";
import { useServicos } from "@/stores/servicos.store";
import { isoParaDataBr, mascaraCpf, mascaraTelefone } from "@/utils/brasil";
import { CampoData } from "@/components/ui/CampoData";
import { cn } from "@/utils/classes";
import { hojeIso, somarDias } from "@/utils/datas";
import { centavosDoTexto, formatarReais, mascaraReais, textoDosCentavos } from "@/utils/dinheiro";
import { notificar } from "@/utils/notificar";
import { baixarPdf } from "@/services/envioPdf.service";
import { enviarPdfComAviso } from "@/utils/enviarPdfComAviso";
import { gerarPdfOrcamento } from "@/utils/pdf/orcamento.pdf";
import { assinaturaDoPerfil, imprimirOrcamentos, legendaDoOrcamento, type DocumentoOrcamento } from "../documento";
import { itemAvulso, itemDaMarcacao, itemDoServico, semAcento } from "../itens";

const SUAVE = [0.22, 1, 0.36, 1] as const;

/** Começo de um orçamento novo (vindo do prontuário, de "duplicar"...). */
export interface InicioOrcamento {
  pacienteId?: string;
  itens?: ItemOrcamento[];
  desconto?: Desconto;
  pagamento?: Pagamento;
  observacoes?: string;
  /** Já traz todo o plano de tratamento do paciente. */
  comPlano?: boolean;
  /** "odontograma": só o paciente e os procedimentos lançados no odontograma dele. */
  tipo?: TipoOrcamento;
}

interface FormOrcamentoProps {
  aberto: boolean;
  /** Editando um que já existe (ou null para novo). */
  orcamento: Orcamento | null;
  inicio?: InicioOrcamento;
  aoFechar: () => void;
  aoSalvo: (id: string) => void;
}

interface Rascunho {
  pacienteId: string;
  itens: ItemOrcamento[];
  desconto: Desconto;
  pagamento: Pagamento;
  status: StatusOrcamento;
  validade: string;
  observacoes: string;
  tipo: TipoOrcamento;
  pagarPorProcedimento: boolean;
}

const PAGAMENTO_PADRAO: Pagamento = { forma: "pix", parcelas: 1, entradaCentavos: 0 };

function rascunhoInicial(orcamento: Orcamento | null, inicio?: InicioOrcamento): Rascunho {
  if (orcamento) {
    const { pacienteId, itens, desconto, pagamento, status, validade, observacoes, tipo, pagarPorProcedimento } = orcamento;
    return { pacienteId, itens, desconto, pagamento, status, validade, observacoes, tipo, pagarPorProcedimento };
  }
  return {
    pacienteId: inicio?.pacienteId ?? "",
    itens: inicio?.itens ?? [],
    desconto: inicio?.desconto ?? { tipo: "percentual", valor: 0 },
    pagamento: inicio?.pagamento ?? PAGAMENTO_PADRAO,
    status: "pendente",
    validade: novaValidade(),
    observacoes: inicio?.observacoes ?? "",
    tipo: inicio?.tipo ?? "avulso",
    pagarPorProcedimento: false,
  };
}

/** Criar ou editar um orçamento: itens à esquerda, resumo ao vivo à direita. */
export function FormOrcamento({ aberto, orcamento, inicio, aoFechar, aoSalvo }: FormOrcamentoProps) {
  const navegar = useNavigate();
  const { pacientes } = usePacientes();
  const { servicos } = useServicos();
  const porPaciente = useOdontogramas((estado) => estado.porPaciente);
  const perfil = usePerfil();

  const [rascunho, setRascunho] = useState<Rascunho>(() => rascunhoInicial(orcamento, inicio));
  const original = useRef(JSON.stringify(rascunho));
  const [erros, setErros] = useState<{ paciente?: string; itens?: string }>({});
  const [confirmandoSaida, setConfirmandoSaida] = useState(false);
  const [focarItem, setFocarItem] = useState<string | null>(null);

  // Reabriu: começa do zero (ou do orçamento escolhido)
  useEffect(() => {
    if (!aberto) return;
    const novo = rascunhoInicial(orcamento, inicio);
    // Veio do prontuário: já traz o plano inteiro
    if (!orcamento && (inicio?.comPlano || inicio?.tipo === "odontograma") && inicio.pacienteId && novo.itens.length === 0) {
      const plano = planoDe(inicio.pacienteId);
      novo.itens = plano.map((marcacao) => itemDaMarcacao(marcacao, servicos));
    }
    setRascunho(novo);
    original.current = JSON.stringify(novo);
    setErros({});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [aberto, orcamento?.id]);

  const paciente = pacientes.find((item) => item.id === rascunho.pacienteId) ?? null;
  const totais = useMemo(() => calcularTotais(rascunho.itens, rascunho.desconto, rascunho.pagamento), [rascunho.itens, rascunho.desconto, rascunho.pagamento]);
  const sujo = JSON.stringify(rascunho) !== original.current;
  const doOdontograma = rascunho.tipo === "odontograma";
  const recebimento = useMemo(() => recebimentoDe(rascunho.itens, totais), [rascunho.itens, totais]);
  const podePagar = foiFechado(rascunho.status) || recebimento.itensPagos > 0;

  function planoDe(pacienteId: string) {
    const odontograma = porPaciente.get(pacienteId);
    return ordenarMarcacoes((odontograma?.marcacoes ?? []).filter((marcacao) => marcacao.estado === "planejado" && !CONDICAO_POR_ID.get(marcacao.condicao)?.semEstado));
  }

  // Itens do plano que ainda não estão no orçamento
  const planoDisponivel = useMemo(() => {
    if (!rascunho.pacienteId) return [];
    const usados = new Set(rascunho.itens.map((item) => item.marcacaoId).filter(Boolean));
    // Também esconde o que já foi lançado à mão (mesmo dente + mesmo procedimento)
    const base = (texto: string) => semAcento(texto.split(" (")[0] ?? texto).trim();
    return planoDe(rascunho.pacienteId).filter((marcacao) => {
      if (usados.has(marcacao.id)) return false;
      const nome = base(itemDaMarcacao(marcacao, servicos).descricao);
      return !rascunho.itens.some((item) => (item.dente ?? 0) === marcacao.dente && base(item.descricao) === nome);
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rascunho.pacienteId, rascunho.itens, porPaciente, servicos]);

  /* ---------- Alterações ---------- */
  const mudar = (parcial: Partial<Rascunho>) => setRascunho((atual) => ({ ...atual, ...parcial }));
  const mudarItem = (id: string, parcial: Partial<ItemOrcamento>) => setRascunho((atual) => ({ ...atual, itens: atual.itens.map((item) => (item.id === id ? { ...item, ...parcial } : item)) }));

  function adicionar(novos: ItemOrcamento[], focar = false) {
    if (novos.length === 0) return;
    setRascunho((atual) => ({ ...atual, itens: [...atual.itens, ...novos] }));
    setErros((atual) => ({ ...atual, itens: undefined }));
    if (focar) setFocarItem(novos[0]!.id);
  }

  function remover(item: ItemOrcamento) {
    const posicao = rascunho.itens.findIndex((atual) => atual.id === item.id);
    setRascunho((atual) => ({ ...atual, itens: atual.itens.filter((atual) => atual.id !== item.id) }));
    notificar.desfazer({
      titulo: "Item removido",
      descricao: item.descricao || "Item sem nome",
      duracao: 5000,
      aoDesfazer: () =>
        setRascunho((atual) => {
          const itens = [...atual.itens];
          itens.splice(Math.min(posicao, itens.length), 0, item);
          return { ...atual, itens };
        }),
      textoDesfeito: "Item de volta",
    });
  }

  function escolherPaciente(escolhido: Paciente | null) {
    setErros((atual) => ({ ...atual, paciente: undefined }));
    // Trocou de paciente: tira os itens do plano do anterior
    setRascunho((atual) => {
      const itens = atual.itens.filter((item) => item.origem !== "plano");
      // Orçamento do odontograma: já traz o que foi lançado no odontograma do novo paciente
      if (atual.tipo === "odontograma" && escolhido) itens.push(...planoDe(escolhido.id).map((marcacao) => itemDaMarcacao(marcacao, servicos)));
      return { ...atual, pacienteId: escolhido?.id ?? "", itens };
    });
  }

  /* ---------- Documento (imprimir / WhatsApp) ---------- */
  function documento(): DocumentoOrcamento {
    return {
      numero: orcamento ? numeroDoOrcamento(orcamento.id, orcamento.criadoEm) : "RASCUNHO",
      criadoEm: orcamento?.criadoEm ?? new Date(),
      validade: rascunho.validade,
      situacao: situacaoDe(rascunho.status, rascunho.validade),
      paciente: { nome: paciente?.nome ?? orcamento?.pacienteNome ?? "", cpf: paciente?.cpf ?? orcamento?.pacienteCpf ?? "", telefone: paciente?.telefone ?? orcamento?.pacienteTelefone ?? "", email: paciente?.email ?? "" },
      itens: rascunho.itens,
      desconto: rascunho.desconto,
      pagamento: rascunho.pagamento,
      observacoes: rascunho.observacoes,
    };
  }
  const assinatura = assinaturaDoPerfil(perfil);

  /* ---------- Salvar ---------- */
  function validar(): boolean {
    const novos: typeof erros = {};
    if (!paciente && !orcamento) novos.paciente = "Escolha o paciente.";
    if (rascunho.itens.length === 0) novos.itens = doOdontograma ? "Nenhum procedimento lançado no odontograma deste paciente." : "Adicione pelo menos um procedimento.";
    else if (rascunho.itens.some((item) => !item.descricao.trim())) novos.itens = "Dê um nome para todos os itens.";
    setErros(novos);
    if (novos.itens) document.getElementById("itens-orcamento")?.scrollIntoView({ behavior: "smooth", block: "center" });
    return Object.keys(novos).length === 0;
  }

  function salvar(depois?: (id: string, doc: DocumentoOrcamento) => void) {
    if (!validar()) return;
    const dados: DadosOrcamento = {
      pacienteId: rascunho.pacienteId,
      pacienteNome: paciente?.nome ?? orcamento?.pacienteNome ?? "",
      pacienteTelefone: paciente?.telefone ?? orcamento?.pacienteTelefone ?? "",
      pacienteCpf: paciente?.cpf ?? orcamento?.pacienteCpf ?? "",
      itens: rascunho.itens.map((item) => ({ ...item, descricao: item.descricao.trim() })),
      desconto: rascunho.desconto,
      pagamento: FORMA_POR_ID.get(rascunho.pagamento.forma)?.parcela ? rascunho.pagamento : { ...rascunho.pagamento, parcelas: 1, entradaCentavos: 0 },
      status: rascunho.status,
      validade: rascunho.validade,
      observacoes: rascunho.observacoes.trim(),
      tipo: rascunho.tipo,
      pagarPorProcedimento: rascunho.pagarPorProcedimento,
    };

    let id: string;
    if (orcamento) {
      id = orcamento.id;
      atualizarOrcamento(orcamento.id, dados, orcamento.status).catch((erro: unknown) => notificar.falha(erro, "Não consegui salvar o orçamento"));
    } else {
      const criado = criarOrcamento(dados);
      id = criado.id;
      criado.gravacao.catch((erro: unknown) => notificar.falha(erro, "Não consegui salvar o orçamento"));
    }

    const doc = { ...documento(), numero: numeroDoOrcamento(id, orcamento?.criadoEm ?? new Date()) };
    original.current = JSON.stringify(rascunho);
    if (depois) depois(id, doc);
    else
      notificar.sucesso(orcamento ? "Orçamento atualizado" : "Orçamento criado", {
        descricao: `${dados.pacienteNome} · ${formatarReais(totais.total)}`,
        icone: FileText,
        acao: { rotulo: "Imprimir", aoClicar: () => imprimirOrcamentos([doc], assinatura) },
      });
    aoSalvo(id);
    aoFechar();
  }

  /** Salva e manda o PDF do orçamento pelo WhatsApp. */
  function enviarWhatsApp() {
    const pacienteId = rascunho.pacienteId;
    salvar((_, doc) => {
      void (async () => {
        try {
          const { pdf, nome } = await gerarPdfOrcamento(doc, assinatura);
          await enviarPdfComAviso(
            { paciente: { id: pacienteId, nome: doc.paciente.nome, telefone: doc.paciente.telefone }, pdf, nomeArquivo: nome, legenda: legendaDoOrcamento(doc, perfil.clinica) },
            { rotulo: "Orçamento", aoVerConversa: () => navegar(`/chat?paciente=${encodeURIComponent(pacienteId)}`) },
          );
        } catch (erro) {
          notificar.falha(erro, "Não consegui gerar o PDF");
        }
      })();
    });
  }

  /** PDF do que está na tela (sem precisar salvar). */
  async function baixarPdfRascunho() {
    try {
      const { pdf, nome } = await gerarPdfOrcamento(documento(), assinatura);
      baixarPdf(pdf, nome); // baixarPdf já avisa "PDF salvo em Downloads"
    } catch (erro) {
      notificar.falha(erro, "Não consegui gerar o PDF");
    }
  }

  function tentarFechar() {
    if (sujo) setConfirmandoSaida(true);
    else aoFechar();
  }

  function teclas(evento: KeyboardEvent) {
    if ((evento.ctrlKey || evento.metaKey) && (evento.key === "Enter" || evento.key.toLowerCase() === "s")) {
      evento.preventDefault();
      salvar();
    }
  }

  const titulo = orcamento ? `Orçamento ${numeroDoOrcamento(orcamento.id, orcamento.criadoEm)}` : doOdontograma ? "Orçamento do odontograma" : "Novo orçamento";

  /** Marca / desmarca um procedimento como pago (hoje, ou a data escolhida). */
  function pagarItem(item: ItemOrcamento, pagoEm: string) {
    setRascunho((atual) => ({ ...atual, pagarPorProcedimento: true, itens: atual.itens.map((outro) => (outro.id === item.id ? { ...outro, pagoEm } : outro)) }));
  }
  function pagarTodos(pago: boolean) {
    const hoje = hojeIso();
    setRascunho((atual) => ({ ...atual, pagarPorProcedimento: true, itens: atual.itens.map((item) => ({ ...item, pagoEm: pago ? item.pagoEm || hoje : "" })) }));
  }
  const formaAtual = FORMA_POR_ID.get(rascunho.pagamento.forma);

  return (
    <>
      <Dialog.Root open={aberto} onOpenChange={(valor) => !valor && tentarFechar()}>
        <AnimatePresence>
          {aberto && (
            <Dialog.Portal forceMount>
              <Dialog.Overlay asChild>
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm" />
              </Dialog.Overlay>
              <Dialog.Content asChild aria-describedby={undefined} onKeyDown={teclas}>
                <motion.div
                  initial={{ opacity: 0, scale: 0.97, y: 16 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.98, y: 8 }}
                  transition={{ duration: 0.26, ease: SUAVE }}
                  className="fixed top-1/2 left-1/2 z-50 flex h-[min(58rem,calc(100dvh-1rem))] w-[min(76rem,calc(100vw-1rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-clip rounded-3xl border border-borda-forte bg-elevado shadow-2xl shadow-black/60"
                >
                  <div aria-hidden className="pointer-events-none absolute -top-32 -left-24 size-80 rounded-full bg-ouro/8 blur-3xl" />

                  {/* Cabeçalho */}
                  <div className="relative flex items-center gap-3 border-b border-borda px-4 py-3.5 sm:px-6">
                    <span className={cn("grid size-10 shrink-0 place-items-center rounded-2xl border", doOdontograma ? "border-ciano/30 bg-ciano/12 text-ciano" : "border-ouro/30 bg-ouro/12 text-ouro")}>
                      {doOdontograma ? <IconeDente className="size-5" /> : orcamento ? <PencilLine className="size-5" /> : <FilePlus2 className="size-5" />}
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2">
                        <Dialog.Title className="truncate text-lg font-semibold tracking-tight">{titulo}</Dialog.Title>
                        {doOdontograma && orcamento && (
                          <span className="hidden shrink-0 rounded-full border border-ciano/30 bg-ciano/10 px-2 py-0.5 text-[10.5px] font-bold tracking-wide text-ciano uppercase sm:inline">Odontograma</span>
                        )}
                      </div>
                      <p className="truncate text-xs text-texto-suave">
                        {sujo ? "Alterações não salvas · Ctrl+S para salvar" : orcamento ? `Criado em ${orcamento.criadoEm?.toLocaleDateString("pt-BR") ?? "agora"}` : doOdontograma ? "Só o paciente e os procedimentos lançados no odontograma, com os valores dos Serviços." : "Monte o plano, ajuste os valores e envie ao paciente."}
                      </p>
                    </div>
                    <button type="button" onClick={tentarFechar} aria-label="Fechar" className="grid size-9 place-items-center rounded-xl border border-borda bg-white/3 text-texto-suave transition hover:bg-white/8 hover:text-texto">
                      <X className="size-4" />
                    </button>
                  </div>

                  <div className="relative min-h-0 flex-1 overflow-y-auto lg:grid lg:grid-cols-[minmax(0,1fr)_23rem] lg:overflow-hidden">
                    {/* ---------- Esquerda: edição ---------- */}
                    <div className="space-y-6 px-4 py-5 sm:px-6 lg:min-h-0 lg:overflow-y-auto">
                      {doOdontograma && (paciente || orcamento) ? (
                        <CartaoPaciente
                          nome={paciente?.nome ?? orcamento?.pacienteNome ?? ""}
                          cpf={paciente?.cpf ?? orcamento?.pacienteCpf ?? ""}
                          telefone={paciente?.telefone ?? orcamento?.pacienteTelefone ?? ""}
                          email={paciente?.email ?? ""}
                          nascimento={paciente?.nascimento ?? ""}
                          aoVerOdontograma={rascunho.pacienteId ? () => navegar(`/prontuario?paciente=${encodeURIComponent(rascunho.pacienteId)}&aba=odontograma`) : undefined}
                        />
                      ) : (
                        <SeletorPaciente pacientes={pacientes} valor={rascunho.pacienteId} aoEscolher={escolherPaciente} erro={erros.paciente} travado={orcamento !== null} />
                      )}

                      <AnimatePresence initial={false}>
                        {planoDisponivel.length > 0 && (
                          <PlanoDoPaciente
                            key="plano"
                            marcacoes={planoDisponivel}
                            servicos={servicos}
                            aoAdicionar={(lista) => {
                              adicionar(lista.map((marcacao) => itemDaMarcacao(marcacao, servicos)));
                              notificar.sucesso(lista.length === 1 ? "Item do plano adicionado" : `${lista.length} itens do plano adicionados`, { icone: ClipboardList, duracao: 2500 });
                            }}
                          />
                        )}
                      </AnimatePresence>

                      {/* Itens */}
                      <section id="itens-orcamento">
                        <Titulo icone={doOdontograma ? IconeDente : Stethoscope} extra={rascunho.itens.length > 0 ? `${totais.quantidade} ${totais.quantidade === 1 ? "item" : "itens"}` : undefined}>
                          {doOdontograma ? "Procedimentos lançados no odontograma" : "Procedimentos"}
                        </Titulo>

                        {rascunho.itens.length === 0 ? (
                          <div className={cn("rounded-2xl border border-dashed p-6 text-center", erros.itens ? "border-perigo/50 bg-perigo/5" : "border-borda-forte")}>
                            <Sparkles className="mx-auto size-6 text-ouro" />
                            <p className="mt-2 text-[13.5px] font-semibold">Nenhum procedimento ainda</p>
                            <p className="mt-0.5 text-[12.5px] text-texto-suave">
                              {doOdontograma
                                ? "Lance os procedimentos no odontograma do paciente (a fazer) e volte aqui."
                                : paciente
                                  ? "Busque no catálogo abaixo, use o plano do odontograma ou crie um item avulso."
                                  : "Escolha o paciente para ver o plano de tratamento dele."}
                            </p>
                          </div>
                        ) : (
                          <Reorder.Group axis="y" values={rascunho.itens} onReorder={(itens) => mudar({ itens })} className="space-y-2">
                            <AnimatePresence initial={false}>
                              {rascunho.itens.map((item) => (
                                <LinhaItem
                                  key={item.id}
                                  item={item}
                                  pagamento={rascunho.pagarPorProcedimento && podePagar ? { liquido: valorLiquidoDoItem(item, totais), aoPagar: (pagoEm) => pagarItem(item, pagoEm) } : null}
                                  focar={focarItem === item.id}
                                  aoFocado={() => setFocarItem(null)}
                                  aoMudar={(parcial) => mudarItem(item.id, parcial)}
                                  aoRemover={() => remover(item)}
                                />
                              ))}
                            </AnimatePresence>
                          </Reorder.Group>
                        )}
                        <AnimatePresence>
                          {erros.itens && (
                            <motion.p initial={{ opacity: 0, y: -4 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="mt-2 text-[12px] font-medium text-perigo">
                              {erros.itens}
                            </motion.p>
                          )}
                        </AnimatePresence>

                        {!doOdontograma && (
                          <BuscaServico
                            servicos={servicos}
                            aoEscolher={(servico) => adicionar([itemDoServico(servico)])}
                            aoAvulso={(nome) => adicionar([{ ...itemAvulso(), descricao: nome }], true)}
                          />
                        )}
                      </section>

                      {/* Pagamento por procedimento (controle da clínica) */}
                      {rascunho.itens.length > 0 && (
                        <section className="overflow-hidden rounded-2xl border border-borda bg-white/2">
                          <div className="flex flex-wrap items-center gap-3 px-4 py-3">
                            <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", rascunho.pagarPorProcedimento ? "bg-sucesso/12 text-sucesso" : "bg-white/6 text-texto-suave")}>
                              <CircleDollarSign className="size-4.5" />
                            </span>
                            <div className="min-w-48 flex-1">
                              <p className="text-[13.5px] font-semibold">Paciente paga por procedimento</p>
                              <p className="text-[12px] text-texto-suave">
                                {!rascunho.pagarPorProcedimento
                                  ? "Ligue para marcar o que já foi pago e o que falta. O financeiro conta cada um na data do pagamento."
                                  : podePagar
                                    ? `${recebimento.itensPagos} de ${recebimento.itens} pagos · falta ${formatarReais(recebimento.aReceber)}`
                                    : "Feche o orçamento (situação “Fechado”) para marcar os pagamentos."}
                              </p>
                            </div>
                            {rascunho.pagarPorProcedimento && podePagar && (
                              <button
                                type="button"
                                onClick={() => pagarTodos(recebimento.itensPagos < recebimento.itens)}
                                className="h-9 rounded-xl border border-borda-forte bg-white/3 px-3 text-[12.5px] font-semibold text-texto-suave transition hover:text-texto"
                              >
                                {recebimento.itensPagos < recebimento.itens ? "Marcar todos pagos" : "Desmarcar todos"}
                              </button>
                            )}
                            <button
                              type="button"
                              role="switch"
                              aria-checked={rascunho.pagarPorProcedimento}
                              aria-label="Paciente paga por procedimento"
                              onClick={() => mudar({ pagarPorProcedimento: !rascunho.pagarPorProcedimento })}
                              className={cn("relative h-6 w-11 shrink-0 rounded-full transition-colors", rascunho.pagarPorProcedimento ? "bg-sucesso" : "bg-white/15")}
                            >
                              <motion.span layout transition={{ duration: 0.2, ease: SUAVE }} className={cn("absolute top-1 size-4 rounded-full bg-white shadow", rascunho.pagarPorProcedimento ? "right-1" : "left-1")} />
                            </button>
                          </div>
                          {rascunho.pagarPorProcedimento && podePagar && (
                            <div className="h-1.5 bg-white/5">
                              <motion.div className="h-full bg-sucesso" initial={false} animate={{ width: `${totais.total ? (recebimento.pago / totais.total) * 100 : 0}%` }} transition={{ duration: 0.5, ease: SUAVE }} />
                            </div>
                          )}
                        </section>
                      )}

                      {/* Pagamento */}
                      <section>
                        <Titulo icone={FileText}>Pagamento</Titulo>
                        <div className="flex flex-wrap gap-2" role="radiogroup" aria-label="Forma de pagamento">
                          {FORMAS_PAGAMENTO.map((forma) => {
                            const Icone = forma.icone;
                            const ativo = rascunho.pagamento.forma === forma.id;
                            return (
                              <button
                                key={forma.id}
                                type="button"
                                role="radio"
                                aria-checked={ativo}
                                onClick={() => mudar({ pagamento: { ...rascunho.pagamento, forma: forma.id, ...(forma.parcela ? {} : { parcelas: 1, entradaCentavos: 0 }) } })}
                                className={cn(
                                  "relative inline-flex h-10 items-center gap-2 rounded-xl border px-3.5 text-[13px] font-semibold transition",
                                  ativo ? "border-ouro/45 bg-ouro/12 text-ouro-claro" : "border-borda bg-white/3 text-texto-suave hover:border-borda-forte hover:text-texto",
                                )}
                              >
                                <Icone className="size-4" /> {forma.rotulo}
                              </button>
                            );
                          })}
                        </div>

                        <AnimatePresence initial={false}>
                          {formaAtual?.parcela && (
                            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                              <div className="grid gap-4 pt-4 sm:grid-cols-2">
                                <div>
                                  <Rotulo>Parcelas</Rotulo>
                                  <div className="flex items-center gap-2">
                                    <Passo rotulo="Menos parcelas" icone={Minus} desativado={rascunho.pagamento.parcelas <= 1} aoClicar={() => mudar({ pagamento: { ...rascunho.pagamento, parcelas: rascunho.pagamento.parcelas - 1 } })} />
                                    <div className="grid h-10 min-w-24 flex-1 place-items-center rounded-xl border border-borda-forte bg-white/4 text-[14px] font-semibold tabular-nums">
                                      {rascunho.pagamento.parcelas === 1 ? "À vista" : `${rascunho.pagamento.parcelas}x de ${formatarReais(totais.parcela)}`}
                                    </div>
                                    <Passo rotulo="Mais parcelas" icone={Plus} desativado={rascunho.pagamento.parcelas >= 24} aoClicar={() => mudar({ pagamento: { ...rascunho.pagamento, parcelas: rascunho.pagamento.parcelas + 1 } })} />
                                  </div>
                                </div>
                                <div>
                                  <Rotulo>Entrada (opcional)</Rotulo>
                                  <CampoReais valor={rascunho.pagamento.entradaCentavos} aoMudar={(entradaCentavos) => mudar({ pagamento: { ...rascunho.pagamento, entradaCentavos: Math.min(entradaCentavos, totais.total) } })} rotulo="Entrada" />
                                </div>
                              </div>
                            </motion.div>
                          )}
                        </AnimatePresence>
                      </section>

                      {/* Desconto, validade e situação */}
                      <section className="grid gap-5 sm:grid-cols-2">
                        <div>
                          <Titulo icone={Percent}>Desconto</Titulo>
                          <div className="flex gap-2">
                            <div className="min-w-0 flex-1">
                              {rascunho.desconto.tipo === "percentual" ? (
                                <label className="flex h-10 items-center rounded-xl border border-borda-forte bg-white/4 px-3 transition focus-within:border-ouro/50 focus-within:ring-4 focus-within:ring-ouro/10">
                                  <input
                                    inputMode="decimal"
                                    aria-label="Desconto em porcentagem"
                                    value={rascunho.desconto.valor ? String(rascunho.desconto.valor).replace(".", ",") : ""}
                                    onChange={(evento) => {
                                      const numero = Number.parseFloat(evento.target.value.replace(",", ".").replace(/[^\d.]/g, "")) || 0;
                                      mudar({ desconto: { tipo: "percentual", valor: Math.min(100, Math.round(numero * 10) / 10) } });
                                    }}
                                    placeholder="0"
                                    className="h-full min-w-0 flex-1 bg-transparent text-[14px] tabular-nums outline-none placeholder:text-texto-apagado"
                                  />
                                  <span className="text-[13px] text-texto-apagado">%</span>
                                </label>
                              ) : (
                                <CampoReais valor={rascunho.desconto.valor} aoMudar={(valor) => mudar({ desconto: { tipo: "valor", valor } })} rotulo="Desconto em reais" />
                              )}
                            </div>
                            <div className="flex rounded-xl border border-borda bg-white/3 p-1" role="radiogroup" aria-label="Tipo de desconto">
                              {(["percentual", "valor"] as const).map((tipo) => (
                                <button
                                  key={tipo}
                                  type="button"
                                  role="radio"
                                  aria-checked={rascunho.desconto.tipo === tipo}
                                  onClick={() => mudar({ desconto: { tipo, valor: 0 } })}
                                  className={cn("relative w-10 rounded-lg text-[12.5px] font-bold transition-colors", rascunho.desconto.tipo === tipo ? "text-fundo" : "text-texto-suave hover:text-texto")}
                                >
                                  {rascunho.desconto.tipo === tipo && <motion.span layoutId="tipo-desconto" className="absolute inset-0 rounded-lg bg-ouro" transition={{ duration: 0.2 }} />}
                                  <span className="relative">{tipo === "percentual" ? "%" : "R$"}</span>
                                </button>
                              ))}
                            </div>
                          </div>
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {[5, 10, 15].map((valor) => (
                              <Chip key={valor} ativo={rascunho.desconto.tipo === "percentual" && rascunho.desconto.valor === valor} aoClicar={() => mudar({ desconto: { tipo: "percentual", valor } })}>
                                {valor}%
                              </Chip>
                            ))}
                            {rascunho.desconto.valor > 0 && <Chip aoClicar={() => mudar({ desconto: { ...rascunho.desconto, valor: 0 } })}>Sem desconto</Chip>}
                          </div>
                        </div>

                        <div>
                          <Titulo icone={CalendarClock}>Válido até</Titulo>
                          <CampoData
                            aria-label="Validade"
                            formato="iso"
                            valor={rascunho.validade}
                            min={hojeIso()}
                            atalhos={[]}
                            aoMudar={(validade) => validade && mudar({ validade })}
                          />
                          <div className="mt-2 flex flex-wrap gap-1.5">
                            {[15, 30, 60].map((dias) => (
                              <Chip key={dias} ativo={rascunho.validade === somarDias(hojeIso(), dias)} aoClicar={() => mudar({ validade: somarDias(hojeIso(), dias) })}>
                                {dias} dias
                              </Chip>
                            ))}
                          </div>
                        </div>
                      </section>

                      <section>
                        <Titulo icone={Check}>Situação</Titulo>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5" role="radiogroup" aria-label="Situação do orçamento">
                          {TODOS_STATUS.map((status) => {
                            const visual = SITUACOES[status];
                            const Icone = visual.icone;
                            const ativo = rascunho.status === status;
                            return (
                              <button
                                key={status}
                                type="button"
                                role="radio"
                                aria-checked={ativo}
                                onClick={() => mudar({ status })}
                                title={DICA_STATUS[status]}
                                className={cn(
                                  "inline-flex h-11 items-center justify-center gap-1.5 rounded-xl border px-2 text-[12.5px] font-semibold transition",
                                  ativo ? cn(visual.borda, visual.fundo, visual.texto) : "border-borda bg-white/2 text-texto-apagado hover:text-texto-suave",
                                )}
                              >
                                <Icone className="size-4 shrink-0" /> <span className="truncate">{visual.rotulo}</span>
                              </button>
                            );
                          })}
                        </div>
                        <p className="mt-2 text-[11.5px] text-texto-apagado">{DICA_STATUS[rascunho.status]}</p>
                      </section>

                      <section>
                        <Titulo icone={PencilLine}>Observações</Titulo>
                        <textarea
                          value={rascunho.observacoes}
                          onChange={(evento) => mudar({ observacoes: evento.target.value })}
                          rows={3}
                          maxLength={1000}
                          placeholder="Ex.: sessões previstas, cuidados, condições especiais..."
                          aria-label="Observações"
                          className="w-full resize-none rounded-xl border border-borda-forte bg-white/4 px-3.5 py-2.5 text-[13.5px] leading-relaxed outline-none placeholder:text-texto-apagado focus:border-ouro/50 focus:ring-4 focus:ring-ouro/10"
                        />
                      </section>
                    </div>

                    {/* ---------- Direita: resumo ---------- */}
                    <aside className="border-t border-borda bg-fundo/40 lg:min-h-0 lg:overflow-y-auto lg:border-t-0 lg:border-l">
                      <div className="space-y-4 p-4 sm:p-5">
                        <div className="relative overflow-hidden rounded-2xl border border-ouro/25 bg-linear-to-br from-ouro/12 via-ouro/4 to-transparent p-5">
                          <p className="text-[11px] font-bold tracking-[0.16em] text-ouro uppercase">Total</p>
                          <ValorAnimado centavos={totais.total} className="mt-1 block text-[34px] leading-none font-bold tracking-tight tabular-nums" />
                          <p className="mt-2 text-[12.5px] text-texto-suave">{totais.total > 0 ? textoPagamento(rascunho.pagamento, totais, formatarReais) : "Adicione procedimentos"}</p>
                        </div>

                        <div className="space-y-2 rounded-2xl border border-borda bg-white/2 p-4 text-[13px]">
                          <Linha rotulo={`Subtotal (${totais.quantidade} ${totais.quantidade === 1 ? "item" : "itens"})`} valor={formatarReais(totais.subtotal)} />
                          <AnimatePresence initial={false}>
                            {totais.desconto > 0 && (
                              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }}>
                                <Linha rotulo={`Desconto${rascunho.desconto.tipo === "percentual" ? ` (${String(rascunho.desconto.valor).replace(".", ",")}%)` : ""}`} valor={`− ${formatarReais(totais.desconto)}`} classe="text-perigo" />
                              </motion.div>
                            )}
                          </AnimatePresence>
                          {rascunho.pagamento.entradaCentavos > 0 && formaAtual?.parcela && rascunho.pagamento.parcelas > 1 && <Linha rotulo="Entrada" valor={formatarReais(Math.min(rascunho.pagamento.entradaCentavos, totais.total))} />}
                          <Linha rotulo="Validade" valor={rascunho.validade ? isoParaDataBr(rascunho.validade) : "—"} />
                        </div>

                        {rascunho.pagarPorProcedimento && podePagar && (
                          <div className="space-y-2 rounded-2xl border border-sucesso/25 bg-sucesso/5 p-4 text-[13px]">
                            <Linha rotulo={`Pago (${recebimento.itensPagos}/${recebimento.itens})`} valor={formatarReais(recebimento.pago)} classe="text-sucesso" />
                            <Linha rotulo="A receber" valor={formatarReais(recebimento.aReceber)} classe={recebimento.aReceber > 0 ? "text-aviso" : "text-texto-suave"} />
                          </div>
                        )}

                        <div className="hidden space-y-1.5 lg:block">
                          {rascunho.itens.slice(0, 6).map((item) => (
                            <p key={item.id} className="flex items-baseline gap-2 text-[12px] text-texto-suave">
                              <span className="min-w-0 flex-1 truncate">
                                {rascunho.pagarPorProcedimento && podePagar && <span className={cn("mr-1.5 inline-block size-1.5 rounded-full align-middle", item.pagoEm ? "bg-sucesso" : "bg-white/20")} />}
                                {item.dente && <span className="mr-1 font-mono text-texto-apagado">{item.dente}</span>}
                                {item.descricao || "Item sem nome"}
                                {item.quantidade > 1 && ` ×${item.quantidade}`}
                              </span>
                              <span className="tabular-nums">{formatarReais(item.valorCentavos * item.quantidade)}</span>
                            </p>
                          ))}
                          {rascunho.itens.length > 6 && <p className="text-[12px] text-texto-apagado">+ {rascunho.itens.length - 6} itens</p>}
                        </div>
                      </div>
                    </aside>
                  </div>

                  {/* Rodapé */}
                  <div className="relative flex flex-wrap items-center gap-2 border-t border-borda px-4 py-3 sm:px-6">
                    <button
                      type="button"
                      onClick={() => imprimirOrcamentos([documento()], assinatura)}
                      disabled={rascunho.itens.length === 0}
                      className="inline-flex h-11 items-center gap-2 rounded-xl border border-borda-forte bg-white/3 px-4 text-[13px] font-semibold transition hover:bg-white/6 disabled:opacity-40"
                    >
                      <Printer className="size-4" /> <span className="hidden sm:inline">Imprimir</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void baixarPdfRascunho()}
                      disabled={rascunho.itens.length === 0}
                      className="inline-flex h-11 items-center gap-2 rounded-xl border border-borda-forte bg-white/3 px-4 text-[13px] font-semibold transition hover:bg-white/6 disabled:opacity-40"
                    >
                      <FileDown className="size-4" /> <span className="hidden sm:inline">Baixar PDF</span>
                    </button>
                    <button
                      type="button"
                      onClick={enviarWhatsApp}
                      disabled={rascunho.itens.length === 0 || !paciente?.telefone}
                      title={paciente && !paciente.telefone ? "Paciente sem telefone no cadastro" : "Salvar e mandar o PDF pelo WhatsApp"}
                      className="inline-flex h-11 items-center gap-2 rounded-xl border border-sucesso/30 bg-sucesso/8 px-4 text-[13px] font-semibold text-sucesso transition hover:bg-sucesso/14 disabled:opacity-40"
                    >
                      <Send className="size-4" /> <span className="hidden sm:inline">Salvar e enviar</span>
                    </button>
                    <span className="flex-1" />
                    <button type="button" onClick={tentarFechar} className="hidden h-11 rounded-xl px-4 text-[13px] font-semibold text-texto-suave transition hover:text-texto sm:block">
                      Cancelar
                    </button>
                    <motion.button
                      type="button"
                      whileTap={{ scale: 0.97 }}
                      onClick={() => salvar()}
                      className="inline-flex h-11 items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-5 text-[13.5px] font-semibold text-fundo shadow-lg shadow-ouro/20 transition hover:brightness-110"
                    >
                      <Check className="size-4" /> {orcamento ? "Salvar" : "Criar orçamento"}
                      <kbd className="ml-1 hidden rounded-md bg-fundo/15 px-1.5 py-0.5 text-[10px] font-bold md:inline">Ctrl S</kbd>
                    </motion.button>
                  </div>
                </motion.div>
              </Dialog.Content>
            </Dialog.Portal>
          )}
        </AnimatePresence>
      </Dialog.Root>

      {/* Fechar sem salvar? */}
      <AlertDialog.Root open={confirmandoSaida} onOpenChange={setConfirmandoSaida}>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="fixed inset-0 z-60 bg-black/50" />
          <AlertDialog.Content className="fixed top-1/2 left-1/2 z-60 w-[min(26rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-borda-forte bg-elevado p-6 shadow-2xl shadow-black/60">
            <AlertDialog.Title className="text-lg font-semibold tracking-tight">Sair sem salvar?</AlertDialog.Title>
            <AlertDialog.Description className="mt-1 text-sm text-texto-suave">As alterações deste orçamento serão perdidas.</AlertDialog.Description>
            <div className="mt-5 flex gap-2">
              <AlertDialog.Cancel className="h-11 flex-1 rounded-xl border border-borda-forte bg-white/3 text-sm font-semibold transition hover:bg-white/6">Continuar editando</AlertDialog.Cancel>
              <AlertDialog.Action onClick={aoFechar} className="h-11 flex-1 rounded-xl bg-perigo/90 text-sm font-semibold text-white transition hover:bg-perigo">
                Descartar
              </AlertDialog.Action>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Plano de tratamento do odontograma                                  */
/* ------------------------------------------------------------------ */

function PlanoDoPaciente({ marcacoes, servicos, aoAdicionar }: { marcacoes: ReturnType<typeof ordenarMarcacoes>; servicos: ReturnType<typeof useServicos.getState>["servicos"]; aoAdicionar: (lista: typeof marcacoes) => void }) {
  const [marcadas, setMarcadas] = useState<Set<string>>(() => new Set(marcacoes.map((marcacao) => marcacao.id)));
  useEffect(() => setMarcadas(new Set(marcacoes.map((marcacao) => marcacao.id))), [marcacoes]);
  const previas = useMemo(() => new Map(marcacoes.map((marcacao) => [marcacao.id, itemDaMarcacao(marcacao, servicos)])), [marcacoes, servicos]);
  const escolhidas = marcacoes.filter((marcacao) => marcadas.has(marcacao.id));
  const soma = escolhidas.reduce((total, marcacao) => total + (previas.get(marcacao.id)?.valorCentavos ?? 0), 0);

  return (
    <motion.section
      initial={{ opacity: 0, y: -6 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, height: 0, marginBottom: 0 }}
      transition={{ duration: 0.25, ease: SUAVE }}
      className="overflow-hidden rounded-2xl border border-ciano/25 bg-ciano/5"
    >
      <div className="flex flex-wrap items-center gap-3 border-b border-ciano/15 px-4 py-3">
        <span className="grid size-9 place-items-center rounded-xl bg-ciano/12 text-ciano">
          <ClipboardList className="size-4.5" />
        </span>
        <div className="min-w-48 flex-1">
          <p className="text-[13.5px] font-semibold">Plano de tratamento do odontograma</p>
          <p className="text-[12px] text-texto-suave">
            {marcacoes.length} {marcacoes.length === 1 ? "item a fazer" : "itens a fazer"} · preços puxados do catálogo de serviços
          </p>
        </div>
        <button
          type="button"
          disabled={escolhidas.length === 0}
          onClick={() => aoAdicionar(escolhidas)}
          className="inline-flex h-9 w-full items-center justify-center gap-1.5 rounded-xl bg-ciano px-3.5 text-[12.5px] font-semibold text-fundo transition hover:brightness-110 disabled:opacity-40 sm:w-auto"
        >
          <Plus className="size-4" /> Adicionar {escolhidas.length > 0 && `${escolhidas.length} · ${formatarReais(soma)}`}
        </button>
      </div>
      <ul className="max-h-56 divide-y divide-white/5 overflow-y-auto">
        {marcacoes.map((marcacao) => {
          const previa = previas.get(marcacao.id);
          return (
            <li key={marcacao.id}>
              <label className="flex cursor-pointer items-center gap-3 px-4 py-2.5 transition-colors hover:bg-white/3">
                <span className="relative grid size-4.5 shrink-0 place-items-center">
                <input
                  type="checkbox"
                  checked={marcadas.has(marcacao.id)}
                  onChange={() =>
                    setMarcadas((atual) => {
                      const novo = new Set(atual);
                      if (novo.has(marcacao.id)) novo.delete(marcacao.id);
                      else novo.add(marcacao.id);
                      return novo;
                    })
                  }
                  aria-label={previa?.descricao}
                  className="peer size-4.5 cursor-pointer appearance-none rounded-md border border-borda-forte bg-white/4 transition checked:border-ciano checked:bg-ciano"
                />
                  <Check className="pointer-events-none absolute size-3 scale-0 text-fundo transition-transform peer-checked:scale-100" strokeWidth={3.5} aria-hidden />
                </span>
                <span className="grid h-7 min-w-9 place-items-center rounded-lg bg-white/6 px-1 font-mono text-[12px] font-bold" title={nomeDoDente(marcacao.dente, marcacao.regiao ?? "boca")}>
                  {marcacao.dente === 0 ? REGIOES[marcacao.regiao ?? "boca"].curto : marcacao.dente}
                </span>
                <span className="min-w-0 flex-1 truncate text-[13px]">{previa?.descricao}</span>
                <span className={cn("shrink-0 text-[12.5px] font-semibold tabular-nums", previa?.valorCentavos ? "text-texto" : "text-aviso")}>{previa?.valorCentavos ? formatarReais(previa.valorCentavos) : "definir valor"}</span>
              </label>
            </li>
          );
        })}
      </ul>
    </motion.section>
  );
}

/* ------------------------------------------------------------------ */
/* Uma linha de item                                                   */
/* ------------------------------------------------------------------ */

interface PagamentoDoItem {
  /** Valor do item com a parte do desconto. */
  liquido: number;
  aoPagar: (pagoEm: string) => void;
}

function LinhaItem({
  item,
  focar,
  aoFocado,
  aoMudar,
  aoRemover,
  pagamento,
}: {
  item: ItemOrcamento;
  focar: boolean;
  aoFocado: () => void;
  aoMudar: (parcial: Partial<ItemOrcamento>) => void;
  aoRemover: () => void;
  pagamento: PagamentoDoItem | null;
}) {
  const controles = useDragControls();
  const campo = useRef<HTMLInputElement>(null);
  const [textoDente, setTextoDente] = useState(item.dente ? String(item.dente) : "");

  useEffect(() => {
    if (!focar) return;
    campo.current?.focus();
    aoFocado();
  }, [focar, aoFocado]);

  function confirmarDente(valor: string) {
    const numero = Number(valor);
    const quadrante = Math.floor(numero / 10);
    const posicao = numero % 10;
    const valido = valor.length === 2 && ((quadrante >= 1 && quadrante <= 4 && posicao >= 1 && posicao <= 8) || (quadrante >= 5 && quadrante <= 8 && posicao >= 1 && posicao <= 5));
    aoMudar({ dente: valido ? numero : null });
    if (!valido) setTextoDente("");
  }

  return (
    <Reorder.Item
      value={item}
      dragListener={false}
      dragControls={controles}
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, x: -20, transition: { duration: 0.18 } }}
      className={cn(
        "group relative flex flex-wrap items-center gap-2 rounded-2xl border bg-white/2.5 p-2 pl-1 transition-colors focus-within:border-borda-forte hover:border-borda-forte",
        pagamento ? "" : "sm:flex-nowrap",
        pagamento && item.pagoEm ? "border-sucesso/30" : "border-borda",
      )}
    >
      <button
        type="button"
        onPointerDown={(evento) => controles.start(evento)}
        aria-label="Arrastar para reordenar"
        className="grid h-9 w-6 shrink-0 cursor-grab touch-none place-items-center text-texto-apagado opacity-50 transition group-hover:opacity-100 active:cursor-grabbing"
      >
        <GripVertical className="size-4" />
      </button>

      <input
        value={textoDente}
        onChange={(evento) => setTextoDente(evento.target.value.replace(/\D/g, "").slice(0, 2))}
        onBlur={(evento) => confirmarDente(evento.target.value)}
        inputMode="numeric"
        placeholder="—"
        aria-label="Dente"
        title={item.dente ? `${nomeDoDente(item.dente)} · ${NOME_GRUPO[grupoDoDente(item.dente)].singular}` : "Dente (opcional), ex.: 16"}
        className="h-9 w-11 shrink-0 rounded-lg border border-borda bg-white/4 text-center font-mono text-[12.5px] font-bold outline-none placeholder:text-texto-apagado focus:border-ouro/50"
      />

      <input
        ref={campo}
        value={item.descricao}
        onChange={(evento) => aoMudar({ descricao: evento.target.value })}
        placeholder="Nome do procedimento"
        aria-label="Procedimento"
        maxLength={160}
        className="h-9 min-w-0 flex-1 basis-40 rounded-lg bg-transparent px-2 text-[13.5px] font-medium outline-none placeholder:text-perigo/70 focus:bg-white/4"
      />

      <div className="ml-auto flex items-center gap-2">
        <div className="flex h-9 items-center rounded-lg border border-borda bg-white/3">
          <button type="button" aria-label="Diminuir quantidade" disabled={item.quantidade <= 1} onClick={() => aoMudar({ quantidade: item.quantidade - 1 })} className="grid h-full w-7 place-items-center text-texto-suave transition hover:text-texto disabled:opacity-30">
            <Minus className="size-3.5" />
          </button>
          <span className="w-5 text-center text-[12.5px] font-semibold tabular-nums" aria-label="Quantidade">
            {item.quantidade}
          </span>
          <button type="button" aria-label="Aumentar quantidade" disabled={item.quantidade >= 99} onClick={() => aoMudar({ quantidade: item.quantidade + 1 })} className="grid h-full w-7 place-items-center text-texto-suave transition hover:text-texto disabled:opacity-30">
            <Plus className="size-3.5" />
          </button>
        </div>
        <div className="w-32">
          <CampoReais valor={item.valorCentavos} aoMudar={(valorCentavos) => aoMudar({ valorCentavos })} rotulo="Valor unitário" compacto alerta={item.valorCentavos === 0} />
        </div>
        <button type="button" onClick={aoRemover} aria-label="Remover item" className="grid size-9 shrink-0 place-items-center rounded-lg text-texto-apagado transition hover:bg-perigo/12 hover:text-perigo">
          <Trash2 className="size-4" />
        </button>
      </div>

      {/* Pago / a pagar (quando o paciente paga por procedimento) */}
      {pagamento && (
        <div className="flex basis-full flex-wrap items-center gap-2 border-t border-dashed border-borda pt-2 pl-7">
          <button
            type="button"
            role="switch"
            aria-checked={Boolean(item.pagoEm)}
            onClick={() => pagamento.aoPagar(item.pagoEm ? "" : hojeIso())}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-lg border px-2.5 text-[12px] font-semibold transition",
              item.pagoEm ? "border-sucesso/40 bg-sucesso/12 text-sucesso" : "border-borda-forte bg-white/3 text-texto-suave hover:border-sucesso/40 hover:text-sucesso",
            )}
          >
            {item.pagoEm ? <Check className="size-3.5" strokeWidth={3} /> : <CircleDollarSign className="size-3.5" />}
            {item.pagoEm ? "Pago" : "Marcar como pago"}
          </button>
          {item.pagoEm && (
            <label className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-borda bg-white/3 px-2 text-[12px] text-texto-suave" title="Data do pagamento (é nela que entra no financeiro)">
              <CalendarDays className="size-3.5" /> em
              <input
                type="date"
                value={item.pagoEm}
                max={hojeIso()}
                onChange={(evento) => evento.target.value && pagamento.aoPagar(evento.target.value)}
                className="h-6 bg-transparent text-[12px] font-semibold text-texto tabular-nums scheme-dark outline-none"
              />
            </label>
          )}
          <span className={cn("ml-auto text-[11.5px] tabular-nums", item.pagoEm ? "text-sucesso" : "text-texto-apagado")}>
            {item.pagoEm ? "recebido" : "a receber"} {formatarReais(pagamento.liquido)}
          </span>
        </div>
      )}
    </Reorder.Item>
  );
}

/* ------------------------------------------------------------------ */
/* Busca no catálogo de serviços                                       */
/* ------------------------------------------------------------------ */

function BuscaServico({ servicos, aoEscolher, aoAvulso }: { servicos: ReturnType<typeof useServicos.getState>["servicos"]; aoEscolher: (servico: (typeof servicos)[number]) => void; aoAvulso: (nome: string) => void }) {
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState(false);
  const [destacado, setDestacado] = useState(0);
  const campo = useRef<HTMLInputElement>(null);

  const resultados = useMemo(() => {
    const termo = semAcento(busca.trim());
    return servicos.filter((servico) => !termo || semAcento(`${servico.nome} ${servico.categoria}`).includes(termo)).slice(0, 7);
  }, [busca, servicos]);
  const opcoes = resultados.length + (busca.trim() ? 1 : 0);

  function escolher(indice: number) {
    const servico = resultados[indice];
    if (servico) aoEscolher(servico);
    else if (busca.trim()) aoAvulso(busca.trim());
    setBusca("");
    setDestacado(0);
    setAberto(false);
    campo.current?.focus();
  }

  return (
    <div className="relative mt-3">
      <div className="flex gap-2">
        <label className="flex h-11 min-w-0 flex-1 items-center gap-2.5 rounded-xl border border-borda-forte bg-white/4 px-3.5 transition focus-within:border-ouro/50 focus-within:ring-4 focus-within:ring-ouro/10">
          <Search className="size-4 shrink-0 text-texto-apagado" />
          <input
            ref={campo}
            value={busca}
            onChange={(evento) => {
              setBusca(evento.target.value);
              setAberto(true);
              setDestacado(0);
            }}
            onFocus={() => setAberto(true)}
            onBlur={() => window.setTimeout(() => setAberto(false), 150)}
            onKeyDown={(evento) => {
              if (evento.key === "ArrowDown" || evento.key === "ArrowUp") {
                evento.preventDefault();
                setDestacado((atual) => (atual + (evento.key === "ArrowDown" ? 1 : -1) + opcoes) % Math.max(opcoes, 1));
              } else if (evento.key === "Enter" && opcoes > 0) {
                evento.preventDefault();
                escolher(destacado);
              } else if (evento.key === "Escape" && aberto) {
                evento.stopPropagation();
                setAberto(false);
              }
            }}
            placeholder="Adicionar procedimento do catálogo..."
            aria-label="Buscar serviço"
            className="h-full min-w-0 flex-1 bg-transparent text-[13.5px] outline-none placeholder:text-texto-apagado"
          />
        </label>
        <button type="button" onClick={() => aoAvulso("")} className="inline-flex h-11 shrink-0 items-center gap-1.5 rounded-xl border border-borda-forte bg-white/3 px-3.5 text-[13px] font-semibold text-texto-suave transition hover:text-texto">
          <Plus className="size-4" /> <span className="hidden sm:inline">Item avulso</span>
        </button>
      </div>

      <AnimatePresence>
        {aberto && opcoes > 0 && (
          <motion.ul
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            transition={{ duration: 0.14 }}
            role="listbox"
            className="absolute top-full right-0 left-0 z-20 mt-1.5 max-h-72 overflow-y-auto rounded-2xl border border-borda-forte bg-elevado p-1.5 shadow-2xl shadow-black/50"
          >
            {resultados.map((servico, indice) => (
              <li key={servico.id} role="option" aria-selected={indice === destacado}>
                <button
                  type="button"
                  onMouseDown={(evento) => evento.preventDefault()}
                  onMouseEnter={() => setDestacado(indice)}
                  onClick={() => escolher(indice)}
                  className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left transition-colors", indice === destacado ? "bg-white/8" : "hover:bg-white/4")}
                >
                  <Stethoscope className="size-4 shrink-0 text-ouro" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold">{servico.nome}</span>
                    {servico.categoria && <span className="block truncate text-[11.5px] text-texto-apagado">{servico.categoria}</span>}
                  </span>
                  <span className="shrink-0 text-[12.5px] font-semibold tabular-nums">{formatarReais(servico.valorCentavos)}</span>
                </button>
              </li>
            ))}
            {busca.trim() && (
              <li role="option" aria-selected={destacado === resultados.length}>
                <button
                  type="button"
                  onMouseDown={(evento) => evento.preventDefault()}
                  onMouseEnter={() => setDestacado(resultados.length)}
                  onClick={() => escolher(resultados.length)}
                  className={cn("flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left text-[13px] transition-colors", destacado === resultados.length ? "bg-white/8" : "hover:bg-white/4")}
                >
                  <Plus className="size-4 shrink-0 text-texto-suave" /> Criar item avulso “<b className="truncate">{busca.trim()}</b>”
                </button>
              </li>
            )}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Paciente (orçamento do odontograma: só as informações dele)         */
/* ------------------------------------------------------------------ */

function idadeDe(nascimento: string): number | null {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(nascimento)) return null;
  const hoje = hojeIso();
  let idade = Number(hoje.slice(0, 4)) - Number(nascimento.slice(0, 4));
  if (hoje.slice(5) < nascimento.slice(5)) idade -= 1;
  return idade >= 0 && idade < 130 ? idade : null;
}

function CartaoPaciente({ nome, cpf, telefone, email, nascimento, aoVerOdontograma }: { nome: string; cpf: string; telefone: string; email: string; nascimento: string; aoVerOdontograma?: () => void }) {
  const idade = idadeDe(nascimento);
  const dados = [
    { rotulo: "CPF", valor: cpf ? mascaraCpf(cpf) : "" },
    { rotulo: "Telefone", valor: telefone ? mascaraTelefone(telefone) : "" },
    { rotulo: "Nascimento", valor: nascimento ? `${isoParaDataBr(nascimento)}${idade !== null ? ` · ${idade} anos` : ""}` : "" },
    { rotulo: "E-mail", valor: email },
  ].filter((dado) => dado.valor);
  return (
    <section className="relative overflow-hidden rounded-2xl border border-ciano/25 bg-linear-to-br from-ciano/8 via-transparent to-transparent p-4">
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-ciano/14 text-ciano">
          <UserRound className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-[10.5px] font-bold tracking-[0.14em] text-ciano uppercase">Paciente</p>
          <p className="truncate text-[16px] font-semibold tracking-tight">{nome || "Paciente"}</p>
        </div>
        {aoVerOdontograma && (
          <button
            type="button"
            onClick={aoVerOdontograma}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl border border-ciano/30 bg-ciano/10 px-3 text-[12.5px] font-semibold text-ciano transition hover:bg-ciano/16"
          >
            <IconeDente className="size-4" /> <span className="hidden sm:inline">Ver odontograma</span>
          </button>
        )}
      </div>
      {dados.length > 0 && (
        <dl className="mt-3 grid gap-x-5 gap-y-2 border-t border-ciano/15 pt-3 sm:grid-cols-2">
          {dados.map((dado) => (
            <div key={dado.rotulo} className="min-w-0">
              <dt className="text-[10.5px] font-semibold tracking-wide text-texto-apagado uppercase">{dado.rotulo}</dt>
              <dd className="truncate text-[13px] font-medium tabular-nums">{dado.valor}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}

/* ------------------------------------------------------------------ */
/* Pecinhas                                                            */
/* ------------------------------------------------------------------ */

function CampoReais({ valor, aoMudar, rotulo, compacto = false, alerta = false }: { valor: number; aoMudar: (centavos: number) => void; rotulo: string; compacto?: boolean; alerta?: boolean }) {
  return (
    <label
      className={cn(
        "flex items-center gap-1.5 rounded-xl border bg-white/4 px-3 transition focus-within:border-ouro/50 focus-within:ring-4 focus-within:ring-ouro/10",
        compacto ? "h-9 rounded-lg px-2.5" : "h-10",
        alerta ? "border-aviso/40" : "border-borda-forte",
      )}
    >
      <span className="text-[12px] text-texto-apagado">R$</span>
      <input
        inputMode="numeric"
        aria-label={rotulo}
        value={valor ? textoDosCentavos(valor) : ""}
        onChange={(evento) => aoMudar(centavosDoTexto(mascaraReais(evento.target.value)))}
        placeholder="0,00"
        className="h-full w-full min-w-0 bg-transparent text-right text-[13.5px] font-semibold tabular-nums outline-none placeholder:text-texto-apagado"
      />
    </label>
  );
}

function ValorAnimado({ centavos, className }: { centavos: number; className?: string }) {
  const elemento = useRef<HTMLSpanElement>(null);
  const anterior = useRef(centavos);
  useEffect(() => {
    const controle = animate(anterior.current, centavos, {
      duration: 0.45,
      ease: SUAVE,
      onUpdate: (valor) => {
        if (elemento.current) elemento.current.textContent = formatarReais(Math.round(valor));
      },
    });
    anterior.current = centavos;
    return () => controle.stop();
  }, [centavos]);
  return (
    <span ref={elemento} className={className}>
      {formatarReais(centavos)}
    </span>
  );
}

function Titulo({ icone: Icone, children, extra }: { icone: typeof Check; children: ReactNode; extra?: string }) {
  return (
    <h3 className="mb-2.5 flex items-center gap-2 text-[11px] font-bold tracking-[0.14em] text-texto-apagado uppercase">
      <Icone className="size-3.5" /> {children}
      {extra && <span className="ml-auto rounded-full bg-white/6 px-2 py-0.5 text-[10.5px] tracking-normal text-texto-suave normal-case">{extra}</span>}
    </h3>
  );
}

const Rotulo = ({ children }: { children: ReactNode }) => <p className="mb-1.5 text-[12.5px] font-medium text-texto-suave">{children}</p>;

function Chip({ children, ativo = false, aoClicar }: { children: ReactNode; ativo?: boolean; aoClicar: () => void }) {
  return (
    <button
      type="button"
      onClick={aoClicar}
      className={cn("rounded-full border px-2.5 py-1 text-[11.5px] font-semibold transition", ativo ? "border-ouro/40 bg-ouro/12 text-ouro" : "border-borda bg-white/3 text-texto-suave hover:text-texto")}
    >
      {children}
    </button>
  );
}

function Passo({ rotulo, icone: Icone, desativado, aoClicar }: { rotulo: string; icone: typeof Plus; desativado: boolean; aoClicar: () => void }) {
  return (
    <button type="button" aria-label={rotulo} disabled={desativado} onClick={aoClicar} className="grid size-10 shrink-0 place-items-center rounded-xl border border-borda-forte bg-white/3 transition hover:bg-white/8 disabled:opacity-30">
      <Icone className="size-4" />
    </button>
  );
}

function Linha({ rotulo, valor, classe }: { rotulo: string; valor: string; classe?: string }) {
  return (
    <p className="flex items-center justify-between gap-3">
      <span className="text-texto-suave">{rotulo}</span>
      <span className={cn("font-semibold tabular-nums", classe)}>{valor}</span>
    </p>
  );
}