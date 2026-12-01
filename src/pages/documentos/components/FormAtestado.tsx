import { useId } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CalendarClock, Clock, Minus, Plus, ShieldCheck, UserRound } from "lucide-react";
import { Campo } from "@/components/ui/Campo";
import { CampoData } from "@/components/ui/CampoData";
import { CampoTexto } from "@/components/ui/CampoTexto";
import { CIDS_COMUNS, numeroPorExtenso, type DadosAtestado, type DadosDeclaracao } from "@/constants/documentos";
import { cn } from "@/utils/classes";
import { nomeDoCid } from "../documentos";

/* ------------------------------------------------------------------ */
/* Peças                                                               */
/* ------------------------------------------------------------------ */

function CampoHora({ rotulo, valor, aoMudar }: { rotulo: string; valor: string; aoMudar: (valor: string) => void }) {
  const id = useId();
  return (
    <div className="flex min-w-0 flex-col gap-1.5">
      <label htmlFor={id} className="text-[13px] font-medium text-texto-suave">
        {rotulo}
      </label>
      <div className="group flex h-[clamp(2.6rem,5.6dvh,3rem)] items-center rounded-xl border border-borda-forte bg-white/3 transition focus-within:border-ciano/70 focus-within:bg-white/5 focus-within:ring-4 focus-within:ring-ciano/12">
        <Clock className="ml-3.5 size-4.5 shrink-0 text-texto-apagado group-focus-within:text-ciano" />
        <input
          id={id}
          type="time"
          value={valor}
          onChange={(evento) => aoMudar(evento.target.value)}
          className="h-full w-0 min-w-0 flex-1 bg-transparent px-3 text-[15px] text-texto tabular-nums scheme-dark outline-none"
        />
      </div>
    </div>
  );
}

/** Data + início/fim, com o atalho "usar o horário da consulta". */
function Quando({
  data,
  horaInicio,
  horaFim,
  consulta,
  aoMudar,
}: {
  data: string;
  horaInicio: string;
  horaFim: string;
  consulta: { inicio: string; fim: string } | null;
  aoMudar: (parcial: { data?: string; horaInicio?: string; horaFim?: string }) => void;
}) {
  const usando = consulta && consulta.inicio === horaInicio && consulta.fim === horaFim;
  return (
    <div className="space-y-2.5">
      <div className="grid gap-3 sm:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1fr)]">
        <CampoData rotulo="Data do atendimento" valor={data} formato="iso" atalhos={[]} aoMudar={(nova) => nova && aoMudar({ data: nova })} />
        <CampoHora rotulo="Chegou às" valor={horaInicio} aoMudar={(valor) => aoMudar({ horaInicio: valor })} />
        <CampoHora rotulo="Saiu às" valor={horaFim} aoMudar={(valor) => aoMudar({ horaFim: valor })} />
      </div>
      <AnimatePresence initial={false}>
        {consulta && !usando && (
          <motion.button
            type="button"
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -4 }}
            onClick={() => aoMudar({ horaInicio: consulta.inicio, horaFim: consulta.fim })}
            className="inline-flex items-center gap-1.5 rounded-xl border border-ciano/35 bg-ciano/8 px-3 py-1.5 text-[12.5px] font-semibold text-ciano transition hover:bg-ciano/15"
          >
            <CalendarClock className="size-3.5" /> Usar o horário da consulta ({consulta.inicio} às {consulta.fim})
          </motion.button>
        )}
      </AnimatePresence>
    </div>
  );
}

function Interruptor({ ligado, aoMudar, titulo, texto, icone: Icone }: { ligado: boolean; aoMudar: (valor: boolean) => void; titulo: string; texto: string; icone: typeof ShieldCheck }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={ligado}
      onClick={() => aoMudar(!ligado)}
      className={cn("flex w-full items-center gap-3 rounded-2xl border p-3.5 text-left transition", ligado ? "border-ouro/45 bg-ouro/8" : "border-borda bg-white/2 hover:bg-white/4")}
    >
      <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", ligado ? "bg-ouro/15 text-ouro" : "bg-white/5 text-texto-apagado")}>
        <Icone className="size-4.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13.5px] font-semibold text-texto">{titulo}</span>
        <span className="block text-[12px] text-texto-apagado">{texto}</span>
      </span>
      <span className={cn("relative h-5 w-9 shrink-0 rounded-full transition", ligado ? "bg-ouro" : "bg-white/12")}>
        <motion.span layout transition={{ type: "spring", stiffness: 500, damping: 32 }} className={cn("absolute top-0.5 size-4 rounded-full bg-white shadow", ligado ? "right-0.5" : "left-0.5")} />
      </span>
    </button>
  );
}

/* ------------------------------------------------------------------ */
/* Atestado                                                            */
/* ------------------------------------------------------------------ */

const DIAS_RAPIDOS = [0, 1, 2, 3, 5, 7];

export function FormAtestado({ dados, aoMudar, consulta }: { dados: DadosAtestado; aoMudar: (parcial: Partial<DadosAtestado>) => void; consulta: { inicio: string; fim: string } | null }) {
  const nomeCid = nomeDoCid(dados.cid);
  return (
    <div className="space-y-5">
      <Quando data={dados.data} horaInicio={dados.horaInicio} horaFim={dados.horaFim} consulta={consulta} aoMudar={aoMudar} />

      {/* Dias de afastamento */}
      <div>
        <p className="mb-2 text-[13px] font-medium text-texto-suave">Afastamento</p>
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex h-11 items-center rounded-xl border border-borda-forte bg-white/3">
            <button type="button" aria-label="Menos um dia" disabled={dados.dias <= 0} onClick={() => aoMudar({ dias: Math.max(0, dados.dias - 1) })} className="grid size-11 place-items-center text-texto-suave transition hover:text-texto disabled:opacity-30">
              <Minus className="size-4" />
            </button>
            <motion.span key={dados.dias} initial={{ y: -6, opacity: 0 }} animate={{ y: 0, opacity: 1 }} className="w-16 text-center text-[15px] font-bold text-texto tabular-nums">
              {dados.dias === 0 ? "—" : `${dados.dias} ${dados.dias === 1 ? "dia" : "dias"}`}
            </motion.span>
            <button type="button" aria-label="Mais um dia" disabled={dados.dias >= 30} onClick={() => aoMudar({ dias: Math.min(30, dados.dias + 1) })} className="grid size-11 place-items-center text-texto-suave transition hover:text-texto disabled:opacity-30">
              <Plus className="size-4" />
            </button>
          </div>
          {DIAS_RAPIDOS.map((dias) => (
            <button
              key={dias}
              type="button"
              onClick={() => aoMudar({ dias })}
              className={cn(
                "rounded-full border px-3 py-1 text-[12px] font-semibold transition",
                dados.dias === dias ? "border-ouro/50 bg-ouro/12 text-ouro-claro" : "border-borda text-texto-apagado hover:border-borda-forte hover:text-texto-suave",
              )}
            >
              {dias === 0 ? "Só o período" : `${dias} ${dias === 1 ? "dia" : "dias"}`}
            </button>
          ))}
        </div>
        <p className="mt-1.5 text-[12px] text-texto-apagado">
          {dados.dias === 0 ? "Afastado(a) apenas durante o atendimento." : `Por ${dados.dias} (${numeroPorExtenso(dados.dias)}) ${dados.dias === 1 ? "dia" : "dias"}, a partir da data do atendimento.`}
        </p>
      </div>

      {/* CID */}
      <div className="space-y-3">
        <Interruptor
          ligado={dados.mostrarCid}
          aoMudar={(mostrarCid) => aoMudar({ mostrarCid })}
          icone={ShieldCheck}
          titulo="Incluir o CID"
          texto="Só com a autorização do paciente (sigilo profissional)."
        />
        <AnimatePresence initial={false}>
          {dados.mostrarCid && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="space-y-2 overflow-hidden px-0.5 pt-0.5">
              <Campo rotulo="CID" icone={ShieldCheck} value={dados.cid} placeholder="Ex.: K04.7" onChange={(evento) => aoMudar({ cid: evento.target.value.toUpperCase().slice(0, 8) })} />
              {nomeCid && <p className="text-[12px] text-texto-apagado">{nomeCid}</p>}
              <div className="flex flex-wrap gap-1.5">
                {CIDS_COMUNS.map((cid) => (
                  <button
                    key={cid.codigo}
                    type="button"
                    title={cid.nome}
                    onClick={() => aoMudar({ cid: cid.codigo })}
                    className={cn(
                      "rounded-lg border px-2 py-0.5 text-[11.5px] font-semibold transition",
                      dados.cid === cid.codigo ? "border-ciano/50 bg-ciano/12 text-ciano" : "border-borda text-texto-apagado hover:border-borda-forte hover:text-texto-suave",
                    )}
                  >
                    {cid.codigo}
                  </button>
                ))}
              </div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <CampoTexto rotulo="Observação" opcional rows={2} value={dados.observacao} onChange={(evento) => aoMudar({ observacao: evento.target.value })} placeholder="Ex.: Evitar esforço físico durante o período." />
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Declaração de comparecimento                                        */
/* ------------------------------------------------------------------ */

export function FormDeclaracao({
  dados,
  aoMudar,
  consulta,
  responsavel,
}: {
  dados: DadosDeclaracao;
  aoMudar: (parcial: Partial<DadosDeclaracao>) => void;
  consulta: { inicio: string; fim: string } | null;
  /** Responsável do cadastro (preenche o acompanhante). */
  responsavel: string;
}) {
  return (
    <div className="space-y-5">
      <Quando data={dados.data} horaInicio={dados.horaInicio} horaFim={dados.horaFim} consulta={consulta} aoMudar={aoMudar} />

      <div className="space-y-3">
        <Interruptor
          ligado={dados.paraAcompanhante}
          aoMudar={(paraAcompanhante) => aoMudar({ paraAcompanhante, ...(paraAcompanhante && !dados.acompanhanteNome && responsavel ? { acompanhanteNome: responsavel } : {}) })}
          icone={UserRound}
          titulo="Declaração para o acompanhante"
          texto="Para quem levou o paciente (mãe, pai, cuidador) justificar a falta."
        />
        <AnimatePresence initial={false}>
          {dados.paraAcompanhante && (
            <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="grid gap-3 overflow-hidden px-0.5 pt-0.5 sm:grid-cols-2">
              <Campo rotulo="Nome do acompanhante" icone={UserRound} value={dados.acompanhanteNome} onChange={(evento) => aoMudar({ acompanhanteNome: evento.target.value })} />
              <Campo rotulo="Documento" opcional icone={ShieldCheck} value={dados.acompanhanteDocumento} placeholder="Ex.: RG 12.345.678-9" onChange={(evento) => aoMudar({ acompanhanteDocumento: evento.target.value })} />
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      <CampoTexto rotulo="Observação" opcional rows={2} value={dados.observacao} onChange={(evento) => aoMudar({ observacao: evento.target.value })} />
    </div>
  );
}
