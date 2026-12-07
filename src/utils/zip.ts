/**
 * Arquivo .zip sem biblioteca: cria e lê.
 *
 * Usa o compactador do próprio navegador (CompressionStream "deflate-raw").
 * Onde ele não existir, guarda os arquivos sem compactar — o .zip continua
 * abrindo normal no Windows, no Mac e aqui no sistema.
 */

export interface ArquivoZip {
  /** Caminho dentro do zip, ex.: "pacientes/pacientes.csv" */
  nome: string;
  conteudo: string | Uint8Array;
}

const codificador = new TextEncoder();

/* ---------- CRC-32 (o "dígito verificador" de cada arquivo) ---------- */
const TABELA_CRC = (() => {
  const tabela = new Uint32Array(256);
  for (let n = 0; n < 256; n += 1) {
    let c = n;
    for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    tabela[n] = c >>> 0;
  }
  return tabela;
})();

function crc32(dados: Uint8Array): number {
  let crc = 0xffffffff;
  for (let i = 0; i < dados.length; i += 1) crc = TABELA_CRC[(crc ^ dados[i]!) & 0xff]! ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

/* ---------- Compactar / descompactar com o navegador ---------- */
const temCompactador = typeof CompressionStream !== "undefined" && typeof DecompressionStream !== "undefined";

async function passarPor(dados: Uint8Array, transformador: TransformStream<Uint8Array, Uint8Array>): Promise<Uint8Array> {
  const resposta = new Response(new Blob([dados as BlobPart]).stream().pipeThrough(transformador));
  return new Uint8Array(await resposta.arrayBuffer());
}

const compactar = (dados: Uint8Array) => passarPor(dados, new CompressionStream("deflate-raw" as CompressionFormat) as unknown as TransformStream<Uint8Array, Uint8Array>);
const descompactar = (dados: Uint8Array) => passarPor(dados, new DecompressionStream("deflate-raw" as CompressionFormat) as unknown as TransformStream<Uint8Array, Uint8Array>);

/* ---------- Data e hora no formato do zip (MS-DOS) ---------- */
function dataDos(data: Date): { hora: number; dia: number } {
  return {
    hora: (data.getHours() << 11) | (data.getMinutes() << 5) | Math.floor(data.getSeconds() / 2),
    dia: ((Math.max(1980, data.getFullYear()) - 1980) << 9) | ((data.getMonth() + 1) << 5) | data.getDate(),
  };
}

/** Monta o .zip. */
export async function criarZip(arquivos: ArquivoZip[], quando = new Date()): Promise<Blob> {
  const partes: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  const { hora, dia } = dataDos(quando);
  let posicao = 0;

  for (const arquivo of arquivos) {
    const nome = codificador.encode(arquivo.nome);
    const original = typeof arquivo.conteudo === "string" ? codificador.encode(arquivo.conteudo) : arquivo.conteudo;
    const crc = crc32(original);
    let metodo = 0;
    let gravado = original;
    if (temCompactador && original.length > 64) {
      try {
        const compactado = await compactar(original);
        if (compactado.length < original.length) {
          gravado = compactado;
          metodo = 8;
        }
      } catch {
        // sem compactar: vai do jeito que está
      }
    }

    const local = new DataView(new ArrayBuffer(30));
    local.setUint32(0, 0x04034b50, true);
    local.setUint16(4, 20, true);
    local.setUint16(6, 0x0800, true); // nomes em UTF-8 (acentos)
    local.setUint16(8, metodo, true);
    local.setUint16(10, hora, true);
    local.setUint16(12, dia, true);
    local.setUint32(14, crc, true);
    local.setUint32(18, gravado.length, true);
    local.setUint32(22, original.length, true);
    local.setUint16(26, nome.length, true);
    local.setUint16(28, 0, true);
    partes.push(new Uint8Array(local.buffer), nome, gravado);

    const entrada = new DataView(new ArrayBuffer(46));
    entrada.setUint32(0, 0x02014b50, true);
    entrada.setUint16(4, 20, true);
    entrada.setUint16(6, 20, true);
    entrada.setUint16(8, 0x0800, true);
    entrada.setUint16(10, metodo, true);
    entrada.setUint16(12, hora, true);
    entrada.setUint16(14, dia, true);
    entrada.setUint32(16, crc, true);
    entrada.setUint32(20, gravado.length, true);
    entrada.setUint32(24, original.length, true);
    entrada.setUint16(28, nome.length, true);
    entrada.setUint32(42, posicao, true);
    central.push(new Uint8Array(entrada.buffer), nome);

    posicao += 30 + nome.length + gravado.length;
  }

  const tamanhoCentral = central.reduce((soma, parte) => soma + parte.length, 0);
  const fim = new DataView(new ArrayBuffer(22));
  fim.setUint32(0, 0x06054b50, true);
  fim.setUint16(8, arquivos.length, true);
  fim.setUint16(10, arquivos.length, true);
  fim.setUint32(12, tamanhoCentral, true);
  fim.setUint32(16, posicao, true);

  return new Blob([...partes, ...central, new Uint8Array(fim.buffer)] as BlobPart[], { type: "application/zip" });
}

/** Abre um .zip e devolve cada arquivo (nome → conteúdo). */
export async function lerZip(arquivo: Blob): Promise<Map<string, Uint8Array>> {
  const bytes = new Uint8Array(await arquivo.arrayBuffer());
  const visao = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // O "fim do zip" fica nos últimos bytes (pode ter um comentário depois)
  let fim = -1;
  for (let i = bytes.length - 22; i >= Math.max(0, bytes.length - 22 - 65_535); i -= 1) {
    if (visao.getUint32(i, true) === 0x06054b50) {
      fim = i;
      break;
    }
  }
  if (fim < 0) throw new Error("Este arquivo não é um .zip válido.");

  const quantidade = visao.getUint16(fim + 10, true);
  let entrada = visao.getUint32(fim + 16, true);
  const decodificador = new TextDecoder();
  const resultado = new Map<string, Uint8Array>();

  for (let n = 0; n < quantidade; n += 1) {
    if (visao.getUint32(entrada, true) !== 0x02014b50) throw new Error("O .zip está danificado.");
    const metodo = visao.getUint16(entrada + 10, true);
    const tamanho = visao.getUint32(entrada + 20, true);
    const tamanhoNome = visao.getUint16(entrada + 28, true);
    const tamanhoExtra = visao.getUint16(entrada + 30, true);
    const tamanhoComentario = visao.getUint16(entrada + 32, true);
    const local = visao.getUint32(entrada + 42, true);
    const nome = decodificador.decode(bytes.subarray(entrada + 46, entrada + 46 + tamanhoNome));

    const inicio = local + 30 + visao.getUint16(local + 26, true) + visao.getUint16(local + 28, true);
    const gravado = bytes.subarray(inicio, inicio + tamanho);
    if (!nome.endsWith("/")) {
      if (metodo === 0) resultado.set(nome, gravado);
      else if (metodo === 8) {
        if (!temCompactador) throw new Error("Este navegador não consegue abrir .zip compactado. Atualize o navegador.");
        resultado.set(nome, await descompactar(gravado));
      } else throw new Error("O .zip usa uma compactação que o sistema não conhece.");
    }
    entrada += 46 + tamanhoNome + tamanhoExtra + tamanhoComentario;
  }
  return resultado;
}
