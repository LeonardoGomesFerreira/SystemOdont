import { useId, useState, type ComponentProps, type FocusEvent, type KeyboardEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowBigUp, CircleAlert, CircleCheck, Eye, EyeOff, type LucideIcon } from "lucide-react";
import { cn } from "@/utils/classes";

interface CampoProps extends ComponentProps<"input"> {
  rotulo: string;
  icone: LucideIcon;
  /** Mensagem de erro (aparece animada embaixo do campo). */
  erro?: string;
  /** Mostra o ✓ verde quando o campo está preenchido corretamente. */
  valido?: boolean;
  /** Mostra a etiqueta "Opcional" ao lado do rótulo. */
  opcional?: boolean;
}

/**
 * Campo de texto do SystemOdont: rótulo, ícone, erro animado, ✓ de válido,
 * botão de mostrar senha e aviso de Caps Lock nos campos de senha.
 */
export function Campo({
  rotulo,
  icone: Icone,
  erro,
  valido,
  opcional,
  type = "text",
  className,
  onKeyUp,
  onBlur,
  ...props
}: CampoProps) {
  const id = useId();
  const ehSenha = type === "password";
  const [mostrarSenha, setMostrarSenha] = useState(false);
  const [capsLigado, setCapsLigado] = useState(false);

  function aoSoltarTecla(evento: KeyboardEvent<HTMLInputElement>) {
    if (ehSenha) setCapsLigado(evento.getModifierState("CapsLock"));
    onKeyUp?.(evento);
  }

  /**
   * Só valida ao sair do campo quando faz sentido.
   * NÃO mostra erro quando:
   * - o campo está vazio (a pessoa só passou por ele; o erro aparece se ela
   *   tentar ENTRAR / CONTINUAR sem preencher);
   * - a janela inteira perdeu o foco (o app abrindo, trocar de programa, Alt+Tab).
   */
  function aoSair(evento: FocusEvent<HTMLInputElement>) {
    const vazio = evento.target.value.trim() === "";
    const janelaPerdeuFoco = !document.hasFocus();
    if (vazio || janelaPerdeuFoco) return;
    onBlur?.(evento);
  }

  return (
    <div className={cn("flex flex-col gap-[clamp(0.25rem,0.8dvh,0.375rem)]", className)}>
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
          "group relative flex h-[clamp(2.6rem,5.6dvh,3rem)] items-center rounded-xl border bg-white/3 transition-all duration-200",
          "focus-within:bg-white/5 focus-within:ring-4",
          erro
            ? "border-perigo/70 focus-within:ring-perigo/15"
            : "border-borda-forte focus-within:border-ciano/70 focus-within:ring-ciano/12",
        )}
      >
        <Icone
          className={cn(
            "ml-3.5 size-4.5 shrink-0 transition-colors",
            erro ? "text-perigo" : "text-texto-apagado group-focus-within:text-ciano",
          )}
          aria-hidden
        />

        <input
          id={id}
          type={ehSenha && mostrarSenha ? "text" : type}
          aria-invalid={Boolean(erro)}
          onKeyUp={aoSoltarTecla}
          onBlur={aoSair}
          className="h-full min-w-0 flex-1 bg-transparent px-3 text-[15px] text-texto outline-none placeholder:text-texto-apagado"
          {...props}
        />

        <div className="mr-3 flex items-center gap-2">
          <AnimatePresence>
            {valido && !erro && (
              <motion.span
                initial={{ scale: 0, rotate: -90 }}
                animate={{ scale: 1, rotate: 0 }}
                exit={{ scale: 0 }}
                transition={{ type: "spring", stiffness: 500, damping: 22 }}
              >
                <CircleCheck className="size-4.5 text-sucesso" aria-hidden />
              </motion.span>
            )}
          </AnimatePresence>

          {ehSenha && (
            <button
              type="button"
              onClick={() => setMostrarSenha((atual) => !atual)}
              className="rounded-md p-1 text-texto-apagado transition-colors hover:text-texto focus-visible:text-ciano focus-visible:outline-none"
              aria-label={mostrarSenha ? "Esconder senha" : "Mostrar senha"}
              title={mostrarSenha ? "Esconder senha" : "Mostrar senha"}
            >
              {mostrarSenha ? <Eye className="size-4.5" /> : <EyeOff className="size-4.5" />}
            </button>
          )}
        </div>
      </div>

      <AnimatePresence initial={false}>
        {erro && (
          <motion.p
            key="erro"
            initial={{ opacity: 0, height: 0, y: -4 }}
            animate={{ opacity: 1, height: "auto", y: 0 }}
            exit={{ opacity: 0, height: 0, y: -4 }}
            transition={{ duration: 0.2 }}
            className="flex items-center gap-1.5 text-[12.5px] text-perigo"
            role="alert"
          >
            <CircleAlert className="size-3.5 shrink-0" aria-hidden />
            {erro}
          </motion.p>
        )}

        {!erro && ehSenha && capsLigado && (
          <motion.p
            key="caps"
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="flex items-center gap-1.5 text-[12.5px] text-aviso"
          >
            <ArrowBigUp className="size-3.5 shrink-0" aria-hidden />
            Caps Lock está ligado
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}