import { useEffect, useRef, useState, type DragEvent, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, ImagePlus, LoaderCircle, RotateCcw, Trash2, type LucideIcon } from "lucide-react";
import { cn } from "@/utils/classes";

const SUAVE = [0.22, 1, 0.36, 1] as const;

/** Título de cada aba. */
export function CabecalhoAba({ titulo, texto }: { titulo: string; texto: string }) {
  return (
    <div>
      <h3 className="text-lg font-semibold tracking-tight">{titulo}</h3>
      <p className="mt-0.5 text-sm text-texto-suave">{texto}</p>
    </div>
  );
}

/** Cartão de uma seção (com ícone, título e explicação curta). */
export function Secao({ icone: Icone, titulo, texto, children, extra, className }: { icone: LucideIcon; titulo: string; texto?: string; children: ReactNode; extra?: ReactNode; className?: string }) {
  return (
    <section className={cn("overflow-hidden rounded-3xl border border-borda bg-superficie/60", className)}>
      <div className="flex items-center gap-3 border-b border-borda px-4 py-3.5 sm:px-5">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-ouro/10 text-ouro">
          <Icone className="size-4.5" />
        </span>
        <div className="min-w-0 flex-1">
          <h4 className="text-sm font-semibold">{titulo}</h4>
          {texto && <p className="text-xs text-texto-suave">{texto}</p>}
        </div>
        {extra}
      </div>
      <div className="p-4 sm:p-5">{children}</div>
    </section>
  );
}

/**
 * Barra que sobe do rodapé quando há alterações não salvas.
 * Ctrl+S salva de qualquer lugar da aba.
 */
export function BarraSalvar({ visivel, salvando, aoSalvar, aoDescartar, erro }: { visivel: boolean; salvando: boolean; aoSalvar: () => void; aoDescartar: () => void; erro?: string }) {
  const salvarRef = useRef(aoSalvar);
  salvarRef.current = aoSalvar;

  useEffect(() => {
    if (!visivel) return;
    function aoTeclar(evento: KeyboardEvent) {
      if ((evento.ctrlKey || evento.metaKey) && evento.key.toLowerCase() === "s") {
        evento.preventDefault();
        salvarRef.current();
      }
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [visivel]);

  return (
    <AnimatePresence>
      {visivel && (
        <motion.div
          initial={{ opacity: 0, y: 24, scale: 0.97 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 24, scale: 0.97 }}
          transition={{ duration: 0.25, ease: SUAVE }}
          className="sticky bottom-4 z-30 mt-5 flex flex-wrap items-center gap-2 rounded-2xl border border-ouro/30 bg-elevado/95 p-2 pl-4 shadow-2xl shadow-black/60 backdrop-blur-xl"
        >
          <span className="relative mr-1 flex size-2">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-ouro opacity-60" />
            <span className="relative inline-flex size-2 rounded-full bg-ouro" />
          </span>
          <p className={cn("mr-auto text-[13px] font-semibold", erro && "text-perigo")}>{erro || "Alterações não salvas"}</p>
          <button type="button" onClick={aoDescartar} disabled={salvando} className="inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold text-texto-suave transition hover:text-texto disabled:opacity-40">
            <RotateCcw className="size-4" /> Descartar
          </button>
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={aoSalvar}
            disabled={salvando}
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-4 text-[13px] font-semibold text-fundo shadow-lg shadow-ouro/20 transition hover:brightness-110 disabled:opacity-60"
          >
            {salvando ? <LoaderCircle className="size-4 animate-spin" /> : <Check className="size-4" />} Salvar
            <kbd className="hidden rounded-md bg-fundo/15 px-1.5 py-0.5 text-[10px] font-bold sm:inline">Ctrl S</kbd>
          </motion.button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/**
 * Área para escolher imagem: clicar ou arrastar o arquivo.
 * "redonda" para foto de perfil; retangular para logo.
 */
export function CampoImagem({
  imagem,
  aoEscolher,
  aoRemover,
  redonda = false,
  rotulo,
  dica,
  vazio,
}: {
  imagem: string | null;
  aoEscolher: (arquivo: File) => void;
  aoRemover: () => void;
  redonda?: boolean;
  rotulo: string;
  dica: string;
  /** O que aparece quando não tem imagem (iniciais, ícone...). */
  vazio: ReactNode;
}) {
  const campo = useRef<HTMLInputElement>(null);
  const [arrastando, setArrastando] = useState(false);

  function soltar(evento: DragEvent) {
    evento.preventDefault();
    setArrastando(false);
    const arquivo = evento.dataTransfer.files[0];
    if (arquivo) aoEscolher(arquivo);
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <button
        type="button"
        onClick={() => campo.current?.click()}
        onDragOver={(evento) => {
          evento.preventDefault();
          setArrastando(true);
        }}
        onDragLeave={() => setArrastando(false)}
        onDrop={soltar}
        aria-label={rotulo}
        className={cn(
          "group relative grid shrink-0 place-items-center overflow-hidden border-2 border-dashed transition",
          redonda ? "size-24 rounded-3xl" : "h-24 w-40 rounded-2xl",
          arrastando ? "scale-105 border-ouro bg-ouro/10" : imagem ? "border-transparent bg-white/4" : "border-borda-forte bg-white/3 hover:border-ouro/50",
        )}
      >
        <AnimatePresence mode="wait" initial={false}>
          {imagem ? (
            <motion.img key={imagem.slice(-24)} initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} src={imagem} alt="" className={cn("size-full", redonda ? "object-cover" : "object-contain p-2")} />
          ) : (
            <motion.span key="vazio" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
              {vazio}
            </motion.span>
          )}
        </AnimatePresence>
        <span className="absolute inset-0 grid place-items-center bg-black/55 text-white opacity-0 transition-opacity group-hover:opacity-100">
          <ImagePlus className="size-5" />
        </span>
      </button>
      <div className="min-w-0 flex-1">
        <p className="text-[13.5px] font-semibold">{rotulo}</p>
        <p className="text-[12px] text-texto-apagado">{dica}</p>
        <div className="mt-2 flex flex-wrap gap-2">
          <button type="button" onClick={() => campo.current?.click()} className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-borda-forte bg-white/3 px-3 text-[12px] font-semibold transition hover:bg-white/6">
            <ImagePlus className="size-3.5" /> {imagem ? "Trocar" : "Escolher imagem"}
          </button>
          {imagem && (
            <button type="button" onClick={aoRemover} className="inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-[12px] font-semibold text-perigo transition hover:bg-perigo/10">
              <Trash2 className="size-3.5" /> Remover
            </button>
          )}
        </div>
      </div>
      <input
        ref={campo}
        type="file"
        accept="image/png,image/jpeg,image/webp"
        aria-label={rotulo}
        className="hidden"
        onChange={(evento) => {
          const arquivo = evento.target.files?.[0];
          if (arquivo) aoEscolher(arquivo);
          evento.target.value = "";
        }}
      />
    </div>
  );
}

/** Linha "rótulo: valor" usada na conta e no sobre. */
export function LinhaInfo({ icone: Icone, rotulo, valor, extra }: { icone: LucideIcon; rotulo: string; valor: ReactNode; extra?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 border-b border-borda py-3 first:pt-0 last:border-0 last:pb-0">
      <span className="grid size-9 shrink-0 place-items-center rounded-xl border border-borda bg-white/3 text-texto-suave">
        <Icone className="size-4" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="text-[11px] font-semibold tracking-wide text-texto-apagado uppercase">{rotulo}</p>
        <div className="truncate text-[13.5px]">{valor}</div>
      </div>
      {extra}
    </div>
  );
}
