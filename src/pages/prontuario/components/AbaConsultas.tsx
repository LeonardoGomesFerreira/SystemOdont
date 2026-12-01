import { useMemo } from "react";
import { motion } from "motion/react";
import { CalendarClock, CalendarPlus, CalendarX2, CircleCheckBig, Clock } from "lucide-react";
import { useNavigate } from "react-router";
import { PilulaStatus } from "@/pages/agenda/components/StatusAgendamento";
import { valorDoAgendamento, type Agendamento } from "@/services/agendamentos.service";
import type { Paciente } from "@/services/pacientes.service";
import { useAgendamentos } from "@/stores/agendamentos.store";
import { cn } from "@/utils/classes";
import { dataAmigavel, deIso, hojeIso } from "@/utils/datas";
import { formatarReais } from "@/utils/dinheiro";
import { formatarDuracao } from "@/utils/tempo";

const SUAVE = [0.22, 1, 0.36, 1] as const;

/** Consultas do paciente: as próximas e o histórico. */
export function AbaConsultas({ paciente }: { paciente: Paciente }) {
  const { carregando, agendamentos } = useAgendamentos();
  const navegar = useNavigate();
  const hoje = hojeIso();

  const { proximas, passadas, numeros } = useMemo(() => {
    const doPaciente = agendamentos.filter((agendamento) => agendamento.pacienteId === paciente.id);
    const proximas = doPaciente.filter((agendamento) => agendamento.data >= hoje && agendamento.status !== "cancelado" && agendamento.status !== "finalizado");
    const passadas = doPaciente.filter((agendamento) => !proximas.includes(agendamento)).reverse();
    return {
      proximas,
      passadas,
      numeros: {
        finalizadas: doPaciente.filter((agendamento) => agendamento.status === "finalizado").length,
        faltas: doPaciente.filter((agendamento) => agendamento.status === "faltou").length,
        valor: doPaciente.filter((agendamento) => agendamento.status === "finalizado").reduce((soma, agendamento) => soma + valorDoAgendamento(agendamento), 0),
      },
    };
  }, [agendamentos, paciente.id, hoje]);

  if (carregando) return <div className="h-64 animate-pulse rounded-2xl border border-borda bg-superficie/60" />;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Numero icone={CalendarClock} cor="bg-ciano/12 text-ciano" rotulo="Próximas" valor={String(proximas.length)} />
        <Numero icone={CircleCheckBig} cor="bg-sucesso/12 text-sucesso" rotulo="Atendidas" valor={String(numeros.finalizadas)} />
        <Numero icone={CalendarX2} cor="bg-perigo/12 text-perigo" rotulo="Faltas" valor={String(numeros.faltas)} />
        <Numero icone={Clock} cor="bg-ouro/12 text-ouro" rotulo="Valor atendido" valor={formatarReais(numeros.valor)} />
      </div>

      <Lista titulo="Próximas consultas" vazio="Nenhuma consulta marcada." itens={proximas} destaque />
      <Lista titulo="Histórico" vazio="Ainda não há consultas passadas." itens={passadas} />

      <button
        type="button"
        onClick={() => navegar("/agenda")}
        className="inline-flex h-11 items-center gap-2 rounded-xl border border-ouro/35 bg-ouro/10 px-4 text-sm font-semibold text-ouro transition hover:bg-ouro/15"
      >
        <CalendarPlus className="size-4" /> Marcar consulta na agenda
      </button>
    </div>
  );
}

function Numero({ icone: Icone, cor, rotulo, valor }: { icone: typeof Clock; cor: string; rotulo: string; valor: string }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-borda bg-superficie/80 p-3.5">
      <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl", cor)}>
        <Icone className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-[11px] font-semibold tracking-wide text-texto-suave uppercase">{rotulo}</span>
        <span className="block truncate text-lg font-bold tracking-tight tabular-nums">{valor}</span>
      </span>
    </div>
  );
}

function Lista({ titulo, vazio, itens, destaque = false }: { titulo: string; vazio: string; itens: Agendamento[]; destaque?: boolean }) {
  return (
    <section>
      <h4 className="mb-2 pl-1 text-[12px] font-bold tracking-[0.14em] text-texto-apagado uppercase">
        {titulo} · {itens.length}
      </h4>
      {itens.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-borda-forte px-4 py-6 text-center text-[13px] text-texto-apagado">{vazio}</p>
      ) : (
        <ul className="divide-y divide-borda overflow-hidden rounded-2xl border border-borda bg-superficie/80">
          {itens.map((agendamento, indice) => {
            const data = deIso(agendamento.data);
            return (
              <motion.li
                key={agendamento.id}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.3, delay: Math.min(indice, 10) * 0.02, ease: SUAVE }}
                className="flex flex-wrap items-center gap-3 px-4 py-3"
              >
                <span className={cn("grid w-12 shrink-0 place-items-center rounded-xl border py-1.5 text-center", destaque ? "border-ciano/30 bg-ciano/8" : "border-borda bg-white/3")}>
                  <span className="text-base leading-none font-bold tabular-nums">{data.getDate()}</span>
                  <span className="text-[10px] font-bold text-texto-apagado uppercase">{data.toLocaleDateString("pt-BR", { month: "short" }).replace(".", "")}</span>
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-semibold">
                    {dataAmigavel(agendamento.data)} às {agendamento.hora}
                    <span className="font-normal text-texto-apagado"> · {formatarDuracao(agendamento.duracaoMinutos)}</span>
                  </span>
                  <span className="block truncate text-[12px] text-texto-suave">{agendamento.servicos.map((servico) => servico.nome).join(" · ") || "Sem procedimento"}</span>
                </span>
                <span className="text-[12.5px] font-semibold text-texto-suave tabular-nums">{formatarReais(valorDoAgendamento(agendamento))}</span>
                <PilulaStatus status={agendamento.status} />
              </motion.li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
