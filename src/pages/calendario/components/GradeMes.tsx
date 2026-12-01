import { useState, type DragEvent } from "react";
import { Cake, PartyPopper } from "lucide-react";
import { STATUS } from "@/pages/agenda/components/StatusAgendamento";
import type { Agendamento } from "@/services/agendamentos.service";
import type { Paciente } from "@/services/pacientes.service";
import { cn } from "@/utils/classes";
import { estilo } from "@/utils/estilo";
import { feriadoEm } from "@/utils/feriados";
import { DIAS_SEMANA, gradeDoMes, ocupacaoDoDia, PODE_MOVER } from "../calendario";

interface GradeMesProps {
  ano: number;
  mes: number;
  hoje: string;
  selecionado: string;
  porDia: Map<string, Agendamento[]>;
  aniversarios: Map<string, Paciente[]>;
  destaque: string | null;
  aoSelecionar: (data: string) => void;
  aoAbrirDia: (data: string) => void;
  aoMover: (agendamento: Agendamento, data: string) => void;
}

/** O mês inteiro: 6 semanas, de domingo a sábado. */
export function GradeMes({ ano, mes, hoje, selecionado, porDia, aniversarios, destaque, aoSelecionar, aoAbrirDia, aoMover }: GradeMesProps) {
  const [alvoArraste, setAlvoArraste] = useState<string | null>(null);
  const casas = gradeDoMes(ano, mes);

  function soltar(evento: DragEvent<HTMLDivElement>, data: string) {
    evento.preventDefault();
    setAlvoArraste(null);
    const id = evento.dataTransfer.getData("text/agendamento");
    const agendamento = [...porDia.values()].flat().find((item) => item.id === id);
    if (agendamento && agendamento.data !== data) aoMover(agendamento, data);
  }

  return (
    <div className="flex h-full flex-col">
      <div className="grid grid-cols-7 border-b border-borda bg-white/2">
        {DIAS_SEMANA.map((nome, indice) => (
          <div key={nome} className={cn("py-2.5 text-center text-[10.5px] font-bold tracking-[0.14em] uppercase", indice === 0 || indice === 6 ? "text-texto-apagado/70" : "text-texto-apagado")}>
            {nome}
          </div>
        ))}
      </div>

      <div className="grid flex-1 grid-cols-7 grid-rows-6">
        {casas.map(({ data, doMes }, indice) => {
          const doDia = porDia.get(data) ?? [];
          const ativos = doDia.filter((agendamento) => agendamento.status !== "cancelado");
          const feriado = feriadoEm(data);
          const aniversariantes = aniversarios.get(data.slice(5)) ?? [];
          const ehHoje = data === hoje;
          const ehSelecionado = data === selecionado;
          const fimDeSemana = indice % 7 === 0 || indice % 7 === 6;
          const ocupacao = ocupacaoDoDia(doDia);
          const visiveis = doDia.slice(0, 3);
          const sobrando = doDia.length - visiveis.length;

          return (
            <div
              key={data}
              role="button"
              tabIndex={0}
              aria-label={`${Number(data.slice(8))}${ativos.length ? `, ${ativos.length} consultas` : ""}${feriado ? `, ${feriado.nome}` : ""}`}
              aria-pressed={ehSelecionado}
              onClick={() => aoSelecionar(data)}
              onDoubleClick={() => aoAbrirDia(data)}
              onKeyDown={(evento) => evento.key === "Enter" && aoAbrirDia(data)}
              onDragOver={(evento) => {
                if (!evento.dataTransfer.types.includes("text/agendamento")) return;
                evento.preventDefault();
                evento.dataTransfer.dropEffect = "move";
                setAlvoArraste(data);
              }}
              onDragLeave={() => setAlvoArraste((atual) => (atual === data ? null : atual))}
              onDrop={(evento) => soltar(evento, data)}
              className={cn(
                "group relative flex min-h-28 min-w-0 cursor-pointer flex-col gap-1 border-r border-b border-borda p-1.5 text-left transition-colors outline-none focus-visible:ring-2 focus-visible:ring-ouro/50 focus-visible:ring-inset",
                indice % 7 === 6 && "border-r-0",
                indice >= 35 && "border-b-0",
                !doMes && "bg-black/20",
                doMes && fimDeSemana && "bg-white/1.5",
                feriado && !feriado.facultativo && doMes && "bg-aviso/4",
                ehSelecionado ? "bg-ouro/8 ring-2 ring-ouro/50 ring-inset" : "hover:bg-white/4",
                alvoArraste === data && "bg-ciano/10 ring-2 ring-ciano/60 ring-inset",
              )}
            >
              {/* Número + marcas */}
              <div className="flex items-start gap-1">
                <span
                  className={cn(
                    "grid size-7 shrink-0 place-items-center rounded-full text-[12.5px] font-bold tabular-nums transition-colors",
                    ehHoje ? "bg-ouro text-fundo shadow-lg shadow-ouro/30" : doMes ? "text-texto" : "text-texto-apagado/50",
                  )}
                >
                  {Number(data.slice(8))}
                </span>
                <span className="ml-auto flex items-center gap-1 pt-0.5">
                  {aniversariantes.length > 0 && doMes && (
                    <span className="inline-flex items-center gap-0.5 rounded-full bg-grafico-3/15 px-1.5 py-px text-[10px] font-bold text-grafico-3" title={`Aniversário: ${aniversariantes.map((paciente) => paciente.nome).join(", ")}`}>
                      <Cake className="size-3" />
                      {aniversariantes.length > 1 && aniversariantes.length}
                    </span>
                  )}
                  {ativos.length > 0 && doMes && <span className="rounded-full bg-white/8 px-1.5 py-px text-[10px] font-bold text-texto-suave tabular-nums">{ativos.length}</span>}
                </span>
              </div>

              {feriado && doMes && (
                <span className={cn("flex items-center gap-1 truncate px-1 text-[10px] font-semibold", feriado.facultativo ? "text-texto-apagado" : "text-aviso")} title={feriado.facultativo ? `${feriado.nome} (ponto facultativo)` : feriado.nome}>
                  <PartyPopper className="size-3 shrink-0" />
                  <span className="truncate">{feriado.nome}</span>
                </span>
              )}

              {/* Consultas */}
              <div className={cn("flex min-w-0 flex-col gap-0.5", !doMes && "opacity-40")}>
                {visiveis.map((agendamento) => {
                  const pode = PODE_MOVER.includes(agendamento.status);
                  return (
                    <span
                      key={agendamento.id}
                      draggable={pode}
                      onDragStart={(evento) => {
                        evento.dataTransfer.setData("text/agendamento", agendamento.id);
                        evento.dataTransfer.effectAllowed = "move";
                      }}
                      onDragEnd={() => setAlvoArraste(null)}
                      title={`${agendamento.hora} · ${agendamento.pacienteNome} — ${STATUS[agendamento.status].rotulo}${pode ? "\nArraste para outro dia para remarcar" : ""}`}
                      className={cn(
                        "flex min-w-0 items-center gap-1 rounded-md border px-1.5 py-0.5 text-[11px] leading-tight font-semibold",
                        STATUS[agendamento.status].pilula,
                        pode && "cursor-grab active:cursor-grabbing",
                        agendamento.status === "cancelado" && "line-through opacity-60",
                        destaque === agendamento.id && "ring-2 ring-sucesso/70",
                      )}
                    >
                      <span className="shrink-0 font-bold tabular-nums opacity-80">{agendamento.hora}</span>
                      <span className="truncate">{agendamento.pacienteNome.split(" ")[0]}</span>
                    </span>
                  );
                })}
                {sobrando > 0 && <span className="px-1 text-[10.5px] font-semibold text-texto-apagado">+{sobrando} mais</span>}
              </div>

              {/* Ocupação do expediente */}
              {doMes && ocupacao > 0 && (
                <span className="mt-auto h-1 w-full overflow-hidden rounded-full bg-white/6" title={`${Math.round(ocupacao * 100)}% do expediente ocupado`}>
                  <span
                    className={cn("block h-full rounded-full", ocupacao >= 0.9 ? "bg-perigo" : ocupacao >= 0.6 ? "bg-aviso" : "bg-sucesso")}
                    ref={estilo({ width: `${Math.round(ocupacao * 100)}%` })}
                  />
                </span>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
