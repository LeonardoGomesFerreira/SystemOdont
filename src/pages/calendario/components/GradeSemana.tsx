import { useState, type DragEvent } from "react";
import { Cake, PartyPopper, Plus } from "lucide-react";
import { STATUS } from "@/pages/agenda/components/StatusAgendamento";
import type { Agendamento } from "@/services/agendamentos.service";
import type { Paciente } from "@/services/pacientes.service";
import { cn } from "@/utils/classes";
import { horaParaMinutos, minutosParaHora } from "@/utils/datas";
import { estilo } from "@/utils/estilo";
import { feriadoEm } from "@/utils/feriados";
import { DIAS_SEMANA, diasDaSemana, ocupacaoDoDia, PODE_MOVER } from "../calendario";

interface GradeSemanaProps {
  domingo: string;
  hoje: string;
  selecionado: string;
  porDia: Map<string, Agendamento[]>;
  aniversarios: Map<string, Paciente[]>;
  destaque: string | null;
  aoSelecionar: (data: string) => void;
  aoAgendar: (data: string) => void;
  aoMover: (agendamento: Agendamento, data: string) => void;
}

/** A semana em 7 colunas, com as consultas de cada dia em cartões. */
export function GradeSemana({ domingo, hoje, selecionado, porDia, aniversarios, destaque, aoSelecionar, aoAgendar, aoMover }: GradeSemanaProps) {
  const [alvoArraste, setAlvoArraste] = useState<string | null>(null);

  function soltar(evento: DragEvent<HTMLDivElement>, data: string) {
    evento.preventDefault();
    setAlvoArraste(null);
    const id = evento.dataTransfer.getData("text/agendamento");
    const agendamento = [...porDia.values()].flat().find((item) => item.id === id);
    if (agendamento && agendamento.data !== data) aoMover(agendamento, data);
  }

  return (
    <div className="grid h-full min-h-130 grid-cols-7 divide-x divide-borda">
      {diasDaSemana(domingo).map((data, indice) => {
        const doDia = porDia.get(data) ?? [];
        const feriado = feriadoEm(data);
        const aniversariantes = aniversarios.get(data.slice(5)) ?? [];
        const ehHoje = data === hoje;
        const ehSelecionado = data === selecionado;
        const ocupacao = ocupacaoDoDia(doDia);
        const passado = data < hoje;

        return (
          <div
            key={data}
            onClick={() => aoSelecionar(data)}
            onDragOver={(evento) => {
              if (!evento.dataTransfer.types.includes("text/agendamento")) return;
              evento.preventDefault();
              setAlvoArraste(data);
            }}
            onDragLeave={() => setAlvoArraste((atual) => (atual === data ? null : atual))}
            onDrop={(evento) => soltar(evento, data)}
            className={cn(
              "group flex min-w-0 cursor-pointer flex-col transition-colors",
              ehSelecionado ? "bg-ouro/6" : "hover:bg-white/2",
              (indice === 0 || indice === 6) && !ehSelecionado && "bg-white/1.5",
              alvoArraste === data && "bg-ciano/10 ring-2 ring-ciano/60 ring-inset",
            )}
          >
            {/* Cabeçalho do dia */}
            <div className={cn("border-b border-borda px-2 py-2.5 text-center", ehSelecionado && "border-ouro/30")}>
              <p className="text-[10.5px] font-bold tracking-[0.14em] text-texto-apagado uppercase">{DIAS_SEMANA[indice]}</p>
              <p
                className={cn(
                  "mx-auto mt-1 grid size-9 place-items-center rounded-full text-[16px] font-bold tabular-nums",
                  ehHoje ? "bg-ouro text-fundo shadow-lg shadow-ouro/30" : ehSelecionado ? "text-ouro" : passado ? "text-texto-suave" : "text-texto",
                )}
              >
                {Number(data.slice(8))}
              </p>
              <div className="mt-1.5 flex min-h-4 flex-wrap items-center justify-center gap-1">
                {feriado && (
                  <span className={cn("inline-flex max-w-full items-center gap-1 truncate text-[10px] font-semibold", feriado.facultativo ? "text-texto-apagado" : "text-aviso")} title={feriado.nome}>
                    <PartyPopper className="size-3 shrink-0" /> <span className="truncate">{feriado.nome}</span>
                  </span>
                )}
                {aniversariantes.length > 0 && (
                  <span className="inline-flex items-center gap-0.5 text-[10px] font-bold text-grafico-3" title={aniversariantes.map((paciente) => paciente.nome).join(", ")}>
                    <Cake className="size-3" /> {aniversariantes.length}
                  </span>
                )}
              </div>
              <span className="mx-auto mt-1.5 block h-1 w-3/4 overflow-hidden rounded-full bg-white/6">
                <span className={cn("block h-full rounded-full", ocupacao >= 0.9 ? "bg-perigo" : ocupacao >= 0.6 ? "bg-aviso" : "bg-sucesso")} ref={estilo({ width: `${Math.round(ocupacao * 100)}%` })} />
              </span>
            </div>

            {/* Consultas */}
            <div className="barra-fina flex flex-1 flex-col gap-1.5 overflow-y-auto p-1.5">
              {doDia.map((agendamento) => {
                const config = STATUS[agendamento.status];
                const pode = PODE_MOVER.includes(agendamento.status);
                const fim = minutosParaHora(horaParaMinutos(agendamento.hora) + agendamento.duracaoMinutos);
                return (
                  <div
                    key={agendamento.id}
                    draggable={pode}
                    onDragStart={(evento) => {
                      evento.dataTransfer.setData("text/agendamento", agendamento.id);
                      evento.dataTransfer.effectAllowed = "move";
                    }}
                    onDragEnd={() => setAlvoArraste(null)}
                    title={pode ? "Arraste para outro dia para remarcar" : undefined}
                    className={cn(
                      "relative overflow-hidden rounded-lg border py-1.5 pr-1.5 pl-2.5 text-left transition-shadow hover:shadow-lg hover:shadow-black/30",
                      config.cartao,
                      pode && "cursor-grab active:cursor-grabbing",
                      destaque === agendamento.id && "ring-2 ring-sucesso/70",
                    )}
                  >
                    <span className={cn("absolute inset-y-0 left-0 w-1", config.barra)} />
                    <p className="text-[10.5px] font-bold text-texto-suave tabular-nums">
                      {agendamento.hora}–{fim}
                    </p>
                    <p className={cn("truncate text-[12px] font-semibold", agendamento.status === "cancelado" && "line-through")}>{agendamento.pacienteNome}</p>
                    {agendamento.servicos.length > 0 && <p className="truncate text-[10.5px] text-texto-apagado">{agendamento.servicos.map((servico) => servico.nome).join(" · ")}</p>}
                  </div>
                );
              })}
              {!passado && (
                <button
                  type="button"
                  onClick={(evento) => {
                    evento.stopPropagation();
                    aoAgendar(data);
                  }}
                  className="mt-auto flex items-center justify-center gap-1 rounded-lg border border-dashed border-borda-forte py-1.5 text-[11px] font-semibold text-texto-apagado opacity-0 transition group-hover:opacity-100 hover:border-ouro/40 hover:text-ouro focus-visible:opacity-100"
                >
                  <Plus className="size-3.5" /> Agendar
                </button>
              )}
            </div>
          </div>
        );
      })}
    </div>
  );
}
