import { useLayoutEffect, useRef } from "react";

/**
 * Garante que um bloco SEMPRE caiba na altura disponível, sem rolagem.
 *
 * Como funciona:
 * - "area" é o espaço disponível (ex.: a coluna do formulário);
 * - "conteudo" é o que precisa caber (ex.: o cartão de login);
 * - se o conteúdo for mais alto que a área (navegador com a janela baixa,
 *   zoom alto, barra de favoritos...), ele é reduzido na medida exata.
 *   Se couber, fica no tamanho normal (escala 1).
 *
 * A escala vai para a variável CSS --escala do conteúdo.
 * No JSX use, por exemplo: className="origin-top scale-(--escala)".
 */
export function useCaberNaTela<A extends HTMLElement, C extends HTMLElement>(margem = 8, escalaMinima = 0.6) {
  const area = useRef<A>(null);
  const conteudo = useRef<C>(null);

  useLayoutEffect(() => {
    const elArea = area.current;
    const elConteudo = conteudo.current;
    if (!elArea || !elConteudo) return;

    const ajustar = () => {
      const disponivel = elArea.clientHeight - margem;
      // offsetHeight ignora o "scale": é a altura real, sem redução
      const necessario = elConteudo.offsetHeight;
      const escala = necessario > 0 ? Math.max(escalaMinima, Math.min(1, disponivel / necessario)) : 1;
      elConteudo.style.setProperty("--escala", escala.toFixed(4));
      // O "scale" só diminui o desenho, não o espaço ocupado.
      // A margem negativa devolve a sobra, e o cartão continua centralizado.
      elConteudo.style.marginBottom = escala < 1 ? `${-(necessario * (1 - escala)).toFixed(1)}px` : "";
    };

    ajustar();
    const observador = new ResizeObserver(ajustar);
    observador.observe(elArea);
    observador.observe(elConteudo);
    return () => observador.disconnect();
  }, [margem, escalaMinima]);

  return { area, conteudo };
}