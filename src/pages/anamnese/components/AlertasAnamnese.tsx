import { AnimatePresence, motion } from "motion/react";
import { ShieldCheck, TriangleAlert } from "lucide-react";
import { ESTILO_NIVEL, type AlertaClinico, type NivelAlerta } from "@/constants/anamnese";
import { cn } from "@/utils/classes";

/** Chips curtinhos (lista de anamneses, ficha do paciente). */
export function ChipsAlertas({ alertas, maximo = 3, className }: { alertas: AlertaClinico[]; maximo?: number; className?: string }) {
  const importantes = alertas.filter((alerta) => alerta.nivel !== "info");
  if (importantes.length === 0) {
    return (
      <span className={cn("inline-flex w-fit items-center gap-1.5 rounded-full border border-sucesso/25 bg-sucesso/8 px-2.5 py-0.5 text-[11.5px] font-semibold text-sucesso", className)}>
        <ShieldCheck className="size-3.5" /> Sem alertas
      </span>
    );
  }
  const visiveis = importantes.slice(0, maximo);
  const resto = importantes.length - visiveis.length;
  return (
    <span className={cn("flex w-fit max-w-full min-w-0 flex-wrap gap-1", className)}>
      {visiveis.map((alerta) => (
        <span
          key={alerta.id}
          title={alerta.detalhe ? `${alerta.rotulo}: ${alerta.detalhe}` : alerta.nota}
          className={cn("inline-flex max-w-full items-center gap-1.5 truncate rounded-full border px-2 py-0.5 text-[11px] font-semibold", ESTILO_NIVEL[alerta.nivel].chip)}
        >
          <span className={cn("size-1.5 shrink-0 rounded-full", ESTILO_NIVEL[alerta.nivel].ponto)} />
          <span className="truncate">{alerta.rotulo}</span>
        </span>
      ))}
      {resto > 0 && (
        <span
          title={importantes.slice(maximo).map((alerta) => alerta.rotulo).join(", ")}
          className="inline-flex items-center rounded-full border border-borda-forte bg-white/4 px-2 py-0.5 text-[11px] font-semibold text-texto-suave"
        >
          +{resto}
        </span>
      )}
    </span>
  );
}

const TITULOS: Record<NivelAlerta, string> = { critico: "Crítico", atencao: "Atenção", info: "Bom saber" };

/** Lista completa com o lembrete clínico de cada alerta (formulário e ficha). */
export function ListaAlertas({ alertas, compacta = false, aoEscolher }: { alertas: AlertaClinico[]; compacta?: boolean; /** Clicar leva à pergunta. */ aoEscolher?: (id: string) => void }) {
  if (alertas.length === 0) {
    return (
      <div className="flex flex-col items-center gap-2 rounded-2xl border border-dashed border-sucesso/25 bg-sucesso/5 px-4 py-6 text-center">
        <span className="grid size-10 place-items-center rounded-xl bg-sucesso/12 text-sucesso">
          <ShieldCheck className="size-5" />
        </span>
        <p className="text-sm font-semibold">Nenhum alerta</p>
        <p className="text-xs text-texto-suave">As respostas "Sim" que pedem cuidado aparecem aqui na hora.</p>
      </div>
    );
  }

  const grupos = (["critico", "atencao", "info"] as const)
    .map((nivel) => ({ nivel, itens: alertas.filter((alerta) => alerta.nivel === nivel) }))
    .filter((grupo) => grupo.itens.length > 0);

  return (
    <div className="space-y-4">
      {grupos.map(({ nivel, itens }) => (
        <div key={nivel}>
          <p className={cn("mb-2 flex items-center gap-2 text-[10.5px] font-bold tracking-[0.14em] uppercase", ESTILO_NIVEL[nivel].texto)}>
            {nivel === "critico" ? <TriangleAlert className="size-3.5" /> : <span className={cn("size-1.5 rounded-full", ESTILO_NIVEL[nivel].ponto)} />}
            {TITULOS[nivel]} · {itens.length}
          </p>
          <ul className="space-y-1.5">
            <AnimatePresence initial={false}>
              {itens.map((alerta) => (
                <motion.li
                  key={alerta.id}
                  layout="position"
                  initial={{ opacity: 0, x: 12 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: 12, transition: { duration: 0.15 } }}
                  transition={{ duration: 0.25 }}
                  className={cn(
                    "relative overflow-hidden rounded-xl border bg-white/2 py-2 pr-3 pl-3.5",
                    ESTILO_NIVEL[nivel].chip.split(" ")[0],
                    aoEscolher && "cursor-pointer transition hover:bg-white/5",
                  )}
                  onClick={aoEscolher ? () => aoEscolher(alerta.id) : undefined}
                  onKeyDown={aoEscolher ? (evento) => (evento.key === "Enter" || evento.key === " ") && (evento.preventDefault(), aoEscolher(alerta.id)) : undefined}
                  role={aoEscolher ? "button" : undefined}
                  tabIndex={aoEscolher ? 0 : undefined}
                  title={aoEscolher ? "Ir para a pergunta" : undefined}
                >
                  <span className={cn("absolute inset-y-0 left-0 w-1", ESTILO_NIVEL[nivel].ponto)} />
                  <p className="text-[13px] font-semibold text-texto">
                    {alerta.rotulo}
                    {alerta.detalhe && <span className="font-normal text-texto-suave"> — {alerta.detalhe}</span>}
                  </p>
                  {!compacta && <p className="mt-0.5 text-[11.5px] leading-relaxed text-texto-suave">{alerta.nota}</p>}
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        </div>
      ))}
    </div>
  );
}
