import type { ReactNode } from "react";
import { Dialog } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import { X, type LucideIcon } from "lucide-react";
import { cn } from "@/utils/classes";

const SUAVE = [0.22, 1, 0.36, 1] as const;

interface ModalChatProps {
  aberto: boolean;
  aoFechar: () => void;
  icone: LucideIcon;
  titulo: string;
  subtitulo: string;
  /** Cor do ícone do cabeçalho. */
  tom?: "ouro" | "sucesso";
  largo?: boolean;
  children: ReactNode;
  rodape?: ReactNode;
}

/** Janela (modal) usada no chat: mesmo visual das outras telas do sistema. */
export function ModalChat({ aberto, aoFechar, icone: Icone, titulo, subtitulo, tom = "sucesso", largo = false, children, rodape }: ModalChatProps) {
  return (
    <Dialog.Root open={aberto} onOpenChange={(valor) => !valor && aoFechar()}>
      <AnimatePresence>
        {aberto && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }} className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm" />
            </Dialog.Overlay>
            <Dialog.Content asChild aria-describedby={undefined}>
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 14 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 8 }}
                transition={{ duration: 0.24, ease: SUAVE }}
                className={cn(
                  "fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] -translate-x-1/2 -translate-y-1/2 flex-col overflow-clip rounded-3xl border border-borda-forte bg-elevado shadow-2xl shadow-black/60",
                  largo ? "w-[min(44rem,calc(100vw-2rem))]" : "w-[min(32rem,calc(100vw-2rem))]",
                )}
              >
                <div aria-hidden className={cn("pointer-events-none absolute -top-24 -right-16 size-64 rounded-full blur-3xl", tom === "ouro" ? "bg-ouro/10" : "bg-sucesso/10")} />
                <div className="relative flex items-center gap-3 border-b border-borda px-5 py-4 sm:px-6">
                  <span className={cn("grid size-10 shrink-0 place-items-center rounded-2xl border", tom === "ouro" ? "border-ouro/30 bg-ouro/12 text-ouro" : "border-sucesso/30 bg-sucesso/12 text-sucesso")}>
                    <Icone className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <Dialog.Title className="text-lg font-semibold tracking-tight">{titulo}</Dialog.Title>
                    <p className="truncate text-xs text-texto-suave">{subtitulo}</p>
                  </div>
                  <Dialog.Close aria-label="Fechar" className="grid size-9 place-items-center rounded-xl border border-borda bg-white/3 text-texto-suave transition hover:bg-white/8 hover:text-texto">
                    <X className="size-4" />
                  </Dialog.Close>
                </div>
                <div className="relative min-h-0 flex-1 overflow-y-auto px-5 py-5 sm:px-6">{children}</div>
                {rodape && <div className="relative flex flex-wrap items-center justify-end gap-2 border-t border-borda px-5 py-4 sm:px-6">{rodape}</div>}
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

/** Botões do rodapé. */
export function BotaoModal({ children, aoClicar, principal = false, desativado = false, tipo = "button", formulario }: { children: ReactNode; aoClicar?: () => void; principal?: boolean; desativado?: boolean; tipo?: "button" | "submit"; formulario?: string }) {
  return (
    <button
      type={tipo}
      form={formulario}
      onClick={aoClicar}
      disabled={desativado}
      className={cn(
        "inline-flex h-11 items-center justify-center gap-2 rounded-xl px-5 text-[13.5px] font-semibold transition disabled:pointer-events-none disabled:opacity-50",
        principal ? "bg-linear-to-r from-ouro to-ouro-escuro text-fundo shadow-lg shadow-ouro/20 hover:brightness-110" : "border border-borda-forte bg-white/3 hover:bg-white/6",
      )}
    >
      {children}
    </button>
  );
}
