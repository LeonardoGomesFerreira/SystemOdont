import { useCallback, useEffect, useRef, useState } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { Check, CloudOff, CloudUpload, Globe, LoaderCircle, Monitor, RefreshCw, Router, ShieldCheck, Wifi, X } from "lucide-react";
import { getAuth, onAuthStateChanged } from "firebase/auth";
import { getFirestore, waitForPendingWrites } from "firebase/firestore";
import { ehDesktop } from "@/utils/plataforma";
import { cn } from "@/utils/classes";

type Retorno = "enviando" | "pronto" | null;

const INTERVALO_TENTATIVA = 10; // segundos entre as tentativas automáticas
const RAIO_ANEL = 15.5;

/* ------------------------------------------------------------------ */
/* Ganchos                                                             */
/* ------------------------------------------------------------------ */

/** Acompanha os eventos online/offline do navegador. */
function useOnline(): boolean {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const ligar = () => setOnline(true);
    const desligar = () => setOnline(false);
    window.addEventListener("online", ligar);
    window.addEventListener("offline", desligar);
    return () => {
      window.removeEventListener("online", ligar);
      window.removeEventListener("offline", desligar);
    };
  }, []);
  return online;
}

/** Segundos desde um momento, atualizando a cada segundo. */
function useSegundosDesde(desde: number | null): number {
  const [agora, setAgora] = useState(() => Date.now());
  useEffect(() => {
    if (desde === null) return;
    const relogio = window.setInterval(() => setAgora(Date.now()), 1000);
    return () => window.clearInterval(relogio);
  }, [desde]);
  return desde === null ? 0 : Math.max(0, Math.floor((agora - desde) / 1000));
}

/** 75 -> "1 min 15 s" */
function formatarTempo(segundos: number): string {
  if (segundos < 5) return "agora";
  if (segundos < 60) return `${segundos} s`;
  const minutos = Math.floor(segundos / 60);
  if (minutos < 60) return segundos % 60 && minutos < 5 ? `${minutos} min ${segundos % 60} s` : `${minutos} min`;
  const horas = Math.floor(minutos / 60);
  return minutos % 60 ? `${horas} h ${minutos % 60} min` : `${horas} h`;
}

/** Pergunta de verdade à internet (o navegador às vezes acha que está online sem estar). */
async function temInternet(): Promise<boolean> {
  try {
    await fetch(`https://www.gstatic.com/generate_204?t=${Date.now()}`, { mode: "no-cors", cache: "no-store" });
    return true;
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/* Página "Sem conexão"                                                */
/* ------------------------------------------------------------------ */

interface PropsNo {
  icone: typeof Monitor;
  rotulo: string;
  estado: "ok" | "verificando" | "falha";
}

/** Um ponto do diagnóstico (computador, rede, internet). */
function NoDiagnostico({ icone: Icone, rotulo, estado }: PropsNo) {
  return (
    <div className="flex w-20 flex-col items-center gap-2">
      <div className="relative">
        <div
          className={cn(
            "grid size-14 place-items-center rounded-2xl border",
            estado === "ok" && "border-sucesso/35 bg-sucesso/10 text-sucesso",
            estado === "verificando" && "border-aviso/35 bg-aviso/10 text-aviso",
            estado === "falha" && "border-perigo/35 bg-perigo/10 text-perigo",
          )}
        >
          <Icone className="size-6" strokeWidth={1.8} />
        </div>
        <span
          className={cn(
            "absolute -right-1.5 -bottom-1.5 grid size-5.5 place-items-center rounded-full border-2 border-superficie text-white",
            estado === "ok" && "bg-sucesso",
            estado === "verificando" && "bg-aviso",
            estado === "falha" && "bg-perigo",
          )}
        >
          {estado === "ok" && <Check className="size-3" strokeWidth={3} />}
          {estado === "verificando" && <LoaderCircle className="size-3 animate-spin" strokeWidth={3} />}
          {estado === "falha" && <X className="size-3" strokeWidth={3} />}
        </span>
      </div>
      <span className="text-[11.5px] font-semibold text-texto-suave">{rotulo}</span>
    </div>
  );
}

interface PropsLigacao {
  quebrada: boolean;
}

/** Linha entre dois pontos: fluindo (ok) ou cortada (sem sinal). */
function Ligacao({ quebrada }: PropsLigacao) {
  return (
    <div className="relative -mt-7 h-0.5 flex-1 overflow-hidden rounded-full">
      {quebrada ? (
        <>
          <div className="absolute inset-y-0 left-0 w-[38%] rounded-full bg-perigo/40" />
          <div className="absolute inset-y-0 right-0 w-[38%] rounded-full bg-perigo/20" />
          <motion.div
            className="absolute top-1/2 left-1/2 h-3 w-0.5 -translate-1/2 rotate-25 rounded-full bg-perigo"
            animate={{ opacity: [1, 0.3, 1] }}
            transition={{ duration: 1.2, repeat: Infinity }}
          />
        </>
      ) : (
        <>
          <div className="absolute inset-0 bg-sucesso/25" />
          <motion.div
            className="absolute inset-y-0 w-1/3 rounded-full bg-linear-to-r from-transparent via-sucesso to-transparent"
            animate={{ left: ["-35%", "100%"] }}
            transition={{ duration: 1.4, repeat: Infinity, ease: "linear" }}
          />
        </>
      )}
    </div>
  );
}

interface PropsAnel {
  restante: number;
  testando: boolean;
}

/** Anel da contagem até a próxima tentativa. */
function AnelContagem({ restante, testando }: PropsAnel) {
  return (
    <span className="relative grid size-9 place-items-center">
      <svg viewBox="0 0 36 36" className="absolute inset-0 -rotate-90" aria-hidden>
        <circle cx="18" cy="18" r={RAIO_ANEL} className="fill-none stroke-white/10" strokeWidth={3} />
        {!testando && (
          <motion.circle
            key={restante === INTERVALO_TENTATIVA ? "cheio" : "contando"}
            cx="18"
            cy="18"
            r={RAIO_ANEL}
            className="fill-none stroke-ouro"
            strokeWidth={3}
            strokeLinecap="round"
            initial={{ pathLength: restante / INTERVALO_TENTATIVA }}
            animate={{ pathLength: 0 }}
            transition={{ duration: restante, ease: "linear" }}
          />
        )}
      </svg>
      {testando ? <LoaderCircle className="size-4 animate-spin text-ouro" /> : <span className="text-[12px] font-bold tabular-nums">{restante}</span>}
    </span>
  );
}

interface PropsPaginaSemConexao {
  desktop: boolean;
  desde: number | null;
}

/** Cobre a tela quando a internet é obrigatória (site, ou login no app). */
function PaginaSemConexao({ desktop, desde }: PropsPaginaSemConexao) {
  const segundos = useSegundosDesde(desde);
  const [restante, setRestante] = useState(INTERVALO_TENTATIVA);
  const [testando, setTestando] = useState(false);
  const [tentativas, setTentativas] = useState(0);

  const tentar = useCallback(async () => {
    setTestando(true);
    const voltou = await temInternet();
    setTestando(false);
    setTentativas((total) => total + 1);
    setRestante(INTERVALO_TENTATIVA);
    if (voltou) window.dispatchEvent(new Event("online"));
  }, []);

  // Contagem regressiva e tentativa automática
  useEffect(() => {
    if (testando) return;
    if (restante <= 0) {
      void tentar();
      return;
    }
    const passo = window.setTimeout(() => setRestante((valor) => valor - 1), 1000);
    return () => window.clearTimeout(passo);
  }, [restante, testando, tentar]);

  return (
    <motion.div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="titulo-sem-conexao"
      aria-describedby="texto-sem-conexao"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      className="fixed inset-0 z-9999 grid place-items-center overflow-y-auto bg-fundo/95 px-5 py-8 text-texto backdrop-blur-md"
    >
      <div aria-hidden className="pointer-events-none absolute top-1/2 left-1/2 size-140 -translate-1/2 rounded-full bg-aviso/8 blur-3xl" />
      <motion.div
        initial={{ y: 20, scale: 0.97 }}
        animate={{ y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 24 }}
        className="relative w-full max-w-lg rounded-3xl border border-borda bg-superficie/90 p-7 text-center shadow-2xl shadow-black/30 sm:p-9"
      >
        <span className="inline-flex items-center gap-1.5 rounded-full border border-aviso/30 bg-aviso/10 px-3 py-1 text-[12px] font-semibold text-aviso">
          <span className="relative flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-aviso opacity-75" />
            <span className="relative inline-flex size-2 rounded-full bg-aviso" />
          </span>
          Offline {segundos >= 5 && `há ${formatarTempo(segundos)}`}
        </span>

        <h1 id="titulo-sem-conexao" className="mt-4 text-[25px] font-extrabold tracking-tight">
          Sem conexão com a internet
        </h1>
        <p id="texto-sem-conexao" className="mx-auto mt-2 max-w-sm text-[14px] leading-relaxed text-texto-suave">
          {desktop
            ? "Para entrar na sua conta, o SystemOdont precisa de internet. Depois de entrar, ele funciona mesmo offline."
            : "A versão web precisa de internet. Assim que a conexão voltar, esta tela some sozinha e você continua de onde parou."}
        </p>

        {/* Diagnóstico */}
        <div className="mx-auto mt-7 flex max-w-sm items-center px-1" aria-label="Diagnóstico da conexão">
          <NoDiagnostico icone={Monitor} rotulo="Computador" estado="ok" />
          <Ligacao quebrada={false} />
          <NoDiagnostico icone={Router} rotulo="Rede" estado="verificando" />
          <Ligacao quebrada />
          <NoDiagnostico icone={Globe} rotulo="Internet" estado="falha" />
        </div>

        <div className="mx-auto mt-6 grid max-w-sm gap-2 text-left text-[13px] text-texto-suave sm:grid-cols-2">
          <span className="flex items-center gap-2 rounded-xl border border-borda bg-white/3 px-3 py-2.5">
            <Wifi className="size-4 shrink-0 text-ciano" /> Confira o Wi-Fi
          </span>
          <span className="flex items-center gap-2 rounded-xl border border-borda bg-white/3 px-3 py-2.5">
            <RefreshCw className="size-4 shrink-0 text-ciano" /> Reinicie o roteador
          </span>
        </div>

        {!desktop && (
          <p className="mx-auto mt-3 flex max-w-sm items-center justify-center gap-1.5 text-[12.5px] text-texto-apagado">
            <ShieldCheck className="size-3.5 text-sucesso" /> O que você já salvou não se perde
          </p>
        )}

        {/* Nova tentativa */}
        <div className="mx-auto mt-6 flex max-w-sm items-center justify-between gap-3 rounded-2xl border border-borda bg-white/3 p-2 pl-3">
          <div className="flex items-center gap-3 text-left" aria-live="polite">
            <AnelContagem restante={restante} testando={testando} />
            <div>
              <p className="text-[13px] font-semibold">{testando ? "Verificando a conexão..." : `Nova tentativa em ${restante} s`}</p>
              <p className="text-[11.5px] whitespace-nowrap text-texto-apagado">{tentativas ? `${tentativas} ${tentativas === 1 ? "tentativa" : "tentativas"} até agora` : "Automático, pode esperar"}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => void tentar()}
            disabled={testando}
            className="inline-flex h-10 shrink-0 items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-4 text-[13.5px] font-bold text-fundo shadow-lg shadow-ouro/25 transition hover:brightness-110 active:scale-[0.98] disabled:opacity-70"
          >
            <RefreshCw className={cn("size-4", testando && "animate-spin")} /> Tentar agora
          </button>
        </div>
      </motion.div>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* Faixa do app desktop                                                */
/* ------------------------------------------------------------------ */

interface PropsFaixaConexao {
  online: boolean;
  retorno: Retorno;
  desde: number | null;
  aoFechar: () => void;
}

/** Faixa do app desktop: avisa sem travar nada; depois de uns segundos vira uma pílula. */
function FaixaConexao({ online, retorno, desde, aoFechar }: PropsFaixaConexao) {
  const offline = !online;
  const segundos = useSegundosDesde(offline ? desde : null);
  const [compacta, setCompacta] = useState(false);
  const [sobMouse, setSobMouse] = useState(false);

  useEffect(() => {
    setCompacta(false);
    if (!offline) return;
    const recolher = window.setTimeout(() => setCompacta(true), 8000);
    return () => window.clearTimeout(recolher);
  }, [offline]);

  const pilula = offline && compacta && !sobMouse;

  return (
    <motion.div
      role="status"
      aria-live="polite"
      initial={{ y: -80, opacity: 0 }}
      animate={{ y: 0, opacity: 1 }}
      exit={{ y: -80, opacity: 0 }}
      transition={{ type: "spring", stiffness: 380, damping: 30 }}
      onMouseEnter={() => setSobMouse(true)}
      onMouseLeave={() => setSobMouse(false)}
      className="fixed top-3 left-1/2 z-9999 flex -translate-x-1/2 justify-center"
    >
      <motion.div
        layout
        transition={{ type: "spring", stiffness: 420, damping: 34 }}
        className={cn(
          "flex items-center gap-3 overflow-hidden border bg-superficie/95 shadow-xl shadow-black/25 backdrop-blur-xl",
          offline ? "border-aviso/35" : "border-sucesso/35",
          pilula ? "rounded-full py-1.5 pr-3.5 pl-1.5" : "w-[min(560px,calc(100vw-24px))] rounded-2xl px-4 py-3",
        )}
      >
        <motion.span
          layout
          className={cn(
            "grid shrink-0 place-items-center",
            pilula ? "size-7 rounded-full" : "size-9 rounded-xl",
            offline ? "bg-aviso/15 text-aviso" : "bg-sucesso/15 text-sucesso",
          )}
        >
          {offline ? <CloudOff className="size-4" /> : retorno === "enviando" ? <LoaderCircle className="size-4 animate-spin" /> : <CloudUpload className="size-4" />}
        </motion.span>

        {pilula ? (
          <motion.span layout="position" className="text-[12.5px] font-semibold whitespace-nowrap">
            Offline · {formatarTempo(segundos)} <span className="font-normal text-texto-apagado">· salvando no computador</span>
          </motion.span>
        ) : (
          <motion.div layout="position" className="min-w-0 flex-1">
            <p className="text-[13.5px] font-bold">
              {offline ? `Você está sem internet${segundos >= 5 ? ` há ${formatarTempo(segundos)}` : ""}` : retorno === "enviando" ? "Conexão restabelecida" : "Tudo sincronizado"}
            </p>
            <p className="text-[12.5px] leading-snug text-texto-suave">
              {offline
                ? "Pode continuar trabalhando: tudo fica salvo neste computador e é enviado quando a conexão voltar."
                : retorno === "enviando"
                  ? "Enviando para a nuvem o que você fez enquanto estava offline..."
                  : "Tudo o que você fez offline já está na nuvem."}
            </p>
          </motion.div>
        )}

        {offline && !pilula && (
          <button type="button" onClick={aoFechar} aria-label="Esconder aviso" className="grid size-7 shrink-0 place-items-center rounded-lg text-texto-apagado transition hover:bg-white/8 hover:text-texto">
            <X className="size-4" />
          </button>
        )}
      </motion.div>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* Monitor                                                             */
/* ------------------------------------------------------------------ */

/**
 * Fica de olho na internet e decide o que mostrar:
 * - site (web): sem internet → página "Sem conexão" cobrindo tudo
 * - app desktop logado: faixa discreta, o trabalho continua offline
 * - app desktop sem login: página "Sem conexão" (entrar exige internet)
 */
export default function MonitorConexao() {
  const online = useOnline();
  const desktop = ehDesktop();
  const [logado, setLogado] = useState(false);
  const [retorno, setRetorno] = useState<Retorno>(null);
  const [faixaEscondida, setFaixaEscondida] = useState(false);
  const [offlineDesde, setOfflineDesde] = useState<number | null>(() => (navigator.onLine ? null : Date.now()));
  const estavaOffline = useRef(!navigator.onLine);

  useEffect(() => onAuthStateChanged(getAuth(), (usuario) => setLogado(Boolean(usuario))), []);

  useEffect(() => {
    if (!online) {
      estavaOffline.current = true;
      setOfflineDesde((desde) => desde ?? Date.now());
      setFaixaEscondida(false);
      setRetorno(null);
      return;
    }
    setOfflineDesde(null);
    if (!estavaOffline.current) return;
    estavaOffline.current = false;
    setRetorno("enviando");
    let ativo = true;
    let sumir = 0;
    waitForPendingWrites(getFirestore())
      .catch(() => undefined)
      .then(() => {
        if (!ativo) return;
        setRetorno("pronto");
        sumir = window.setTimeout(() => setRetorno(null), 3500);
      });
    return () => {
      ativo = false;
      window.clearTimeout(sumir);
    };
  }, [online]);

  const mostrarPagina = !online && (!desktop || !logado);
  const mostrarFaixa = desktop && logado && ((!online && !faixaEscondida) || (online && retorno !== null));

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {mostrarPagina && <PaginaSemConexao key="pagina" desktop={desktop} desde={offlineDesde} />}
        {mostrarFaixa && <FaixaConexao key="faixa" online={online} retorno={retorno} desde={offlineDesde} aoFechar={() => setFaixaEscondida(true)} />}
      </AnimatePresence>
    </MotionConfig>
  );
}
