import { useRef, type PointerEvent, type ReactNode } from "react";
import { cn } from "@/utils/classes";

interface CartaoInterativoProps {
  children: ReactNode;
  className?: string;
}

/** Inclinação máxima do cartão, em graus. */
const GIRO_MAXIMO = 4;

/**
 * Cartão de vidro do login:
 * - inclina levemente em 3D acompanhando o mouse
 * - tem uma luz suave que segue o cursor
 * - borda com um brilho dourado/ciano girando
 *
 * O movimento usa variáveis CSS (--giro-x, --luz-x...) atualizadas aqui,
 * sem style={} no JSX.
 */
export function CartaoInterativo({ children, className }: CartaoInterativoProps) {
  const cartao = useRef<HTMLDivElement>(null);

  function aoMover(evento: PointerEvent<HTMLDivElement>) {
    const elemento = cartao.current;
    if (!elemento || evento.pointerType !== "mouse") return;
    const area = elemento.getBoundingClientRect();
    const x = (evento.clientX - area.left) / area.width;
    const y = (evento.clientY - area.top) / area.height;
    elemento.style.setProperty("--luz-x", `${(x * 100).toFixed(1)}%`);
    elemento.style.setProperty("--luz-y", `${(y * 100).toFixed(1)}%`);
    elemento.style.setProperty("--giro-x", `${((0.5 - y) * GIRO_MAXIMO).toFixed(2)}deg`);
    elemento.style.setProperty("--giro-y", `${((x - 0.5) * GIRO_MAXIMO * 1.4).toFixed(2)}deg`);
  }

  function aoSair() {
    cartao.current?.style.setProperty("--giro-x", "0deg");
    cartao.current?.style.setProperty("--giro-y", "0deg");
  }

  return (
    <div className={cn("perspective-[1400px]", className)}>
      <div
        ref={cartao}
        onPointerMove={aoMover}
        onPointerLeave={aoSair}
        className={cn(
          "group relative rounded-[1.75rem] p-px",
          "transform-[rotateX(var(--giro-x,0deg))_rotateY(var(--giro-y,0deg))] transition-transform duration-300 ease-out",
          "motion-reduce:transform-none",
        )}
      >
        {/* Borda com brilho girando */}
        <div className="absolute inset-0 animate-brilho-borda rounded-[1.75rem] bg-[conic-gradient(from_var(--angulo),transparent_0deg,var(--color-ouro)_45deg,transparent_100deg,transparent_180deg,var(--color-ciano)_225deg,transparent_285deg)] opacity-60" />

        <div className="relative isolate overflow-hidden rounded-[calc(1.75rem-1px)] bg-superficie/80 shadow-[0_30px_80px_-20px_rgb(0_0_0/0.7)] backdrop-blur-2xl">
          {/* Luz que segue o cursor */}
          <div className="pointer-events-none absolute inset-0 -z-10 bg-[radial-gradient(380px_circle_at_var(--luz-x,50%)_var(--luz-y,0%),rgb(34_211_238/0.09),transparent_65%)] opacity-0 transition-opacity duration-500 group-hover:opacity-100" />
          {/* Reflexo de vidro no topo */}
          <div className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-24 bg-linear-to-b from-white/4 to-transparent" />
          {children}
        </div>
      </div>
    </div>
  );
}
