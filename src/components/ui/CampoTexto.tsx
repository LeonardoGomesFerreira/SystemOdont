import { useId, type ComponentProps } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CircleAlert } from "lucide-react";
import { cn } from "@/utils/classes";

interface CampoTextoProps extends ComponentProps<"textarea"> {
  rotulo: string;
  erro?: string;
  opcional?: boolean;
  /** Mostra "12/300" quando definido. */
  limite?: number;
  /** Quantidade de caracteres digitados (para o contador). */
  tamanho?: number;
}

/** Caixa de texto de várias linhas, no mesmo estilo do <Campo>. */
export function CampoTexto({ rotulo, erro, opcional, limite, tamanho = 0, className, rows = 3, ...props }: CampoTextoProps) {
  const id = useId();
  const perto = limite !== undefined && tamanho > limite * 0.9;

  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <div className="flex items-center justify-between">
        <label htmlFor={id} className="text-[13px] font-medium text-texto-suave">
          {rotulo}
        </label>
        <div className="flex items-center gap-2">
          {limite !== undefined && (
            <span className={cn("text-[11px] tabular-nums", perto ? "text-aviso" : "text-texto-apagado")}>
              {tamanho}/{limite}
            </span>
          )}
          {opcional && (
            <span className="rounded-full bg-white/6 px-2 py-0.5 text-[10.5px] font-medium tracking-wide text-texto-apagado">
              Opcional
            </span>
          )}
        </div>
      </div>
      <textarea
        id={id}
        rows={rows}
        aria-invalid={Boolean(erro)}
        className={cn(
          "w-full resize-none rounded-xl border bg-white/3 px-3.5 py-2.5 text-[15px] text-texto transition-all outline-none placeholder:text-texto-apagado",
          "focus:bg-white/5 focus:ring-4",
          erro ? "border-perigo/70 focus:ring-perigo/15" : "border-borda-forte focus:border-ciano/70 focus:ring-ciano/12",
        )}
        {...props}
      />
      <AnimatePresence initial={false}>
        {erro && (
          <motion.p
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="flex items-center gap-1.5 text-[12.5px] text-perigo"
            role="alert"
          >
            <CircleAlert className="size-3.5 shrink-0" aria-hidden />
            {erro}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}
