import { motion } from "motion/react";
import { CalendarDays, ShieldCheck, Sparkles, Wallet, type LucideIcon } from "lucide-react";
import { IMAGENS } from "@/constants/imagens";

interface Destaque {
  icone: LucideIcon;
  titulo: string;
  texto: string;
}

const DESTAQUES: Destaque[] = [
  { icone: CalendarDays, titulo: "Agenda inteligente", texto: "Consultas, retornos e lembretes" },
  { icone: Sparkles, titulo: "Odontograma interativo", texto: "Planos de tratamento visuais" },
  { icone: Wallet, titulo: "Financeiro completo", texto: "Orçamentos, parcelas e caixa" },
  { icone: ShieldCheck, titulo: "Dados protegidos", texto: "Cada clínica vê só os seus" },
];

const SUAVE = [0.22, 1, 0.36, 1] as const;

/** Lado esquerdo do login (só em telas grandes): marca, frase e destaques. */
export function PainelApresentacao() {
  return (
    <aside className="hidden min-h-0 flex-col justify-between lg:flex">
      {/* Marca */}
      <motion.div
        className="flex items-center gap-4"
        initial={{ opacity: 0, y: -14 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.2, duration: 0.8, ease: SUAVE }}
      >
        <img
          src={IMAGENS.logo}
          alt=""
          className="size-[clamp(4.5rem,11dvh,7rem)] animate-flutuar object-contain drop-shadow-[0_0_22px_rgb(245_196_81/0.55)]"
        />
        <div>
          <p className="text-[clamp(1.75rem,3.6dvh,2.25rem)] leading-none font-bold tracking-tight">
            System<span className="bg-linear-to-r from-ouro via-ouro-claro to-ciano bg-clip-text text-transparent">Odont</span>
          </p>
          <p className="mt-2 text-[11px] font-semibold tracking-[0.28em] text-texto-suave uppercase">
            Gestão odontológica inteligente
          </p>
        </div>
      </motion.div>

      {/* Frase + destaques */}
      <div className="max-w-xl">
        <motion.h2
          className="text-[clamp(2rem,5.2dvh,3.4rem)] leading-[1.08] font-bold tracking-tight text-balance drop-shadow-[0_4px_24px_rgb(0_0_0/0.6)]"
          initial={{ opacity: 0, y: 24, filter: "blur(10px)" }}
          animate={{ opacity: 1, y: 0, filter: "blur(0px)" }}
          transition={{ delay: 0.45, duration: 0.9, ease: SUAVE }}
        >
          Sua clínica,{" "}
          <span className="bg-linear-to-r from-ouro via-ouro-claro to-ciano bg-clip-text text-transparent">organizada</span> do
          primeiro sorriso ao último retorno.
        </motion.h2>

        <motion.p
          className="mt-[clamp(0.75rem,2dvh,1.25rem)] max-w-md text-[clamp(0.9rem,1.9dvh,1.05rem)] leading-relaxed text-texto-suave"
          initial={{ opacity: 0, y: 16 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.65, duration: 0.8, ease: SUAVE }}
        >
          Agenda, prontuário, odontograma e financeiro conectados, atualizando em tempo real para toda a equipe.
        </motion.p>

        <motion.ul
          className="mt-[clamp(1rem,3.4dvh,2.25rem)] grid grid-cols-2 gap-[clamp(0.5rem,1.4dvh,0.75rem)]"
          initial="oculto"
          animate="visivel"
          variants={{ visivel: { transition: { staggerChildren: 0.08, delayChildren: 0.85 } } }}
        >
          {DESTAQUES.map(({ icone: Icone, titulo, texto }) => (
            <motion.li
              key={titulo}
              className="flex items-center gap-3 rounded-2xl border border-white/8 bg-fundo/45 p-[clamp(0.6rem,1.6dvh,0.9rem)] backdrop-blur-md transition-colors hover:border-ouro/30 hover:bg-fundo/60"
              variants={{
                oculto: { opacity: 0, y: 14 },
                visivel: { opacity: 1, y: 0, transition: { duration: 0.5, ease: SUAVE } },
              }}
            >
              <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-linear-to-br from-ouro/25 to-ciano/20 ring-1 ring-white/10">
                <Icone className="size-[1.15rem] text-ouro-claro" aria-hidden />
              </span>
              <span className="min-w-0">
                <span className="block truncate text-sm font-semibold">{titulo}</span>
                <span className="block truncate text-xs text-texto-suave">{texto}</span>
              </span>
            </motion.li>
          ))}
        </motion.ul>
      </div>
    </aside>
  );
}
