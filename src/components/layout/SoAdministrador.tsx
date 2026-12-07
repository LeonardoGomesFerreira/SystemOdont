import type { ReactNode } from "react";
import { Link } from "react-router";
import { motion } from "motion/react";
import { LayoutDashboard, LockKeyhole } from "lucide-react";
import { ehAdministrador } from "@/services/consultorio.service";
import { useAuthStore } from "@/stores/auth.store";

/**
 * Protege uma tela que é só de dono e administradores (ex.: Financeiro).
 * O banco já bloqueia os dados pelas regras; aqui a pessoa vê um aviso
 * claro em vez de uma tela vazia.
 */
export function SoAdministrador({ children }: { children: ReactNode }) {
  const papel = useAuthStore((estado) => estado.consultorio?.papel);
  if (ehAdministrador(papel)) return children;

  return (
    <div className="grid min-h-[70vh] place-items-center px-6 py-12">
      <motion.div
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ type: "spring", stiffness: 260, damping: 26 }}
        className="w-full max-w-md rounded-3xl border border-borda bg-superficie/80 p-8 text-center shadow-2xl shadow-black/20"
      >
        <span className="mx-auto grid size-16 place-items-center rounded-2xl border border-ouro/30 bg-ouro/10 text-ouro">
          <LockKeyhole className="size-8" strokeWidth={1.8} />
        </span>
        <h1 className="mt-5 text-[22px] font-extrabold tracking-tight">Área do administrador</h1>
        <p className="mx-auto mt-2 max-w-sm text-[14px] leading-relaxed text-texto-suave">
          Esta parte do sistema é só para o dono e os administradores do consultório. Se precisar de acesso, fale com eles.
        </p>
        <Link
          to="/"
          className="mt-6 inline-flex h-11 items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-5 text-[14px] font-bold text-fundo shadow-lg shadow-ouro/25 transition hover:brightness-110"
        >
          <LayoutDashboard className="size-4" /> Ir para o Dashboard
        </Link>
      </motion.div>
    </div>
  );
}
