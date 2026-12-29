import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { AlertDialog, Dialog } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowDownToLine,
  CalendarClock,
  Check,
  CheckCheck,
  ClipboardCheck,
  ClipboardList,
  Gauge,
  Keyboard,
  NotebookPen,
  Printer,
  Save,
  ShieldAlert,
  TriangleAlert,
  UserRound,
  X,
} from "lucide-react";
import { notificar } from "@/utils/notificar";
import { Campo } from "@/components/ui/Campo";
import { CampoTexto } from "@/components/ui/CampoTexto";
import {
  alertaDaPressao,
  alertasDe,
  classificarPressao,
  ESTILO_NIVEL,
  lerPressao,
  perguntasPara,
  precisaRevisar,
  progressoDe,
  SECOES_ANAMNESE,
  ULTIMA_CONSULTA_OPCOES,
  type Pergunta,
  type Resposta,
} from "@/constants/anamnese";
import { SeletorPaciente } from "@/pages/agenda/components/SeletorPaciente";
import { AvatarPaciente } from "@/pages/pacientes/components/AvatarPaciente";
import { salvarAnamnese, type Anamnese } from "@/services/anamneses.service";
import type { Paciente } from "@/services/pacientes.service";
import { cn } from "@/utils/classes";
import { tempoDesde } from "@/utils/relativo";
import { calcularIdade } from "@/utils/tempo";
import type { FichaParaImprimir } from "../imprimirAnamnese";
import { ChipsAlertas, ListaAlertas } from "./AlertasAnamnese";

const SUAVE = [0.22, 1, 0.36, 1] as const;

interface Formulario {
  pacienteId: string;
  respostas: Record<string, Resposta>;
  detalhes: Record<string, string>;
  queixaPrincipal: string;
  ultimaConsulta: string;
  pressaoArterial: string;
  observacoes: string;
}

const VAZIO: Formulario = { pacienteId: "", respostas: {}, detalhes: {}, queixaPrincipal: "", ultimaConsulta: "", pressaoArterial: "", observacoes: "" };

function formularioDe(anamnese: Anamnese | null, pacienteId = ""): Formulario {
  if (!anamnese) return { ...VAZIO, pacienteId };
  return {
    pacienteId: anamnese.pacienteId,
    respostas: { ...anamnese.respostas },
    detalhes: { ...anamnese.detalhes },
    queixaPrincipal: anamnese.queixaPrincipal,
    ultimaConsulta: anamnese.ultimaConsulta,
    pressaoArterial: anamnese.pressaoArterial,
    observacoes: anamnese.observacoes,
  };
}

/** Itens do menu lateral (as seções de perguntas + início e observações). */
const NAVEGACAO = [
  { id: "inicio", titulo: "Paciente e queixa", icone: UserRound },
  ...SECOES_ANAMNESE.map((secao) => ({ id: secao.id, titulo: secao.titulo, icone: secao.icone })),
  { id: "observacoes", titulo: "Observações", icone: NotebookPen },
];

interface FormAnamneseProps {
  aberto: boolean;
  /** Ficha que já existe (editar / revisar) ou null (nova). */
  anamnese: Anamnese | null;
  /** Paciente já escolhido ao abrir (ex.: vindo da ficha do paciente). */
  pacienteInicial: string | null;
  pacientes: Paciente[];
  porPaciente: Map<string, Anamnese>;
  aoFechar: () => void;
  aoSalvar: (pacienteId: string) => void;
  aoImprimir: (ficha: FichaParaImprimir) => void;
}

export function FormAnamnese({ aberto, anamnese, pacienteInicial, pacientes, porPaciente, aoFechar, aoSalvar, aoImprimir }: FormAnamneseProps) {
  const [form, setForm] = useState<Formulario>(VAZIO);
  const [inicial, setInicial] = useState("");
  const [existente, setExistente] = useState<Anamnese | null>(null);
  const [erroPaciente, setErroPaciente] = useState("");
  const [secaoAtiva, setSecaoAtiva] = useState("inicio");
  const [confirmarDescarte, setConfirmarDescarte] = useState(false);
  const [alertasAbertos, setAlertasAbertos] = useState(false);

  const rolagem = useRef<HTMLDivElement>(null);
  const blocos = useRef(new Map<string, HTMLElement>());

  // Ao abrir: carrega a ficha (ou começa uma nova)
  useEffect(() => {
    if (!aberto) return;
    const ficha = anamnese ?? (pacienteInicial ? (porPaciente.get(pacienteInicial) ?? null) : null);
    const novo = formularioDe(ficha, pacienteInicial ?? "");
    setExistente(ficha);
    setForm(novo);
    setInicial(JSON.stringify(novo));
    setErroPaciente("");
    setSecaoAtiva("inicio");
    setConfirmarDescarte(false);
    setAlertasAbertos(false);
  }, [aberto]);

  const paciente = pacientes.find((item) => item.id === form.pacienteId) ?? null;
  const sexo = paciente?.sexo;
  const sujo = aberto && JSON.stringify(form) !== inicial;
  // Alertas das respostas + o da pressão medida hoje (se estiver fora do normal)
  const alertas = useMemo(() => {
    const lista = alertasDe(form.respostas, form.detalhes);
    const pressao = alertaDaPressao(form.pressaoArterial);
    if (!pressao) return lista;
    const ordem = { critico: 0, atencao: 1, info: 2 } as const;
    return [...lista, pressao].sort((a, b) => ordem[a.nivel] - ordem[b.nivel]);
  }, [form.respostas, form.detalhes, form.pressaoArterial]);
  const pressaoLida = lerPressao(form.pressaoArterial);
  const classePressao = pressaoLida ? classificarPressao(pressaoLida) : null;
  const criticos = alertas.filter((alerta) => alerta.nivel === "critico").length;
  const progresso = progressoDe(form.respostas, sexo);
  const porcentagem = progresso.total ? Math.round((progresso.respondidas / progresso.total) * 100) : 0;

  /* ---------- Edição ---------- */
  function responder(id: string, resposta: Resposta | null) {
    setForm((atual) => {
      const respostas = { ...atual.respostas };
      if (resposta) respostas[id] = resposta;
      else delete respostas[id];
      return { ...atual, respostas };
    });
  }

  function detalhar(id: string, texto: string) {
    setForm((atual) => ({ ...atual, detalhes: { ...atual.detalhes, [id]: texto } }));
  }

  /** "Não" em tudo que ainda está em branco (de uma seção ou da ficha toda). */
  function restantesComoNao(perguntas: Pergunta[]) {
    const vazias = perguntas.filter((pergunta) => !form.respostas[pergunta.id]);
    if (vazias.length === 0) return;
    setForm((atual) => {
      const respostas = { ...atual.respostas };
      for (const pergunta of vazias) respostas[pergunta.id] = "nao";
      return { ...atual, respostas };
    });
    notificar.sucesso(`${vazias.length} ${vazias.length === 1 ? "resposta marcada" : "respostas marcadas"} como "Não"`, { icone: CheckCheck, duracao: 2500 });
  }

  const todasAsPerguntas = SECOES_ANAMNESE.flatMap((secao) => perguntasPara(sexo, secao));

  function escolherPaciente(escolhido: Paciente | null) {
    setErroPaciente("");
    if (!escolhido) {
      setForm((atual) => ({ ...atual, pacienteId: "" }));
      return;
    }
    const jaTem = porPaciente.get(escolhido.id);
    if (jaTem && jaTem.id !== existente?.id) {
      // O paciente já tem ficha: abre a dele para revisar (nada se perde)
      const carregado = formularioDe(jaTem);
      setExistente(jaTem);
      setForm(carregado);
      setInicial(JSON.stringify(carregado));
      notificar.info("Este paciente já tem anamnese", { descricao: `Abri a ficha de ${escolhido.nome.split(" ")[0]} para você revisar — nada se perde.` });
      return;
    }
    setForm((atual) => ({ ...atual, pacienteId: escolhido.id }));
  }

  /* ---------- Navegação entre seções ---------- */
  function registrar(id: string) {
    return (elemento: HTMLElement | null) => {
      if (elemento) blocos.current.set(id, elemento);
      else blocos.current.delete(id);
    };
  }

  function irPara(id: string) {
    const alvo = blocos.current.get(id);
    if (alvo && rolagem.current) rolagem.current.scrollTo({ top: alvo.offsetTop - 16, behavior: "smooth" });
  }

  /** Rola até uma pergunta, foca e dá um brilho rápido nela. */
  function irParaPergunta(id: string) {
    if (id === "pressao_arterial") return irPara("inicio");
    const linha = rolagem.current?.querySelector<HTMLElement>(`[data-pergunta-id="${id}"]`);
    if (!linha || !rolagem.current) return;
    const area = rolagem.current;
    const topo = linha.getBoundingClientRect().top - area.getBoundingClientRect().top + area.scrollTop;
    area.scrollTo({ top: topo - area.clientHeight / 3, behavior: "smooth" });
    linha.focus({ preventScroll: true });
    linha.animate([{ boxShadow: "0 0 0 3px rgb(245 196 81 / 0.55)" }, { boxShadow: "0 0 0 3px rgb(245 196 81 / 0)" }], { duration: 1400, easing: "ease-out" });
  }

  /** Próxima pergunta ainda sem resposta (na ordem da ficha). */
  const proximaSemResposta = todasAsPerguntasDoPaciente().find((pergunta) => !form.respostas[pergunta.id]) ?? null;

  function todasAsPerguntasDoPaciente() {
    return SECOES_ANAMNESE.flatMap((secao) => perguntasPara(sexo, secao));
  }

  function aoRolar() {
    const area = rolagem.current;
    if (!area) return;
    let atual = NAVEGACAO[0]!.id;
    for (const item of NAVEGACAO) {
      const bloco = blocos.current.get(item.id);
      if (bloco && bloco.offsetTop - area.scrollTop <= 120) atual = item.id;
    }
    // Chegou no fim: marca a última
    if (area.scrollTop + area.clientHeight >= area.scrollHeight - 4) atual = NAVEGACAO.at(-1)!.id;
    setSecaoAtiva(atual);
  }

  /** Teclado nas perguntas: S = Sim · N = Não · ↑ ↓ andam. */
  function teclaNaPergunta(evento: KeyboardEvent<HTMLDivElement>, pergunta: Pergunta) {
    if ((evento.target as HTMLElement).tagName === "INPUT") return;
    const tecla = evento.key.toLowerCase();
    const linha = evento.currentTarget;
    const linhas = [...(rolagem.current?.querySelectorAll<HTMLElement>("[data-pergunta]") ?? [])];
    const posicao = linhas.indexOf(linha);
    const focar = (indice: number) => linhas[indice]?.focus();

    if (tecla === "s" || tecla === "1" || tecla === "n" || tecla === "2") {
      evento.preventDefault();
      const resposta: Resposta = tecla === "s" || tecla === "1" ? "sim" : "nao";
      responder(pergunta.id, resposta);
      if (resposta === "sim" && pergunta.detalhe) {
        // Abre o campo de detalhe e já põe o cursor nele
        window.setTimeout(() => linha.querySelector<HTMLInputElement>("input")?.focus(), 60);
      } else focar(posicao + 1);
    } else if (evento.key === "ArrowDown") {
      evento.preventDefault();
      focar(posicao + 1);
    } else if (evento.key === "ArrowUp") {
      evento.preventDefault();
      focar(posicao - 1);
    }
  }

  /* ---------- Salvar / fechar ---------- */
  function salvar() {
    if (!paciente) {
      setErroPaciente("Escolha o paciente desta anamnese.");
      irPara("inicio");
      return;
    }
    // Detalhes só das respostas "Sim"
    const detalhes: Record<string, string> = {};
    for (const [id, texto] of Object.entries(form.detalhes)) if (form.respostas[id] === "sim" && texto.trim()) detalhes[id] = texto.trim();

    salvarAnamnese(
      {
        pacienteId: paciente.id,
        pacienteNome: paciente.nome,
        respostas: form.respostas,
        detalhes,
        queixaPrincipal: form.queixaPrincipal.trim(),
        ultimaConsulta: form.ultimaConsulta.trim(),
        pressaoArterial: form.pressaoArterial.trim(),
        observacoes: form.observacoes.trim(),
        revisoes: existente?.revisoes ?? 0,
      },
      existente,
    ).catch((erro: unknown) => notificar.falha(erro, "Não consegui salvar a anamnese"));

    const faltam = progresso.total - progresso.respondidas;
    notificar.sucesso(existente ? "Anamnese atualizada" : "Anamnese salva", {
      descricao: `${paciente.nome}${
        faltam > 0
          ? ` · ficaram ${faltam} ${faltam === 1 ? "pergunta" : "perguntas"} sem resposta`
          : criticos > 0
            ? ` · ${criticos} ${criticos === 1 ? "alerta crítico" : "alertas críticos"}`
            : " · sem pendências"
      }`,
      icone: ClipboardCheck,
    });
    aoSalvar(paciente.id);
    aoFechar();
  }

  function pedirParaFechar() {
    if (sujo) setConfirmarDescarte(true);
    else aoFechar();
  }

  // Ctrl+S salva
  useEffect(() => {
    if (!aberto) return;
    const aoTeclar = (evento: globalThis.KeyboardEvent) => {
      if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === "s") {
        evento.preventDefault();
        salvar();
      }
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  });

  function imprimir() {
    aoImprimir({ paciente, pacienteNome: existente?.pacienteNome, ...form, atualizadaEm: sujo ? null : (existente?.atualizadaEm ?? null) });
  }

  const titulo = existente ? "Revisar anamnese" : "Nova anamnese";
  const idade = paciente ? calcularIdade(paciente.nascimento) : null;
  const antiga = existente ? precisaRevisar(existente.atualizadaEm) : false;

  return (
    <Dialog.Root open={aberto} onOpenChange={(valor) => !valor && pedirParaFechar()}>
      <AnimatePresence>
        {aberto && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm" />
            </Dialog.Overlay>
            <Dialog.Content asChild aria-describedby={undefined} onOpenAutoFocus={(evento) => evento.preventDefault()}>
              <motion.div
                initial={{ opacity: 0, scale: 0.97, y: 16 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 8 }}
                transition={{ duration: 0.28, ease: SUAVE }}
                className="fixed top-1/2 left-1/2 z-50 flex h-[calc(100dvh-2rem)] w-[min(78rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-clip rounded-3xl border border-borda-forte bg-elevado shadow-2xl shadow-black/60"
              >
                <span className="pointer-events-none absolute inset-x-10 top-0 h-px bg-linear-to-r from-transparent via-ouro/60 to-transparent" />

                {/* ---------- Topo ---------- */}
                <div className="flex shrink-0 items-center gap-4 border-b border-borda px-5 py-4 sm:px-6">
                  <span className="hidden size-11 shrink-0 place-items-center rounded-2xl border border-ouro/30 bg-ouro/10 text-ouro sm:grid">
                    <ClipboardList className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <Dialog.Title className="truncate text-lg font-semibold tracking-tight">
                      {titulo}
                      {paciente && <span className="text-texto-suave"> · {paciente.nome}</span>}
                    </Dialog.Title>
                    <p className="truncate text-[12.5px] text-texto-apagado">
                      {existente
                        ? `Criada ${tempoDesde(existente.criadaEm)}${tempoDesde(existente.atualizadaEm) !== tempoDesde(existente.criadaEm) ? ` · atualizada ${tempoDesde(existente.atualizadaEm)}` : ""}${existente.revisoes ? ` · revisada ${existente.revisoes}×` : ""}`
                        : "Histórico de saúde do paciente — responda com ele(a)."}
                    </p>
                  </div>

                  {/* Anel de progresso */}
                  <div className="hidden items-center gap-2.5 md:flex" title={`${progresso.respondidas} de ${progresso.total} respondidas`}>
                    <span className="relative grid size-11 place-items-center">
                      <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
                        <circle cx="18" cy="18" r="15.5" className="fill-none stroke-white/8" strokeWidth="3" />
                        <motion.circle
                          cx="18"
                          cy="18"
                          r="15.5"
                          className={cn("fill-none", porcentagem === 100 ? "stroke-sucesso" : "stroke-ouro")}
                          strokeWidth="3"
                          strokeLinecap="round"
                          pathLength={100}
                          strokeDasharray="100"
                          animate={{ strokeDashoffset: 100 - porcentagem }}
                          transition={{ duration: 0.5, ease: SUAVE }}
                        />
                      </svg>
                      {porcentagem === 100 ? <Check className="size-4 text-sucesso" strokeWidth={3} /> : <span className="text-[10.5px] font-bold tabular-nums">{porcentagem}%</span>}
                    </span>
                    <span className="text-[12px] leading-tight text-texto-suave">
                      <b className="block text-[13px] text-texto tabular-nums">
                        {progresso.respondidas}/{progresso.total}
                      </b>
                      respondidas
                    </span>
                  </div>

                  {criticos > 0 && (
                    <button
                      type="button"
                      onClick={() => setAlertasAbertos((atual) => !atual)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-perigo/35 bg-perigo/10 px-3 py-2 text-[12.5px] font-semibold text-perigo transition hover:bg-perigo/15 xl:hidden"
                    >
                      <TriangleAlert className="size-4" /> {criticos}
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={pedirParaFechar}
                    aria-label="Fechar"
                    className="grid size-10 shrink-0 place-items-center rounded-xl border border-borda bg-white/3 text-texto-suave transition hover:bg-white/8 hover:text-texto"
                  >
                    <X className="size-4.5" />
                  </button>
                </div>

                {/* ---------- Corpo: menu | perguntas | alertas ---------- */}
                <div className="flex min-h-0 flex-1">
                  {/* Menu das seções */}
                  <nav className="hidden w-60 shrink-0 flex-col border-r border-borda bg-black/10 lg:flex" aria-label="Seções da anamnese">
                    <div className="barra-fina flex min-h-0 flex-1 flex-col gap-1 overflow-y-auto p-3">
                    {NAVEGACAO.map((item) => {
                      const secao = SECOES_ANAMNESE.find((candidata) => candidata.id === item.id);
                      const perguntas = secao ? perguntasPara(sexo, secao) : [];
                      const feitas = perguntas.filter((pergunta) => form.respostas[pergunta.id]).length;
                      const completa = secao ? feitas === perguntas.length : item.id === "inicio" ? Boolean(paciente) : Boolean(form.observacoes.trim());
                      const temCritico = perguntas.some((pergunta) => form.respostas[pergunta.id] === "sim" && pergunta.alerta?.nivel === "critico");
                      const ativo = secaoAtiva === item.id;
                      const Icone = item.icone;
                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => irPara(item.id)}
                          className={cn(
                            "group relative flex items-center gap-3 rounded-xl px-3 py-2.5 text-left transition-colors",
                            ativo ? "bg-white/6 text-texto" : "text-texto-suave hover:bg-white/3 hover:text-texto",
                          )}
                        >
                          {ativo && (
                            <motion.span layoutId="secao-anamnese" transition={{ duration: 0.25, ease: SUAVE }} className="absolute inset-y-2 left-0 w-0.5 rounded-full bg-ouro" />
                          )}
                          <span
                            className={cn(
                              "relative grid size-8 shrink-0 place-items-center rounded-lg border transition",
                              completa ? "border-sucesso/30 bg-sucesso/10 text-sucesso" : ativo ? "border-ouro/30 bg-ouro/10 text-ouro" : "border-borda bg-white/3",
                            )}
                          >
                            {completa ? <Check className="size-4" strokeWidth={2.6} /> : <Icone className="size-4" />}
                            {temCritico && <span className="absolute -top-1 -right-1 size-2.5 rounded-full border-2 border-elevado bg-perigo" />}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13px] font-semibold">{item.titulo}</span>
                            {secao && (
                              <span className="mt-1 flex items-center gap-2">
                                <span className="h-1 flex-1 overflow-hidden rounded-full bg-white/6">
                                  <motion.span
                                    className={cn("block h-full rounded-full", completa ? "bg-sucesso" : "bg-ouro")}
                                    animate={{ width: `${perguntas.length ? (feitas / perguntas.length) * 100 : 0}%` }}
                                    transition={{ duration: 0.35, ease: SUAVE }}
                                  />
                                </span>
                                <span className="text-[10.5px] text-texto-apagado tabular-nums">
                                  {feitas}/{perguntas.length}
                                </span>
                              </span>
                            )}
                          </span>
                        </button>
                      );
                    })}

                    </div>
                    <div className="m-3 mt-0 shrink-0 rounded-xl border border-borda bg-white/2 p-3 text-[11.5px] leading-relaxed text-texto-apagado [@media(max-height:760px)]:hidden">
                      <p className="mb-1.5 flex items-center gap-1.5 font-semibold text-texto-suave">
                        <Keyboard className="size-3.5" /> Atalhos
                      </p>
                      <p>
                        <Tecla>S</Tecla> Sim · <Tecla>N</Tecla> Não
                      </p>
                      <p className="mt-1">
                        <Tecla>↑</Tecla> <Tecla>↓</Tecla> andam · <Tecla>Ctrl</Tecla>+<Tecla>S</Tecla> salva
                      </p>
                    </div>
                  </nav>

                  {/* Perguntas */}
                  <div ref={rolagem} onScroll={aoRolar} className="barra-fina relative min-w-0 flex-1 space-y-5 overflow-y-auto scroll-smooth px-4 py-5 sm:px-6">
                    {/* Alertas no celular / telas menores */}
                    <AnimatePresence initial={false}>
                      {alertasAbertos && (
                        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden xl:hidden">
                          <div className="rounded-2xl border border-borda bg-white/2 p-4">
                            <ListaAlertas alertas={alertas} aoEscolher={irParaPergunta} />
                          </div>
                        </motion.div>
                      )}
                    </AnimatePresence>

                    {antiga && (
                      <div className="flex items-start gap-3 rounded-2xl border border-aviso/30 bg-aviso/8 px-4 py-3 text-[13px]">
                        <CalendarClock className="mt-0.5 size-4.5 shrink-0 text-aviso" />
                        <p>
                          <b className="text-aviso">Ficha com mais de 6 meses.</b> <span className="text-texto-suave">Confirme as respostas com o paciente — remédios e doenças mudam.</span>
                        </p>
                      </div>
                    )}

                    {/* Paciente e queixa */}
                    <section ref={registrar("inicio")} className="rounded-2xl border border-borda bg-white/2 p-4 sm:p-5">
                      <CabecalhoSecao icone={UserRound} cor="text-ouro bg-ouro/10 border-ouro/25" titulo="Paciente e queixa" descricao="Quem é e o que trouxe o paciente à clínica" />
                      <div className="mt-4 space-y-4">
                        {existente && paciente ? (
                          <div className="flex items-center gap-3 rounded-xl border border-ouro/30 bg-ouro/6 px-3.5 py-3">
                            <AvatarPaciente nome={paciente.nome} />
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold">{paciente.nome}</p>
                              <p className="truncate text-xs text-texto-suave">
                                {[idade !== null ? `${idade} anos` : null, paciente.telefone || null].filter(Boolean).join(" · ") || "Sem dados de contato"}
                              </p>
                            </div>
                          </div>
                        ) : existente && !paciente ? (
                          <p className="rounded-xl border border-aviso/30 bg-aviso/8 px-3.5 py-3 text-[13px] text-aviso">
                            O cadastro de <b>{existente.pacienteNome}</b> foi excluído. Você ainda pode consultar e imprimir esta ficha.
                          </p>
                        ) : (
                          <SeletorPaciente pacientes={pacientes} valor={form.pacienteId} aoEscolher={escolherPaciente} erro={erroPaciente} />
                        )}

                        <CampoTexto
                          rotulo="Queixa principal"
                          opcional
                          rows={2}
                          limite={300}
                          maxLength={300}
                          tamanho={form.queixaPrincipal.length}
                          value={form.queixaPrincipal}
                          onChange={(evento) => setForm((atual) => ({ ...atual, queixaPrincipal: evento.target.value }))}
                          placeholder="Ex.: dor no dente de baixo do lado direito há 3 dias"
                        />
                        {/* Última ida ao dentista: respostas rápidas (ou escreva) */}
                        <div>
                          <div className="mb-1.5 flex items-center justify-between">
                            <span className="flex items-center gap-1.5 text-[13px] font-medium text-texto-suave">
                              <CalendarClock className="size-3.5" /> Última ida ao dentista
                            </span>
                            <span className="rounded-full bg-white/6 px-2 py-0.5 text-[10.5px] font-medium tracking-wide text-texto-apagado">Opcional</span>
                          </div>
                          <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Última ida ao dentista">
                            {ULTIMA_CONSULTA_OPCOES.map((opcao) => {
                              const ativa = form.ultimaConsulta === opcao;
                              return (
                                <button
                                  key={opcao}
                                  type="button"
                                  role="radio"
                                  aria-checked={ativa}
                                  onClick={() => setForm((atual) => ({ ...atual, ultimaConsulta: ativa ? "" : opcao }))}
                                  className={cn(
                                    "inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-[12.5px] font-semibold transition",
                                    ativa ? "border-ouro/45 bg-ouro/12 text-ouro" : "border-borda-forte bg-white/3 text-texto-suave hover:border-ouro/30 hover:text-texto",
                                  )}
                                >
                                  {ativa && <Check className="size-3.5" strokeWidth={3} />}
                                  {opcao}
                                </button>
                              );
                            })}
                            <input
                              value={(ULTIMA_CONSULTA_OPCOES as readonly string[]).includes(form.ultimaConsulta) ? "" : form.ultimaConsulta}
                              onChange={(evento) => setForm((atual) => ({ ...atual, ultimaConsulta: evento.target.value }))}
                              maxLength={60}
                              placeholder="Outro: ex. março/2024"
                              aria-label="Última ida ao dentista (escrever)"
                              className="h-9 min-w-40 flex-1 rounded-xl border border-borda-forte bg-white/3 px-3 text-[12.5px] text-texto transition outline-none placeholder:text-texto-apagado focus:border-ciano/60 focus:ring-4 focus:ring-ciano/10"
                            />
                          </div>
                        </div>

                        {/* Pressão arterial com a faixa ao lado */}
                        <div className="grid items-end gap-3 sm:grid-cols-[minmax(0,15rem)_1fr]">
                          <Campo
                            rotulo="Pressão arterial (hoje)"
                            icone={Gauge}
                            opcional
                            inputMode="numeric"
                            value={form.pressaoArterial}
                            onChange={(evento) => setForm((atual) => ({ ...atual, pressaoArterial: evento.target.value.replace(/[^\d/x ,.]/gi, "").slice(0, 9) }))}
                            onBlur={() => pressaoLida && setForm((atual) => ({ ...atual, pressaoArterial: `${pressaoLida.sistolica}/${pressaoLida.diastolica}` }))}
                            placeholder="Ex.: 120/80 ou 12/8"
                          />
                          <div className="flex min-h-[clamp(2.6rem,5.6dvh,3rem)] flex-wrap items-center gap-2 text-[12.5px]">
                            <AnimatePresence mode="wait" initial={false}>
                              {classePressao && pressaoLida ? (
                                <motion.span
                                  key={classePressao.faixa}
                                  initial={{ opacity: 0, scale: 0.9 }}
                                  animate={{ opacity: 1, scale: 1 }}
                                  exit={{ opacity: 0, scale: 0.9 }}
                                  className={cn("inline-flex items-center gap-2 rounded-xl border px-3 py-2 font-semibold", classePressao.chip)}
                                >
                                  <Gauge className="size-4" />
                                  {pressaoLida.sistolica}/{pressaoLida.diastolica} mmHg · {classePressao.rotulo}
                                </motion.span>
                              ) : (
                                <motion.span key="vazio" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-texto-apagado">
                                  {form.pressaoArterial.trim() ? "Digite assim: 120/80 (ou 12/8)" : "A faixa aparece aqui ao digitar"}
                                </motion.span>
                              )}
                            </AnimatePresence>
                          </div>
                        </div>
                      </div>
                    </section>

                    {/* Seções de perguntas */}
                    {SECOES_ANAMNESE.map((secao) => {
                      const perguntas = perguntasPara(sexo, secao);
                      const feitas = perguntas.filter((pergunta) => form.respostas[pergunta.id]).length;
                      const sims = perguntas.filter((pergunta) => form.respostas[pergunta.id] === "sim").length;
                      return (
                        <section key={secao.id} ref={registrar(secao.id)} className="rounded-2xl border border-borda bg-white/2 p-4 sm:p-5">
                          <div className="flex flex-wrap items-center gap-3">
                            <CabecalhoSecao icone={secao.icone} cor={secao.cor} titulo={secao.titulo} descricao={secao.descricao} />
                            <span className="ml-auto flex items-center gap-2">
                              {sims > 0 && (
                                <span className="rounded-full border border-borda-forte bg-white/4 px-2 py-0.5 text-[11px] font-semibold text-texto-suave tabular-nums">
                                  {sims} sim
                                </span>
                              )}
                              {feitas === perguntas.length ? (
                                <span className="inline-flex items-center gap-1 rounded-full border border-sucesso/30 bg-sucesso/10 px-2.5 py-0.5 text-[11.5px] font-semibold text-sucesso">
                                  <Check className="size-3.5" strokeWidth={3} /> Completa
                                </span>
                              ) : (
                                <span className="text-[12px] font-semibold text-texto-apagado tabular-nums">
                                  {feitas}/{perguntas.length}
                                </span>
                              )}
                              {feitas < perguntas.length && (
                                <button
                                  type="button"
                                  onClick={() => restantesComoNao(perguntas)}
                                  className="inline-flex items-center gap-1.5 rounded-lg border border-borda-forte px-2.5 py-1.5 text-[12px] font-semibold text-texto-suave transition hover:border-sucesso/40 hover:text-sucesso"
                                  title="Marca como Não as perguntas desta seção que ainda estão em branco"
                                >
                                  <CheckCheck className="size-3.5" /> Restantes: Não
                                </button>
                              )}
                            </span>
                          </div>
                          <div className="mt-4 space-y-2">
                            {perguntas.map((pergunta) => (
                              <LinhaPergunta
                                key={pergunta.id}
                                pergunta={pergunta}
                                resposta={form.respostas[pergunta.id] ?? null}
                                detalhe={form.detalhes[pergunta.id] ?? ""}
                                aoResponder={(resposta) => responder(pergunta.id, resposta)}
                                aoDetalhar={(texto) => detalhar(pergunta.id, texto)}
                                aoTeclar={(evento) => teclaNaPergunta(evento, pergunta)}
                              />
                            ))}
                          </div>
                        </section>
                      );
                    })}

                    {/* Observações */}
                    <section ref={registrar("observacoes")} className="rounded-2xl border border-borda bg-white/2 p-4 sm:p-5">
                      <CabecalhoSecao icone={NotebookPen} cor="text-texto-suave bg-white/5 border-borda-forte" titulo="Observações" descricao="Qualquer coisa importante que não coube acima" />
                      <CampoTexto
                        className="mt-4"
                        rotulo="Observações gerais"
                        opcional
                        rows={4}
                        limite={1000}
                        maxLength={1000}
                        tamanho={form.observacoes.length}
                        value={form.observacoes}
                        onChange={(evento) => setForm((atual) => ({ ...atual, observacoes: evento.target.value }))}
                        placeholder="Ex.: prefere atendimento pela manhã; vem acompanhada da filha"
                      />
                    </section>
                    <div className="h-6" />
                  </div>

                  {/* Alertas ao vivo */}
                  <aside className="barra-fina hidden w-80 shrink-0 overflow-y-auto border-l border-borda bg-black/10 p-4 xl:block">
                    <div className="mb-4 flex items-center gap-2.5">
                      <span className={cn("grid size-9 place-items-center rounded-xl border", criticos ? "border-perigo/30 bg-perigo/10 text-perigo" : "border-borda bg-white/4 text-texto-suave")}>
                        <ShieldAlert className="size-4.5" />
                      </span>
                      <div>
                        <p className="text-sm font-semibold">Alertas clínicos</p>
                        <p className="text-[11.5px] text-texto-apagado">Atualizam enquanto você responde</p>
                      </div>
                      {alertas.length > 0 && (
                        <span className={cn("ml-auto rounded-full border px-2 py-0.5 text-[11px] font-bold tabular-nums", criticos ? ESTILO_NIVEL.critico.chip : ESTILO_NIVEL.atencao.chip)}>
                          {alertas.length}
                        </span>
                      )}
                    </div>
                    <ListaAlertas alertas={alertas} aoEscolher={irParaPergunta} />
                    <p className="mt-5 border-t border-borda pt-3 text-[11px] leading-relaxed text-texto-apagado">
                      Clique num alerta para ir à pergunta. Lembretes gerais para apoiar o atendimento — a conduta clínica é sempre do(a) dentista.
                    </p>
                  </aside>
                </div>

                {/* ---------- Rodapé ---------- */}
                <div className="flex shrink-0 flex-wrap items-center gap-3 border-t border-borda bg-black/15 px-5 py-3.5 sm:px-6">
                  <div className="flex min-w-40 flex-1 items-center gap-3">
                    <div className="h-1.5 max-w-60 flex-1 overflow-hidden rounded-full bg-white/6">
                      <motion.div
                        className={cn("h-full rounded-full bg-linear-to-r", porcentagem === 100 ? "from-sucesso to-sucesso" : "from-ciano to-ouro")}
                        animate={{ width: `${porcentagem}%` }}
                        transition={{ duration: 0.4, ease: SUAVE }}
                      />
                    </div>
                    <span className="hidden text-[12px] text-texto-suave sm:inline">
                      {progresso.total - progresso.respondidas === 0 ? "Tudo respondido" : `Faltam ${progresso.total - progresso.respondidas}`}
                    </span>
                    {proximaSemResposta && (
                      <button
                        type="button"
                        onClick={() => irParaPergunta(proximaSemResposta.id)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-ouro/30 bg-ouro/8 px-2.5 py-1 text-[12px] font-semibold text-ouro transition hover:bg-ouro/14"
                        title={`Ir para: ${proximaSemResposta.texto}`}
                      >
                        <ArrowDownToLine className="size-3.5" /> Próxima sem resposta
                      </button>
                    )}
                    {progresso.respondidas < progresso.total && (
                      <button
                        type="button"
                        onClick={() => restantesComoNao(todasAsPerguntas)}
                        className="hidden items-center gap-1.5 rounded-lg px-2 py-1 text-[12px] font-semibold text-texto-apagado transition hover:bg-white/5 hover:text-sucesso md:inline-flex"
                        title="Marca como Não todas as perguntas que ainda estão em branco"
                      >
                        <CheckCheck className="size-3.5" /> Restantes: Não
                      </button>
                    )}
                  </div>

                  {alertas.length > 0 && <ChipsAlertas alertas={alertas} maximo={2} className="hidden 2xl:flex" />}

                  <button
                    type="button"
                    onClick={imprimir}
                    className="inline-flex h-11 items-center gap-2 rounded-xl border border-borda-forte bg-white/3 px-3.5 text-sm font-semibold text-texto-suave transition hover:bg-white/6 hover:text-texto"
                    title="Imprimir para o paciente assinar"
                  >
                    <Printer className="size-4" /> <span className="hidden sm:inline">Imprimir</span>
                  </button>
                  <button
                    type="button"
                    onClick={pedirParaFechar}
                    className="h-11 rounded-xl border border-borda-forte bg-white/3 px-4 text-sm font-semibold transition hover:bg-white/6"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={salvar}
                    className="group inline-flex h-11 items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-5 text-sm font-semibold text-fundo shadow-lg shadow-ouro/25 transition hover:brightness-110 active:scale-[0.98]"
                  >
                    <Save className="size-4 transition-transform group-hover:scale-110" />
                    {existente ? "Salvar revisão" : "Salvar anamnese"}
                    <kbd className="ml-0.5 hidden rounded-md bg-fundo/15 px-1.5 py-0.5 text-[10px] font-bold lg:inline">Ctrl S</kbd>
                  </button>
                </div>

                {/* ---------- Descartar? ---------- */}
                <AlertDialog.Root open={confirmarDescarte} onOpenChange={setConfirmarDescarte}>
                  <AlertDialog.Portal>
                    <AlertDialog.Overlay className="fixed inset-0 z-60 bg-black/50 backdrop-blur-[2px]" />
                    <AlertDialog.Content className="fixed top-1/2 left-1/2 z-60 w-[min(24rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-borda-forte bg-elevado p-6 shadow-2xl shadow-black/60">
                      <span className="grid size-12 place-items-center rounded-2xl border border-aviso/25 bg-aviso/10 text-aviso">
                        <TriangleAlert className="size-5" />
                      </span>
                      <AlertDialog.Title className="mt-4 text-lg font-semibold tracking-tight">Sair sem salvar?</AlertDialog.Title>
                      <AlertDialog.Description className="mt-1 text-sm text-texto-suave">As respostas desta ficha que ainda não foram salvas serão perdidas.</AlertDialog.Description>
                      <div className="mt-6 flex gap-3">
                        <AlertDialog.Cancel className="h-11 flex-1 rounded-xl border border-borda-forte bg-white/3 text-sm font-semibold transition hover:bg-white/6">
                          Continuar preenchendo
                        </AlertDialog.Cancel>
                        <AlertDialog.Action onClick={aoFechar} className="h-11 flex-1 rounded-xl bg-perigo text-sm font-semibold text-white transition hover:brightness-110">
                          Descartar
                        </AlertDialog.Action>
                      </div>
                    </AlertDialog.Content>
                  </AlertDialog.Portal>
                </AlertDialog.Root>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

/* ------------------------------------------------------------------ */

function Tecla({ children }: { children: string }) {
  return <kbd className="rounded border border-borda-forte bg-white/5 px-1 py-px font-sans text-[10px] font-bold text-texto-suave">{children}</kbd>;
}

function CabecalhoSecao({ icone: Icone, cor, titulo, descricao }: { icone: typeof UserRound; cor: string; titulo: string; descricao: string }) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl border", cor)}>
        <Icone className="size-5" />
      </span>
      <div className="min-w-0">
        <h3 className="text-[15px] font-semibold tracking-tight">{titulo}</h3>
        <p className="truncate text-[12.5px] text-texto-apagado">{descricao}</p>
      </div>
    </div>
  );
}

interface LinhaPerguntaProps {
  pergunta: Pergunta;
  resposta: Resposta | null;
  detalhe: string;
  aoResponder: (resposta: Resposta | null) => void;
  aoDetalhar: (texto: string) => void;
  aoTeclar: (evento: KeyboardEvent<HTMLDivElement>) => void;
}

/** Uma pergunta com os botões Sim / Não (clicar de novo desmarca). */
function LinhaPergunta({ pergunta, resposta, detalhe, aoResponder, aoDetalhar, aoTeclar }: LinhaPerguntaProps) {
  const nivel = pergunta.alerta?.nivel;
  const sim = resposta === "sim";
  const corSim = nivel === "critico" ? "perigo" : nivel === "atencao" ? "aviso" : "ciano";

  return (
    <div
      data-pergunta
      data-pergunta-id={pergunta.id}
      tabIndex={0}
      onKeyDown={aoTeclar}
      className={cn(
        "rounded-xl border px-3.5 py-2.5 transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ouro/50",
        sim && corSim === "perigo" && "border-perigo/35 bg-perigo/6",
        sim && corSim === "aviso" && "border-aviso/30 bg-aviso/5",
        sim && corSim === "ciano" && "border-ciano/25 bg-ciano/5",
        resposta === "nao" && "border-borda bg-white/1.5",
        !resposta && "border-borda bg-white/3 hover:border-borda-forte",
      )}
    >
      <div className="flex items-center gap-3">
        <p className={cn("flex-1 text-[13.5px] leading-snug", resposta === "nao" ? "text-texto-suave" : "text-texto")}>
          {pergunta.texto}
          {nivel === "critico" && !resposta && <span className="ml-1.5 inline-block size-1.5 rounded-full bg-perigo/70 align-middle" title="Pergunta importante" />}
        </p>
        <div className="flex shrink-0 rounded-lg border border-borda bg-black/20 p-0.5" role="group" aria-label={pergunta.texto}>
          <button
            type="button"
            tabIndex={-1}
            aria-pressed={sim}
            onClick={() => aoResponder(sim ? null : "sim")}
            className={cn(
              "relative min-w-14 rounded-md px-3 py-1.5 text-[12.5px] font-semibold transition-colors",
              sim
                ? corSim === "perigo"
                  ? "bg-perigo text-white shadow-md shadow-perigo/30"
                  : corSim === "aviso"
                    ? "bg-aviso text-fundo shadow-md shadow-aviso/25"
                    : "bg-ciano text-fundo shadow-md shadow-ciano/25"
                : "text-texto-suave hover:bg-white/6 hover:text-texto",
            )}
          >
            Sim
          </button>
          <button
            type="button"
            tabIndex={-1}
            aria-pressed={resposta === "nao"}
            onClick={() => aoResponder(resposta === "nao" ? null : "nao")}
            className={cn(
              "min-w-14 rounded-md px-3 py-1.5 text-[12.5px] font-semibold transition-colors",
              resposta === "nao" ? "bg-white/12 text-texto" : "text-texto-suave hover:bg-white/6 hover:text-texto",
            )}
          >
            Não
          </button>
        </div>
      </div>

      <AnimatePresence initial={false}>
        {sim && (pergunta.detalhe || pergunta.alerta) && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} transition={{ duration: 0.22, ease: SUAVE }} className="overflow-hidden">
            <div className="space-y-2 pt-2.5">
              {pergunta.detalhe && (
                <input
                  value={detalhe}
                  onChange={(evento) => aoDetalhar(evento.target.value)}
                  onKeyDown={(evento) => {
                    // Enter ou ↓: vai para a próxima pergunta
                    if (evento.key !== "Enter" && evento.key !== "ArrowDown") return;
                    evento.preventDefault();
                    const linha = evento.currentTarget.closest<HTMLElement>("[data-pergunta]");
                    const todas = [...document.querySelectorAll<HTMLElement>("[data-pergunta]")];
                    todas[todas.indexOf(linha!) + 1]?.focus();
                  }}
                  maxLength={160}
                  placeholder={pergunta.detalhe}
                  aria-label={pergunta.detalhe}
                  className="h-10 w-full rounded-lg border border-borda-forte bg-white/4 px-3 text-[13.5px] text-texto transition outline-none placeholder:text-texto-apagado focus:border-ciano/60 focus:ring-4 focus:ring-ciano/10"
                />
              )}
              {pergunta.alerta && pergunta.alerta.nivel !== "info" && (
                <p className={cn("flex items-start gap-1.5 text-[12px] leading-relaxed", ESTILO_NIVEL[pergunta.alerta.nivel].texto)}>
                  <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
                  <span>{pergunta.alerta.nota}</span>
                </p>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
