import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Cookie } from "lucide-react";
import { ehWeb } from "@/utils/plataforma";

const CHAVE = "systemodont:aviso-cookies";

function jaViu(): boolean {
  try {
    return localStorage.getItem(CHAVE) === "1";
  } catch {
    return true;
  }
}

/**
 * Aviso de cookies (só no site). O SystemOdont usa apenas armazenamento
 * essencial (login, tema, uso sem internet) — sem propaganda nem rastreamento.
 */
export function AvisoCookies() {
  const [visivel, setVisivel] = useState(() => ehWeb() && !jaViu());

  function entendi() {
    try {
      localStorage.setItem(CHAVE, "1");
    } catch {
      /* segue */
    }
    setVisivel(false);
  }

  return (
    <AnimatePresence>
      {visivel && (
        <motion.div
          role="region"
          aria-label="Aviso de cookies"
          initial={{ opacity: 0, y: 24 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: 24 }}
          transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1], delay: 0.8 }}
          className="fixed bottom-4 left-4 z-[80] flex w-[min(26rem,calc(100vw-2rem))] items-start gap-3 rounded-2xl border border-borda-forte bg-elevado/95 p-4 shadow-2xl shadow-black/50 backdrop-blur-xl"
        >
          <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ouro/12 text-ouro">
            <Cookie className="size-5" />
          </span>
          <div className="min-w-0 flex-1">
            <p className="text-[13px] font-semibold">Só o essencial</p>
            <p className="mt-0.5 text-[12px] leading-relaxed text-texto-suave">
              Usamos apenas o armazenamento necessário para o login, suas preferências e o uso sem internet. Nada de propaganda ou rastreamento.{" "}
              <a href="/privacidade" className="font-semibold text-ouro-claro underline underline-offset-2">
                Política de Privacidade
              </a>
            </p>
            <button type="button" onClick={entendi} className="mt-2.5 h-8 rounded-lg bg-linear-to-r from-ouro to-ouro-escuro px-4 text-[12.5px] font-bold text-fundo transition hover:brightness-110">
              Entendi
            </button>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
