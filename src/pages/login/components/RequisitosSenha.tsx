import { motion } from "motion/react";
import { Check } from "lucide-react";
import { cn } from "@/utils/classes";
import { senhaObvia } from "@/schemas/auth.schema";

interface RequisitosSenhaProps {
  senha: string;
  nome: string;
  email: string;
}

/** Lista que vai ficando verde conforme a senha cumpre cada regra. */
export function RequisitosSenha({ senha, nome, email }: RequisitosSenhaProps) {
  const itens = [
    { ok: senha.length >= 8, texto: "8 ou mais" },
    { ok: /[a-z]/.test(senha), texto: "Minúscula" },
    { ok: /[A-Z]/.test(senha), texto: "Maiúscula" },
    { ok: /\d/.test(senha), texto: "Número" },
    { ok: /[^A-Za-z0-9]/.test(senha), texto: "Símbolo" },
    { ok: senha.length > 0 && !senhaObvia(senha, nome, email), texto: "Não óbvia" },
  ];

  return (
    <ul className="grid grid-cols-3 gap-x-2 gap-y-1.5 rounded-xl border border-white/8 bg-white/3 px-3 py-2.5">
      {itens.map((item) => (
        <li
          key={item.texto}
          className={cn(
            "flex items-center gap-1.5 text-[11px] font-medium transition-colors",
            item.ok ? "text-sucesso" : "text-texto-apagado",
          )}
        >
          <motion.span
            animate={item.ok ? { scale: [1, 1.35, 1] } : { scale: 1 }}
            transition={{ duration: 0.3 }}
            className={cn("grid size-3.5 shrink-0 place-items-center rounded-full", item.ok ? "bg-sucesso/20" : "bg-white/6")}
          >
            <Check className={cn("size-2.5", item.ok ? "text-sucesso" : "text-transparent")} strokeWidth={3.5} aria-hidden />
          </motion.span>
          {item.texto}
        </li>
      ))}
    </ul>
  );
}
