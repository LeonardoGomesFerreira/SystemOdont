import { useEffect, useId, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CircleAlert, Clock, Sparkles } from "lucide-react";
import { cn } from "@/utils/classes";
import { formatarDuracao } from "@/utils/tempo";

type Unidade = "min" | "h";

/** Duração máxima aceita: 24 horas. */
const MAXIMO_MINUTOS = 24 * 60;

/** "1,5" → 1.5 · "" → NaN */
function lerNumero(texto: string): number {
  return Number.parseFloat(texto.replace(",", "."));
}

/** Transforma o que foi digitado em minutos (ou null se estiver vazio/inválido). */
function paraMinutos(texto: string, unidade: Unidade): number | null {
  const numero = lerNumero(texto);
  if (!Number.isFinite(numero) || numero <= 0) return null;
  return Math.round(unidade === "h" ? numero * 60 : numero);
}

/** Como mostrar um valor salvo: horas inteiras viram "h", o resto fica em minutos. */
function separar(minutos: number | null): { texto: string; unidade: Unidade } {
  if (!minutos) return { texto: "", unidade: "min" };
  if (minutos % 60 === 0) return { texto: String(minutos / 60), unidade: "h" };
  return { texto: String(minutos), unidade: "min" };
}

interface CampoDuracaoProps {
  rotulo: string;
  /** Duração em minutos (null = não informada). */
  valor: number | null;
  aoMudar: (minutos: number | null) => void;
  opcional?: boolean;
  erro?: string;
}

/**
 * Campo de duração: digita o número e escolhe "min" ou "h".
 *
 * - Mostra na hora como ficou ("= 1h 30min").
 * - Ao sair do campo, arruma sozinho: 120 min vira 2 h · 1,5 h vira 90 min.
 * - Aceita vírgula nas horas (1,5 h) e só números nos minutos.
 */
export function CampoDuracao({ rotulo, valor, aoMudar, opcional, erro }: CampoDuracaoProps) {
  const id = useId();
  const inicial = separar(valor);
  const [texto, setTexto] = useState(inicial.texto);
  const [unidade, setUnidade] = useState<Unidade>(inicial.unidade);
  const [ajustado, setAjustado] = useState<string | null>(null);
  const ultimoEnviado = useRef<number | null>(valor);

  // Se o valor mudar por fora (abrir outro serviço, limpar o formulário), acompanha
  useEffect(() => {
    if (valor === ultimoEnviado.current) return;
    const novo = separar(valor);
    setTexto(novo.texto);
    setUnidade(novo.unidade);
    ultimoEnviado.current = valor;
  }, [valor]);

  // O aviso "ajustado" some sozinho
  useEffect(() => {
    if (!ajustado) return;
    const tempo = window.setTimeout(() => setAjustado(null), 2600);
    return () => window.clearTimeout(tempo);
  }, [ajustado]);

  function enviar(novoTexto: string, novaUnidade: Unidade) {
    const minutos = paraMinutos(novoTexto, novaUnidade);
    ultimoEnviado.current = minutos;
    aoMudar(minutos);
  }

  function aoDigitar(entrada: string) {
    // Minutos: só números. Horas: números e UMA vírgula (1,5).
    let limpo = unidade === "min" ? entrada.replace(/\D/g, "") : entrada.replace(/[^\d,.]/g, "").replace(".", ",");
    if (unidade === "h") {
      const [inteiro = "", ...resto] = limpo.split(",");
      limpo = resto.length ? `${inteiro},${resto.join("").slice(0, 2)}` : inteiro;
    }
    limpo = limpo.slice(0, 5);
    setTexto(limpo);
    enviar(limpo, unidade);
  }

  function trocarUnidade(nova: Unidade) {
    if (nova === unidade) return;
    // Mantém a MESMA duração ao trocar: 90 min → 1,5 h · 2 h → 120 min
    const minutos = paraMinutos(texto, unidade);
    let novoTexto = texto;
    if (minutos) {
      novoTexto = nova === "h" ? String(Math.round((minutos / 60) * 100) / 100).replace(".", ",") : String(minutos);
    }
    setUnidade(nova);
    setTexto(novoTexto);
    enviar(novoTexto, nova);
  }

  /** Ao sair do campo, deixa no formato mais natural. */
  function arrumar() {
    const minutos = paraMinutos(texto, unidade);
    if (!minutos) {
      if (texto) setTexto("");
      return;
    }
    const natural = separar(minutos);
    if (natural.texto !== texto || natural.unidade !== unidade) {
      setTexto(natural.texto);
      setUnidade(natural.unidade);
      setAjustado(`${texto} ${unidade} → ${natural.texto} ${natural.unidade}`);
    }
  }

  const minutos = paraMinutos(texto, unidade);
  const passouDoLimite = minutos !== null && minutos > MAXIMO_MINUTOS;
  const mensagemErro = erro ?? (passouDoLimite ? "A duração máxima é 24 horas." : undefined);

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-[13px] font-medium text-texto-suave">
          {rotulo}
        </label>
        {opcional && (
          <span className="rounded-full bg-white/6 px-2 py-0.5 text-[10.5px] font-medium tracking-wide text-texto-apagado">
            Opcional
          </span>
        )}
      </div>

      <div
        className={cn(
          "group flex h-[clamp(2.6rem,5.6dvh,3rem)] items-center rounded-xl border bg-white/3 transition-all duration-200 focus-within:bg-white/5 focus-within:ring-4",
          mensagemErro
            ? "border-perigo/70 focus-within:ring-perigo/15"
            : "border-borda-forte focus-within:border-ciano/70 focus-within:ring-ciano/12",
        )}
      >
        <Clock
          className={cn(
            "ml-3.5 size-4.5 shrink-0 transition-colors",
            mensagemErro ? "text-perigo" : "text-texto-apagado group-focus-within:text-ciano",
          )}
          aria-hidden
        />
        <input
          id={id}
          value={texto}
          inputMode={unidade === "h" ? "decimal" : "numeric"}
          autoComplete="off"
          placeholder={unidade === "h" ? "Ex.: 1,5" : "Ex.: 45"}
          aria-invalid={Boolean(mensagemErro)}
          onChange={(evento) => aoDigitar(evento.target.value)}
          onBlur={arrumar}
          className="h-full min-w-0 flex-1 bg-transparent px-3 text-[15px] text-texto tabular-nums outline-none placeholder:text-texto-apagado"
        />

        {/* min | h */}
        {/* Ocupa a altura toda da caixa (com uma folguinha de 4px), como parte do campo */}
        <div className="my-1 mr-1 flex shrink-0 self-stretch rounded-lg bg-black/25 p-0.5 ring-1 ring-borda" role="radiogroup" aria-label="Unidade">
          {(["min", "h"] as const).map((opcao) => (
            <button
              key={opcao}
              type="button"
              role="radio"
              aria-checked={unidade === opcao}
              onClick={() => trocarUnidade(opcao)}
              className={cn(
                "relative h-full min-w-14 rounded-md px-3 text-xs font-bold transition-colors",
                unidade === opcao ? "text-fundo" : "text-texto-suave hover:text-texto",
              )}
            >
              {unidade === opcao && (
                <motion.span
                  layoutId={`unidade-${id}`}
                  transition={{ duration: 0.22, ease: [0.22, 1, 0.36, 1] }}
                  className="absolute inset-0 rounded-md bg-ciano"
                />
              )}
              <span className="relative">{opcao === "min" ? "min" : "horas"}</span>
            </button>
          ))}
        </div>
      </div>

      {/* Linha de ajuda: erro, ajuste automático ou como ficou */}
      <div className="h-4 text-[11.5px]">
        <AnimatePresence mode="wait" initial={false}>
          {mensagemErro ? (
            <motion.p key="erro" initial={{ opacity: 0, y: -3 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex items-center gap-1.5 text-perigo" role="alert">
              <CircleAlert className="size-3.5" aria-hidden />
              {mensagemErro}
            </motion.p>
          ) : ajustado ? (
            <motion.p key="ajuste" initial={{ opacity: 0, y: -3 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} className="flex items-center gap-1.5 text-ciano">
              <Sparkles className="size-3.5" aria-hidden />
              Ajustado: {ajustado}
            </motion.p>
          ) : minutos ? (
            <motion.p key={`total-${minutos}`} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-texto-apagado">
              = <strong className="font-semibold text-texto-suave">{formatarDuracao(minutos)}</strong>
              {minutos >= 60 && minutos % 60 !== 0 && ` (${minutos} minutos)`}
            </motion.p>
          ) : (
            <motion.p key="ajuda" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="text-texto-apagado">
              Digite em minutos ou horas — 120 min vira 2 horas sozinho.
            </motion.p>
          )}
        </AnimatePresence>
      </div>
    </div>
  );
}
