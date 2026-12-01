import { useEffect, useState } from "react";

/**
 * Saudação conforme a hora ATUAL do computador:
 *   05:00 às 11:59 -> Bom dia
 *   12:00 às 17:59 -> Boa tarde
 *   18:00 às 04:59 -> Boa noite (inclui a madrugada)
 */
export function saudacaoDaHora(data = new Date()): string {
  const hora = data.getHours();
  if (hora >= 5 && hora < 12) return "Bom dia";
  if (hora >= 12 && hora < 18) return "Boa tarde";
  return "Boa noite";
}

/**
 * Mesma saudação, mas se atualiza sozinha: se a tela ficar aberta
 * e der meio-dia, "Bom dia" vira "Boa tarde" sem precisar recarregar.
 */
export function useSaudacao(): string {
  const [saudacao, setSaudacao] = useState(() => saudacaoDaHora());

  useEffect(() => {
    const atualizar = () => setSaudacao(saudacaoDaHora());

    // Confere a cada 30 segundos...
    const intervalo = window.setInterval(atualizar, 30_000);
    // ...e também quando a pessoa volta para a janela/aba
    // (o computador pode ter dormido e acordado horas depois).
    document.addEventListener("visibilitychange", atualizar);
    window.addEventListener("focus", atualizar);

    return () => {
      window.clearInterval(intervalo);
      document.removeEventListener("visibilitychange", atualizar);
      window.removeEventListener("focus", atualizar);
    };
  }, []);

  return saudacao;
}
