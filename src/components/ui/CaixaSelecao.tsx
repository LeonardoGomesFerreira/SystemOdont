import { useId, type ComponentProps } from "react";
import { Check } from "lucide-react";
import { cn } from "@/utils/classes";

interface CaixaSelecaoProps extends Omit<ComponentProps<"input">, "type"> {
  rotulo: string;
  /** Esconde o texto (continua sendo lido por leitores de tela). */
  rotuloOculto?: boolean;
}

/** Caixa de seleção (checkbox) no estilo do SystemOdont. */
export function CaixaSelecao({ rotulo, rotuloOculto = false, className, ...props }: CaixaSelecaoProps) {
  const id = useId();

  return (
    <label htmlFor={id} className={cn("group flex cursor-pointer items-center gap-2.5 select-none", className)}>
      <span className="relative grid size-5 place-items-center">
        <input
          id={id}
          type="checkbox"
          className={cn(
            "peer size-5 cursor-pointer appearance-none rounded-md border border-borda-forte bg-white/4 transition-all",
            "checked:border-ouro checked:bg-ouro",
            "focus-visible:ring-4 focus-visible:ring-ciano/25 focus-visible:outline-none",
          )}
          {...props}
        />
        <Check
          className="pointer-events-none absolute size-3.5 scale-0 text-fundo transition-transform duration-200 peer-checked:scale-100"
          strokeWidth={3.5}
          aria-hidden
        />
      </span>
      <span className={cn("text-[13.5px] text-texto-suave transition-colors group-hover:text-texto", rotuloOculto && "sr-only")}>
        {rotulo}
      </span>
    </label>
  );
}
