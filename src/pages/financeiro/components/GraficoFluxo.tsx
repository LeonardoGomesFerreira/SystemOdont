import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BarChart3 } from "lucide-react";
import { cn } from "@/utils/classes";
import { formatarReais } from "@/utils/dinheiro";
import { estilo } from "@/utils/estilo";

const SUAVE = [0.22, 1, 0.36, 1] as const;
const ALTURA = 230;
const MARGEM = { topo: 12, direita: 8, baixo: 26, esquerda: 50 };

/** Cores das séries (validadas para o fundo escuro e para daltonismo). */
export const COR_ENTRADA = "fill-ouro-escuro";
export const COR_SAIDA = "fill-[#8b5cf6]";

export interface BarraFluxo {
  rotulo: string;
  titulo: string;
  entradas: number;
  saidas: number;
  /** Hoje / o dia escolhido. */
  destaque: boolean;
}

/** "1,2 mil" — para a régua do gráfico (a legenda já diz que é em reais). */
export function reaisCurto(centavos: number): string {
  const reais = centavos / 100;
  if (reais >= 1_000_000) return `${(reais / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mi`;
  if (reais >= 1000) return `${(reais / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} mil`;
  return String(Math.round(reais));
}

/** Topo "redondo" da régua: 1, 2 ou 5 × potência de 10. */
function tetoBonito(valor: number): number {
  if (valor <= 0) return 10000;
  const potencia = 10 ** Math.floor(Math.log10(valor));
  for (const passo of [1, 2, 2.5, 5, 10]) if (passo * potencia >= valor) return passo * potencia;
  return 10 * potencia;
}

/** Barra com só o topo arredondado (a base fica reta, presa no zero). */
function barra(x: number, y: number, largura: number, altura: number): string {
  const raio = Math.min(4, largura / 2, altura);
  return `M ${x} ${y + altura} V ${y + raio} Q ${x} ${y} ${x + raio} ${y} H ${x + largura - raio} Q ${x + largura} ${y} ${x + largura} ${y + raio} V ${y + altura} Z`;
}

function useLargura() {
  const [alvo, setAlvo] = useState<HTMLDivElement | null>(null);
  const [largura, setLargura] = useState(0);
  useEffect(() => {
    if (!alvo) return;
    const observador = new ResizeObserver((entradas) => setLargura(entradas[0]?.contentRect.width ?? 0));
    observador.observe(alvo);
    return () => observador.disconnect();
  }, [alvo]);
  return { referencia: setAlvo, largura };
}

/** Entradas × despesas lado a lado, uma dupla de barras por dia (ou mês). */
export function GraficoFluxo({ barras, carregando }: { barras: BarraFluxo[]; carregando: boolean }) {
  const { referencia, largura } = useLargura();
  const [emFoco, setEmFoco] = useState<number | null>(null);

  const maior = Math.max(0, ...barras.flatMap((item) => [item.entradas, item.saidas]));
  const teto = tetoBonito(maior);
  const larguraPlot = Math.max(0, largura - MARGEM.esquerda - MARGEM.direita);
  const alturaPlot = ALTURA - MARGEM.topo - MARGEM.baixo;
  const base = MARGEM.topo + alturaPlot;
  const passo = barras.length ? larguraPlot / barras.length : 0;
  const larguraBarra = Math.max(2, Math.min(16, (passo - 6) / 2 - 1));
  const y = (valor: number) => base - (valor / teto) * alturaPlot;
  const vazio = maior === 0;
  // Muitas colunas (mês): mostra só alguns rótulos para não encavalar
  const cada = passo < 26 ? Math.ceil(26 / Math.max(passo, 1)) : 1;
  const foco = emFoco !== null ? barras[emFoco] : null;

  return (
    <div>
      {/* Legenda */}
      <div className="mb-3 flex flex-wrap items-center gap-4 text-[12px] text-texto-suave">
        <span className="inline-flex items-center gap-1.5">
          <svg className="size-2.5" aria-hidden>
            <rect width="10" height="10" rx="2" className={COR_ENTRADA} />
          </svg>
          Faturamento
        </span>
        <span className="inline-flex items-center gap-1.5">
          <svg className="size-2.5" aria-hidden>
            <rect width="10" height="10" rx="2" className={COR_SAIDA} />
          </svg>
          Despesas
        </span>
        <span className="ml-auto text-[11px] text-texto-apagado">valores em R$</span>
      </div>

      {carregando ? (
        <div className="h-57.5 animate-pulse rounded-xl bg-white/4" />
      ) : (
        <div ref={referencia} className="relative" onMouseLeave={() => setEmFoco(null)}>
          {largura > 0 && (
            <svg width={largura} height={ALTURA} role="img" aria-label="Faturamento e despesas por período">
              {/* Régua */}
              {[0, 0.5, 1].map((fracao) => {
                const valor = teto * fracao;
                return (
                  <g key={fracao}>
                    <line x1={MARGEM.esquerda} x2={largura - MARGEM.direita} y1={y(valor)} y2={y(valor)} className={fracao === 0 ? "stroke-borda-forte" : "stroke-borda"} strokeDasharray={fracao === 0 ? undefined : "3 4"} />
                    <text x={MARGEM.esquerda - 8} y={y(valor)} dy="0.32em" textAnchor="end" className="fill-texto-apagado text-[10.5px] tabular-nums">
                      {valor === 0 ? "0" : reaisCurto(valor)}
                    </text>
                  </g>
                );
              })}

              {barras.map((item, indice) => {
                const centro = MARGEM.esquerda + passo * indice + passo / 2;
                const apagado = emFoco !== null && emFoco !== indice;
                return (
                  <g key={item.titulo} className={cn("transition-opacity duration-200", apagado && "opacity-35")}>
                    {item.destaque && <rect x={centro - passo / 2 + 1} y={MARGEM.topo} width={passo - 2} height={alturaPlot} rx={6} className="fill-white/3" />}
                    {item.entradas > 0 && (
                      <motion.path
                        d={barra(centro - larguraBarra - 1, y(item.entradas), larguraBarra, base - y(item.entradas))}
                        className={cn(COR_ENTRADA, "origin-bottom transform-fill")}
                        initial={{ opacity: 0, scaleY: 0 }}
                        animate={{ opacity: 1, scaleY: 1 }}
                        transition={{ duration: 0.5, delay: Math.min(indice * 0.015, 0.4), ease: SUAVE }}
                      />
                    )}
                    {item.saidas > 0 && (
                      <motion.path
                        d={barra(centro + 1, y(item.saidas), larguraBarra, base - y(item.saidas))}
                        className={cn(COR_SAIDA, "origin-bottom transform-fill")}
                        initial={{ opacity: 0, scaleY: 0 }}
                        animate={{ opacity: 1, scaleY: 1 }}
                        transition={{ duration: 0.5, delay: Math.min(indice * 0.015, 0.4) + 0.05, ease: SUAVE }}
                      />
                    )}
                    {(indice % cada === 0 || item.destaque) && (
                      <text x={centro} y={ALTURA - 8} textAnchor="middle" className={cn("text-[10.5px]", item.destaque ? "fill-texto font-semibold" : "fill-texto-apagado")}>
                        {item.rotulo}
                      </text>
                    )}
                    {/* Área de toque maior que a barra */}
                    <rect x={centro - passo / 2} y={MARGEM.topo} width={passo} height={alturaPlot + MARGEM.baixo} className="fill-transparent" onMouseEnter={() => setEmFoco(indice)} onTouchStart={() => setEmFoco(indice)} />
                  </g>
                );
              })}
            </svg>
          )}

          {vazio && (
            <div className="pointer-events-none absolute inset-0 grid place-items-center pb-6 text-center">
              <div>
                <BarChart3 className="mx-auto size-7 text-texto-apagado" />
                <p className="mt-2 text-[13px] font-semibold text-texto-suave">Nada neste período</p>
                <p className="text-[12px] text-texto-apagado">As barras aparecem quando um orçamento é aprovado ou uma despesa é lançada.</p>
              </div>
            </div>
          )}

          {/* Dica do mouse */}
          <AnimatePresence>
            {foco && emFoco !== null && !vazio && (
              <motion.div
                key="dica"
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.12 }}
                ref={estilo({
                  left: Math.min(Math.max(MARGEM.esquerda + passo * emFoco + passo / 2, 90), largura - 90),
                  top: 0,
                })}
                className="pointer-events-none absolute w-44 -translate-x-1/2 rounded-xl border border-borda-forte bg-elevado/95 px-3 py-2.5 text-[12px] shadow-xl shadow-black/40 backdrop-blur-xl"
              >
                <p className="mb-1.5 font-semibold text-texto first-letter:uppercase">{foco.titulo}</p>
                <Linha cor={COR_ENTRADA} rotulo="Faturamento" valor={formatarReais(foco.entradas)} />
                <Linha cor={COR_SAIDA} rotulo="Despesas" valor={formatarReais(foco.saidas)} />
                <div className="mt-1.5 flex justify-between border-t border-borda pt-1.5 font-semibold">
                  <span className="text-texto-suave">Saldo</span>
                  <span className={cn("tabular-nums", foco.entradas - foco.saidas < 0 ? "text-perigo" : "text-texto")}>{formatarReais(foco.entradas - foco.saidas)}</span>
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      )}
    </div>
  );
}

function Linha({ cor, rotulo, valor }: { cor: string; rotulo: string; valor: string }) {
  return (
    <p className="flex items-center justify-between gap-3 py-0.5">
      <span className="inline-flex items-center gap-1.5 text-texto-suave">
        <svg className="size-2" aria-hidden>
          <rect width="8" height="8" rx="2" className={cor} />
        </svg>
        {rotulo}
      </span>
      <span className="font-semibold text-texto tabular-nums">{valor}</span>
    </p>
  );
}
