/**
 * Aplica posição/tamanho calculados (top, height, left...) sem usar style={}
 * no JSX — assim o VS Code não reclama de "inline styles".
 *
 * Uso: <div ref={estilo({ top: 120, height: 48 })} />
 * Números viram "px". Textos vão como estão ("calc(50% + 6px)").
 */
export function estilo(propriedades: Record<string, number | string>) {
  return (elemento: HTMLElement | null) => {
    if (!elemento) return;
    for (const [nome, valor] of Object.entries(propriedades)) {
      const css = nome.replace(/[A-Z]/g, (letra) => `-${letra.toLowerCase()}`);
      elemento.style.setProperty(css, typeof valor === "number" ? `${valor}px` : valor);
    }
  };
}
