import { motion } from "motion/react";
import { cn } from "@/utils/classes";
import { forcaDaSenha } from "@/schemas/auth.schema";

const NIVEIS = [
  { nome: "Muito fraca", cor: "bg-perigo", texto: "text-perigo" },
  { nome: "Muito fraca", cor: "bg-perigo", texto: "text-perigo" },
  { nome: "Fraca", cor: "bg-aviso", texto: "text-aviso" },
  { nome: "Razoável", cor: "bg-aviso", texto: "text-aviso" },
  { nome: "Boa", cor: "bg-ciano", texto: "text-ciano" },
  { nome: "Forte", cor: "bg-sucesso", texto: "text-sucesso" },
  { nome: "Muito forte", cor: "bg-sucesso", texto: "text-sucesso" },
];

/** 6 barrinhas que acendem conforme a senha fica mais forte. */
export function MedidorSenha({ senha }: { senha: string }) {
  const forca = forcaDaSenha(senha);
  const nivel = NIVEIS[forca] ?? NIVEIS[0];

  return (
    <div className="flex items-center gap-3">
      <div className="flex flex-1 gap-1">
        {[1, 2, 3, 4, 5, 6].map((barra) => (
          <span key={barra} className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/8">
            <motion.span
              className={cn("block h-full rounded-full", nivel.cor)}
              initial={false}
              animate={{ width: barra <= forca ? "100%" : "0%" }}
              transition={{ duration: 0.25 }}
            />
          </span>
        ))}
      </div>
      <span className={cn("w-20 text-right text-xs font-semibold", senha ? nivel.texto : "text-texto-apagado")}>
        {senha ? nivel.nome : "Força"}
      </span>
    </div>
  );
}
