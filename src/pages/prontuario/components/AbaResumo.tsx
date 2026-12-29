import type { ReactNode } from "react";
import { motion } from "motion/react";
import { ArrowRight, CalendarClock, ClipboardPlus, HeartPulse, IdCard, NotebookPen, Plus, Stethoscope } from "lucide-react";
import { IconeDente } from "@/components/ui/IconeDente";
import { alertasDe } from "@/constants/anamnese";
import { CONDICAO_POR_ID, letraDaFace, nomeDoDente } from "@/constants/odontograma";
import { ListaAlertas } from "@/pages/anamnese/components/AlertasAnamnese";
import { PilulaStatus } from "@/pages/agenda/components/StatusAgendamento";
import { contarOdontograma } from "@/pages/odontograma/OdontogramaPaciente";
import { descreverMarcacao, ordenarMarcacoes } from "@/pages/odontograma/marcacoes";
import type { Paciente } from "@/services/pacientes.service";
import { useAgendamentos } from "@/stores/agendamentos.store";
import { useAnamneses } from "@/stores/anamneses.store";
import { useEvolucoes } from "@/stores/evolucoes.store";
import { useOdontogramas } from "@/stores/odontogramas.store";
import { isoParaDataBr } from "@/utils/brasil";
import { cn } from "@/utils/classes";
import { dataAmigavel, deIso, hojeIso } from "@/utils/datas";
import { tempoDesde } from "@/utils/relativo";
import { calcularIdade } from "@/utils/tempo";
import type { AbaProntuario } from "../ProntuarioPage";

const SUAVE = [0.22, 1, 0.36, 1] as const;

interface AbaResumoProps {
  paciente: Paciente;
  aoAba: (aba: AbaProntuario, novaEvolucao?: boolean) => void;
}

/** Visão geral do paciente: o mais importante de cada parte do prontuário. */
export function AbaResumo({ paciente, aoAba }: AbaResumoProps) {
  const anamnese = useAnamneses((estado) => estado.porPaciente.get(paciente.id));
  const odontograma = useOdontogramas((estado) => estado.porPaciente.get(paciente.id));
  const agendamentos = useAgendamentos((estado) => estado.agendamentos);
  const evolucoes = useEvolucoes((estado) => estado.evolucoes);

  const alertas = anamnese ? alertasDe(anamnese.respostas, anamnese.detalhes).filter((alerta) => alerta.nivel !== "info") : [];
  const totais = odontograma ? contarOdontograma(odontograma) : { aFazer: 0, feitos: 0 };
  const total = totais.aFazer + totais.feitos;
  const porcentagem = total ? Math.round((totais.feitos / total) * 100) : 0;
  const proximosItens = odontograma ? ordenarMarcacoes(odontograma.marcacoes.filter((marcacao) => marcacao.estado === "planejado" && !CONDICAO_POR_ID.get(marcacao.condicao)?.semEstado)).slice(0, 4) : [];

  const hoje = hojeIso();
  const doPaciente = agendamentos.filter((agendamento) => agendamento.pacienteId === paciente.id);
  const proxima = doPaciente.find((agendamento) => agendamento.data >= hoje && agendamento.status !== "cancelado" && agendamento.status !== "finalizado");
  const ultima = [...doPaciente].reverse().find((agendamento) => agendamento.status === "finalizado");
  const ultimasEvolucoes = evolucoes.filter((evolucao) => evolucao.pacienteId === paciente.id).slice(0, 3);
  const idade = calcularIdade(paciente.nascimento);

  return (
    <div className="grid gap-4 lg:grid-cols-2 2xl:grid-cols-3">
      {/* Saúde */}
      <Cartao indice={0} icone={HeartPulse} cor="text-perigo bg-perigo/10" titulo="Saúde" acao={anamnese ? { rotulo: "Anamnese", aoClicar: () => aoAba("anamnese") } : undefined}>
        {!anamnese ? (
          <div className="flex items-center gap-3 rounded-xl border border-dashed border-ciano/30 bg-ciano/5 px-3 py-3">
            <ClipboardPlus className="size-5 shrink-0 text-ciano" />
            <p className="flex-1 text-[12.5px] text-texto-suave">Sem anamnese. Preencha antes de atender.</p>
            <button type="button" onClick={() => aoAba("anamnese")} className="rounded-lg border border-ciano/35 px-2.5 py-1 text-xs font-semibold text-ciano transition hover:bg-ciano/10">
              Ver
            </button>
          </div>
        ) : alertas.length > 0 ? (
          <ListaAlertas alertas={alertas} compacta />
        ) : (
          <p className="rounded-xl border border-sucesso/25 bg-sucesso/6 px-3 py-3 text-[13px] text-sucesso">Nenhum alerta de saúde. Atualizada {tempoDesde(anamnese.atualizadaEm)}.</p>
        )}
      </Cartao>

      {/* Tratamento */}
      <Cartao indice={1} icone={IconeDente} cor="text-ouro bg-ouro/10" titulo="Tratamento" acao={{ rotulo: "Odontograma", aoClicar: () => aoAba("odontograma") }}>
        <div className="flex items-center gap-4">
          <span className="relative grid size-20 shrink-0 place-items-center">
            <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90">
              <circle cx="18" cy="18" r="15.5" className="fill-none stroke-white/8" strokeWidth="3.2" />
              <motion.circle
                cx="18"
                cy="18"
                r="15.5"
                className={cn("fill-none", porcentagem === 100 && total > 0 ? "stroke-sucesso" : "stroke-info")}
                strokeWidth="3.2"
                strokeLinecap="round"
                pathLength={100}
                strokeDasharray="100"
                initial={{ strokeDashoffset: 100 }}
                animate={{ strokeDashoffset: 100 - porcentagem }}
                transition={{ duration: 0.8, ease: SUAVE }}
              />
            </svg>
            <span className="text-center">
              <span className="block text-lg leading-none font-bold tabular-nums">{porcentagem}%</span>
              <span className="text-[9.5px] font-semibold text-texto-apagado uppercase">feito</span>
            </span>
          </span>
          <div className="min-w-0 flex-1 text-[13px]">
            <p>
              <b className="text-estado-fazer tabular-nums">{totais.aFazer}</b> <span className="text-texto-suave">a fazer</span> · <b className="text-estado-feito tabular-nums">{totais.feitos}</b>{" "}
              <span className="text-texto-suave">feitos</span>
            </p>
            {proximosItens.length > 0 ? (
              <ul className="mt-2 space-y-1">
                {proximosItens.map((marcacao) => (
                  <li key={marcacao.id} className="flex items-center gap-2 truncate text-[12.5px] text-texto-suave" title={nomeDoDente(marcacao.dente, marcacao.regiao ?? "boca")}>
                    <span className="size-1.5 shrink-0 rounded-full bg-estado-fazer" />
                    {descreverMarcacao(marcacao, (face) => letraDaFace(face, marcacao.dente))}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-1 text-[12.5px] text-texto-apagado">{total ? "Nada pendente no plano." : "Odontograma ainda vazio."}</p>
            )}
          </div>
        </div>
      </Cartao>

      {/* Consultas */}
      <Cartao indice={2} icone={CalendarClock} cor="text-ciano bg-ciano/10" titulo="Consultas" acao={{ rotulo: "Todas", aoClicar: () => aoAba("consultas") }}>
        <div className="space-y-2.5">
          <LinhaConsulta rotulo="Próxima" vazio="Nada marcado" agendamento={proxima} />
          <LinhaConsulta rotulo="Última atendida" vazio="Ainda não foi atendido(a)" agendamento={ultima} />
        </div>
      </Cartao>

      {/* Evolução */}
      <Cartao indice={3} icone={Stethoscope} cor="text-sucesso bg-sucesso/10" titulo="Últimas evoluções" acao={{ rotulo: "Ver todas", aoClicar: () => aoAba("evolucao") }} className="lg:col-span-2 2xl:col-span-2">
        {ultimasEvolucoes.length === 0 ? (
          <p className="text-[13px] text-texto-apagado">Nenhum atendimento registrado ainda.</p>
        ) : (
          <ul className="space-y-2">
            {ultimasEvolucoes.map((evolucao) => (
              <li key={evolucao.id} className="flex items-start gap-3 rounded-xl border border-borda bg-white/2 px-3 py-2.5">
                <span className="w-16 shrink-0 text-[12px] font-semibold text-texto-suave tabular-nums">{isoParaDataBr(evolucao.data).slice(0, 5)}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13px] font-semibold">{evolucao.procedimentos.join(" · ") || "Anotação"}</span>
                  {evolucao.descricao && <span className="block truncate text-[12px] text-texto-apagado">{evolucao.descricao}</span>}
                </span>
                <span className="shrink-0 text-[11px] text-texto-apagado">{tempoDesde(deIso(evolucao.data))}</span>
              </li>
            ))}
          </ul>
        )}
        <button
          type="button"
          onClick={() => aoAba("evolucao", true)}
          className="mt-3 inline-flex h-10 items-center gap-2 rounded-xl border border-ouro/35 bg-ouro/10 px-3.5 text-[13px] font-semibold text-ouro transition hover:bg-ouro/15"
        >
          <Plus className="size-4" /> Nova evolução
        </button>
      </Cartao>

      {/* Dados */}
      <Cartao indice={4} icone={IdCard} cor="text-texto-suave bg-white/6" titulo="Dados do paciente">
        <dl className="divide-y divide-borda text-[13px]">
          <Dado rotulo="Idade" valor={idade !== null ? `${idade} ${idade === 1 ? "ano" : "anos"} · ${isoParaDataBr(paciente.nascimento)}` : ""} />
          <Dado rotulo="Telefone" valor={paciente.telefone} />
          <Dado rotulo="E-mail" valor={paciente.email} />
          {paciente.responsavelNome && <Dado rotulo="Responsável" valor={`${paciente.responsavelNome}${paciente.responsavelTelefone ? ` · ${paciente.responsavelTelefone}` : ""}`} />}
        </dl>
        {paciente.observacoes && (
          <p className="mt-3 flex gap-2 rounded-xl bg-white/3 px-3 py-2 text-[12.5px] text-texto-suave">
            <NotebookPen className="mt-0.5 size-3.5 shrink-0" /> {paciente.observacoes}
          </p>
        )}
      </Cartao>
    </div>
  );
}

function Cartao({
  indice,
  icone: Icone,
  cor,
  titulo,
  acao,
  className,
  children,
}: {
  indice: number;
  icone: typeof HeartPulse;
  cor: string;
  titulo: string;
  acao?: { rotulo: string; aoClicar: () => void };
  className?: string;
  children: ReactNode;
}) {
  return (
    <motion.section
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: indice * 0.05, ease: SUAVE }}
      className={cn("min-w-0 rounded-2xl border border-borda bg-superficie/80 p-4 backdrop-blur-sm", className)}
    >
      <div className="mb-3 flex items-center gap-2.5">
        <span className={cn("grid size-9 place-items-center rounded-xl", cor)}>
          <Icone className="size-4.5" />
        </span>
        <h4 className="flex-1 text-sm font-semibold">{titulo}</h4>
        {acao && (
          <button type="button" onClick={acao.aoClicar} className="group inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-texto-suave transition hover:bg-white/6 hover:text-ouro">
            {acao.rotulo} <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
          </button>
        )}
      </div>
      {children}
    </motion.section>
  );
}

function LinhaConsulta({ rotulo, vazio, agendamento }: { rotulo: string; vazio: string; agendamento: ReturnType<typeof useAgendamentos.getState>["agendamentos"][number] | undefined }) {
  return (
    <div className="rounded-xl border border-borda bg-white/2 px-3 py-2.5">
      <p className="text-[10.5px] font-bold tracking-[0.12em] text-texto-apagado uppercase">{rotulo}</p>
      {agendamento ? (
        <div className="mt-1 flex items-center gap-2">
          <span className="min-w-0 flex-1 truncate text-[13px] font-semibold">
            {dataAmigavel(agendamento.data)} às {agendamento.hora}
            <span className="block truncate text-[12px] font-normal text-texto-suave">{agendamento.servicos.map((servico) => servico.nome).join(" · ") || "Sem procedimento"}</span>
          </span>
          <PilulaStatus status={agendamento.status} />
        </div>
      ) : (
        <p className="mt-1 text-[13px] text-texto-apagado">{vazio}</p>
      )}
    </div>
  );
}

function Dado({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex items-center justify-between gap-3 py-1.5">
      <dt className="text-xs text-texto-apagado">{rotulo}</dt>
      <dd className={cn("truncate text-right", !valor && "text-texto-apagado")}>{valor || "—"}</dd>
    </div>
  );
}
