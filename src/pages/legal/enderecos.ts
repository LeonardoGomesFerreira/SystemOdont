/** Endereços das páginas legais (abrem com ou sem login). */
export type TipoPaginaLegal = "privacidade" | "termos";

/** Endereço → página legal (ou null se não for uma). */
export function paginaLegalDoEndereco(caminho: string): TipoPaginaLegal | null {
  const limpo = caminho.replace(/\/+$/, "");
  if (limpo === "/privacidade") return "privacidade";
  if (limpo === "/termos") return "termos";
  return null;
}
