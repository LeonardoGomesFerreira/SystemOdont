import { useId, type KeyboardEvent } from "react";
import { cn } from "@/utils/classes";
import { centavosDoTexto, mascaraReais, textoDosCentavos } from "@/utils/dinheiro";

interface CampoReaisProps {
  valor: number;
  aoMudar: (centavos: number) => void;
  rotulo: string;
  /** Mostra o rótulo acima (senão fica só para leitor de tela). */
  rotuloVisivel?: boolean;
  tamanho?: "normal" | "grande";
  erro?: string;
  autoFocus?: boolean;
  onKeyDown?: (evento: KeyboardEvent<HTMLInputElement>) => void;
}

/** Campo de dinheiro: digita só números e ele formata (1500 → 15,00). Valor em centavos. */
export function CampoReais({ valor, aoMudar, rotulo, rotuloVisivel = false, tamanho = "normal", erro, autoFocus, onKeyDown }: CampoReaisProps) {
  const id = useId();
  const grande = tamanho === "grande";
  return (
    <div>
      <label htmlFor={id} className={rotuloVisivel ? "mb-1.5 block text-[13px] font-medium text-texto-suave" : "sr-only"}>
        {rotulo}
      </label>
      <div
        className={cn(
          "flex items-center gap-2 rounded-xl border bg-white/4 px-3.5 transition focus-within:border-ouro/50 focus-within:ring-4 focus-within:ring-ouro/10",
          grande ? "h-16 rounded-2xl" : "h-11",
          erro ? "border-perigo/60" : "border-borda-forte",
        )}
      >
        <span className={cn("font-semibold text-texto-apagado", grande ? "text-lg" : "text-[13px]")}>R$</span>
        <input
          id={id}
          inputMode="numeric"
          autoFocus={autoFocus}
          value={valor ? textoDosCentavos(valor) : ""}
          onChange={(evento) => aoMudar(centavosDoTexto(mascaraReais(evento.target.value)))}
          onKeyDown={onKeyDown}
          placeholder="0,00"
          aria-invalid={erro ? true : undefined}
          className={cn("h-full w-full min-w-0 bg-transparent font-semibold tabular-nums outline-none placeholder:text-texto-apagado", grande ? "text-[28px] tracking-tight" : "text-[14px]")}
        />
      </div>
      {erro && <p className="mt-1.5 text-[12px] font-medium text-perigo">{erro}</p>}
    </div>
  );
}
