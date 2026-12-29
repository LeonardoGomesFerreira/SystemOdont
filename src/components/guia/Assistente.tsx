/**
 * O assistente do SystemOdont: guias passo a passo por cima das telas.
 *
 *   <Assistente />   → fica no layout: roda os guias, convida no primeiro
 *                      acesso e oferece ajuda na primeira vez em cada tela
 *   <BotaoAjuda />   → o "?" do topo (ou F1): guia da tela atual
 *
 * Como funciona um guia: escurece a tela, deixa um "buraco" iluminado no
 * pedaço explicado e mostra o cartão do assistente ao lado, com o texto
 * sendo "digitado". Setas andam, Esc fecha.
 */
import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useReducedMotion } from "motion/react";
import { ArrowLeft, ArrowRight, Check, CircleHelp, Lightbulb, Sparkles, X } from "lucide-react";
import { useLocation, useNavigate } from "react-router";
import { acharAlvo, GUIA_BOAS_VINDAS, GUIA_POR_ID, guiaDaRota, type Guia } from "@/constants/guias";
import { dispensarDica, encerrarGuia, iniciarGuia, irParaPasso, marcarBoasVindasOferecida, pedirGuia, useGuia } from "@/stores/guia.store";
import { useAuthStore } from "@/stores/auth.store";
import { usePerfil } from "@/stores/perfil.store";
import { ehAdministrador } from "@/services/consultorio.service";
import { cn } from "@/utils/classes";

const SUAVE = [0.22, 1, 0.36, 1] as const;
const FOLGA = 8; // espaço em volta do pedaço iluminado
const MARGEM = 12;
const CONTA_NOVA = 3 * 86_400_000;

/* ------------------------------------------------------------------ */
/* Rosto do assistente                                                 */
/* ------------------------------------------------------------------ */

/** A "bolinha" do assistente: gradiente com brilho girando. */
export function OrbeAssistente({ tamanho = "size-10", falando = false }: { tamanho?: string; falando?: boolean }) {
  const reduzir = useReducedMotion();
  return (
    <span className={cn("relative grid shrink-0 place-items-center", tamanho)}>
      {/* Anel colorido girando — fica dentro do círculo (nada vaza para fora) */}
      <span className="absolute inset-0 overflow-hidden rounded-full">
        <motion.span
          aria-hidden
          className="absolute -inset-1/4 bg-[conic-gradient(from_0deg,var(--color-ouro),var(--color-ciano),var(--color-grafico-3),var(--color-ouro))]"
          animate={reduzir ? undefined : { rotate: 360 }}
          transition={{ duration: falando ? 2.4 : 6, repeat: Infinity, ease: "linear" }}
        />
      </span>
      <span className="absolute inset-[2px] rounded-full bg-linear-to-br from-elevado to-fundo" />
      <span className="absolute inset-[2px] rounded-full bg-[radial-gradient(circle_at_50%_35%,color-mix(in_oklab,var(--color-ouro)_22%,transparent),transparent_65%)]" />
      {/* O brilho ocupa a bolinha inteira e o ícone fica no centro exato */}
      <motion.span
        className="absolute inset-0 grid place-items-center text-ouro"
        animate={reduzir || !falando ? undefined : { scale: [1, 1.12, 1] }}
        transition={{ duration: 1.2, repeat: Infinity, ease: "easeInOut" }}
      >
        <Sparkles className="block size-[46%]" strokeWidth={2} />
      </motion.span>
    </span>
  );
}

/** Texto aparecendo como se estivesse sendo digitado (sem animação para quem pediu menos movimento). */
function useDigitando(texto: string) {
  const reduzir = useReducedMotion();
  const [mostrado, setMostrado] = useState(reduzir ? texto.length : 0);
  useEffect(() => {
    if (reduzir) {
      setMostrado(texto.length);
      return;
    }
    setMostrado(0);
    const inicio = performance.now();
    let quadro = 0;
    const passo = () => {
      const quantos = Math.min(texto.length, Math.floor((performance.now() - inicio) / 14));
      setMostrado(quantos);
      if (quantos < texto.length) quadro = requestAnimationFrame(passo);
    };
    quadro = requestAnimationFrame(passo);
    return () => cancelAnimationFrame(quadro);
  }, [texto, reduzir]);
  return { parte: texto.slice(0, mostrado), digitando: mostrado < texto.length, terminar: () => setMostrado(texto.length) };
}

/* ------------------------------------------------------------------ */
/* Posição do destaque e do cartão                                      */
/* ------------------------------------------------------------------ */

interface Caixa {
  x: number;
  y: number;
  largura: number;
  altura: number;
}

/** Acompanha o alvo na tela (rolagem, mudança de tamanho, telas que ainda estão entrando). */
function useCaixaDoAlvo(alvo: HTMLElement | null): Caixa | null {
  const [caixa, setCaixa] = useState<Caixa | null>(null);
  useEffect(() => {
    if (!alvo) {
      setCaixa(null);
      return;
    }
    let quadro = 0;
    const medir = () => {
      cancelAnimationFrame(quadro);
      quadro = requestAnimationFrame(() => {
        const r = alvo.getBoundingClientRect();
        setCaixa((atual) => {
          const nova = { x: r.left - FOLGA, y: r.top - FOLGA, largura: r.width + FOLGA * 2, altura: r.height + FOLGA * 2 };
          return atual && Math.abs(atual.x - nova.x) < 0.5 && Math.abs(atual.y - nova.y) < 0.5 && Math.abs(atual.largura - nova.largura) < 0.5 && Math.abs(atual.altura - nova.altura) < 0.5 ? atual : nova;
        });
      });
    };
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(alvo);
    window.addEventListener("resize", medir);
    window.addEventListener("scroll", medir, true);
    const relogio = window.setInterval(medir, 400);
    return () => {
      cancelAnimationFrame(quadro);
      observador.disconnect();
      window.removeEventListener("resize", medir);
      window.removeEventListener("scroll", medir, true);
      window.clearInterval(relogio);
    };
  }, [alvo]);
  return caixa;
}

function posicaoDoCartao(caixa: Caixa | null, largura: number, altura: number): { left: number; top: number } {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const limitar = (valor: number, minimo: number, maximo: number) => Math.max(minimo, Math.min(valor, Math.max(minimo, maximo)));
  if (!caixa) return { left: (vw - largura) / 2, top: limitar(vh * 0.5 - altura / 2, MARGEM, vh - altura - MARGEM) };

  const meioX = limitar(caixa.x + caixa.largura / 2 - largura / 2, MARGEM, vw - largura - MARGEM);
  const meioY = limitar(caixa.y + caixa.altura / 2 - altura / 2, MARGEM, vh - altura - MARGEM);
  const distancia = 14;
  if (caixa.y + caixa.altura + distancia + altura <= vh - MARGEM) return { left: meioX, top: caixa.y + caixa.altura + distancia };
  if (caixa.y - distancia - altura >= MARGEM) return { left: meioX, top: caixa.y - distancia - altura };
  if (caixa.x + caixa.largura + distancia + largura <= vw - MARGEM) return { left: caixa.x + caixa.largura + distancia, top: meioY };
  if (caixa.x - distancia - largura >= MARGEM) return { left: caixa.x - distancia - largura, top: meioY };
  // Alvo enorme: cartão no canto de baixo
  return { left: vw - largura - MARGEM * 2, top: vh - altura - MARGEM * 2 };
}

/* ------------------------------------------------------------------ */
/* O guia rodando                                                       */
/* ------------------------------------------------------------------ */

function CamadaGuia({ guia, passo }: { guia: Guia; passo: number }) {
  const atual = guia.passos[passo]!;
  const total = guia.passos.length;
  const ultimo = passo === total - 1;
  const [alvo, setAlvo] = useState<HTMLElement | null>(null);
  const caixa = useCaixaDoAlvo(alvo);
  const cartao = useRef<HTMLDivElement>(null);
  const [tamanho, setTamanho] = useState({ largura: 380, altura: 250 });
  const { parte, digitando, terminar } = useDigitando(atual.texto);
  const reduzir = useReducedMotion();

  // Achou o pedaço da tela? Traz para a vista.
  useEffect(() => {
    const achado = acharAlvo(atual.alvos);
    setAlvo(achado);
    achado?.scrollIntoView({ block: "center", inline: "nearest", behavior: reduzir ? "auto" : "smooth" });
  }, [guia.id, passo]);

  useLayoutEffect(() => {
    const elemento = cartao.current;
    if (!elemento) return;
    const medir = () => setTamanho({ largura: elemento.offsetWidth, altura: elemento.offsetHeight });
    medir();
    const observador = new ResizeObserver(medir);
    observador.observe(elemento);
    return () => observador.disconnect();
  }, []);

  useEffect(() => cartao.current?.focus({ preventScroll: true }), []);

  const avancar = () => (ultimo ? encerrarGuia() : irParaPasso(passo + 1));
  const voltar = () => passo > 0 && irParaPasso(passo - 1);

  // Teclado (na fase de captura: a tela de baixo não recebe as setas)
  useEffect(() => {
    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key === "Escape") encerrarGuia();
      else if (evento.key === "ArrowRight" || evento.key === "Enter") avancar();
      else if (evento.key === "ArrowLeft") voltar();
      else return;
      evento.preventDefault();
      evento.stopPropagation();
    };
    window.addEventListener("keydown", aoTeclar, true);
    return () => window.removeEventListener("keydown", aoTeclar, true);
  });

  const vw = typeof window === "undefined" ? 1200 : window.innerWidth;
  const vh = typeof window === "undefined" ? 800 : window.innerHeight;
  const buraco = caixa ?? { x: vw / 2, y: vh / 2, largura: 0, altura: 0 };
  const posicao = posicaoDoCartao(caixa, tamanho.largura, tamanho.altura);
  const mola = reduzir ? { duration: 0 } : { type: "spring" as const, stiffness: 260, damping: 30 };

  return createPortal(
    <motion.div className="fixed inset-0 z-[80]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.25 }}>
      {/* Tela escurecida com o "buraco" no pedaço explicado */}
      <svg className="absolute inset-0 size-full" aria-hidden>
        <defs>
          <mask id="mascara-guia">
            <rect width="100%" height="100%" fill="white" />
            <motion.rect fill="black" rx={14} initial={false} animate={{ x: buraco.x, y: buraco.y, width: buraco.largura, height: buraco.altura }} transition={mola} />
          </mask>
        </defs>
        <rect width="100%" height="100%" mask="url(#mascara-guia)" className="fill-[#02060f]/70" />
        {caixa && (
          <>
            <motion.rect
              rx={14}
              fill="none"
              className="stroke-ouro"
              strokeWidth={2}
              initial={false}
              animate={{ x: buraco.x, y: buraco.y, width: buraco.largura, height: buraco.altura }}
              transition={mola}
            />
            {!reduzir && (
              <motion.rect
                rx={16}
                fill="none"
                className="stroke-ouro"
                initial={false}
                animate={{ x: buraco.x - 4, y: buraco.y - 4, width: buraco.largura + 8, height: buraco.altura + 8, strokeOpacity: [0.55, 0, 0.55], strokeWidth: [2, 7, 2] }}
                transition={{ ...mola, strokeOpacity: { duration: 2, repeat: Infinity }, strokeWidth: { duration: 2, repeat: Infinity } }}
              />
            )}
          </>
        )}
      </svg>

      {/* Cartão do assistente */}
      <motion.div
        ref={cartao}
        role="dialog"
        aria-modal="true"
        aria-label={`Assistente: ${guia.titulo}`}
        tabIndex={-1}
        initial={{ opacity: 0, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1, left: posicao.left, top: posicao.top }}
        transition={{ opacity: { duration: 0.2 }, scale: { duration: 0.2 }, left: mola, top: mola }}
        className="absolute w-[min(23.75rem,calc(100vw-1.5rem))] overflow-hidden rounded-3xl border border-borda-forte bg-elevado/95 shadow-2xl shadow-black/60 outline-none backdrop-blur-xl"
      >
        <span className="pointer-events-none absolute inset-x-8 top-0 h-px bg-linear-to-r from-transparent via-ouro/70 to-transparent" />
        <div className="flex items-center gap-3 px-4 pt-4">
          <OrbeAssistente falando={digitando} />
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.14em] text-ouro uppercase">
              Assistente
            </p>
            <p className="truncate text-[11.5px] text-texto-apagado">
              {guia.titulo} · passo {passo + 1} de {total}
            </p>
          </div>
          <button type="button" onClick={encerrarGuia} aria-label="Fechar o guia (Esc)" title="Fechar (Esc)" className="grid size-8 place-items-center rounded-xl text-texto-apagado transition hover:bg-white/8 hover:text-texto">
            <X className="size-4" />
          </button>
        </div>

        <div className="px-4 pt-3 pb-1" onClick={terminar}>
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={passo} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -4 }} transition={{ duration: 0.18 }}>
              <h3 className="text-[16px] leading-snug font-semibold tracking-tight">{atual.titulo}</h3>
              <p className="mt-1.5 min-h-[3.4em] text-[13.5px] leading-relaxed text-texto-suave" aria-live="polite">
                {parte}
                {digitando && <span className="ml-0.5 inline-block h-[1em] w-[2px] translate-y-[2px] animate-pulse bg-ouro" />}
              </p>
              {atual.dica && (
                <motion.p
                  initial={{ opacity: 0 }}
                  animate={{ opacity: digitando ? 0 : 1 }}
                  className="mt-2.5 flex items-start gap-2 rounded-xl border border-ouro/20 bg-ouro/6 px-3 py-2 text-[12px] leading-relaxed text-texto-suave"
                >
                  <Lightbulb className="mt-0.5 size-3.5 shrink-0 text-ouro" />
                  {atual.dica}
                </motion.p>
              )}
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Progresso */}
        <div className="flex gap-1 px-4 pt-3" aria-hidden>
          {guia.passos.map((_, indice) => (
            <button
              key={indice}
              type="button"
              tabIndex={-1}
              onClick={() => irParaPasso(indice)}
              className={cn("h-1 flex-1 rounded-full transition-colors duration-300", indice <= passo ? "bg-ouro" : "bg-white/10 hover:bg-white/20")}
            />
          ))}
        </div>

        <div className="flex items-center gap-2 px-4 pt-3 pb-4">
          {!ultimo && (
            <button type="button" onClick={encerrarGuia} className="mr-auto rounded-lg px-1.5 py-1 text-[12px] font-semibold text-texto-apagado transition hover:text-texto">
              Pular guia
            </button>
          )}
          {ultimo && <span className="mr-auto" />}
          {passo > 0 && (
            <button
              type="button"
              onClick={voltar}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl border border-borda-forte bg-white/3 px-3 text-[13px] font-semibold text-texto-suave transition hover:bg-white/6 hover:text-texto"
            >
              <ArrowLeft className="size-4" /> Voltar
            </button>
          )}
          <button
            type="button"
            onClick={avancar}
            className="group inline-flex h-9 items-center gap-1.5 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-4 text-[13px] font-semibold text-fundo shadow-lg shadow-ouro/25 transition hover:brightness-110 active:scale-[0.98]"
          >
            {ultimo ? (
              <>
                <Check className="size-4" strokeWidth={3} /> Concluir
              </>
            ) : (
              <>
                Próximo <ArrowRight className="size-4 transition-transform group-hover:translate-x-0.5" />
              </>
            )}
          </button>
        </div>
      </motion.div>
    </motion.div>,
    document.body,
  );
}

/* ------------------------------------------------------------------ */
/* Convite do primeiro acesso                                          */
/* ------------------------------------------------------------------ */

function ConviteBoasVindas({ aoResponder }: { aoResponder: (aceitou: boolean) => void }) {
  const nome = (usePerfil((estado) => estado.nome) || "").split(" ")[0];
  return createPortal(
    <motion.div className="fixed inset-0 z-[80] grid place-items-center bg-[#02060f]/70 p-4 backdrop-blur-sm" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
      <motion.div
        role="dialog"
        aria-modal="true"
        aria-labelledby="convite-guia-titulo"
        initial={{ opacity: 0, y: 24, scale: 0.96 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: 12, scale: 0.97 }}
        transition={{ duration: 0.35, ease: SUAVE }}
        className="relative w-[min(28rem,100%)] overflow-hidden rounded-3xl border border-borda-forte bg-elevado p-7 text-center shadow-2xl shadow-black/60"
      >
        <span className="pointer-events-none absolute -top-24 left-1/2 size-64 -translate-x-1/2 rounded-full bg-ouro/12 blur-3xl" />
        <div className="relative mx-auto w-fit">
          <OrbeAssistente tamanho="size-20" falando />
        </div>
        <p className="relative mt-5 text-[11px] font-bold tracking-[0.16em] text-ouro uppercase">Assistente SystemOdont</p>
        <h2 id="convite-guia-titulo" className="relative mt-1.5 text-2xl font-bold tracking-tight">
          {nome ? `Seja bem-vindo(a), ${nome}!` : "Seja bem-vindo(a)!"}
        </h2>
        <p className="relative mt-2 text-[14px] leading-relaxed text-texto-suave">Posso te mostrar como tudo funciona? Leva menos de um minuto e você já sai sabendo onde fica cada coisa.</p>
        <div className="relative mt-6 flex flex-col gap-2">
          <button
            type="button"
            autoFocus
            onClick={() => aoResponder(true)}
            className="group inline-flex h-12 items-center justify-center gap-2 rounded-2xl bg-linear-to-r from-ouro to-ouro-escuro text-[15px] font-semibold text-fundo shadow-lg shadow-ouro/25 transition hover:brightness-110 active:scale-[0.99]"
          >
            <Sparkles className="size-4.5" /> Vamos lá
          </button>
          <button type="button" onClick={() => aoResponder(false)} className="h-11 rounded-2xl text-[14px] font-semibold text-texto-suave transition hover:bg-white/5 hover:text-texto">
            Agora não
          </button>
        </div>
        <p className="relative mt-4 text-[12px] text-texto-apagado">
          Quando quiser, é só clicar no <CircleHelp className="inline size-3.5 -translate-y-px" /> do topo, apertar F1 ou abrir Configurações › Ajuda.
        </p>
      </motion.div>
    </motion.div>,
    document.body,
  );
}

/* ------------------------------------------------------------------ */
/* Dica da primeira vez numa tela                                      */
/* ------------------------------------------------------------------ */

function DicaDaTela({ guia }: { guia: Guia }) {
  return (
    <motion.div
      role="status"
      initial={{ opacity: 0, y: 16, scale: 0.97 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, y: 10, scale: 0.97 }}
      transition={{ duration: 0.3, ease: SUAVE }}
      className="fixed bottom-5 left-1/2 z-[70] flex w-[min(30rem,calc(100vw-2rem))] -translate-x-1/2 items-center gap-3 rounded-2xl border border-borda-forte bg-elevado/95 p-3 pr-2.5 shadow-2xl shadow-black/50 backdrop-blur-xl"
    >
      <OrbeAssistente tamanho="size-9" />
      <p className="min-w-0 flex-1 text-[13px] leading-snug">
        <b className="font-semibold">Primeira vez em {guia.titulo}?</b> <span className="text-texto-suave">Posso te mostrar como funciona.</span>
      </p>
      <button
        type="button"
        onClick={() => {
          dispensarDica(guia.rota);
          pedirGuia(guia.id);
        }}
        className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl bg-ouro/12 px-3 text-[12.5px] font-semibold text-ouro transition hover:bg-ouro/20"
      >
        <Sparkles className="size-3.5" /> Me mostre
      </button>
      <button type="button" onClick={() => dispensarDica(guia.rota)} aria-label="Agora não" title="Agora não" className="grid size-8 shrink-0 place-items-center rounded-lg text-texto-apagado transition hover:bg-white/8 hover:text-texto">
        <X className="size-4" />
      </button>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* O assistente (fica no layout)                                       */
/* ------------------------------------------------------------------ */

export function Assistente() {
  const { pathname, search } = useLocation();
  const navegar = useNavigate();
  const ativo = useGuia((estado) => estado.ativo);
  const pendente = useGuia((estado) => estado.pendente);
  const vistos = useGuia((estado) => estado.vistos);
  const dicas = useGuia((estado) => estado.dicas);
  const dicasDispensadas = useGuia((estado) => estado.dicasDispensadas);
  const boasVindasOferecida = useGuia((estado) => estado.boasVindasOferecida);
  const uid = useGuia((estado) => estado.uid);
  const contaCriadaEm = useAuthStore((estado) => estado.usuario?.metadata.creationTime);
  const administrador = ehAdministrador(useAuthStore((estado) => estado.consultorio?.papel));
  const [convite, setConvite] = useState(false);
  const [dica, setDica] = useState<Guia | null>(null);

  // Pediram um guia: vai para a tela dele e começa quando ela estiver pronta
  useEffect(() => {
    if (!pendente) return;
    const guia = GUIA_POR_ID.get(pendente);
    if (!guia) return;
    if (guia.rota !== "*" && guia.rota !== pathname) {
      navegar(guia.rota);
      return;
    }
    // Espera a tela entrar (e o primeiro alvo aparecer, até 2,5 s)
    let tentativas = 0;
    const relogio = window.setInterval(() => {
      tentativas += 1;
      const primeiro = guia.passos.find((passo) => passo.alvos?.length);
      if (tentativas >= 25 || !primeiro || acharAlvo(primeiro.alvos)) {
        window.clearInterval(relogio);
        iniciarGuia(guia.id);
      }
    }, 100);
    return () => window.clearInterval(relogio);
  }, [pendente, pathname]);

  // Primeiro acesso (conta nova): convida para o passeio
  useEffect(() => {
    if (!uid || boasVindasOferecida || ativo || pendente) return;
    const criada = contaCriadaEm ? Date.parse(contaCriadaEm) : NaN;
    if (Number.isNaN(criada) || Date.now() - criada > CONTA_NOVA) {
      // Conta antiga: não convida, mas também não oferece de novo
      marcarBoasVindasOferecida();
      return;
    }
    const relogio = window.setTimeout(() => setConvite(true), 1500);
    return () => window.clearTimeout(relogio);
  }, [uid, boasVindasOferecida, contaCriadaEm]);

  // Primeira vez numa tela: oferece o guia dela (discreto, uma vez só)
  useEffect(() => {
    setDica(null);
    const guia = guiaDaRota(pathname);
    // Já está na central de ajuda: não precisa oferecer
    if (pathname === "/configuracoes" && search.includes("aba=ajuda")) return;
    if (!guia || !dicas || !boasVindasOferecida || convite || ativo || pendente) return;
    if (vistos.includes(guia.id) || dicasDispensadas.includes(guia.rota) || (guia.soAdministrador && !administrador)) return;
    const relogio = window.setTimeout(() => setDica(guia), 1400);
    return () => window.clearTimeout(relogio);
  }, [pathname, search, dicas, boasVindasOferecida, convite, ativo, pendente, vistos, dicasDispensadas]);

  // A dica some sozinha depois de um tempo
  useEffect(() => {
    if (!dica) return;
    const relogio = window.setTimeout(() => setDica(null), 12_000);
    return () => window.clearTimeout(relogio);
  }, [dica]);

  const guiaAtivo = ativo ? GUIA_POR_ID.get(ativo.id) : undefined;

  return (
    <>
      <AnimatePresence>{guiaAtivo && ativo && <CamadaGuia key={guiaAtivo.id} guia={guiaAtivo} passo={Math.min(ativo.passo, guiaAtivo.passos.length - 1)} />}</AnimatePresence>
      <AnimatePresence>
        {convite && (
          <ConviteBoasVindas
            aoResponder={(aceitou) => {
              setConvite(false);
              marcarBoasVindasOferecida();
              if (aceitou) pedirGuia(GUIA_BOAS_VINDAS.id);
            }}
          />
        )}
      </AnimatePresence>
      <AnimatePresence>{dica && !ativo && <DicaDaTela key={dica.id} guia={dica} />}</AnimatePresence>
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Botão "?" do topo                                                    */
/* ------------------------------------------------------------------ */

export function BotaoAjuda() {
  const { pathname } = useLocation();
  const navegar = useNavigate();
  const vistos = useGuia((estado) => estado.vistos);
  const guia = guiaDaRota(pathname);
  const novo = guia !== null && !vistos.includes(guia.id);

  function abrir() {
    if (guia) pedirGuia(guia.id);
    else navegar("/configuracoes?aba=ajuda");
  }

  // F1 em qualquer tela
  useEffect(() => {
    const aoTeclar = (evento: KeyboardEvent) => {
      if (evento.key !== "F1") return;
      evento.preventDefault();
      if (!useGuia.getState().ativo) abrir();
    };
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  });

  return (
    <button
      type="button"
      data-guia="ajuda"
      onClick={abrir}
      aria-label={guia ? `Ajuda: como usar ${guia.titulo} (F1)` : "Ajuda (F1)"}
      title={guia ? `Como usar esta tela — F1` : "Ajuda — F1"}
      className="relative grid size-9 shrink-0 place-items-center rounded-xl border border-borda bg-white/3 text-texto-suave transition hover:border-ouro/40 hover:text-ouro"
    >
      <CircleHelp className="size-4.5" />
      {novo && (
        <span className="absolute -top-0.5 -right-0.5 flex size-2.5">
          <span className="absolute inset-0 rounded-full bg-ouro opacity-70 motion-safe:animate-ping" />
          <span className="relative size-2.5 rounded-full border-2 border-fundo bg-ouro" />
        </span>
      )}
    </button>
  );
}
