import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CalendarClock, CheckCheck, CircleCheckBig, Clock, Repeat } from "lucide-react";
import { CaixaSelecao } from "@/components/ui/CaixaSelecao";
import { CATEGORIA_POR_ID } from "@/constants/financeiro";
import type { Lancamento } from "@/services/lancamentos.service";
import { cn } from "@/utils/classes";
import { deIso, hojeIso, somarDias } from "@/utils/datas";
import { formatarReais } from "@/utils/dinheiro";

const SUAVE = [0.22, 1, 0.36, 1] as const;
type Aba = "vencidas" | "proximas" | "todas";

/** "venceu há 3 dias" · "vence hoje" · "vence em 5 dias" · "12 de dez" */
function quando(vencimento: string, hoje: string): { texto: string; atrasada: boolean; perto: boolean } {
  const dias = Math.round((deIso(vencimento).getTime() - deIso(hoje).getTime()) / 86_400_000);
  if (dias < 0) return { texto: dias === -1 ? "venceu ontem" : `venceu há ${-dias} dias`, atrasada: true, perto: false };
  if (dias === 0) return { texto: "vence hoje", atrasada: false, perto: true };
  if (dias === 1) return { texto: "vence amanhã", atrasada: false, perto: true };
  if (dias <= 7) return { texto: `vence em ${dias} dias`, atrasada: false, perto: true };
  return { texto: `vence ${deIso(vencimento).toLocaleDateString("pt-BR", { day: "numeric", month: "short" }).replace(".", "")}`, atrasada: false, perto: false };
}

interface ContasAPagarProps {
  /** Só as despesas ainda não pagas. */
  contas: Lancamento[];
  carregando: boolean;
  aoPagar: (lista: Lancamento[]) => void;
  aoAbrir: (conta: Lancamento) => void;
}

/** Despesas que ainda vão vencer (ou já venceram): não deixa conta passar. */
export function ContasAPagar({ contas, carregando, aoPagar, aoAbrir }: ContasAPagarProps) {
  const hoje = hojeIso();
  const vencidas = useMemo(() => contas.filter((conta) => conta.data < hoje), [contas, hoje]);
  const proximas = useMemo(() => contas.filter((conta) => conta.data >= hoje && conta.data <= somarDias(hoje, 30)), [contas, hoje]);
  const [escolha, setEscolha] = useState<Aba | null>(null);
  const aba: Aba = escolha ?? (vencidas.length > 0 ? "vencidas" : "proximas");
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());

  const lista = aba === "vencidas" ? vencidas : aba === "proximas" ? proximas : contas;
  const escolhidas = lista.filter((conta) => marcadas.has(conta.id));
  const somaVencidas = vencidas.reduce((soma, conta) => soma + conta.valorCentavos, 0);

  function alternar(id: string) {
    setMarcadas((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }

  const ABAS: { id: Aba; rotulo: string; total: number }[] = [
    { id: "vencidas", rotulo: "Vencidas", total: vencidas.length },
    { id: "proximas", rotulo: "Próximos 30 dias", total: proximas.length },
    { id: "todas", rotulo: "Todas", total: contas.length },
  ];

  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-3xl border border-borda bg-superficie/60">
      <div className="border-b border-borda px-4 pt-4 pb-3 sm:px-5">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-aviso/12 text-aviso">
            <Clock className="size-4.5" />
          </span>
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold">Contas a pagar</h3>
            <p className="text-xs text-texto-suave">Despesas que ainda não foram pagas</p>
          </div>
          {somaVencidas > 0 && (
            <span className="shrink-0 rounded-full border border-perigo/30 bg-perigo/10 px-2.5 py-1 text-[11.5px] font-semibold text-perigo tabular-nums">{formatarReais(somaVencidas)} vencido</span>
          )}
        </div>

        <div className="barra-fina mt-3 flex gap-1 overflow-x-auto rounded-xl border border-borda bg-white/3 p-1" role="tablist">
          {ABAS.map((opcao) => {
            const ativa = aba === opcao.id;
            return (
              <button
                key={opcao.id}
                type="button"
                role="tab"
                aria-selected={ativa}
                onClick={() => {
                  setEscolha(opcao.id);
                  setMarcadas(new Set());
                }}
                className={cn("relative flex flex-1 shrink-0 items-center justify-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[12px] font-semibold whitespace-nowrap transition-colors", ativa ? "text-texto" : "text-texto-suave hover:text-texto")}
              >
                {ativa && <motion.span layoutId="aba-pagar" transition={{ duration: 0.25, ease: SUAVE }} className="absolute inset-0 rounded-lg bg-white/8" />}
                <span className="relative">{opcao.rotulo}</span>
                <span className={cn("relative rounded-full px-1.5 text-[10.5px] font-bold tabular-nums", opcao.id === "vencidas" && opcao.total > 0 ? "bg-perigo/15 text-perigo" : "bg-white/6 text-texto-suave")}>{opcao.total}</span>
              </button>
            );
          })}
        </div>
      </div>

      <AnimatePresence initial={false}>
        {escolhidas.length > 0 && (
          <motion.div initial={{ height: 0, opacity: 0 }} animate={{ height: "auto", opacity: 1 }} exit={{ height: 0, opacity: 0 }} className="overflow-hidden border-b border-borda bg-sucesso/5">
            <div className="flex items-center gap-2 px-4 py-2.5 sm:px-5">
              <p className="min-w-0 flex-1 text-[12.5px]">
                <b className="tabular-nums">{escolhidas.length}</b> {escolhidas.length === 1 ? "conta" : "contas"} ·{" "}
                <b className="tabular-nums">{formatarReais(escolhidas.reduce((soma, conta) => soma + conta.valorCentavos, 0))}</b>
              </p>
              <button
                type="button"
                onClick={() => {
                  aoPagar(escolhidas);
                  setMarcadas(new Set());
                }}
                className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-sucesso px-3.5 text-[12.5px] font-semibold text-fundo transition hover:brightness-110"
              >
                <CheckCheck className="size-4" /> Marcar como pagas
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="max-h-104 min-h-48 flex-1 overflow-y-auto">
        {carregando ? (
          <div className="space-y-3 p-5">
            {[0, 1, 2].map((indice) => (
              <div key={indice} className="h-12 animate-pulse rounded-xl bg-white/4" />
            ))}
          </div>
        ) : lista.length === 0 ? (
          <div className="grid h-full min-h-48 place-items-center p-6 text-center">
            <div>
              <CircleCheckBig className="mx-auto size-8 text-sucesso" />
              <p className="mt-2 text-[13.5px] font-semibold">{aba === "vencidas" ? "Nenhuma conta atrasada" : "Nada para pagar aqui"}</p>
              <p className="text-[12px] text-texto-apagado">{aba === "vencidas" ? "Tudo em dia por aqui." : 'Registre uma despesa como "a pagar" para ela aparecer.'}</p>
            </div>
          </div>
        ) : (
          <ul>
            <AnimatePresence initial={false}>
              {lista.map((conta) => {
                const prazo = quando(conta.data, hoje);
                const marcada = marcadas.has(conta.id);
                const categoria = CATEGORIA_POR_ID.get(conta.categoria);
                const Icone = categoria?.icone ?? Clock;
                return (
                  <motion.li
                    key={conta.id}
                    layout="position"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: 24, transition: { duration: 0.2 } }}
                    className={cn("flex items-center gap-3 border-b border-borda px-4 py-3 transition-colors last:border-0 sm:px-5", marcada ? "bg-sucesso/5" : "hover:bg-white/2")}
                  >
                    <CaixaSelecao checked={marcada} onChange={() => alternar(conta.id)} rotulo={`Selecionar ${conta.descricao}`} rotuloOculto />
                    <button type="button" onClick={() => aoAbrir(conta)} className="flex min-w-0 flex-1 items-center gap-3 text-left">
                      <span className="hidden size-8 shrink-0 place-items-center rounded-xl bg-white/5 text-texto-suave sm:grid">
                        <Icone className="size-4" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="flex items-center gap-1.5">
                          <span className="truncate text-[13.5px] font-semibold">{conta.descricao}</span>
                          {conta.grupoId && <Repeat className="size-3 shrink-0 text-ouro" aria-label="Despesa mensal" />}
                        </span>
                        <span className="flex flex-wrap items-center gap-x-2 text-[11.5px] text-texto-apagado">
                          <span className="font-semibold text-texto sm:hidden">{formatarReais(conta.valorCentavos)}</span>
                          <span className={cn("inline-flex items-center gap-1 whitespace-nowrap", prazo.atrasada ? "font-semibold text-perigo" : prazo.perto ? "text-aviso" : "")}>
                            <CalendarClock className="size-3 shrink-0" /> {prazo.texto}
                          </span>
                        </span>
                      </span>
                      <span className="hidden shrink-0 text-[13.5px] font-bold tabular-nums sm:block">{formatarReais(conta.valorCentavos)}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => aoPagar([conta])}
                      className="inline-flex h-8 shrink-0 items-center gap-1 rounded-lg border border-sucesso/30 bg-sucesso/8 px-2.5 text-[12px] font-semibold text-sucesso transition hover:bg-sucesso/15"
                    >
                      Pagar
                    </button>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>
    </section>
  );
}
