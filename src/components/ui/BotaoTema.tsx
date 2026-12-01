import { AnimatePresence, motion } from "motion/react";
import { Moon, Sun } from "lucide-react";
import { alternarTema, useTema } from "@/stores/tema.store";
import { cn } from "@/utils/classes";

const SUAVE = [0.22, 1, 0.36, 1] as const;

/**
 * Botão que troca claro ↔ escuro (fica no topo da tela).
 * O ícone mostra o que vai acontecer ao clicar: sol quando está escuro,
 * lua quando está claro — como nos outros aplicativos.
 */
export function BotaoTema({ className }: { className?: string }) {
  const escuro = useTema((estado) => estado.escuro);

  return (
    <button
      type="button"
      onClick={alternarTema}
      aria-label={escuro ? "Usar tema claro" : "Usar tema escuro"}
      title={escuro ? "Tema claro" : "Tema escuro"}
      className={cn("grid size-9 shrink-0 place-items-center overflow-hidden rounded-xl border border-borda bg-white/3 text-texto-suave transition hover:border-ouro/40 hover:text-ouro", className)}
    >
      <AnimatePresence mode="wait" initial={false}>
        <motion.span
          key={escuro ? "sol" : "lua"}
          initial={{ opacity: 0, rotate: -90, scale: 0.5, y: 6 }}
          animate={{ opacity: 1, rotate: 0, scale: 1, y: 0 }}
          exit={{ opacity: 0, rotate: 90, scale: 0.5, y: -6 }}
          transition={{ duration: 0.22, ease: SUAVE }}
          className="block"
        >
          {escuro ? <Sun className="size-4.5" /> : <Moon className="size-4.5" />}
        </motion.span>
      </AnimatePresence>
    </button>
  );
}
