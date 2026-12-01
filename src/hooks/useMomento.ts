import { useEffect, useState } from "react";
import { saudacaoDaHora } from "@/hooks/useSaudacao";

function dataPorExtenso(): string {
  return new Date().toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long" });
}

/**
 * Saudação ("Bom dia"...) e data por extenso ("sábado, 17 de outubro"),
 * sempre certas: confere a cada 30 s e quando a janela volta ao foco.
 */
export function useMomento() {
  const [momento, setMomento] = useState(() => saudacaoDaHora());
  const [data, setData] = useState(dataPorExtenso);

  useEffect(() => {
    const atualizar = () => {
      setMomento(saudacaoDaHora());
      setData(dataPorExtenso());
    };
    const relogio = window.setInterval(atualizar, 30_000);
    window.addEventListener("focus", atualizar);
    document.addEventListener("visibilitychange", atualizar);
    return () => {
      window.clearInterval(relogio);
      window.removeEventListener("focus", atualizar);
      document.removeEventListener("visibilitychange", atualizar);
    };
  }, []);

  return { momento, data };
}
