import type { ComponentProps } from "react";
import { LoaderCircle } from "lucide-react";
import { cn } from "@/utils/classes";

type Variante = "primario" | "secundario" | "fantasma";

interface BotaoProps extends ComponentProps<"button"> {
  variante?: Variante;
  /** Mostra o "girando" e bloqueia cliques. */
  carregando?: boolean;
}

const ESTILOS: Record<Variante, string> = {
  // Dourado da marca, com brilho que passa por cima ao passar o mouse
  primario: cn(
    "bg-linear-to-r from-ouro via-ouro-claro to-ouro text-fundo font-semibold",
    "shadow-[0_8px_30px_-8px_rgb(245_196_81/0.55)] hover:shadow-[0_10px_36px_-6px_rgb(245_196_81/0.7)]",
    "bg-size-[200%_100%] bg-left hover:bg-right",
  ),
  // Vidro escuro com borda
  secundario: "border border-borda-forte bg-white/4 text-texto hover:border-white/25 hover:bg-white/8",
  // Só o texto
  fantasma: "text-texto-suave hover:bg-white/5 hover:text-texto",
};

export function Botao({ variante = "primario", carregando = false, disabled, className, children, ...props }: BotaoProps) {
  return (
    <button
      disabled={disabled || carregando}
      aria-busy={carregando}
      className={cn(
        "relative inline-flex h-[clamp(2.6rem,5.6dvh,3rem)] items-center justify-center gap-2.5 rounded-xl px-5 text-[15px]",
        "transition-all duration-300 select-none",
        "focus-visible:ring-4 focus-visible:ring-ciano/30 focus-visible:outline-none",
        "active:scale-[0.98] disabled:pointer-events-none disabled:opacity-60",
        ESTILOS[variante],
        className,
      )}
      {...props}
    >
      {carregando && <LoaderCircle className="size-4.5 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}
