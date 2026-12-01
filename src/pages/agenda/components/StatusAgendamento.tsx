import type { ReactNode } from "react";
import { DropdownMenu } from "radix-ui";
import { motion } from "motion/react";
import { Ban, CalendarClock, Check, CircleCheckBig, CircleX, ThumbsUp, type LucideIcon } from "lucide-react";
import type { StatusAgendamento } from "@/services/agendamentos.service";
import { cn } from "@/utils/classes";

/** Aparência de cada status (a mesma em toda a agenda). */
export const STATUS: Record<
  StatusAgendamento,
  { rotulo: string; acao: string; icone: LucideIcon; pilula: string; ponto: string; cartao: string; barra: string }
> = {
  agendado: {
    rotulo: "Agendado",
    acao: "Voltar para agendado",
    icone: CalendarClock,
    pilula: "border-ciano/30 bg-ciano/10 text-ciano",
    ponto: "bg-ciano",
    cartao: "border-ciano/25 bg-ciano/8 hover:bg-ciano/12",
    barra: "bg-ciano",
  },
  confirmado: {
    rotulo: "Confirmado",
    acao: "Paciente confirmou",
    icone: ThumbsUp,
    pilula: "border-ouro/35 bg-ouro/10 text-ouro",
    ponto: "bg-ouro",
    cartao: "border-ouro/30 bg-ouro/8 hover:bg-ouro/12",
    barra: "bg-ouro",
  },
  finalizado: {
    rotulo: "Finalizado",
    acao: "Atendimento finalizado",
    icone: CircleCheckBig,
    pilula: "border-sucesso/30 bg-sucesso/10 text-sucesso",
    ponto: "bg-sucesso",
    cartao: "border-sucesso/25 bg-sucesso/8 hover:bg-sucesso/12",
    barra: "bg-sucesso",
  },
  faltou: {
    rotulo: "Faltou",
    acao: "Paciente faltou",
    icone: CircleX,
    pilula: "border-perigo/30 bg-perigo/10 text-perigo",
    ponto: "bg-perigo",
    cartao: "border-perigo/25 bg-perigo/8 hover:bg-perigo/12",
    barra: "bg-perigo",
  },
  cancelado: {
    rotulo: "Cancelado",
    acao: "Cancelar consulta",
    icone: Ban,
    pilula: "border-borda-forte bg-white/5 text-texto-apagado",
    ponto: "bg-texto-apagado",
    cartao: "border-borda bg-white/3 opacity-60 hover:opacity-90",
    barra: "bg-texto-apagado",
  },
};

export const ORDEM_STATUS: StatusAgendamento[] = ["agendado", "confirmado", "finalizado", "faltou", "cancelado"];

/** Pílula colorida com o status. */
export function PilulaStatus({ status, className }: { status: StatusAgendamento; className?: string }) {
  const config = STATUS[status];
  return (
    <span className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-semibold whitespace-nowrap", config.pilula, className)}>
      <span className={cn("size-1.5 rounded-full", config.ponto)} />
      {config.rotulo}
    </span>
  );
}

interface MenuStatusProps {
  status: StatusAgendamento;
  aoMudar: (novo: StatusAgendamento) => void;
  /** O que fica clicável (por padrão, a própria pílula). */
  children?: ReactNode;
}

/** Clique no status para trocar (menu com as opções). */
export function MenuStatus({ status, aoMudar, children }: MenuStatusProps) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger
        className="rounded-full transition outline-none hover:brightness-125 focus-visible:ring-2 focus-visible:ring-ouro/40"
        title="Mudar status"
        onClick={(evento) => evento.stopPropagation()}
      >
        {children ?? <PilulaStatus status={status} />}
      </DropdownMenu.Trigger>
      <DropdownMenu.Portal>
        <DropdownMenu.Content align="start" sideOffset={6} className="z-60 outline-none" onClick={(evento) => evento.stopPropagation()}>
          <motion.div
            initial={{ opacity: 0, y: -4, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.14 }}
            className="w-56 overflow-hidden rounded-2xl border border-borda-forte bg-elevado/95 p-1.5 shadow-2xl shadow-black/60 backdrop-blur-xl"
          >
            <p className="px-2.5 pt-1.5 pb-1 text-[10px] font-bold tracking-widest text-texto-apagado uppercase">Mudar status</p>
            {ORDEM_STATUS.map((opcao) => {
              const config = STATUS[opcao];
              const Icone = config.icone;
              const atual = opcao === status;
              return (
                <DropdownMenu.Item
                  key={opcao}
                  onSelect={() => !atual && aoMudar(opcao)}
                  className={cn(
                    "flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] transition outline-none data-highlighted:bg-white/6",
                    atual && "bg-white/4",
                  )}
                >
                  <span className={cn("grid size-7 place-items-center rounded-lg border", config.pilula)}>
                    <Icone className="size-3.5" />
                  </span>
                  <span className="flex-1">
                    <span className="block font-semibold">{config.rotulo}</span>
                    <span className="block text-[11px] text-texto-apagado">{config.acao}</span>
                  </span>
                  {atual && <Check className="size-4 text-ouro" />}
                </DropdownMenu.Item>
              );
            })}
          </motion.div>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}
