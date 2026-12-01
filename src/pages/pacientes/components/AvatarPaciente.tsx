import { cn } from "@/utils/classes";
import { obterIniciais } from "@/utils/texto";

/** Cores do avatar: o mesmo nome sempre ganha a mesma cor. */
const CORES = [
  "from-ouro/30 to-ouro-escuro/30 text-ouro-claro ring-ouro/30",
  "from-ciano/30 to-azul/30 text-ciano ring-ciano/30",
  "from-grafico-3/30 to-grafico-3/10 text-grafico-3 ring-grafico-3/30",
  "from-sucesso/30 to-sucesso/10 text-sucesso ring-sucesso/30",
  "from-info/30 to-azul/20 text-info ring-info/30",
  "from-aviso/30 to-aviso/10 text-aviso ring-aviso/30",
  "from-perigo/25 to-perigo/10 text-perigo ring-perigo/30",
];

function corDoNome(nome: string): string {
  let soma = 0;
  for (const letra of nome.toLowerCase()) soma = (soma * 31 + letra.charCodeAt(0)) >>> 0;
  return CORES[soma % CORES.length] ?? CORES[0]!;
}

interface AvatarPacienteProps {
  nome: string;
  tamanho?: "p" | "m" | "g";
  inativo?: boolean;
  className?: string;
}

/** Bolinha com as iniciais do paciente. */
export function AvatarPaciente({ nome, tamanho = "m", inativo = false, className }: AvatarPacienteProps) {
  return (
    <span
      aria-hidden
      className={cn(
        "grid shrink-0 place-items-center rounded-xl bg-linear-to-br font-bold ring-1 transition",
        tamanho === "p" && "size-8 text-[11px]",
        tamanho === "m" && "size-10 text-xs",
        tamanho === "g" && "size-16 rounded-2xl text-xl",
        inativo ? "from-white/8 to-white/3 text-texto-apagado ring-borda grayscale" : corDoNome(nome),
        className,
      )}
    >
      {obterIniciais(nome)}
    </span>
  );
}
