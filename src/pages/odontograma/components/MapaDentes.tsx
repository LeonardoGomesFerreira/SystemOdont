import { useEffect, useRef, useState, type KeyboardEvent, type PointerEvent } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "motion/react";
import { NotebookPen } from "lucide-react";
import {
  COR_CONDICAO,
  CONDICAO_POR_ID,
  CONDICOES,
  ESTADOS,
  TRACEJADO_A_FAZER,
  ehSuperior,
  facesNaTela,
  letraDaFace,
  nomeDaFace,
  nomeDoDente,
  tipoDoDente,
  type CondicaoId,
  type Estado,
  type Face,
  type FileiraDentes,
  type TipoDente,
} from "@/constants/odontograma";
import type { Marcacao } from "@/services/odontogramas.service";
import { cn } from "@/utils/classes";
import { estilo } from "@/utils/estilo";
import { marcacaoDaFace, marcacoesDoDente, nomeDaMarcacao, ORDEM_FACES } from "../marcacoes";

/* ---------- Medidas do desenho (unidades do SVG; ele escala sozinho) ---------- */
const CELULA = 50;
const NUMERO = 16;
const ANATOMIA = 58; // dente desenhado (raiz + coroa)
const ESPACO = 6;
const COROA = 32; // quadradinho das 5 faces
const MEIO = 18;
const MARGEM = 10;
const ALTURA_FILEIRA = NUMERO + ANATOMIA + ESPACO + COROA;
const LARGURA = MARGEM * 2 + 16 * CELULA + MEIO;

/**
 * Desenho anatômico (caixa 36×58, raiz para cima, coroa para baixo).
 * Nos dentes de baixo o desenho é espelhado.
 */
const ANATOMICO: Record<TipoDente, { raiz: string; coroa: string; canal: string }> = {
  incisivo: {
    raiz: "M10 34 C10 22 14 6 18 1 C22 6 26 22 26 34 Z",
    coroa: "M10 34 C8 42 8 50 10 57 L26 57 C28 50 28 42 26 34 Z",
    canal: "M18 31 L18 7",
  },
  canino: {
    raiz: "M10 34 C10 20 14 3 18 0 C22 3 26 20 26 34 Z",
    coroa: "M10 34 C8 42 10 51 18 57.5 C26 51 28 42 26 34 Z",
    canal: "M18 31 L18 5",
  },
  premolar: {
    raiz: "M9 34 C9 22 14 6 18 1 C22 6 27 22 27 34 Z",
    coroa: "M8 34 C6 42 7 50 10 56 L14 53.5 L18 57 L22 53.5 L26 56 C29 50 30 42 28 34 Z",
    canal: "M18 31 L18 7",
  },
  molar: {
    raiz: "M5 34 C4 22 7 8 10 1 C13 8 15 18 18 22 C21 18 23 8 26 1 C29 8 32 22 31 34 Z",
    coroa: "M4 34 C2 42 3 50 6 56 L11 53 L18 56.5 L25 53 L30 56 C33 50 34 42 32 34 Z",
    canal: "M10 31 L10 6 M26 31 L26 6",
  },
};

/** Os 5 pedaços da coroa (cima, baixo, esquerda, direita, centro) num quadrado 36×36. */
const PEDACOS = {
  cima: "0,0 36,0 25,11 11,11",
  baixo: "11,25 25,25 36,36 0,36",
  esquerda: "0,0 11,11 11,25 0,36",
  direita: "36,0 36,36 25,25 25,11",
  centro: "11,11 25,11 25,25 11,25",
} as const;

/* ------------------------------------------------------------------ */
/* Coroa (as 5 faces) — no mapa e, grande, no painel do dente          */
/* ------------------------------------------------------------------ */

interface CoroaProps {
  dente: number;
  marcacoes: Marcacao[];
  ferramenta: CondicaoId | null;
  estado: Estado;
  /** inicio = apertou o botão · false = passou por cima arrastando */
  aoFace: (face: Face, inicio: boolean) => void;
  pintando?: () => boolean;
  comLetras?: boolean;
}

export function Coroa({ dente, marcacoes, ferramenta, estado, aoFace, pintando, comLetras = false }: CoroaProps) {
  const posicoes = facesNaTela(dente);
  const pintaFace = ferramenta !== null && CONDICAO_POR_ID.get(ferramenta)?.alvo === "face";
  const ausente = marcacoesDoDente(marcacoes, dente).some((marcacao) => marcacao.condicao === "ausente");

  const pedacos: { face: Face; pontos: string; letra: [number, number] }[] = [
    { face: posicoes.cima, pontos: PEDACOS.cima, letra: [18, 6.5] },
    { face: posicoes.baixo, pontos: PEDACOS.baixo, letra: [18, 30.5] },
    { face: posicoes.esquerda, pontos: PEDACOS.esquerda, letra: [5.5, 18.5] },
    { face: posicoes.direita, pontos: PEDACOS.direita, letra: [30.5, 18.5] },
    { face: "O", pontos: PEDACOS.centro, letra: [18, 18.5] },
  ];

  return (
    <g clipPath="url(#recorte-coroa)">
      {pedacos.map(({ face, pontos, letra }) => {
        const marcacao = marcacaoDaFace(marcacoes, dente, face);
        return (
          <g key={face}>
            <polygon
              points={pontos}
              // Feito = cheio na cor da condição · a fazer = listrado na mesma cor
              fill={marcacao?.estado === "planejado" ? `url(#hachura-${marcacao.condicao})` : undefined}
              className={cn(
                "stroke-borda-forte transition-[fill,opacity] duration-150",
                marcacao ? marcacao.estado === "realizado" && COR_CONDICAO[marcacao.condicao].preenchimento : "fill-white/4",
                !ausente && pintaFace && cn("cursor-crosshair", ferramenta && (estado === "planejado" ? "hover:opacity-70" : "hover:fill-white/25")),
                !ausente && !pintaFace && "hover:fill-white/12",
              )}
              strokeWidth={0.8}
              onPointerDown={(evento) => {
                if (!pintaFace || evento.button !== 0) return;
                evento.stopPropagation();
                evento.preventDefault();
                aoFace(face, true);
              }}
              onPointerEnter={() => {
                if (pintaFace && pintando?.()) aoFace(face, false);
              }}
            >
              <title>{`${nomeDaFace(face, dente)}${marcacao ? ` — ${nomeDaMarcacao(marcacao)} (${ESTADOS[marcacao.estado].curto.toLowerCase()})` : ""}`}</title>
            </polygon>
            {comLetras && (
              <text x={letra[0]} y={letra[1]} textAnchor="middle" dominantBaseline="central" className={cn("pointer-events-none text-[5px] font-bold", marcacao ? "fill-white" : "fill-texto-apagado")}>
                {letraDaFace(face, dente)}
              </text>
            )}
          </g>
        );
      })}
      <rect width={36} height={36} rx={6} className="pointer-events-none fill-none stroke-borda-forte" strokeWidth={1.2} />
    </g>
  );
}

/** Peças compartilhadas pelo SVG: recorte arredondado e o listrado "a fazer" de cada condição. */
export function DefinicoesSvg() {
  return (
    <defs>
      <clipPath id="recorte-coroa" clipPathUnits="userSpaceOnUse">
        <rect width={36} height={36} rx={6} />
      </clipPath>
      {CONDICOES.filter((condicao) => condicao.alvo === "face").map((condicao) => (
        <pattern key={condicao.id} id={`hachura-${condicao.id}`} width="4" height="4" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
          <rect width="4" height="4" className="fill-white/4" />
          <line x1="0" y1="0" x2="0" y2="4" strokeWidth="2.2" className={COR_CONDICAO[condicao.id].traco} />
        </pattern>
      ))}
    </defs>
  );
}

/** Desenho anatômico pequeno (usado também na legenda e no painel). */
export function DenteAnatomico({ dente, marcacoes }: { dente: number; marcacoes: Marcacao[] }) {
  const tipo = tipoDoDente(dente);
  const desenho = ANATOMICO[tipo];
  const doDente = marcacoesDoDente(marcacoes, dente);
  const tem = (condicao: CondicaoId) => doDente.find((marcacao) => marcacao.condicao === condicao) ?? null;
  const implante = tem("implante");
  const canal = tem("canal");
  // Prótese usa o desenho da coroa
  const coroa = tem("protese");
  const ausente = tem("ausente");
  // Bolinha na coroa quando alguma face tem marcação (o que falta fazer aparece primeiro)
  const naFace = doDente.filter((marcacao) => CONDICAO_POR_ID.get(marcacao.condicao)?.alvo === "face");
  const destaqueFace = naFace.find((marcacao) => marcacao.estado === "planejado") ?? naFace[0] ?? null;
  const aFazer = (marcacao: Marcacao) => (marcacao.estado === "planejado" ? TRACEJADO_A_FAZER : undefined);
  const tracejado = ausente ? "3 2.5" : undefined;

  return (
    <g className={cn("transition-opacity", ausente && "opacity-35")}>
      {implante ? (
        <>
          <path d="M13 34 L13 7 L18 2 L23 7 L23 34" className={cn("fill-none", COR_CONDICAO.implante.traco)} strokeWidth={2} strokeLinejoin="round" strokeDasharray={aFazer(implante)} />
          <path d="M10.5 11 H25.5 M10.5 17 H25.5 M10.5 23 H25.5 M10.5 29 H25.5" className={COR_CONDICAO.implante.traco} strokeWidth={1.8} strokeLinecap="round" strokeDasharray={aFazer(implante)} />
        </>
      ) : (
        <path d={desenho.raiz} className="fill-white/4 stroke-borda-forte transition-colors group-hover:fill-white/7" strokeWidth={1} strokeDasharray={tracejado} />
      )}
      {canal && !implante && <path d={desenho.canal} className={COR_CONDICAO.canal.traco} strokeWidth={3} strokeLinecap="round" strokeDasharray={aFazer(canal)} />}
      <path
        d={desenho.coroa}
        className={cn(
          "transition-colors",
          coroa ? cn(COR_CONDICAO.protese.traco, coroa.estado === "planejado" ? "fill-white/9" : COR_CONDICAO.protese.claro) : "fill-white/9 stroke-borda-forte group-hover:fill-white/14",
        )}
        strokeWidth={coroa ? 2 : 1}
        strokeDasharray={coroa ? aFazer(coroa) : tracejado}
      />
      {destaqueFace && (
        <circle
          cx={18}
          cy={46}
          r={3.2}
          className={cn(COR_CONDICAO[destaqueFace.condicao].traco, destaqueFace.estado === "realizado" ? COR_CONDICAO[destaqueFace.condicao].preenchimento : "fill-none")}
          strokeWidth={destaqueFace.estado === "realizado" ? 0 : 1.4}
        />
      )}
    </g>
  );
}

/** Ponto do estado: amarelo piscando (a fazer) ou verde (feito), com um halo que pulsa. */
export function PontoEstado({ x, y, estado, raio = 2.8 }: { x: number; y: number; estado: Estado; raio?: number }) {
  return (
    <g className="pointer-events-none">
      <title>{estado === "planejado" ? "Tem algo a fazer" : "Tudo feito"}</title>
      <circle
        cx={x}
        cy={y}
        r={raio}
        className={cn(
          ESTADOS[estado].preenchimento,
          "origin-center [transform-box:fill-box]",
          estado === "planejado" ? "opacity-75 motion-safe:animate-ping" : "opacity-50 motion-safe:animate-[ping_2.6s_cubic-bezier(0,0,0.2,1)_infinite]",
        )}
      />
      <circle cx={x} cy={y} r={raio} className={ESTADOS[estado].preenchimento} />
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Um dente (número + anatomia + faces + símbolos)                     */
/* ------------------------------------------------------------------ */

interface DenteProps {
  dente: number;
  x: number;
  y: number;
  selecionado: boolean;
  temNota: boolean;
  marcacoes: Marcacao[];
  ferramenta: CondicaoId | null;
  estado: Estado;
  pintando: () => boolean;
  aoComecarPintura: () => void;
  aoPintar: (dente: number, face: Face | null, inicio: boolean) => void;
  aoSelecionar: (dente: number) => void;
  aoPassar: (dente: number | null, elemento?: SVGGElement) => void;
}

function Dente(props: DenteProps) {
  const { dente, x, y, selecionado, temNota, marcacoes, ferramenta, estado, pintando, aoComecarPintura, aoPintar, aoSelecionar, aoPassar } = props;
  const superior = ehSuperior(dente);
  const doDente = marcacoesDoDente(marcacoes, dente);
  const tem = (condicao: CondicaoId) => doDente.find((marcacao) => marcacao.condicao === condicao) ?? null;
  const alvo = ferramenta !== null ? CONDICAO_POR_ID.get(ferramenta)?.alvo : null;
  // Condições do dente inteiro e procedimentos dos Serviços se marcam clicando no dente
  const pintaDente = alvo === "dente" || alvo === "livre";

  const centro = x + CELULA / 2;
  const yAnatomia = superior ? y + NUMERO : y + COROA + ESPACO;
  const yCoroa = superior ? y + NUMERO + ANATOMIA + ESPACO : y;
  const yNumero = superior ? y + 8 : y + COROA + ESPACO + ANATOMIA + 9;
  const transformaAnatomia = superior ? `translate(${centro - 18} ${yAnatomia})` : `translate(${centro - 18} ${yAnatomia + ANATOMIA}) scale(1 -1)`;

  const extracao = tem("extracao");
  // Procedimentos dos Serviços: quadradinho com "+" ao lado do número (cheio = feito, contorno = a fazer)
  const procedimentos = doDente.filter((marcacao) => marcacao.condicao === "procedimento");
  const corProcedimento = procedimentos.some((marcacao) => marcacao.estado === "planejado") ? "planejado" : procedimentos.length ? "realizado" : null;
  const corDoProcedimento = COR_CONDICAO.procedimento;

  // Estado do dente: ponto AMARELO piscando = tem algo a fazer · VERDE = tudo feito
  const comEstado = doDente.filter((marcacao) => !CONDICAO_POR_ID.get(marcacao.condicao)?.semEstado);
  const status = comEstado.some((marcacao) => marcacao.estado === "planejado") ? "planejado" : comEstado.length ? "realizado" : null;
  const corNumero = selecionado ? "fill-ouro" : doDente.length ? "fill-texto" : "fill-texto-suave";

  const topoDoDesenho = superior ? y + NUMERO : y;
  const fundoDoDesenho = superior ? y + ALTURA_FILEIRA : y + COROA + ESPACO + ANATOMIA;

  function aoApertar(evento: PointerEvent<SVGGElement>) {
    if (evento.button !== 0 || !pintaDente) return;
    evento.preventDefault();
    aoComecarPintura();
    aoPintar(dente, null, true);
  }

  function aoTeclar(evento: KeyboardEvent<SVGGElement>) {
    if (evento.key !== "Enter" && evento.key !== " ") return;
    evento.preventDefault();
    if (pintaDente) aoPintar(dente, null, true);
    aoSelecionar(dente);
  }

  return (
    <g
      role="button"
      tabIndex={0}
      aria-label={`Dente ${dente}, ${nomeDoDente(dente)}`}
      aria-pressed={selecionado}
      onClick={() => aoSelecionar(dente)}
      onPointerDown={aoApertar}
      onPointerEnter={(evento) => {
        if (pintando()) {
          if (pintaDente) aoPintar(dente, null, false);
          return;
        }
        aoPassar(dente, evento.currentTarget);
      }}
      onPointerLeave={() => aoPassar(null)}
      onFocus={(evento) => aoPassar(dente, evento.currentTarget)}
      onBlur={() => aoPassar(null)}
      onKeyDown={aoTeclar}
      className={cn("group outline-none", ferramenta ? "cursor-crosshair" : "cursor-pointer")}
    >
      {/* Fundo (hover / selecionado) */}
      <rect
        x={x + 3}
        y={y - 5}
        width={CELULA - 6}
        height={ALTURA_FILEIRA + 10}
        rx={11}
        className={cn(
          "transition-colors duration-150",
          selecionado ? "fill-ouro/10 stroke-ouro/60" : "fill-transparent stroke-transparent group-hover:fill-white/4 group-focus-visible:stroke-ouro/50",
        )}
        strokeWidth={1.2}
      />

      {/* Número */}
      <text x={centro} y={yNumero} textAnchor="middle" dominantBaseline="central" className={cn("text-[11px] font-bold tabular-nums transition-colors", corNumero)}>
        {dente}
      </text>
      {status && <PontoEstado x={x + 9} y={yNumero} estado={status} />}
      {temNota && (
        <g className="stroke-texto-suave" strokeWidth={0.9} strokeLinecap="round">
          <title>Tem observação</title>
          <rect x={x + CELULA - 12.5} y={yNumero - 4} width={7} height={8} rx={1.4} className="fill-white/8" />
          <path d={`M${x + CELULA - 10.8} ${yNumero - 1.6} H${x + CELULA - 7.2} M${x + CELULA - 10.8} ${yNumero + 0.4} H${x + CELULA - 7.2} M${x + CELULA - 10.8} ${yNumero + 2.2} H${x + CELULA - 8.6}`} />
        </g>
      )}

      {/* Procedimento dos Serviços: quadradinho com "+" ao lado das faces */}
      {corProcedimento && (
        <g>
          <title>{procedimentos.map(nomeDaMarcacao).join(" · ")}</title>
          <rect
            x={x + CELULA - 8.6}
            y={yCoroa + COROA / 2 - 3.6}
            width={7.2}
            height={7.2}
            rx={2}
            className={cn(corDoProcedimento.traco, corProcedimento === "realizado" ? corDoProcedimento.preenchimento : "fill-none")}
            strokeWidth={corProcedimento === "realizado" ? 0 : 1.1}
          />
          <path
            d={`M${x + CELULA - 5} ${yCoroa + COROA / 2 - 2} V${yCoroa + COROA / 2 + 2} M${x + CELULA - 7} ${yCoroa + COROA / 2} H${x + CELULA - 3}`}
            className={corProcedimento === "realizado" ? "stroke-white" : corDoProcedimento.traco}
            strokeWidth={1.2}
            strokeLinecap="round"
          />
        </g>
      )}

      {/* Desenho anatômico */}
      <g transform={transformaAnatomia}>
        <DenteAnatomico dente={dente} marcacoes={marcacoes} />
      </g>

      {/* As 5 faces */}
      <g transform={`translate(${centro - COROA / 2} ${yCoroa}) scale(${COROA / 36})`}>
        <Coroa
          dente={dente}
          marcacoes={marcacoes}
          ferramenta={ferramenta}
          estado={estado}
          pintando={pintando}
          aoFace={(face, inicio) => {
            if (inicio) aoComecarPintura();
            aoPintar(dente, face, inicio);
          }}
        />
      </g>

      {/* Extração: X sobre o dente inteiro */}
      {extracao && (
        <path
          d={`M${centro - 16} ${topoDoDesenho + 2} L${centro + 16} ${fundoDoDesenho - 2} M${centro + 16} ${topoDoDesenho + 2} L${centro - 16} ${fundoDoDesenho - 2}`}
          className={cn("pointer-events-none", COR_CONDICAO.extracao.traco)}
          strokeWidth={3.5}
          strokeLinecap="round"
          strokeDasharray={extracao.estado === "planejado" ? "6 4" : undefined}
        />
      )}
    </g>
  );
}

/* ------------------------------------------------------------------ */
/* Dica flutuante (passar o mouse)                                     */
/* ------------------------------------------------------------------ */

interface Dica {
  dente: number;
  x: number;
  y: number;
  embaixo: boolean;
}

function DicaDente({ dica, marcacoes, nota }: { dica: Dica; marcacoes: Marcacao[]; nota: string }) {
  const doDente = marcacoesDoDente(marcacoes, dica.dente);
  return createPortal(
    <motion.div
      initial={{ opacity: 0, y: dica.embaixo ? -4 : 4, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, transition: { duration: 0.1 } }}
      transition={{ duration: 0.14 }}
      ref={estilo({ left: dica.x, top: dica.y })}
      className={cn(
        "pointer-events-none fixed z-70 w-60 -translate-x-1/2 rounded-2xl border border-borda-forte bg-elevado/95 p-3 text-left shadow-2xl shadow-black/60 backdrop-blur-xl",
        !dica.embaixo && "-translate-y-full",
      )}
    >
      <div className="flex items-center gap-2.5">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-ouro/35 bg-ouro/10 text-[13px] font-bold text-ouro tabular-nums">{dica.dente}</span>
        <p className="text-[12.5px] leading-snug font-semibold">{nomeDoDente(dica.dente)}</p>
      </div>
      {doDente.length > 0 ? (
        <ul className="mt-2 space-y-1">
          {doDente.map((marcacao) => {
            const faces = ORDEM_FACES.filter((face) => marcacao.faces.includes(face)).map((face) => letraDaFace(face, dica.dente));
            return (
              <li key={marcacao.id} className="flex items-center gap-2 text-[12px]">
                <span className={cn("size-2 shrink-0 rounded-full", COR_CONDICAO[marcacao.condicao].ponto)} />
                <span className="truncate font-medium">{nomeDaMarcacao(marcacao)}</span>
                {faces.length > 0 && <span className="font-mono text-[11px] text-texto-suave">{faces.join("")}</span>}
                <span className={cn("ml-auto text-[10.5px] font-semibold", ESTADOS[marcacao.estado].texto)}>{ESTADOS[marcacao.estado].curto}</span>
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="mt-2 text-[11.5px] text-sucesso">Hígido — nada marcado</p>
      )}
      {nota && (
        <p className="mt-2 flex gap-1.5 border-t border-borda pt-2 text-[11.5px] text-texto-suave">
          <NotebookPen className="mt-0.5 size-3.5 shrink-0 text-ouro" />
          <span>
            <b className="font-semibold text-texto">Observação:</b> {nota}
          </span>
        </p>
      )}
    </motion.div>,
    document.body,
  );
}

/* ------------------------------------------------------------------ */
/* O mapa inteiro                                                      */
/* ------------------------------------------------------------------ */

interface MapaDentesProps {
  fileiras: FileiraDentes[];
  marcacoes: Marcacao[];
  notas: Record<string, string>;
  selecionado: number | null;
  ferramenta: CondicaoId | null;
  estado: Estado;
  aoSelecionar: (dente: number) => void;
  /** Só é chamado com uma ferramenta escolhida. */
  aoPintar: (dente: number, face: Face | null, inicio: boolean) => void;
}

/** Todos os dentes, no padrão FDI. O SVG se ajusta à largura da tela. */
export function MapaDentes({ fileiras, marcacoes, notas, selecionado, ferramenta, estado, aoSelecionar, aoPintar }: MapaDentesProps) {
  const pintandoAgora = useRef(false);
  const [dica, setDica] = useState<Dica | null>(null);

  // Soltou o botão em qualquer lugar: para de pintar
  useEffect(() => {
    const parar = () => (pintandoAgora.current = false);
    window.addEventListener("pointerup", parar);
    window.addEventListener("pointercancel", parar);
    return () => {
      window.removeEventListener("pointerup", parar);
      window.removeEventListener("pointercancel", parar);
    };
  }, []);

  const PLANO = 40;
  let cursor = 8;
  const posicoes = fileiras.map((fileira, indice) => {
    if (indice > 0) cursor += PLANO;
    const y = cursor;
    cursor += ALTURA_FILEIRA;
    return { ...fileira, y };
  });
  const yPlano = posicoes.length > 1 ? posicoes[0]!.y + ALTURA_FILEIRA + PLANO / 2 : 0;
  const altura = cursor + 10;
  const xMeio = MARGEM + 8 * CELULA + MEIO / 2;

  function passar(dente: number | null, elemento?: SVGGElement) {
    if (dente === null || !elemento) return setDica(null);
    const caixa = elemento.getBoundingClientRect();
    const embaixo = caixa.top < 240;
    setDica({ dente, x: caixa.left + caixa.width / 2, y: embaixo ? caixa.bottom + 8 : caixa.top - 8, embaixo });
  }

  return (
    <>
      <svg viewBox={`0 0 ${LARGURA} ${altura}`} className="h-auto w-full select-none" role="group" aria-label="Odontograma" onPointerLeave={() => setDica(null)}>
        <DefinicoesSvg />

        {/* Linha do meio e plano oclusal */}
        <line x1={xMeio} x2={xMeio} y1={4} y2={altura - 4} className="stroke-borda-forte" strokeDasharray="4 5" strokeWidth={1} />
        {yPlano > 0 && (
          <>
            <line x1={MARGEM} x2={LARGURA - MARGEM} y1={yPlano} y2={yPlano} className="stroke-borda-forte" strokeDasharray="4 5" strokeWidth={1} />
            {/* O contorno da cor do fundo "corta" a linha atrás do texto */}
            <text x={MARGEM + 4} y={yPlano} dominantBaseline="central" paintOrder="stroke" strokeWidth={8} className="fill-texto-apagado stroke-superficie text-[8.5px] font-semibold tracking-[0.12em] uppercase">
              Direito do paciente
            </text>
            <text
              x={LARGURA - MARGEM - 4}
              y={yPlano}
              textAnchor="end"
              dominantBaseline="central"
              paintOrder="stroke"
              strokeWidth={8}
              className="fill-texto-apagado stroke-superficie text-[8.5px] font-semibold tracking-[0.12em] uppercase"
            >
              Esquerdo do paciente
            </text>
          </>
        )}

        {posicoes.map((fileira) => (
          <g key={fileira.id}>
            {fileira.vagas.map((vaga, coluna) => {
              if (!vaga) return null;
              const x = MARGEM + coluna * CELULA + (coluna >= 8 ? MEIO : 0);
              return (
                <Dente
                  key={vaga.dente}
                  dente={vaga.dente}
                  x={x}
                  y={fileira.y}
                  selecionado={selecionado === vaga.dente}
                  temNota={Boolean(notas[String(vaga.dente)])}
                  marcacoes={marcacoes}
                  ferramenta={ferramenta}
                  estado={estado}
                  pintando={() => pintandoAgora.current}
                  aoComecarPintura={() => {
                    pintandoAgora.current = true;
                    setDica(null);
                  }}
                  aoPintar={aoPintar}
                  aoSelecionar={aoSelecionar}
                  aoPassar={(dente, elemento) => passar(dente, elemento)}
                />
              );
            })}
          </g>
        ))}
      </svg>

      <AnimatePresence>{dica && <DicaDente key={dica.dente} dica={dica} marcacoes={marcacoes} nota={notas[String(dica.dente)] ?? ""} />}</AnimatePresence>
    </>
  );
}
