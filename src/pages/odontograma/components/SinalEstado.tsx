import { ESTADOS, type Estado } from "@/constants/odontograma";
import { cn } from "@/utils/classes";

/**
 * Ponto do estado (o mesmo do mapa): AMARELO piscando = a fazer, VERDE = feito.
 * Quem prefere menos movimento (configuração do sistema) vê o ponto parado.
 */
export function SinalEstado({ estado, className, titulo }: { estado: Estado; className?: string; titulo?: string }) {
  return (
    <span className={cn("relative inline-flex size-2 shrink-0", className)} title={titulo ?? ESTADOS[estado].rotulo}>
      <span
        className={cn(
          "absolute inset-0 rounded-full",
          ESTADOS[estado].ponto,
          estado === "planejado" ? "opacity-75 motion-safe:animate-ping" : "opacity-50 motion-safe:animate-[ping_2.6s_cubic-bezier(0,0,0.2,1)_infinite]",
        )}
      />
      <span className={cn("relative size-2 rounded-full", ESTADOS[estado].ponto)} />
    </span>
  );
}
