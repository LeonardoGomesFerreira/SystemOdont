/**
 * Motor das folhas em PDF do SystemOdont (orçamento, receita, atestado...).
 *
 * Gera um PDF de verdade (texto nítido, arquivo pequeno), pronto para
 * baixar, imprimir ou mandar no WhatsApp. Tudo em milímetros, folha A4.
 *
 * Cada folha tem:
 *   - cabeçalho com a logo e os dados da clínica (Configurações → Clínica)
 *   - título do documento
 *   - rodapé com contatos e "Página 1 de 2"
 */
import { jsPDF } from "jspdf";
import type { Assinatura } from "@/pages/orcamentos/documento";

export const A4 = { largura: 210, altura: 297, margem: 18 } as const;
export const UTIL = A4.largura - A4.margem * 2;

type Cor = [number, number, number];
export const CORES = {
  tinta: [15, 23, 42] as Cor,
  suave: [71, 85, 105] as Cor,
  apagado: [120, 132, 150] as Cor,
  linha: [222, 228, 236] as Cor,
  caixa: [246, 248, 251] as Cor,
  ouro: [176, 132, 26] as Cor,
  ouroFundo: [251, 246, 233] as Cor,
  verde: [5, 120, 87] as Cor,
  perigo: [196, 32, 32] as Cor,
};

/** Altura de uma linha de texto (mm) para um tamanho de fonte (pt). */
export const alturaLinha = (tamanho: number, folga = 1.38) => tamanho * 0.3528 * folga;

/*
 * A fonte padrão do PDF (Helvetica) entende português (á, ç, ã, º...),
 * mas não emojis e alguns símbolos. Trocamos o que ela não sabe desenhar.
 */
const EXTRAS = new Set("€‚ƒ„…†‡ˆ‰Š‹ŒŽ‘’“”•–—˜™š›œžŸ");
export function limpar(texto: string): string {
  return texto
    .replace(/[−‒]/g, "-")
    .replace(/[→⇒➜]/g, "->")
    .replace(/[✓✔]/g, "OK")
    .replace(/ /g, " ")
    .replace(/\r\n/g, "\n")
    .split("")
    .filter((letra) => letra === "\n" || (letra.charCodeAt(0) >= 32 && letra.charCodeAt(0) <= 0xff) || EXTRAS.has(letra))
    .join("");
}

/** "PR-12345" → "CRO-PR 12345". */
export function formatarCro(cro: string): string {
  const limpo = cro.trim();
  if (!limpo) return "";
  const partes = limpo.match(/^([A-Za-z]{2})\s*[-/ ]\s*(\d+)$/);
  return partes ? `CRO-${partes[1]!.toUpperCase()} ${partes[2]}` : /^cro/i.test(limpo) ? limpo : `CRO ${limpo}`;
}

const MESES = ["janeiro", "fevereiro", "março", "abril", "maio", "junho", "julho", "agosto", "setembro", "outubro", "novembro", "dezembro"];

/** "2026-11-30" → "30 de novembro de 2026" */
export function dataPorExtenso(iso: string): string {
  const [ano, mes, dia] = iso.split("-").map(Number);
  if (!ano || !mes || !dia) return "";
  return `${dia} de ${MESES[mes - 1]} de ${ano}`;
}

/** Logo em PNG (o PDF não aceita WebP) com o tamanho original. */
async function prepararLogo(origem: string | null | undefined): Promise<{ dados: string; largura: number; altura: number } | null> {
  if (!origem) return null;
  try {
    const imagem = new Image();
    imagem.crossOrigin = "anonymous";
    await new Promise<void>((pronto, falhou) => {
      imagem.onload = () => pronto();
      imagem.onerror = () => falhou(new Error("logo"));
      imagem.src = origem;
    });
    const tela = document.createElement("canvas");
    const escala = Math.min(1, 600 / Math.max(imagem.naturalWidth, imagem.naturalHeight));
    tela.width = Math.max(1, Math.round(imagem.naturalWidth * escala));
    tela.height = Math.max(1, Math.round(imagem.naturalHeight * escala));
    tela.getContext("2d")?.drawImage(imagem, 0, 0, tela.width, tela.height);
    return { dados: tela.toDataURL("image/png"), largura: tela.width, altura: tela.height };
  } catch {
    return null;
  }
}

export interface OpcoesFolha {
  /** Título grande ("RECEITUÁRIO", "ORÇAMENTO"...). */
  titulo: string;
  /** Linha pequena embaixo do título. */
  subtitulo?: string;
  /** Nome do arquivo e do PDF. */
  nomeDocumento: string;
}

export class Folha {
  readonly doc: jsPDF;
  y: number = A4.margem;
  private logo: Awaited<ReturnType<typeof prepararLogo>> = null;

  private constructor(
    readonly assinatura: Assinatura,
    readonly opcoes: OpcoesFolha,
  ) {
    this.doc = new jsPDF({ unit: "mm", format: "a4", compress: true });
    this.doc.setProperties({
      title: limpar(opcoes.nomeDocumento),
      author: limpar(assinatura.clinica || assinatura.profissional || "SystemOdont"),
      creator: "SystemOdont",
    });
  }

  static async criar(assinatura: Assinatura, opcoes: OpcoesFolha): Promise<Folha> {
    const folha = new Folha(assinatura, opcoes);
    folha.logo = await prepararLogo(assinatura.logo);
    folha.cabecalho();
    return folha;
  }

  /* ---------- Básico ---------- */

  fonte(tamanho: number, estilo: "normal" | "bold" | "italic" | "bolditalic" = "normal", cor: Cor = CORES.tinta) {
    this.doc.setFont("helvetica", estilo);
    this.doc.setFontSize(tamanho);
    this.doc.setTextColor(...cor);
  }

  texto(conteudo: string, x: number, y: number, opcoes?: Parameters<jsPDF["text"]>[3]) {
    this.doc.text(limpar(conteudo), x, y, { baseline: "top", ...opcoes });
  }

  quebrar(conteudo: string, largura: number): string[] {
    return this.doc.splitTextToSize(limpar(conteudo), largura) as string[];
  }

  linhaHorizontal(y = this.y, cor: Cor = CORES.linha, espessura = 0.25, x1 = A4.margem, x2 = A4.largura - A4.margem) {
    this.doc.setDrawColor(...cor);
    this.doc.setLineWidth(espessura);
    this.doc.line(x1, y, x2, y);
  }

  /** Pula para a próxima folha se não couber `altura` mm (deixa espaço para o rodapé). */
  garantir(altura: number) {
    if (this.y + altura <= A4.altura - 22) return;
    this.doc.addPage();
    this.y = A4.margem;
    this.cabecalho(true);
  }

  /** Começa outra folha com o cabeçalho completo (ex.: 2ª via da receita). */
  novaFolha(opcoes?: Partial<OpcoesFolha>) {
    if (opcoes) Object.assign(this.opcoes, opcoes);
    this.doc.addPage();
    this.y = A4.margem;
    this.cabecalho();
  }

  /* ---------- Cabeçalho ---------- */

  private cabecalho(compacto = false) {
    const { assinatura, opcoes } = this;
    const x0 = A4.margem;
    let x = x0;
    const topo = A4.margem - 4;

    // Logo (até 24 mm de altura e 40 de largura), centralizada na altura do cabeçalho
    const alturaCabecalho = 24;
    if (this.logo && !compacto) {
      const proporcao = this.logo.largura / this.logo.altura;
      let altura = alturaCabecalho;
      let largura = altura * proporcao;
      if (largura > 40) {
        largura = 40;
        altura = largura / proporcao;
      }
      this.doc.addImage(this.logo.dados, "PNG", x, topo + (alturaCabecalho - altura) / 2, largura, altura);
      x += largura + 6;
    }
    const larguraTexto = A4.largura - A4.margem - x;

    const temClinica = Boolean(assinatura.clinica?.trim());
    const nomeGrande = temClinica ? assinatura.clinica : assinatura.profissional || "Clínica odontológica";

    if (compacto) {
      this.fonte(10, "bold");
      this.texto(nomeGrande, x, topo);
      this.fonte(8, "normal", CORES.apagado);
      this.texto(opcoes.titulo, A4.largura - A4.margem, topo + 0.6, { align: "right" });
      this.y = topo + 6;
    } else {
      let y = topo;
      // 1. Nome da clínica (ou do profissional, se não tiver clínica)
      this.fonte(15, "bold");
      this.texto(nomeGrande, x, y, { maxWidth: larguraTexto });
      y += 7.2;

      // 2. "Dra. Ana Souza" em destaque + profissão, CRO e especialidade
      const profissao = assinatura.profissao || "Cirurgião-Dentista";
      const detalhes = [profissao, formatarCro(assinatura.cro), assinatura.especialidade].filter(Boolean).join(" · ");
      if (temClinica && assinatura.profissional) {
        this.fonte(10.5, "bold", CORES.ouro);
        this.texto(assinatura.profissional, x, y, { maxWidth: larguraTexto });
        y += 4.8;
      }
      this.fonte(8.4, "normal", CORES.suave);
      this.texto(detalhes, x, y, { maxWidth: larguraTexto });
      y += 4.6;

      // 3. Endereço e contatos
      this.fonte(7.9, "normal", CORES.apagado);
      const contatos = [assinatura.telefone, assinatura.email, assinatura.cnpj && `CNPJ ${assinatura.cnpj}`].filter(Boolean).join(" · ");
      for (const linha of [assinatura.endereco ?? "", contatos].filter(Boolean)) {
        this.texto(linha, x, y, { maxWidth: larguraTexto });
        y += 3.8;
      }
      this.y = Math.max(topo + alturaCabecalho, y) + 3;
    }

    // Faixa dourada
    this.doc.setFillColor(...CORES.ouro);
    this.doc.rect(x0, this.y, UTIL, 0.8, "F");
    this.y += compacto ? 5 : 7;

    if (!compacto) this.tituloDocumento();
  }

  private tituloDocumento() {
    const { titulo, subtitulo } = this.opcoes;
    this.fonte(15, "bold");
    this.doc.setCharSpace(0.6);
    this.texto(titulo.toUpperCase(), A4.largura / 2, this.y, { align: "center" });
    this.doc.setCharSpace(0);
    this.y += 7.5;
    if (subtitulo) {
      this.fonte(8.5, "normal", CORES.apagado);
      this.texto(subtitulo, A4.largura / 2, this.y, { align: "center" });
      this.y += 5;
    }
    this.y += 3;
  }

  /* ---------- Blocos prontos ---------- */

  /** Caixa cinza com "Rótulo: valor" em colunas (dados do paciente). */
  caixaDados(campos: [string, string][], colunas = 2) {
    const visiveis = campos.filter(([, valor]) => valor.trim());
    if (visiveis.length === 0) return;
    const larguraColuna = (UTIL - 8) / colunas;
    const linhasDeCampos = Math.ceil(visiveis.length / colunas);
    const altura = 5 + linhasDeCampos * 9.2;
    this.garantir(altura + 4);
    this.doc.setFillColor(...CORES.caixa);
    this.doc.setDrawColor(...CORES.linha);
    this.doc.setLineWidth(0.25);
    this.doc.roundedRect(A4.margem, this.y, UTIL, altura, 2.2, 2.2, "FD");
    visiveis.forEach(([rotulo, valor], indice) => {
      const coluna = indice % colunas;
      const linha = Math.floor(indice / colunas);
      const x = A4.margem + 4 + coluna * larguraColuna;
      const y = this.y + 3.2 + linha * 9.2;
      this.fonte(6.8, "bold", CORES.apagado);
      this.doc.setCharSpace(0.3);
      this.texto(rotulo.toUpperCase(), x, y);
      this.doc.setCharSpace(0);
      this.fonte(9.5, "normal");
      const [primeira = ""] = this.quebrar(valor, larguraColuna - 4);
      this.texto(primeira, x, y + 3.4);
    });
    this.y += altura + 6;
  }

  /** Título de seção pequeno, com linha. */
  secao(titulo: string) {
    this.garantir(12);
    this.fonte(8, "bold", CORES.ouro);
    this.doc.setCharSpace(0.5);
    this.texto(titulo.toUpperCase(), A4.margem, this.y);
    this.doc.setCharSpace(0);
    this.y += 4.2;
    this.linhaHorizontal(this.y, CORES.linha);
    this.y += 3.5;
  }

  /** Parágrafo com quebra de linha (justificado por padrão). */
  paragrafo(conteudo: string, { tamanho = 11, estilo = "normal" as "normal" | "bold" | "italic", cor = CORES.tinta, alinhar = "justify" as "left" | "justify" | "center", folga = 1.6, recuo = 0 } = {}) {
    this.fonte(tamanho, estilo, cor);
    const altura = alturaLinha(tamanho, folga);
    for (const bloco of conteudo.split("\n")) {
      const linhas = this.quebrar(bloco || " ", UTIL - recuo);
      linhas.forEach((linha, indice) => {
        this.garantir(altura);
        const ultima = indice === linhas.length - 1;
        const x = alinhar === "center" ? A4.largura / 2 : A4.margem + recuo;
        this.texto(linha, x, this.y, alinhar === "justify" && !ultima ? { align: "justify", maxWidth: UTIL - recuo } : { align: alinhar === "center" ? "center" : "left" });
        this.y += altura;
      });
    }
  }

  /** Local e data: "Curitiba, 30 de novembro de 2026." */
  localEData(iso: string, alinhar: "left" | "right" | "center" = "right") {
    const cidade = this.assinatura.cidade?.trim();
    const texto = `${cidade ? `${cidade}${this.assinatura.uf ? `/${this.assinatura.uf}` : ""}, ` : ""}${dataPorExtenso(iso)}.`;
    this.garantir(8);
    this.fonte(10, "normal", CORES.suave);
    const x = alinhar === "right" ? A4.largura - A4.margem : alinhar === "center" ? A4.largura / 2 : A4.margem;
    this.texto(texto, x, this.y, { align: alinhar });
    this.y += 8;
  }

  /**
   * Linha de assinatura do profissional (centralizada).
   * `noFim`: empurra para perto do rodapé quando sobra espaço (fica elegante).
   */
  assinaturaProfissional({ noFim = true, x = A4.largura / 2, largura = 80, nome, detalhe }: { noFim?: boolean; x?: number; largura?: number; nome?: string; detalhe?: string } = {}) {
    const altura = 22;
    const alvo = A4.altura - 26 - altura;
    if (noFim && this.y < alvo) this.y = alvo;
    this.garantir(altura);
    this.y += 10;
    this.doc.setDrawColor(...CORES.tinta);
    this.doc.setLineWidth(0.3);
    this.doc.line(x - largura / 2, this.y, x + largura / 2, this.y);
    this.y += 1.8;
    this.fonte(10, "bold");
    this.texto(nome ?? (this.assinatura.profissional || this.assinatura.clinica || "Cirurgião-Dentista"), x, this.y, { align: "center" });
    this.y += 4.4;
    this.fonte(8.2, "normal", CORES.suave);
    const linha = detalhe ?? [this.assinatura.profissao || "Cirurgião-Dentista", formatarCro(this.assinatura.cro)].filter(Boolean).join(" · ");
    this.texto(linha, x, this.y, { align: "center" });
    this.y += 6;
  }

  /** Duas assinaturas lado a lado (ex.: paciente e profissional no orçamento). */
  duasAssinaturas(lados: [{ nome: string; detalhe: string }, { nome: string; detalhe: string }]) {
    const altura = 22;
    const alvo = A4.altura - 26 - altura;
    if (this.y < alvo) this.y = alvo;
    this.garantir(altura);
    const yLinha = this.y + 10;
    const largura = 70;
    lados.forEach(({ nome, detalhe }, indice) => {
      const x = indice === 0 ? A4.margem + UTIL / 4 : A4.largura - A4.margem - UTIL / 4;
      this.doc.setDrawColor(...CORES.tinta);
      this.doc.setLineWidth(0.3);
      this.doc.line(x - largura / 2, yLinha, x + largura / 2, yLinha);
      this.fonte(10, "bold");
      this.texto(nome, x, yLinha + 1.8, { align: "center", maxWidth: largura });
      this.fonte(8.2, "normal", CORES.suave);
      this.texto(detalhe, x, yLinha + 6.2, { align: "center", maxWidth: largura });
    });
    this.y = yLinha + 12;
  }

  /* ---------- Final ---------- */

  private rodapes() {
    const total = this.doc.getNumberOfPages();
    const contatos = [this.assinatura.telefone, this.assinatura.email].filter(Boolean).join(" · ");
    for (let pagina = 1; pagina <= total; pagina += 1) {
      this.doc.setPage(pagina);
      const y = A4.altura - 13;
      this.linhaHorizontal(y, CORES.linha, 0.25);
      this.fonte(7.2, "normal", CORES.apagado);
      this.texto(contatos || this.assinatura.clinica || "", A4.margem, y + 2.4, { maxWidth: UTIL - 40 });
      this.texto(total > 1 ? `Página ${pagina} de ${total}` : "", A4.largura - A4.margem, y + 2.4, { align: "right" });
      this.fonte(6.4, "normal", [170, 178, 192]);
      this.texto(`${this.opcoes.nomeDocumento} · emitido pelo SystemOdont`, A4.largura - A4.margem, y + 6, { align: "right" });
    }
  }

  /** Termina e devolve o PDF. */
  finalizar(): Blob {
    this.rodapes();
    return this.doc.output("blob");
  }
}

/** Nome de arquivo seguro: "Receita - Ana Beatriz Lima - 30-11-2026.pdf" */
export function nomeDeArquivo(tipo: string, paciente: string, iso: string): string {
  const [ano, mes, dia] = iso.split("-");
  const base = `${tipo} - ${paciente || "Paciente"} - ${dia}-${mes}-${ano}`;
  return `${base.replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, " ").trim()}.pdf`;
}
