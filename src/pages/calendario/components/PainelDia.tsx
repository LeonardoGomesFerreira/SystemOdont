import { useEffect, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CalendarArrowUp, CalendarPlus, Cake, CalendarX2, ChevronLeft, ChevronRight, MessageCircle, PartyPopper, ThumbsUp, Trash2, X } from "lucide-react";
import { CaixaSelecao } from "@/components/ui/CaixaSelecao";
import { MenuStatus, ORDEM_STATUS, STATUS } from "@/pages/agenda/components/StatusAgendamento";
import { AvatarPaciente } from "@/pages/pacientes/components/AvatarPaciente";
import { valorDoAgendamento, type Agendamento, type StatusAgendamento } from "@/services/agendamentos.service";
import type { Paciente } from "@/services/pacientes.service";
import { cn } from "@/utils/classes";
import { dataAmigavel, dataPorExtenso, horaParaMinutos, minutosParaHora } from "@/utils/datas";
import { formatarReais } from "@/utils/dinheiro";
import { feriadoEm } from "@/utils/feriados";

const SUAVE = [0.22, 1, 0.36, 1] as const;

interface PainelDiaProps {
  data: string;
  hoje: string;
  agendamentos: Agendamento[];
  aniversariantes: Paciente[];
  aoNavegar: (passo: -1 | 1) => void;
  aoAbrirNaAgenda: (agendamento?: Agendamento) => void;
  aoAgendar: () => void;
  aoMudarStatus: (lista: Agendamento[], status: StatusAgendamento) => void;
  aoExcluir: (lista: Agendamento[]) => void;
  aoWhatsApp: (agendamento: Agendamento) => void;
  aoParabens: (paciente: Paciente) => void;
}

/** O dia escolhido: consultas (com ações em massa) e aniversariantes. */
export function PainelDia(props: PainelDiaProps) {
  const { data, hoje, agendamentos, aniversariantes, aoNavegar, aoAbrirNaAgenda, aoAgendar, aoMudarStatus, aoExcluir, aoWhatsApp, aoParabens } = props;
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  useEffect(() => setSelecionados(new Set()), [data]);

  const feriado = feriadoEm(data);
  const ativos = agendamentos.filter((agendamento) => agendamento.status !== "cancelado");
  const previsto = ativos.reduce((soma, agendamento) => soma + valorDoAgendamento(agendamento), 0);
  const marcados = agendamentos.filter((agendamento) => selecionados.has(agendamento.id));
  const todos = agendamentos.length > 0 && marcados.length === agendamentos.length;

  function alternar(id: string) {
    setSelecionados((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }

  function emMassa(acao: (lista: Agendamento[]) => void) {
    acao(marcados);
    setSelecionados(new Set());
  }

  return (
    <div className="flex h-full flex-col">
      {/* Topo */}
      <div className="border-b border-borda px-4 pt-4 pb-3">
        <div className="flex items-start gap-2">
          <div className="min-w-0 flex-1">
            <p className="text-[11px] font-bold tracking-[0.14em] text-ouro uppercase">{dataAmigavel(data)}</p>
            <AnimatePresence mode="wait" initial={false}>
              <motion.p key={data} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.18 }} className="text-[17px] leading-snug font-semibold first-letter:uppercase">
                {dataPorExtenso(data, true)}
              </motion.p>
            </AnimatePresence>
          </div>
          <BotaoIcone rotulo="Dia anterior" aoClicar={() => aoNavegar(-1)}>
            <ChevronLeft className="size-4" />
          </BotaoIcone>
          <BotaoIcone rotulo="Próximo dia" aoClicar={() => aoNavegar(1)}>
            <ChevronRight className="size-4" />
          </BotaoIcone>
        </div>

        {feriado && (
          <p className={cn("mt-2 inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-semibold", feriado.facultativo ? "border-borda-forte text-texto-suave" : "border-aviso/30 bg-aviso/10 text-aviso")}>
            <PartyPopper className="size-3.5" /> {feriado.nome}
            {feriado.facultativo && " · ponto facultativo"}
          </p>
        )}

        <div className="mt-3 flex flex-wrap gap-1.5">
          {ORDEM_STATUS.map((status) => {
            const quantidade = agendamentos.filter((agendamento) => agendamento.status === status).length;
            if (!quantidade) return null;
            return (
              <span key={status} className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-px text-[11px] font-semibold", STATUS[status].pilula)}>
                {quantidade} {STATUS[status].rotulo.toLowerCase()}
              </span>
            );
          })}
        </div>

        <div className="mt-3 grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => aoAbrirNaAgenda()}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl border border-borda-forte bg-white/3 text-[12.5px] font-semibold text-texto-suave transition hover:border-ciano/40 hover:text-ciano"
          >
            <CalendarArrowUp className="size-4" /> Ver na agenda
          </button>
          <button
            type="button"
            onClick={aoAgendar}
            disabled={data < hoje}
            className="inline-flex h-10 items-center justify-center gap-1.5 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro text-[12.5px] font-semibold text-fundo shadow-lg shadow-ouro/20 transition hover:brightness-110 disabled:pointer-events-none disabled:opacity-40"
          >
            <CalendarPlus className="size-4" /> Agendar
          </button>
        </div>
      </div>

      {/* Lista */}
      <div className="barra-fina flex-1 overflow-y-auto">
        {agendamentos.length === 0 ? (
          <div className="grid place-items-center gap-2 px-6 py-12 text-center">
            <span className="grid size-12 place-items-center rounded-2xl border border-borda bg-white/3 text-texto-apagado">
              <CalendarX2 className="size-5" />
            </span>
            <p className="text-sm font-semibold">Dia livre</p>
            <p className="text-[12px] text-texto-suave">{data < hoje ? "Não houve consultas neste dia." : "Nenhuma consulta marcada. Dê dois cliques no dia para agendar."}</p>
          </div>
        ) : (
          <>
            <div className="flex items-center gap-2.5 border-b border-borda bg-white/2 px-4 py-2">
              <CaixaSelecao
                rotulo={todos ? "Desmarcar todas" : "Selecionar todas"}
                rotuloOculto
                checked={todos}
                ref={(elemento) => {
                  if (elemento) elemento.indeterminate = marcados.length > 0 && !todos;
                }}
                onChange={() => setSelecionados(todos ? new Set() : new Set(agendamentos.map((agendamento) => agendamento.id)))}
              />
              <span className="text-[11px] font-bold tracking-[0.14em] text-texto-apagado uppercase">
                {ativos.length} {ativos.length === 1 ? "consulta" : "consultas"}
              </span>
              <span className="ml-auto text-[12px] font-semibold text-texto-suave tabular-nums">{formatarReais(previsto)}</span>
            </div>
            <ul className="divide-y divide-borda">
              <AnimatePresence initial={false}>
                {agendamentos.map((agendamento, indice) => {
                  const marcado = selecionados.has(agendamento.id);
                  const fim = minutosParaHora(horaParaMinutos(agendamento.hora) + agendamento.duracaoMinutos);
                  return (
                    <motion.li
                      key={agendamento.id}
                      layout="position"
                      initial={{ opacity: 0, x: 10 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -16, transition: { duration: 0.15 } }}
                      transition={{ duration: 0.25, delay: Math.min(indice, 8) * 0.03, ease: SUAVE }}
                      className={cn("group flex items-start gap-2.5 px-4 py-3 transition-colors", marcado ? "bg-ouro/6" : "hover:bg-white/3")}
                    >
                      <CaixaSelecao rotulo={`Selecionar ${agendamento.pacienteNome}`} rotuloOculto checked={marcado} onChange={() => alternar(agendamento.id)} className="mt-2.5" />
                      <span className="w-11 shrink-0 pt-1 text-right">
                        <span className="block text-[13px] font-bold tabular-nums">{agendamento.hora}</span>
                        <span className="block text-[10.5px] text-texto-apagado tabular-nums">{fim}</span>
                      </span>
                      <div className="flex min-w-0 flex-1 items-start gap-2.5">
                        <button type="button" onClick={() => aoAbrirNaAgenda(agendamento)} className="shrink-0" title="Abrir na agenda" aria-label={`Abrir ${agendamento.pacienteNome} na agenda`}>
                          <AvatarPaciente nome={agendamento.pacienteNome} />
                        </button>
                        <div className="min-w-0">
                          <button
                            type="button"
                            onClick={() => aoAbrirNaAgenda(agendamento)}
                            title="Abrir na agenda"
                            className={cn("block max-w-full truncate text-left text-[13.5px] font-semibold transition-colors hover:text-ouro-claro", agendamento.status === "cancelado" && "line-through opacity-60")}
                          >
                            {agendamento.pacienteNome}
                          </button>
                          <span className="block truncate text-[11.5px] text-texto-apagado">{agendamento.servicos.map((servico) => servico.nome).join(" · ") || "Sem procedimento"}</span>
                          <span className="mt-1 flex items-center gap-1.5">
                            <MenuStatus status={agendamento.status} aoMudar={(status) => aoMudarStatus([agendamento], status)} />
                          </span>
                        </div>
                      </div>
                      {agendamento.pacienteTelefone && agendamento.status !== "finalizado" && agendamento.status !== "cancelado" && (
                        <button
                          type="button"
                          onClick={() => aoWhatsApp(agendamento)}
                          title="Pedir confirmação no WhatsApp"
                          aria-label="Pedir confirmação no WhatsApp"
                          className="grid size-8 shrink-0 place-items-center rounded-lg text-sucesso/70 opacity-0 transition group-hover:opacity-100 hover:bg-sucesso/12 hover:text-sucesso focus-visible:opacity-100"
                        >
                          <MessageCircle className="size-4" />
                        </button>
                      )}
                    </motion.li>
                  );
                })}
              </AnimatePresence>
            </ul>
          </>
        )}

        {/* Aniversariantes */}
        {aniversariantes.length > 0 && (
          <div className="border-t border-borda px-4 py-3">
            <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold tracking-[0.14em] text-grafico-3 uppercase">
              <Cake className="size-3.5" /> Aniversariantes
            </p>
            <ul className="space-y-1.5">
              {aniversariantes.map((paciente) => {
                const anos = Number(data.slice(0, 4)) - Number(paciente.nascimento.slice(0, 4));
                return (
                  <li key={paciente.id} className="flex items-center gap-2.5 rounded-xl border border-grafico-3/20 bg-grafico-3/6 px-2.5 py-2">
                    <AvatarPaciente nome={paciente.nome} />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold">{paciente.nome}</span>
                      <span className="block text-[11px] text-texto-apagado">{data === hoje ? `Faz ${anos} anos hoje! 🎉` : data > hoje ? `Vai fazer ${anos} anos` : `Fez ${anos} anos`}</span>
                    </span>
                    {paciente.telefone && (
                      <button
                        type="button"
                        onClick={() => aoParabens(paciente)}
                        className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-grafico-3/30 px-2 py-1 text-[11.5px] font-semibold text-grafico-3 transition hover:bg-grafico-3/12"
                      >
                        <MessageCircle className="size-3.5" /> Parabéns
                      </button>
                    )}
                  </li>
                );
              })}
            </ul>
          </div>
        )}
      </div>

      {/* Ações em massa */}
      <AnimatePresence>
        {marcados.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.22, ease: SUAVE }}
            className="flex flex-wrap items-center gap-1.5 border-t border-borda-forte bg-elevado px-3 py-2.5"
          >
            <span className="mr-auto pl-1 text-[13px] font-semibold">
              <span className="text-ouro tabular-nums">{marcados.length}</span> {marcados.length === 1 ? "consulta" : "consultas"}
            </span>
            <BotaoMassa rotulo="Confirmar" icone={ThumbsUp} cor="text-ouro hover:bg-ouro/12" aoClicar={() => emMassa((lista) => aoMudarStatus(lista, "confirmado"))} />
            <BotaoMassa rotulo="Faltou" icone={CalendarX2} cor="text-texto-suave hover:bg-white/8" aoClicar={() => emMassa((lista) => aoMudarStatus(lista, "faltou"))} />
            <BotaoMassa rotulo="Excluir" icone={Trash2} cor="bg-perigo/12 text-perigo hover:bg-perigo/20" aoClicar={() => emMassa(aoExcluir)} />
            <button type="button" onClick={() => setSelecionados(new Set())} aria-label="Limpar seleção" className="grid size-9 place-items-center rounded-xl text-texto-apagado transition hover:bg-white/8 hover:text-texto">
              <X className="size-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

function BotaoIcone({ rotulo, aoClicar, children }: { rotulo: string; aoClicar: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={aoClicar} aria-label={rotulo} title={rotulo} className="grid size-8 shrink-0 place-items-center rounded-lg border border-borda bg-white/3 text-texto-suave transition hover:bg-white/8 hover:text-texto">
      {children}
    </button>
  );
}

function BotaoMassa({ rotulo, icone: Icone, cor, aoClicar }: { rotulo: string; icone: typeof Trash2; cor: string; aoClicar: () => void }) {
  return (
    <button type="button" onClick={aoClicar} className={cn("inline-flex h-9 items-center gap-1.5 rounded-xl px-2.5 text-[12.5px] font-semibold transition", cor)}>
      <Icone className="size-4" /> {rotulo}
    </button>
  );
}
