import { Link, useLocation } from "react-router";
import { motion } from "motion/react";
import { ArrowLeft, Hammer, UserRound } from "lucide-react";
import { MENU_GERAL, MENU_PACIENTES } from "@/components/layout/LayoutSistema";

const SUAVE = [0.22, 1, 0.36, 1] as const;

/**
 * Tela provisória das partes do sistema que ainda vamos construir.
 * Cada uma será trocada pela tela de verdade, uma de cada vez.
 */
export function EmBrevePage() {
  const { pathname } = useLocation();
  const item = [...MENU_PACIENTES, ...MENU_GERAL].find((opcao) => opcao.rota === pathname);
  const Icone = item?.icone ?? (pathname === "/perfil" ? UserRound : Hammer);
  const titulo = item?.rotulo ?? (pathname === "/perfil" ? "Meu perfil" : "Página");

  return (
    <div className="grid min-h-[calc(100dvh-10rem)] place-items-center">
      <motion.div
        initial={{ opacity: 0, y: 16, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ duration: 0.5, ease: SUAVE }}
        className="relative w-full max-w-md overflow-hidden rounded-3xl border border-borda bg-superficie/80 p-8 text-center backdrop-blur-sm"
      >
        <div aria-hidden className="pointer-events-none absolute -top-20 left-1/2 size-56 -translate-x-1/2 rounded-full bg-ouro/12 blur-3xl" />

        <motion.span
          className="relative mx-auto grid size-16 place-items-center rounded-2xl border border-ouro/30 bg-ouro/10 text-ouro shadow-[0_0_30px_-6px_rgb(245_196_81/0.5)]"
          animate={{ y: [0, -5, 0] }}
          transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
        >
          <Icone className="size-7" />
        </motion.span>

        <h2 className="relative mt-5 text-xl font-bold tracking-tight">{titulo}</h2>
        <p className="relative mt-2 text-sm leading-relaxed text-texto-suave">
          Esta parte do SystemOdont está sendo construída. Logo, logo ela aparece aqui.
        </p>

        <span className="relative mt-5 inline-flex items-center gap-2 rounded-full border border-borda bg-white/4 px-3 py-1 text-xs font-medium text-texto-suave">
          <Hammer className="size-3.5 text-ouro" />
          Em construção
        </span>

        <div className="relative mt-6">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-xl border border-borda-forte px-4 py-2 text-sm font-semibold text-texto transition hover:border-ouro/40 hover:text-ouro"
          >
            <ArrowLeft className="size-4" />
            Voltar ao painel
          </Link>
        </div>
      </motion.div>
    </div>
  );
}
