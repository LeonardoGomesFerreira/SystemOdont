import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CalendarClock, ClipboardList, HeartPulse, LayoutDashboard, MessageCircle, Repeat, Stethoscope, type LucideIcon } from "lucide-react";
import { useSearchParams } from "react-router";
import { BotaoGerarPdf } from "@/components/ui/BotaoGerarPdf";
import { IconeDente } from "@/components/ui/IconeDente";
import { registrarAbertura, registrarAcesso } from "@/services/auditoria.service";
import { alertasDe } from "@/constants/anamnese";
import { letraDaFace } from "@/constants/odontograma";
import { SeletorPaciente } from "@/pages/agenda/components/SeletorPaciente";
import { assinaturaDoPerfil } from "@/pages/orcamentos/documento";
import { ChipsAlertas } from "@/pages/anamnese/components/AlertasAnamnese";
import { OdontogramaPaciente, contarOdontograma } from "@/pages/odontograma/OdontogramaPaciente";
import { descreverMarcacao } from "@/pages/odontograma/marcacoes";
import { AvatarPaciente } from "@/pages/pacientes/components/AvatarPaciente";
import { criarEvolucao, excluirEvolucoes } from "@/services/evolucoes.service";
import type { Marcacao } from "@/services/odontogramas.service";
import type { Paciente } from "@/services/pacientes.service";
import { useAgendamentos } from "@/stores/agendamentos.store";
import { useAnamneses } from "@/stores/anamneses.store";
import { useEvolucoes } from "@/stores/evolucoes.store";
import { useOdontogramas } from "@/stores/odontogramas.store";
import { usePacientes } from "@/stores/pacientes.store";
import { usePerfil } from "@/stores/perfil.store";
import { cn } from "@/utils/classes";
import { deIso, hojeIso } from "@/utils/datas";
import { abrirLink, linkWhatsApp } from "@/utils/links";
import { notificar } from "@/utils/notificar";
import { tempoDesde } from "@/utils/relativo";
import { calcularIdade } from "@/utils/tempo";
import { AbaAnamnese } from "./components/AbaAnamnese";
import { AbaConsultas } from "./components/AbaConsultas";
import { AbaEvolucao } from "./components/AbaEvolucao";
import { AbaResumo } from "./components/AbaResumo";

const SUAVE = [0.22, 1, 0.36, 1] as const;

export type AbaProntuario = "resumo" | "odontograma" | "evolucao" | "consultas" | "anamnese";

const ABAS: { id: AbaProntuario; rotulo: string; icone: LucideIcon }[] = [
  { id: "resumo", rotulo: "Resumo", icone: LayoutDashboard },
  { id: "odontograma", rotulo: "Odontograma", icone: IconeDente },
  { id: "evolucao", rotulo: "Evolução", icone: Stethoscope },
  { id: "consultas", rotulo: "Consultas", icone: CalendarClock },
  { id: "anamnese", rotulo: "Anamnese", icone: ClipboardList },
];

const ehAba = (valor: string | null): valor is AbaProntuario => ABAS.some((aba) => aba.id === valor);

export function ProntuarioPage() {
  const { carregando, pacientes } = usePacientes();
  const [parametros, setParametros] = useSearchParams();
  const [novaEvolucao, setNovaEvolucao] = useState(false);

  const pacienteId = parametros.get("paciente");
  const paciente = pacientes.find((item) => item.id === pacienteId) ?? null;
  // LGPD: fica registrado quem abriu o prontuário
  useEffect(() => {
    if (paciente) registrarAbertura("Prontuário", paciente.id, paciente.nome);
  }, [paciente?.id, paciente?.nome]); // eslint-disable-line react-hooks/exhaustive-deps
  const abaUrl = parametros.get("aba");
  const aba: AbaProntuario = ehAba(abaUrl) ? abaUrl : "resumo";

  function abrir(id: string | null, novaAba: AbaProntuario = "resumo") {
    setParametros(id ? { paciente: id, ...(novaAba !== "resumo" ? { aba: novaAba } : {}) } : {});
  }

  function trocarAba(novaAba: AbaProntuario, comNovaEvolucao = false) {
    if (!paciente) return;
    setNovaEvolucao(comNovaEvolucao);
    abrir(paciente.id, novaAba);
  }

  return (
    <div className="space-y-5 pb-20">
      {/* ---------- Título ---------- */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: SUAVE }}>
        <h2 className="text-2xl font-bold tracking-tight">Prontuário</h2>
        <p className="mt-1 text-sm text-texto-suave">Tudo do paciente num lugar só: saúde, odontograma, evolução do tratamento e consultas.</p>
      </motion.div>

      {!paciente ? (
        <SemPaciente carregando={carregando} pacientes={pacientes} aoAbrir={(id) => abrir(id)} />
      ) : (
        <>
          <Cabecalho paciente={paciente} aoTrocar={() => abrir(null)} />

          {/* ---------- Abas ---------- */}
          <BarraAbas paciente={paciente} aba={aba} aoTrocar={(nova) => trocarAba(nova)} />

          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={`${paciente.id}-${aba}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22, ease: SUAVE }}
            >
              {aba === "resumo" && <AbaResumo paciente={paciente} aoAba={trocarAba} />}
              {aba === "odontograma" && <OdontogramaPaciente paciente={paciente} aoConcluir={(itens) => registrarConcluidos(paciente, itens)} />}
              {aba === "evolucao" && <AbaEvolucao paciente={paciente} abrirNova={novaEvolucao} aoAbriuNova={() => setNovaEvolucao(false)} />}
              {aba === "consultas" && <AbaConsultas paciente={paciente} />}
              {aba === "anamnese" && <AbaAnamnese paciente={paciente} />}
            </motion.div>
          </AnimatePresence>
        </>
      )}
    </div>
  );
}

/** Itens do odontograma viraram "feito": registra na evolução (e devolve como desfazer). */
function registrarConcluidos(paciente: Paciente, itens: Marcacao[]) {
  const { evolucao, gravacao } = criarEvolucao({
    pacienteId: paciente.id,
    pacienteNome: paciente.nome,
    data: hojeIso(),
    procedimentos: itens.map((marcacao) => descreverMarcacao(marcacao, (face) => letraDaFace(face, marcacao.dente))),
    dentes: [...new Set(itens.map((marcacao) => marcacao.dente).filter((dente) => dente > 0))].sort((a, b) => a - b),
    descricao: "",
    origem: "odontograma",
  });
  gravacao.catch((erro: unknown) => notificar.falha(erro, "Não consegui registrar na evolução"));
  return () => {
    excluirEvolucoes([evolucao]).catch(() => undefined);
  };
}

/* ------------------------------------------------------------------ */
/* Cabeçalho do paciente                                               */
/* ------------------------------------------------------------------ */

function Cabecalho({ paciente, aoTrocar }: { paciente: Paciente; aoTrocar: () => void }) {
  const anamnese = useAnamneses((estado) => estado.porPaciente.get(paciente.id));
  const criticos = anamnese ? alertasDe(anamnese.respostas, anamnese.detalhes).filter((alerta) => alerta.nivel === "critico") : [];
  const perfil = usePerfil();
  const evolucoes = useEvolucoes((estado) => estado.evolucoes);
  const agendamentos = useAgendamentos((estado) => estado.agendamentos);
  const odontograma = useOdontogramas((estado) => estado.porPaciente.get(paciente.id));
  const idade = calcularIdade(paciente.nascimento);
  const sexo = { feminino: "Feminino", masculino: "Masculino", outro: "" }[paciente.sexo];

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.35, ease: SUAVE }}
      className="relative overflow-clip rounded-2xl border border-borda bg-superficie/80 p-4 backdrop-blur-sm sm:p-5"
    >
      <div aria-hidden className="pointer-events-none absolute -top-24 -left-10 size-64 rounded-full bg-ouro/8 blur-3xl" />
      <div className="relative flex flex-wrap items-center gap-4">
        <AvatarPaciente nome={paciente.nome} tamanho="g" inativo={!paciente.ativo} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-xl font-bold tracking-tight">{paciente.nome}</p>
          <p className="mt-0.5 text-[13px] text-texto-suave">
            {[idade !== null ? `${idade} ${idade === 1 ? "ano" : "anos"}` : null, sexo || null, paciente.telefone || null, !paciente.ativo ? "Inativo" : null].filter(Boolean).join(" · ")}
          </p>
          {criticos.length > 0 && <ChipsAlertas alertas={criticos} maximo={4} className="mt-2" />}
        </div>
        <div className="flex flex-wrap gap-2">
          {paciente.telefone && (
            <button
              type="button"
              onClick={() =>
                abrirLink(linkWhatsApp(paciente.telefone, `Olá, ${paciente.nome.split(" ")[0]}! Tudo bem?`)).catch(() =>
                  notificar.erro("Não consegui abrir o WhatsApp", { descricao: "Confira se o WhatsApp está instalado ou se o número está certo." }),
                )
              }
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-borda-forte bg-white/3 px-3 text-[13px] font-semibold text-texto-suave transition hover:border-sucesso/40 hover:text-sucesso"
            >
              <MessageCircle className="size-4" /> <span className="hidden sm:inline">WhatsApp</span>
            </button>
          )}
          <BotaoGerarPdf
            tamanho="p"
            opcoes={[
              {
                id: "prontuario",
                rotulo: "Prontuário completo",
                descricao: "Dados, alertas, odontograma, evolução e consultas",
                icone: HeartPulse,
                gerar: async () =>
                  (await import("@/utils/pdf/relatorios/prontuario")).pdfProntuario(
                    {
                      paciente,
                      anamnese,
                      odontograma,
                      evolucoes: evolucoes.filter((evolucao) => evolucao.pacienteId === paciente.id),
                      consultas: agendamentos.filter((agendamento) => agendamento.pacienteId === paciente.id),
                    },
                    assinaturaDoPerfil(perfil),
                  ),
                aoGerar: () => registrarAcesso({ acao: "imprimiu", area: "Prontuário", pacienteId: paciente.id, pacienteNome: paciente.nome, chave: `pdf-prontuario:${paciente.id}` }),
              },
              {
                id: "anamnese",
                rotulo: "Ficha de anamnese",
                descricao: anamnese ? "Respostas com Sim / Não e assinatura" : undefined,
                icone: ClipboardList,
                bloqueio: anamnese ? undefined : "Este paciente ainda não tem anamnese",
                gerar: async () => (await import("@/utils/pdf/relatorios/anamnese")).pdfFichasDeAnamnese([{ ...anamnese!, paciente }], assinaturaDoPerfil(perfil)),
                aoGerar: () => registrarAcesso({ acao: "imprimiu", area: "Anamnese", pacienteId: paciente.id, pacienteNome: paciente.nome, chave: `pdf-anamnese:${paciente.id}` }),
              },
            ]}
          />
          <button
            type="button"
            onClick={aoTrocar}
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-borda-forte bg-white/3 px-3 text-[13px] font-semibold text-texto-suave transition hover:border-ouro/40 hover:text-ouro"
          >
            <Repeat className="size-4" /> Trocar paciente
          </button>
        </div>
      </div>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* Abas                                                                */
/* ------------------------------------------------------------------ */

function BarraAbas({ paciente, aba, aoTrocar }: { paciente: Paciente; aba: AbaProntuario; aoTrocar: (aba: AbaProntuario) => void }) {
  const evolucoes = useEvolucoes((estado) => estado.evolucoes);
  const agendamentos = useAgendamentos((estado) => estado.agendamentos);
  const odontograma = useOdontogramas((estado) => estado.porPaciente.get(paciente.id));
  const anamnese = useAnamneses((estado) => estado.porPaciente.get(paciente.id));

  // Grudou no topo? (aí ganha fundo e uma sombra suave embaixo)
  const barra = useRef<HTMLDivElement>(null);
  const [grudada, setGrudada] = useState(false);
  useEffect(() => {
    const elemento = barra.current;
    const area = elemento?.closest("main");
    if (!elemento || !area) return;
    const medir = () => setGrudada(elemento.getBoundingClientRect().top - area.getBoundingClientRect().top <= 1 && area.scrollTop > 0);
    medir();
    area.addEventListener("scroll", medir, { passive: true });
    return () => area.removeEventListener("scroll", medir);
  }, []);

  const contagens: Partial<Record<AbaProntuario, { valor: number | string; cor: string } | null>> = {
    odontograma: odontograma && contarOdontograma(odontograma).aFazer > 0 ? { valor: contarOdontograma(odontograma).aFazer, cor: "bg-estado-fazer/15 text-estado-fazer" } : null,
    evolucao: { valor: evolucoes.filter((evolucao) => evolucao.pacienteId === paciente.id).length, cor: "bg-white/8 text-texto-suave" },
    consultas: { valor: agendamentos.filter((agendamento) => agendamento.pacienteId === paciente.id).length, cor: "bg-white/8 text-texto-suave" },
    anamnese: !anamnese ? { valor: "!", cor: "bg-ciano/15 text-ciano" } : alertasDe(anamnese.respostas, anamnese.detalhes).some((alerta) => alerta.nivel === "critico") ? { valor: "!", cor: "bg-perigo/15 text-perigo" } : null,
  };

  return (
    // Fica fixo no topo ao rolar: ganha fundo (o conteúdo passa por baixo) e um degradê embaixo
    <div
      ref={barra}
      className={cn(
        "sticky top-0 z-20 -mx-4 -mt-2 px-4 pt-2 pb-1 transition-colors duration-200 sm:-mx-5 sm:px-5",
        grudada && "bg-fundo/95 backdrop-blur-xl after:pointer-events-none after:absolute after:inset-x-0 after:top-full after:h-5 after:bg-linear-to-b after:from-fundo/95 after:to-transparent",
      )}
    >
      <nav className="barra-fina flex gap-1 overflow-x-auto rounded-2xl border border-borda bg-elevado/90 p-1 shadow-lg shadow-black/20 backdrop-blur-xl" role="tablist" aria-label="Partes do prontuário">
        {ABAS.map((item) => {
          const ativa = aba === item.id;
          const Icone = item.icone;
          const contagem = contagens[item.id];
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={ativa}
              onClick={() => aoTrocar(item.id)}
              className={cn("relative inline-flex shrink-0 items-center gap-2 rounded-xl px-3.5 py-2.5 text-[13.5px] font-semibold transition-colors", ativa ? "text-fundo" : "text-texto-suave hover:text-texto")}
            >
              {ativa && <motion.span layoutId="aba-prontuario" transition={{ duration: 0.28, ease: SUAVE }} className="absolute inset-0 rounded-xl bg-ouro shadow-lg shadow-ouro/25" />}
              <Icone className="relative size-4" />
              <span className="relative">{item.rotulo}</span>
              {contagem && contagem.valor !== 0 && (
                <span className={cn("relative min-w-5 rounded-full px-1.5 text-center text-[10.5px] font-bold tabular-nums", ativa ? "bg-fundo/20 text-fundo" : contagem.cor)}>{contagem.valor}</span>
              )}
            </button>
          );
        })}
      </nav>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Sem paciente: busca + atendidos recentemente                        */
/* ------------------------------------------------------------------ */

function SemPaciente({ carregando, pacientes, aoAbrir }: { carregando: boolean; pacientes: Paciente[]; aoAbrir: (id: string) => void }) {
  const evolucoes = useEvolucoes((estado) => estado.evolucoes);
  const odontogramas = useOdontogramas((estado) => estado.odontogramas);
  const anamneses = useAnamneses((estado) => estado.anamneses);
  const agendamentos = useAgendamentos((estado) => estado.agendamentos);

  // Último movimento de cada paciente (evolução, odontograma, anamnese ou consulta atendida)
  const recentes = useMemo(() => {
    const ultimo = new Map<string, Date>();
    const anotar = (id: string, data: Date | null) => {
      if (!data) return;
      const atual = ultimo.get(id);
      if (!atual || data > atual) ultimo.set(id, data);
    };
    for (const evolucao of evolucoes) anotar(evolucao.pacienteId, deIso(evolucao.data));
    for (const odontograma of odontogramas) anotar(odontograma.pacienteId, odontograma.atualizadoEm);
    for (const anamnese of anamneses) anotar(anamnese.pacienteId, anamnese.atualizadaEm);
    for (const agendamento of agendamentos) if (agendamento.status === "finalizado") anotar(agendamento.pacienteId, deIso(agendamento.data));

    return pacientes
      .filter((paciente) => ultimo.has(paciente.id))
      .map((paciente) => ({ paciente, quando: ultimo.get(paciente.id)!, odontograma: odontogramas.find((item) => item.pacienteId === paciente.id) }))
      .sort((a, b) => b.quando.getTime() - a.quando.getTime())
      .slice(0, 12);
  }, [evolucoes, odontogramas, anamneses, agendamentos, pacientes]);

  return (
    <div className="space-y-5">
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: SUAVE }}
        className="relative overflow-clip rounded-3xl border border-borda bg-superficie/80 p-6 backdrop-blur-sm sm:p-8"
      >
        <div aria-hidden className="pointer-events-none absolute -top-24 -right-16 size-72 rounded-full bg-ouro/10 blur-3xl" />
        <div className="relative mx-auto max-w-xl text-center">
          <motion.span
            className="mx-auto grid size-16 place-items-center rounded-2xl border border-ouro/30 bg-ouro/10 text-ouro shadow-[0_0_30px_-6px_rgb(245_196_81/0.5)]"
            animate={{ y: [0, -5, 0] }}
            transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
          >
            <HeartPulse className="size-8" />
          </motion.span>
          <p className="mt-4 text-lg font-semibold">De qual paciente?</p>
          <p className="mt-1 text-sm text-texto-suave">Escolha o paciente para abrir o prontuário dele.</p>
          <div className="mt-5 text-left">
            <SeletorPaciente pacientes={pacientes} valor="" aoEscolher={(paciente) => paciente && aoAbrir(paciente.id)} />
          </div>
        </div>
      </motion.div>

      {(carregando || recentes.length > 0) && (
        <motion.section initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.1, ease: SUAVE }}>
          <h3 className="mb-3 pl-1 text-[11px] font-bold tracking-[0.14em] text-texto-apagado uppercase">Atendidos recentemente</h3>
          {carregando ? (
            <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {Array.from({ length: 3 }, (_, indice) => (
                <div key={indice} className="h-20 animate-pulse rounded-2xl border border-borda bg-white/3" />
              ))}
            </div>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              {recentes.map(({ paciente, quando, odontograma }, indice) => {
                const aFazer = odontograma ? contarOdontograma(odontograma).aFazer : 0;
                return (
                  <motion.li key={paciente.id} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.3, delay: Math.min(indice, 9) * 0.03, ease: SUAVE }}>
                    <button
                      type="button"
                      onClick={() => aoAbrir(paciente.id)}
                      className="group flex w-full items-center gap-3 rounded-2xl border border-borda bg-superficie/80 p-3 text-left transition hover:-translate-y-0.5 hover:border-ouro/35 hover:shadow-lg hover:shadow-black/30"
                    >
                      <AvatarPaciente nome={paciente.nome} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold transition-colors group-hover:text-ouro-claro">{paciente.nome}</span>
                        <span className="flex items-center gap-2 text-[11.5px] text-texto-apagado">
                          {tempoDesde(quando)}
                          {aFazer > 0 && <span className="font-semibold text-perigo">· {aFazer} a fazer</span>}
                        </span>
                      </span>
                      <HeartPulse className="size-4 text-texto-apagado transition-colors group-hover:text-ouro" />
                    </button>
                  </motion.li>
                );
              })}
            </ul>
          )}
        </motion.section>
      )}
    </div>
  );
}
