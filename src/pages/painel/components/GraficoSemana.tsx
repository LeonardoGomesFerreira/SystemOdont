import { useEffect, useId, useState } from "react";
import { Link } from "react-router";
import { motion } from "motion/react";
import { CalendarClock, TrendingUp } from "lucide-react";

const SUAVE = [0.22, 1, 0.36, 1] as const;

const ALTURA = 168;
const MARGEM = { topo: 14, direita: 14, baixo: 26, esquerda: 30 };

export interface DiaDaSemana {
  /** Rótulo curto que aparece embaixo: "Seg", "Ter"… */
  dia: string;
  consultas: number;
}

/* ------------------------------------------------------------------ */
/* Medida                                                              */
/* ------------------------------------------------------------------ */

/**
 * Descobre a largura real do cartão.
 *
 * Um SVG esticado à força (`preserveAspectRatio="none"`) entorta a linha e
 * achata as bolinhas em ovos. Medindo a largura, o desenho é calculado em
 * pixels de verdade e nada distorce.
 */
function useLargura() {
  const [alvo, setAlvo] = useState<HTMLDivElement | null>(null);
  const [largura, setLargura] = useState(0);

  // "Callback ref": funciona mesmo quando o gráfico aparece depois
  // (ex.: some o "carregando" e só então a área do desenho existe).
  useEffect(() => {
    if (!alvo) return;
    const observador = new ResizeObserver((entradas) => {
      setLargura(entradas[0]?.contentRect.width ?? 0);
    });
    observador.observe(alvo);
    return () => observador.disconnect();
  }, [alvo]);

  return { referencia: setAlvo, largura };
}

/* ------------------------------------------------------------------ */
/* Desenho                                                             */
/* ------------------------------------------------------------------ */

interface Ponto {
  x: number;
  y: number;
}

/**
 * Liga os pontos com curva em vez de bico.
 *
 * Os pontos de apoio são presos dentro da área do gráfico: sem isso, uma
 * subida forte faz a curva passar do topo ou descer abaixo do zero, e o
 * desenho mostra um número que não existe.
 */
function curva(pontos: Ponto[], topo: number, base: number) {
  if (pontos.length < 2) return "";

  const preso = (valor: number) => Math.min(base, Math.max(topo, valor));
  let caminho = `M ${pontos[0]!.x} ${pontos[0]!.y}`;

  for (let i = 0; i < pontos.length - 1; i += 1) {
    const anterior = pontos[i - 1] ?? pontos[i]!;
    const atual = pontos[i]!;
    const proximo = pontos[i + 1]!;
    const depois = pontos[i + 2] ?? proximo;

    const c1 = {
      x: atual.x + (proximo.x - anterior.x) / 6,
      y: preso(atual.y + (proximo.y - anterior.y) / 6),
    };
    const c2 = {
      x: proximo.x - (depois.x - atual.x) / 6,
      y: preso(proximo.y - (depois.y - atual.y) / 6),
    };
    caminho += ` C ${c1.x} ${c1.y}, ${c2.x} ${c2.y}, ${proximo.x} ${proximo.y}`;
  }
  return caminho;
}

/* ------------------------------------------------------------------ */
/* Cartão                                                              */
/* ------------------------------------------------------------------ */

interface PropriedadesSemana {
  dados: DiaDaSemana[];
  carregando?: boolean;
}

export function GraficoSemana({
  dados,
  carregando = false,
}: PropriedadesSemana) {
  const { referencia, largura } = useLargura();
  const [emFoco, setEmFoco] = useState<number | null>(null);
  const gradiente = useId();

  const valores = dados.map((item) => item.consultas);
  const total = valores.reduce((soma, valor) => soma + valor, 0);
  // Múltiplo de 4 para o topo sobrar um pouco e o meio da régua cair
  // sempre em número inteiro (0 / 12 / 24, e não 0 / 11 / 22)
  const teto = Math.max(4, Math.ceil(Math.max(...valores, 0) / 4) * 4);

  const larguraPlot = Math.max(0, largura - MARGEM.esquerda - MARGEM.direita);
  const alturaPlot = ALTURA - MARGEM.topo - MARGEM.baixo;
  const base = MARGEM.topo + alturaPlot;

  const pontos: Ponto[] = dados.map((item, indice) => ({
    x:
      MARGEM.esquerda +
      (dados.length > 1 ? (indice / (dados.length - 1)) * larguraPlot : 0),
    y: MARGEM.topo + (1 - item.consultas / teto) * alturaPlot,
  }));

  const linha = curva(pontos, MARGEM.topo, base);
  const area =
    linha && pontos.length > 1
      ? `${linha} L ${pontos.at(-1)!.x} ${base} L ${pontos[0]!.x} ${base} Z`
      : "";

  // O dia mais cheio ganha o número na tela; o resto fica no passar do mouse
  const maior = valores.reduce(
    (melhor, valor, indice) =>
      valor > (valores[melhor] ?? 0) ? indice : melhor,
    0,
  );

  const destacado = emFoco ?? (total > 0 ? maior : null);
  const riscos = [0, teto / 2, teto];

  return (
    <motion.section
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.5, ease: SUAVE }}
      className="rounded-2xl border border-borda bg-superficie/80 p-5 backdrop-blur-sm"
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-ouro/12 text-ouro">
            <TrendingUp className="size-4.5" />
          </span>
          <div>
            <h3 className="text-sm font-semibold text-texto">
              Consultas esta semana
            </h3>
            <p className="text-xs text-texto-suave">
              Quantas em cada dia, de segunda a domingo
            </p>
          </div>
        </div>

        {total > 0 && !carregando && (
          <span className="shrink-0 rounded-full border border-borda bg-white/5 px-2.5 py-1 text-xs font-semibold text-texto tabular-nums">
            {total} no total
          </span>
        )}
      </div>

      {carregando ? (
        <div className="mt-5 h-42 animate-pulse rounded-xl bg-white/5" />
      ) : total === 0 ? (
        <div className="mt-5 grid place-items-center gap-3 py-10 text-center">
          <span className="grid size-12 place-items-center rounded-2xl border border-borda bg-white/5 text-texto-suave">
            <CalendarClock className="size-5" />
          </span>
          <div>
            <p className="text-sm font-semibold text-texto">
              Nenhuma consulta nesta semana
            </p>
            <p className="mt-0.5 text-xs text-texto-suave">
              A curva se desenha sozinha conforme a agenda for preenchida.
            </p>
          </div>
          <Link
            to="/agenda"
            className="mt-1 inline-flex items-center gap-2 rounded-xl border border-borda px-3.5 py-2 text-xs font-semibold text-texto-suave transition hover:border-ouro/40 hover:text-ouro"
          >
            <CalendarClock className="size-3.5" />
            Agendar consulta
          </Link>
        </div>
      ) : (
        <div ref={referencia} className="relative mt-5">
          {largura > 0 && (
            <svg
              width={largura}
              height={ALTURA}
              role="img"
              aria-label={`Consultas por dia da semana, ${total} no total`}
              onMouseLeave={() => setEmFoco(null)}
            >
              <defs>
                <linearGradient id={gradiente} x1="0" y1="0" x2="0" y2="1">
                  <stop
                    offset="0%"
                    stopColor="var(--color-grafico-1)"
                    stopOpacity="0.28"
                  />
                  <stop
                    offset="100%"
                    stopColor="var(--color-grafico-1)"
                    stopOpacity="0"
                  />
                </linearGradient>
              </defs>

              {/* Régua: linhas inteiras e apagadas, nunca tracejadas */}
              {riscos.map((valor) => {
                const y = MARGEM.topo + (1 - valor / teto) * alturaPlot;
                return (
                  <g key={valor}>
                    <line
                      x1={MARGEM.esquerda}
                      y1={y}
                      x2={largura - MARGEM.direita}
                      y2={y}
                      stroke="var(--color-borda)"
                      strokeWidth="1"
                    />
                    <text
                      x={MARGEM.esquerda - 8}
                      y={y + 4}
                      textAnchor="end"
                      fill="var(--color-texto-suave)"
                      className="text-[10px] tabular-nums"
                    >
                      {valor}
                    </text>
                  </g>
                );
              })}

              <motion.path
                d={area}
                fill={`url(#${gradiente})`}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ duration: 0.6, delay: 0.5 }}
              />

              <motion.path
                d={linha}
                fill="none"
                stroke="var(--color-grafico-1)"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                initial={{ pathLength: 0 }}
                animate={{ pathLength: 1 }}
                transition={{ duration: 0.9, delay: 0.3, ease: SUAVE }}
              />

              {/* Guia do dia em foco */}
              {destacado !== null && pontos[destacado] && (
                <line
                  x1={pontos[destacado]!.x}
                  y1={MARGEM.topo}
                  x2={pontos[destacado]!.x}
                  y2={base}
                  stroke="var(--color-grafico-1)"
                  strokeWidth="1"
                  strokeOpacity="0.35"
                />
              )}

              {pontos.map((ponto, indice) => (
                <circle
                  key={dados[indice]!.dia}
                  cx={ponto.x}
                  cy={ponto.y}
                  r={destacado === indice ? 5 : 3.5}
                  fill="var(--color-grafico-1)"
                  stroke="var(--color-superficie)"
                  strokeWidth="2"
                />
              ))}

              {/* Faixas de alvo: o mouse pega o dia inteiro, não a bolinha */}
              {pontos.map((ponto, indice) => {
                const passo =
                  dados.length > 1 ? larguraPlot / (dados.length - 1) : largura;
                return (
                  <rect
                    key={`alvo-${dados[indice]!.dia}`}
                    x={ponto.x - passo / 2}
                    y={0}
                    width={passo}
                    height={ALTURA}
                    fill="transparent"
                    onMouseEnter={() => setEmFoco(indice)}
                  >
                    <title>
                      {dados[indice]!.dia}: {dados[indice]!.consultas} consultas
                    </title>
                  </rect>
                );
              })}

              {dados.map((item, indice) => (
                <text
                  key={`rotulo-${item.dia}`}
                  x={pontos[indice]!.x}
                  y={ALTURA - 8}
                  textAnchor="middle"
                  fill={
                    destacado === indice
                      ? "var(--color-grafico-1)"
                      : "var(--color-texto-suave)"
                  }
                  className="text-[11px] font-medium"
                >
                  {item.dia}
                </text>
              ))}

              {/* O número do dia em foco. Vai por último para ficar por cima,
                  e encostado na borda ele desliza para dentro em vez de sair */}
              {destacado !== null && pontos[destacado] && (
                <g
                  transform={`translate(${Math.min(
                    largura - MARGEM.direita - 44,
                    Math.max(MARGEM.esquerda + 44, pontos[destacado]!.x),
                  )}, ${pontos[destacado]!.y - 14})`}
                >
                  <rect
                    x={-43}
                    y={-19}
                    width={86}
                    height={20}
                    rx={7}
                    fill="var(--color-superficie)"
                    stroke="var(--color-borda)"
                    strokeWidth="1"
                  />
                  <text
                    y={-5}
                    textAnchor="middle"
                    fill="var(--color-texto)"
                    className="text-[11px] font-semibold tabular-nums"
                  >
                    {dados[destacado]!.consultas} consultas
                  </text>
                </g>
              )}
            </svg>
          )}
        </div>
      )}
    </motion.section>
  );
}
