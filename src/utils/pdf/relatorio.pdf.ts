/**
 * Relatórios em PDF das telas do sistema (lista de pacientes, agenda,
 * financeiro, equipe...). Usa a mesma folha dos documentos: logo e dados
 * da clínica no topo, rodapé com "Página 1 de 2".
 *
 * Cada relatório é uma lista de blocos:
 *   - numeros:   cartões com os totais ("Pacientes 120", "Lucro R$ 3.200,00")
 *   - dados:     caixa cinza "Rótulo: valor" (dados do paciente)
 *   - tabela:    colunas com quebra de linha, cabeçalho repetido a cada página
 *   - texto:     parágrafo com título
 *   - alertas:   caixa vermelha (alergias, alertas da anamnese)
 *   - perguntas: perguntas com Sim / Não (anamnese)
 *   - assinaturas, quebra (nova folha)
 */
import type { Assinatura } from "@/pages/orcamentos/documento";
import { A4, alturaLinha, CORES, Folha, UTIL } from "./folha";

type Cor = [number, number, number];
export type Alinhar = "left" | "center" | "right";

export interface Coluna {
  titulo: string;
  /** Largura fixa em mm. Sem largura, a coluna divide o espaço que sobra. */
  largura?: number;
  /** Peso no espaço que sobra (padrão 1). */
  peso?: number;
  alinhar?: Alinhar;
}

export type Tom = "normal" | "suave" | "verde" | "perigo" | "aviso" | "ouro";

export interface Celula {
  texto: string;
  tom?: Tom;
  negrito?: boolean;
}

export type ValorCelula = string | Celula;

export interface ItemNumero {
  rotulo: string;
  valor: string;
  apoio?: string;
  tom?: Tom;
}

export interface ItemAlerta {
  nivel: "critico" | "atencao" | "info";
  rotulo: string;
  texto?: string;
}

export interface ItemPergunta {
  texto: string;
  /** "sim" | "nao" | undefined (sem resposta) */
  resposta?: "sim" | "nao";
  detalhe?: string;
  /** Sim aqui é um alerta (fica em vermelho). */
  alerta?: boolean;
}

export type Bloco =
  | { tipo: "numeros"; itens: ItemNumero[] }
  | { tipo: "dados"; titulo?: string; campos: [string, string][]; colunas?: number }
  | { tipo: "tabela"; titulo?: string; colunas: Coluna[]; linhas: ValorCelula[][]; vazio?: string; total?: ValorCelula[] }
  | { tipo: "texto"; titulo?: string; texto: string; tamanho?: number; italico?: boolean }
  | { tipo: "alertas"; titulo: string; itens: ItemAlerta[] }
  | { tipo: "perguntas"; titulo: string; itens: ItemPergunta[]; emBranco?: boolean }
  | { tipo: "assinaturas"; lados: [{ nome: string; detalhe: string }, { nome: string; detalhe: string }] }
  | { tipo: "assinatura" }
  | { tipo: "quebra"; titulo?: string; subtitulo?: string };

export interface Relatorio {
  titulo: string;
  subtitulo?: string;
  /** Começo do nome do arquivo ("Lista de pacientes"). A data de hoje entra sozinha. */
  arquivo: string;
  /** O nome já tem a data certa (ex.: agenda de outro dia): não põe a de hoje. */
  semDataNoNome?: boolean;
  assinatura: Assinatura;
  blocos: Bloco[];
}

export interface PdfPronto {
  pdf: Blob;
  nome: string;
}

const COR_TOM: Record<Tom, Cor> = {
  normal: CORES.tinta,
  suave: CORES.apagado,
  verde: CORES.verde,
  perigo: CORES.perigo,
  aviso: [180, 105, 8],
  ouro: CORES.ouro,
};

const COR_NIVEL: Record<ItemAlerta["nivel"], Cor> = { critico: CORES.perigo, atencao: [180, 105, 8], info: [8, 120, 150] };
const NOME_NIVEL: Record<ItemAlerta["nivel"], string> = { critico: "Crítico", atencao: "Atenção", info: "Bom saber" };

const doisDigitos = (numero: number) => String(numero).padStart(2, "0");

/** "Gerado em 23/12/2026 às 14:05" */
export function carimboDeGeracao(agora = new Date()): string {
  return `Gerado em ${doisDigitos(agora.getDate())}/${doisDigitos(agora.getMonth() + 1)}/${agora.getFullYear()} às ${doisDigitos(agora.getHours())}:${doisDigitos(agora.getMinutes())}`;
}

/** "Lista de pacientes - 23-12-2026.pdf" */
export function nomeDoRelatorio(base: string, agora = new Date()): string {
  const nome = `${base} - ${doisDigitos(agora.getDate())}-${doisDigitos(agora.getMonth() + 1)}-${agora.getFullYear()}`;
  return `${nome.replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, " ").trim()}.pdf`;
}

const celula = (valor: ValorCelula): Celula => (typeof valor === "string" ? { texto: valor } : valor);

/* ------------------------------------------------------------------ */
/* Blocos                                                              */
/* ------------------------------------------------------------------ */

/** Rótulo pequeno em maiúsculas; diminui a letra (e o espaçamento) até caber. */
function rotuloQueCabe(folha: Folha, texto: string, largura: number, tamanho: number, x: number, y: number, alinhar: Alinhar = "left", cor: Cor = CORES.apagado) {
  let atual = tamanho;
  let espaco = 0.3;
  const medir = () => folha.doc.getTextWidth(texto) + espaco * Math.max(0, texto.length - 1);
  folha.fonte(atual, "bold", cor);
  while (medir() > largura && atual > 4.6) {
    espaco = 0;
    atual -= 0.3;
    folha.fonte(atual, "bold", cor);
  }
  folha.doc.setCharSpace(espaco);
  folha.texto(texto, x, y + (tamanho - atual) * 0.15, { align: alinhar });
  folha.doc.setCharSpace(0);
}

function numeros(folha: Folha, itens: ItemNumero[]) {
  if (itens.length === 0) return;
  const porLinha = Math.min(4, itens.length);
  const espaco = 3;
  const largura = (UTIL - espaco * (porLinha - 1)) / porLinha;
  const altura = itens.some((item) => item.apoio) ? 17 : 13;
  for (let inicio = 0; inicio < itens.length; inicio += porLinha) {
    folha.garantir(altura + 3);
    itens.slice(inicio, inicio + porLinha).forEach((item, indice) => {
      const x = A4.margem + indice * (largura + espaco);
      folha.doc.setFillColor(...CORES.caixa);
      folha.doc.setDrawColor(...CORES.linha);
      folha.doc.setLineWidth(0.25);
      folha.doc.roundedRect(x, folha.y, largura, altura, 2, 2, "FD");
      rotuloQueCabe(folha, item.rotulo.toUpperCase(), largura - 6, 6.6, x + 3, folha.y + 2.6);
      folha.fonte(12.5, "bold", COR_TOM[item.tom ?? "normal"]);
      const [valor = ""] = folha.quebrar(item.valor, largura - 6);
      folha.texto(valor, x + 3, folha.y + 6.2);
      if (item.apoio) {
        folha.fonte(7, "normal", CORES.apagado);
        const [apoio = ""] = folha.quebrar(item.apoio, largura - 6);
        folha.texto(apoio, x + 3, folha.y + 12);
      }
    });
    folha.y += altura + 3;
  }
  folha.y += 3;
}

function larguras(colunas: Coluna[]): number[] {
  const fixa = colunas.reduce((soma, coluna) => soma + (coluna.largura ?? 0), 0);
  const pesos = colunas.reduce((soma, coluna) => soma + (coluna.largura ? 0 : (coluna.peso ?? 1)), 0);
  const sobra = Math.max(20, UTIL - fixa);
  return colunas.map((coluna) => coluna.largura ?? (sobra * (coluna.peso ?? 1)) / (pesos || 1));
}

const TAMANHO_CELULA = 8.4;
const MAX_LINHAS_CELULA = 8;

/** Quebra o texto da célula em linhas (respeita os "\n"). */
function linhasDaCelula(folha: Folha, texto: string, largura: number): string[] {
  const linhas = texto.split("\n").flatMap((parte) => folha.quebrar(parte || " ", largura));
  if (linhas.length <= MAX_LINHAS_CELULA) return linhas;
  const cortadas = linhas.slice(0, MAX_LINHAS_CELULA);
  cortadas[MAX_LINHAS_CELULA - 1] = `${cortadas[MAX_LINHAS_CELULA - 1]!.replace(/\s*\S*$/, "")}...`;
  return cortadas;
}

function tabela(folha: Folha, bloco: Extract<Bloco, { tipo: "tabela" }>) {
  const { doc } = folha;
  const medidas = larguras(bloco.colunas);
  const posicoes = medidas.reduce<number[]>((lista, _largura, indice) => [...lista, indice === 0 ? A4.margem : lista[indice - 1]! + medidas[indice - 1]!], []);
  const alturaTexto = alturaLinha(TAMANHO_CELULA, 1.3);

  const xDe = (indice: number) => {
    const alinhar = bloco.colunas[indice]!.alinhar ?? "left";
    return alinhar === "right" ? posicoes[indice]! + medidas[indice]! - 2 : alinhar === "center" ? posicoes[indice]! + medidas[indice]! / 2 : posicoes[indice]! + 2;
  };

  const cabecalho = () => {
    doc.setFillColor(...CORES.tinta);
    doc.roundedRect(A4.margem, folha.y, UTIL, 6.6, 1.2, 1.2, "F");
    bloco.colunas.forEach((coluna, indice) => {
      rotuloQueCabe(folha, coluna.titulo.toUpperCase(), medidas[indice]! - 3, 6.6, xDe(indice), folha.y + 1.9, coluna.alinhar ?? "left", [255, 255, 255]);
    });
    folha.y += 6.6;
  };

  if (bloco.titulo) {
    folha.garantir(12 + 6.6 + alturaTexto * 2 + 4);
    folha.secao(bloco.titulo);
  }

  if (bloco.linhas.length === 0) {
    folha.garantir(10);
    folha.fonte(9, "italic", CORES.apagado);
    folha.texto(bloco.vazio ?? "Nada para mostrar.", A4.margem, folha.y + 1);
    folha.y += 9;
    return;
  }

  folha.garantir(6.6 + alturaTexto + 4);
  cabecalho();

  const desenharLinha = (valores: ValorCelula[], indiceLinha: number, ehTotal: boolean) => {
    const celulas = valores.map(celula);
    const quebradas = celulas.map((item, indice) => {
      folha.fonte(TAMANHO_CELULA, item.negrito || ehTotal ? "bold" : "normal");
      return linhasDaCelula(folha, item.texto, medidas[indice]! - 4);
    });
    const altura = Math.max(1, ...quebradas.map((linhas) => linhas.length)) * alturaTexto + 3.2;

    const paginas = doc.getNumberOfPages();
    folha.garantir(altura + (ehTotal ? 1 : 0));
    if (doc.getNumberOfPages() !== paginas) cabecalho();

    if (ehTotal) {
      folha.linhaHorizontal(folha.y, CORES.tinta, 0.4);
    } else if (indiceLinha % 2 === 1) {
      doc.setFillColor(...CORES.caixa);
      doc.rect(A4.margem, folha.y, UTIL, altura, "F");
    }
    celulas.forEach((item, indice) => {
      folha.fonte(TAMANHO_CELULA, item.negrito || ehTotal ? "bold" : "normal", COR_TOM[item.tom ?? "normal"]);
      quebradas[indice]!.forEach((linha, numero) => {
        folha.texto(linha, xDe(indice), folha.y + 1.6 + numero * alturaTexto, { align: bloco.colunas[indice]!.alinhar ?? "left" });
      });
    });
    folha.y += altura;
    if (!ehTotal) folha.linhaHorizontal(folha.y, CORES.linha, 0.15);
  };

  bloco.linhas.forEach((linha, indice) => desenharLinha(linha, indice, false));
  if (bloco.total) desenharLinha(bloco.total, 0, true);
  folha.y += 6;
}

function alertas(folha: Folha, titulo: string, itens: ItemAlerta[]) {
  if (itens.length === 0) return;
  const { doc } = folha;
  const largura = UTIL - 8;
  folha.fonte(8.6, "bold");
  const linhas = itens.map((item) => folha.quebrar(`${NOME_NIVEL[item.nivel]} · ${item.rotulo}${item.texto ? ` — ${item.texto}` : ""}`, largura));
  const alturaTexto = alturaLinha(8.6, 1.35);
  const altura = 8 + linhas.reduce((soma, grupo) => soma + grupo.length * alturaTexto + 0.8, 0);
  folha.garantir(Math.min(altura, 120) + 4);
  doc.setFillColor(254, 242, 242);
  doc.setDrawColor(240, 160, 160);
  doc.setLineWidth(0.35);
  doc.roundedRect(A4.margem, folha.y, UTIL, altura, 2, 2, "FD");
  folha.fonte(7.2, "bold", CORES.perigo);
  doc.setCharSpace(0.4);
  folha.texto(titulo.toUpperCase(), A4.margem + 4, folha.y + 2.6);
  doc.setCharSpace(0);
  let y = folha.y + 7;
  itens.forEach((item, indice) => {
    linhas[indice]!.forEach((linha, numero) => {
      folha.fonte(8.6, numero === 0 ? "bold" : "normal", numero === 0 ? COR_NIVEL[item.nivel] : CORES.suave);
      folha.texto(linha, A4.margem + 4, y);
      y += alturaTexto;
    });
    y += 0.8;
  });
  folha.y += altura + 5;
}

function caixinha(folha: Folha, x: number, y: number, marcada: boolean) {
  folha.doc.setDrawColor(...CORES.suave);
  folha.doc.setLineWidth(0.25);
  if (marcada) {
    folha.doc.setFillColor(...CORES.tinta);
    folha.doc.rect(x, y, 2.8, 2.8, "FD");
    folha.doc.setDrawColor(255, 255, 255);
    folha.doc.setLineWidth(0.4);
    folha.doc.line(x + 0.6, y + 0.6, x + 2.2, y + 2.2);
    folha.doc.line(x + 2.2, y + 0.6, x + 0.6, y + 2.2);
  } else {
    folha.doc.rect(x, y, 2.8, 2.8, "S");
  }
}

function perguntas(folha: Folha, bloco: Extract<Bloco, { tipo: "perguntas" }>) {
  const { doc } = folha;
  const larguraResposta = 30;
  const larguraTexto = UTIL - larguraResposta - 4;
  const alturaTexto = alturaLinha(8.4, 1.28);

  const titulo = () => {
    doc.setFillColor(...CORES.tinta);
    doc.roundedRect(A4.margem, folha.y, UTIL, 6, 1.2, 1.2, "F");
    folha.fonte(6.8, "bold", [255, 255, 255]);
    doc.setCharSpace(0.4);
    folha.texto(bloco.titulo.toUpperCase(), A4.margem + 2.5, folha.y + 1.7);
    doc.setCharSpace(0);
    folha.y += 7;
  };

  folha.garantir(7 + alturaTexto * 3 + 8);
  titulo();

  for (const item of bloco.itens) {
    folha.fonte(8.4, item.resposta === "sim" && item.alerta ? "bold" : "normal");
    const linhas = folha.quebrar(item.texto, larguraTexto);
    let detalhe: string[] = [];
    if (item.resposta === "sim" && item.detalhe) {
      folha.fonte(8, "normal");
      detalhe = folha.quebrar(item.detalhe, larguraTexto);
    } else if (bloco.emBranco && item.detalhe) {
      detalhe = [`${item.detalhe} ______________________________`];
    }
    const altura = (linhas.length + detalhe.length) * alturaTexto + 2;
    const paginas = doc.getNumberOfPages();
    folha.garantir(altura);
    if (doc.getNumberOfPages() !== paginas) titulo();

    folha.fonte(8.4, item.resposta === "sim" && item.alerta ? "bold" : "normal", item.resposta === "sim" && item.alerta ? CORES.perigo : CORES.tinta);
    linhas.forEach((linha, numero) => folha.texto(linha, A4.margem + 1, folha.y + 1 + numero * alturaTexto));
    folha.fonte(8, "normal", bloco.emBranco ? [150, 160, 175] : CORES.suave);
    detalhe.forEach((linha, numero) => folha.texto(linha, A4.margem + 1, folha.y + 1 + (linhas.length + numero) * alturaTexto));

    const xResposta = A4.largura - A4.margem - larguraResposta;
    const yCaixa = folha.y + 1.1;
    folha.fonte(8, "normal", CORES.suave);
    caixinha(folha, xResposta, yCaixa, item.resposta === "sim");
    folha.texto("Sim", xResposta + 4, folha.y + 0.9);
    caixinha(folha, xResposta + 15, yCaixa, item.resposta === "nao");
    folha.texto("Não", xResposta + 19, folha.y + 0.9);

    folha.y += altura;
    folha.linhaHorizontal(folha.y, CORES.linha, 0.15);
  }
  folha.y += 5;
}

/* ------------------------------------------------------------------ */
/* Montagem                                                            */
/* ------------------------------------------------------------------ */

export async function gerarRelatorioPdf(relatorio: Relatorio): Promise<PdfPronto> {
  const agora = new Date();
  const subtitulo = [relatorio.subtitulo, carimboDeGeracao(agora)].filter(Boolean).join("  ·  ");
  const folha = await Folha.criar(relatorio.assinatura, { titulo: relatorio.titulo, subtitulo, nomeDocumento: relatorio.arquivo });

  for (const bloco of relatorio.blocos) {
    switch (bloco.tipo) {
      case "numeros":
        numeros(folha, bloco.itens);
        break;
      case "dados":
        if (!bloco.campos.some(([, valor]) => valor.trim())) break;
        if (bloco.titulo) folha.secao(bloco.titulo);
        folha.caixaDados(bloco.campos, bloco.colunas ?? 2);
        break;
      case "tabela":
        tabela(folha, bloco);
        break;
      case "texto":
        if (!bloco.texto.trim()) break;
        if (bloco.titulo) folha.secao(bloco.titulo);
        folha.paragrafo(bloco.texto, { tamanho: bloco.tamanho ?? 9.5, estilo: bloco.italico ? "italic" : "normal", cor: bloco.italico ? CORES.suave : CORES.tinta, alinhar: "left", folga: 1.45 });
        folha.y += 4;
        break;
      case "alertas":
        alertas(folha, bloco.titulo, bloco.itens);
        break;
      case "perguntas":
        perguntas(folha, bloco);
        break;
      case "assinaturas":
        folha.duasAssinaturas(bloco.lados);
        break;
      case "assinatura":
        folha.assinaturaProfissional();
        break;
      case "quebra":
        folha.novaFolha(bloco.titulo ? { titulo: bloco.titulo, subtitulo: [bloco.subtitulo, carimboDeGeracao(agora)].filter(Boolean).join("  ·  ") } : undefined);
        break;
    }
  }

  const nome = relatorio.semDataNoNome ? `${relatorio.arquivo.replace(/[\\/:*?"<>|]/g, "").replace(/\s+/g, " ").trim()}.pdf` : nomeDoRelatorio(relatorio.arquivo, agora);
  return { pdf: folha.finalizar(), nome };
}
