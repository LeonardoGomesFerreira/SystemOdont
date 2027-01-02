import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, CircleCheckBig, FileText } from "lucide-react";
import { Link, useNavigate } from "react-router";
import type { AReceber, Faturado } from "@/constants/financeiro";
import { FORMA_POR_ID, numeroDoOrcamento } from "@/constants/orcamentos";
import { AvatarPaciente } from "@/pages/pacientes/components/AvatarPaciente";
import { dataAmigavel } from "@/utils/datas";
import { formatarReais } from "@/utils/dinheiro";
import { useState } from "react";
import { cn } from "@/utils/classes";

interface OrcamentosAprovadosProps {
  itens: Faturado[];
  /** Fechados pagos por procedimento que ainda têm o que receber. */
  aReceber?: AReceber[];
  carregando: boolean;
  rotuloPeriodo: string;
}

/** Os orçamentos aprovados no período: é daqui que vem o faturamento. */
export function OrcamentosAprovados({ itens, aReceber = [], carregando, rotuloPeriodo }: OrcamentosAprovadosProps) {
  const navegar = useNavigate();
  const total = itens.reduce((soma, item) => soma + item.total, 0);
  const totalAReceber = aReceber.reduce((soma, item) => soma + item.valor, 0);
  const [aba, setAba] = useState<"recebido" | "receber">("recebido");
  const vendoAReceber = aba === "receber" && aReceber.length > 0;

  return (
    <section className="flex min-w-0 flex-col overflow-hidden rounded-3xl border border-borda bg-superficie/60">
      <div className="flex items-start gap-3 border-b border-borda px-4 py-4 sm:px-5">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-sucesso/12 text-sucesso">
          <CircleCheckBig className="size-4.5" />
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold">Recebido dos orçamentos</h3>
          <p className="truncate text-xs text-texto-suave">{rotuloPeriodo} · entra na data em que foi pago</p>
        </div>
        {itens.length > 0 && (
          <span className="shrink-0 rounded-full border border-sucesso/30 bg-sucesso/10 px-2.5 py-1 text-[11.5px] font-semibold text-sucesso tabular-nums">
            {itens.length} · {formatarReais(total)}
          </span>
        )}
      </div>

      {aReceber.length > 0 && (
        <div className="grid grid-cols-2 gap-1 border-b border-borda bg-white/2 p-1.5" role="tablist">
          {(
            [
              { id: "recebido", rotulo: "Recebido", valor: total, cor: "text-sucesso" },
              { id: "receber", rotulo: "A receber", valor: totalAReceber, cor: "text-aviso" },
            ] as const
          ).map((opcao) => (
            <button
              key={opcao.id}
              type="button"
              role="tab"
              aria-selected={aba === opcao.id}
              onClick={() => setAba(opcao.id)}
              className={cn("relative rounded-xl px-3 py-1.5 text-left transition-colors", aba === opcao.id ? "text-texto" : "text-texto-suave hover:text-texto")}
            >
              {aba === opcao.id && <motion.span layoutId="aba-recebido" transition={{ duration: 0.22 }} className="absolute inset-0 rounded-xl bg-white/7" />}
              <span className="relative block text-[11px] font-semibold">{opcao.rotulo}</span>
              <span className={cn("relative block text-[13.5px] font-bold tabular-nums", opcao.cor)}>{formatarReais(opcao.valor)}</span>
            </button>
          ))}
        </div>
      )}

      <div className="max-h-96 min-h-48 flex-1 overflow-y-auto">
        {vendoAReceber ? (
          <ul>
            {aReceber.map(({ orcamento, valor, pagos, itens: quantos }) => (
              <li key={orcamento.id} className="border-b border-borda last:border-0">
                <button
                  type="button"
                  onClick={() => navegar(`/orcamentos?orcamento=${orcamento.id}`)}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-white/2.5 sm:px-5"
                >
                  <AvatarPaciente nome={orcamento.pacienteNome} tamanho="p" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13.5px] font-semibold">{orcamento.pacienteNome}</span>
                    <span className="mt-1 flex items-center gap-2 text-[11px] text-texto-apagado">
                      <span className="h-1.5 w-16 overflow-hidden rounded-full bg-white/8">
                        <span className="block h-full rounded-full bg-sucesso" style={{ width: `${quantos ? (pagos / quantos) * 100 : 0}%` }} />
                      </span>
                      {pagos} de {quantos} pagos
                    </span>
                  </span>
                  <span className="shrink-0 text-right">
                    <span className="block text-[13.5px] font-bold text-aviso tabular-nums">{formatarReais(valor)}</span>
                    <span className="block text-[11px] text-texto-apagado">falta receber</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        ) : carregando ? (
          <div className="space-y-3 p-5">
            {[0, 1, 2].map((indice) => (
              <div key={indice} className="h-12 animate-pulse rounded-xl bg-white/4" />
            ))}
          </div>
        ) : itens.length === 0 ? (
          <div className="grid h-full min-h-48 place-items-center p-6 text-center">
            <div>
              <FileText className="mx-auto size-8 text-texto-apagado" />
              <p className="mt-2 text-[13.5px] font-semibold">Nenhum orçamento aprovado neste período</p>
              <p className="text-[12px] text-texto-apagado">Ao aprovar um orçamento, o valor aparece aqui na hora.</p>
              <Link to="/orcamentos" className="mt-3 inline-flex items-center gap-1.5 text-[12.5px] font-semibold text-ouro hover:underline">
                Ir para orçamentos <ArrowRight className="size-3.5" />
              </Link>
            </div>
          </div>
        ) : (
          <ul>
            <AnimatePresence initial={false}>
              {itens.map(({ orcamento, data, total: valor, procedimentos: pagosNoDia }, indice) => {
                const procedimentos = orcamento.itens.map((item) => item.descricao).filter(Boolean);
                const forma = FORMA_POR_ID.get(orcamento.pagamento.forma);
                return (
                  <motion.li
                    key={`${orcamento.id}-${data}`}
                    layout="position"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0, transition: { delay: Math.min(indice, 8) * 0.03 } }}
                    exit={{ opacity: 0 }}
                    className="border-b border-borda last:border-0"
                  >
                    <button
                      type="button"
                      onClick={() => navegar(`/orcamentos?orcamento=${orcamento.id}`)}
                      title={`Abrir ${numeroDoOrcamento(orcamento.id, orcamento.criadoEm)}`}
                      className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-white/2.5 sm:px-5"
                    >
                      <AvatarPaciente nome={orcamento.pacienteNome} tamanho="p" />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-[13.5px] font-semibold">{orcamento.pacienteNome}</span>
                        <span className="block truncate text-[11.5px] text-texto-apagado">
                          {dataAmigavel(data)} ·{" "}
                          {pagosNoDia !== undefined ? (
                            <span className="text-ciano">
                              {pagosNoDia} {pagosNoDia === 1 ? "procedimento pago" : "procedimentos pagos"}
                            </span>
                          ) : (
                            <>
                              {procedimentos.slice(0, 2).join(", ") || "Sem itens"}
                              {procedimentos.length > 2 && ` +${procedimentos.length - 2}`}
                            </>
                          )}
                        </span>
                      </span>
                      <span className="shrink-0 text-right">
                        <span className="block text-[13.5px] font-bold tabular-nums">{formatarReais(valor)}</span>
                        <span className="block text-[11px] text-texto-apagado">
                          {forma?.rotulo}
                          {orcamento.pagamento.parcelas > 1 && ` · ${orcamento.pagamento.parcelas}x`}
                        </span>
                      </span>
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
