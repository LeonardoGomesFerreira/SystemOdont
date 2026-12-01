import { AnimatePresence, motion } from "motion/react";

interface PreviaPerfilProps {
  nome: string;
  especialidade: string;
  cro: string;
}

/** Cartão que mostra, em tempo real, como o dentista vai aparecer no sistema. */
export function PreviaPerfil({ nome, especialidade, cro }: PreviaPerfilProps) {
  const iniciais =
    nome
      .trim()
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((parte) => parte[0]?.toUpperCase() ?? "")
      .join("") || "··";

  const detalhe = [especialidade.trim(), cro.trim() && `CRO ${cro.toUpperCase()}`].filter(Boolean).join(" · ");

  return (
    <div className="rounded-2xl border border-white/8 bg-white/3 p-3">
      <p className="mb-2.5 text-[10.5px] font-semibold tracking-[0.18em] text-texto-apagado uppercase">
        Assim você aparece no sistema
      </p>
      <div className="flex items-center gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-full bg-linear-to-br from-ouro to-ciano text-sm font-bold text-fundo shadow-[0_0_20px_rgb(245_196_81/0.35)]">
          {iniciais}
        </span>
        <div className="min-w-0">
          <AnimatePresence mode="wait" initial={false}>
            <motion.p
              key={nome.trim() || "vazio"}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.18 }}
              className="truncate text-sm font-semibold"
            >
              {nome.trim() || "Seu nome"}
            </motion.p>
          </AnimatePresence>
          <p className="truncate text-xs text-texto-suave">{detalhe || "Especialidade · CRO"}</p>
        </div>
      </div>
    </div>
  );
}
