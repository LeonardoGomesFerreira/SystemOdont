import { IMAGENS } from "@/constants/imagens";

/**
 * Aparece por um instante enquanto o Firebase verifica se há login salvo.
 * No desktop ela fica escondida atrás da splash; na web é o que aparece.
 */
export function TelaCarregando() {
  return (
    <div className="grid min-h-full place-items-center">
      <img src={IMAGENS.logo} alt="Carregando" className="size-24 animate-pulse object-contain" />
    </div>
  );
}