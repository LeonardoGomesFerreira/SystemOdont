/**
 * Odontograma: numeração dos dentes (FDI), nomes, faces, as condições que
 * podem ser marcadas e os procedimentos gerais (boca toda / arcada).
 *
 * Convenção usada no Brasil:
 *   VERMELHO = a fazer (planejado)      AZUL = já feito / existente
 */
import { Activity, Bolt, BrushCleaning, Circle, CircleDashed, Crown, Hash, Sparkles, Square, Stethoscope, X, type LucideIcon } from "lucide-react";

/* ------------------------------------------------------------------ */
/* Dentes                                                              */
/* ------------------------------------------------------------------ */

/**
 * "idade"      → a boca como ela é naquela idade (decíduos e permanentes,
 *                pela época média de erupção)
 * "permanente" → os 32 permanentes
 * "decidua"    → os 20 de leite
 */
export type Denticao = "idade" | "permanente" | "decidua";

/** Na ordem em que aparecem na tela (direita do paciente fica à esquerda). */
export const PERMANENTES_SUPERIORES = [18, 17, 16, 15, 14, 13, 12, 11, 21, 22, 23, 24, 25, 26, 27, 28];
export const PERMANENTES_INFERIORES = [48, 47, 46, 45, 44, 43, 42, 41, 31, 32, 33, 34, 35, 36, 37, 38];
export const DECIDUOS_SUPERIORES = [55, 54, 53, 52, 51, 61, 62, 63, 64, 65];
export const DECIDUOS_INFERIORES = [85, 84, 83, 82, 81, 71, 72, 73, 74, 75];

/** Idade média (em anos) em que cada dente nasce — [superior, inferior], por posição. */
const ERUPCAO_PERMANENTE: Record<number, [number, number]> = {
  1: [7.5, 6.5],
  2: [8.5, 7.5],
  3: [11.5, 10],
  4: [10.5, 10.5],
  5: [11, 11.5],
  6: [6.5, 6.2],
  7: [12.5, 12],
  8: [18, 18],
};
const ERUPCAO_DECIDUA: Record<number, [number, number]> = {
  1: [0.8, 0.6],
  2: [0.9, 1.1],
  3: [1.6, 1.7],
  4: [1.3, 1.3],
  5: [2.3, 2.2],
};

/** Idade (em anos, com a fração) em que o dente costuma nascer. */
export function idadeDeErupcao(dente: number): number {
  const tabela = ehDeciduo(dente) ? ERUPCAO_DECIDUA : ERUPCAO_PERMANENTE;
  const par = tabela[dente % 10] ?? [0, 0];
  return ehSuperior(dente) ? par[0] : par[1];
}

/** Uma posição no desenho. */
export interface Vaga {
  dente: number;
}

export interface FileiraDentes {
  id: string;
  superior: boolean;
  /** Sempre 16 posições (null = vazio, ex.: nas pontas da dentição decídua). */
  vagas: (Vaga | null)[];
}

const presentes = (dentes: number[]) => dentes.map((dente) => ({ dente }));
const centralizar = (vagas: Vaga[]) => [null, null, null, ...vagas, null, null, null];

/** Na ordem da tela: quadrante direito de trás para frente, depois o esquerdo. */
function ordemDaFileira(quadranteDireito: number, quadranteEsquerdo: number): [number, number][] {
  return [...[8, 7, 6, 5, 4, 3, 2, 1].map((posicao): [number, number] => [quadranteDireito, posicao]), ...[1, 2, 3, 4, 5, 6, 7, 8].map((posicao): [number, number] => [quadranteEsquerdo, posicao])];
}

/**
 * Qual dente fica em cada posição, para a idade do paciente.
 * Se o paciente já tem marcação num dos dois dentes daquela posição
 * (o de leite ou o permanente), mostra o que tem marcação.
 * Molar permanente que ainda não nasceu não aparece.
 */
function vagaPelaIdade(quadrantePermanente: number, posicao: number, idade: number, marcados: Set<number>): Vaga | null {
  const permanente = quadrantePermanente * 10 + posicao;
  const deciduo = posicao <= 5 ? (quadrantePermanente + 4) * 10 + posicao : null;

  if (deciduo !== null && marcados.has(deciduo) && !marcados.has(permanente)) return { dente: deciduo };
  if (marcados.has(permanente)) return { dente: permanente };
  if (idade >= idadeDeErupcao(permanente)) return { dente: permanente };
  if (deciduo !== null) return { dente: deciduo };
  return null;
}

/** As duas fileiras (superior e inferior) para o tipo de dentição escolhido. */
export function fileirasPara(denticao: Denticao, idade: number | null, marcados: Set<number> = new Set()): FileiraDentes[] {
  if (denticao === "decidua") {
    return [
      { id: "sup", superior: true, vagas: centralizar(presentes(DECIDUOS_SUPERIORES)) },
      { id: "inf", superior: false, vagas: centralizar(presentes(DECIDUOS_INFERIORES)) },
    ];
  }
  if (denticao === "permanente" || idade === null) {
    return [
      { id: "sup", superior: true, vagas: presentes(PERMANENTES_SUPERIORES) },
      { id: "inf", superior: false, vagas: presentes(PERMANENTES_INFERIORES) },
    ];
  }
  return [
    { id: "sup", superior: true, vagas: ordemDaFileira(1, 2).map(([quadranteDente, posicao]) => vagaPelaIdade(quadranteDente, posicao, idade, marcados)) },
    { id: "inf", superior: false, vagas: ordemDaFileira(4, 3).map(([quadranteDente, posicao]) => vagaPelaIdade(quadranteDente, posicao, idade, marcados)) },
  ];
}

/** Idade com a fração do ano ("AAAA-MM-DD" → 7.4). null se não tiver data. */
export function idadeEmAnos(nascimento: string | null | undefined, hoje = new Date()): number | null {
  if (!nascimento) return null;
  const [ano, mes, dia] = nascimento.split("-").map(Number);
  if (!ano || !mes || !dia) return null;
  const nasceu = new Date(ano, mes - 1, dia);
  const anos = (hoje.getTime() - nasceu.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
  return anos >= 0 ? anos : null;
}

/** 1.6 → "1 ano e 7 meses" · 0.5 → "6 meses" · 7.2 → "7 anos" */
export function textoDaIdade(anos: number): string {
  const totalMeses = Math.round(anos * 12);
  const inteiros = Math.floor(totalMeses / 12);
  const meses = totalMeses % 12;
  if (inteiros === 0) return `${meses} ${meses === 1 ? "mês" : "meses"}`;
  const parteAnos = `${inteiros} ${inteiros === 1 ? "ano" : "anos"}`;
  return inteiros < 3 && meses > 0 ? `${parteAnos} e ${meses} ${meses === 1 ? "mês" : "meses"}` : parteAnos;
}

/** Como chamar a fase da boca nessa idade. */
export function faseDaDenticao(idade: number | null): string {
  if (idade === null) return "Sem data de nascimento: mostrando a dentição permanente";
  if (idade < 0.5) return "Bebê: os dentes de leite ainda vão nascer";
  if (idade < 6) return "Dentição decídua (de leite)";
  if (idade < 12.5) return "Dentição mista (leite + permanentes)";
  if (idade < 18) return "Dentição permanente — sisos ainda por nascer";
  return "Dentição permanente";
}

/** Tipo do dente, para o desenho. */
export type TipoDente = "incisivo" | "canino" | "premolar" | "molar";
export function tipoDoDente(dente: number): TipoDente {
  const posicao = dente % 10;
  if (posicao <= 2) return "incisivo";
  if (posicao === 3) return "canino";
  if (ehDeciduo(dente)) return "molar";
  return posicao <= 5 ? "premolar" : "molar";
}

export const quadrante = (dente: number) => Math.floor(dente / 10);
export const ehDeciduo = (dente: number) => quadrante(dente) >= 5;
export const ehSuperior = (dente: number) => [1, 2, 5, 6].includes(quadrante(dente));
/** Lado direito DO PACIENTE (aparece à esquerda na tela). */
export const ehLadoDireito = (dente: number) => [1, 4, 5, 8].includes(quadrante(dente));

/** Molares têm duas raízes no desenho. */
export function ehMolar(dente: number): boolean {
  const posicao = dente % 10;
  return ehDeciduo(dente) ? posicao >= 4 : posicao >= 6;
}

/** Incisivos e caninos: a face do meio é "incisal" (não oclusal). */
export const ehAnterior = (dente: number) => dente % 10 <= 3;

/**
 * Grupos para os serviços: anteriores = incisivos e caninos (11, 12, 13, 21, 22, 23,
 * 31, 32, 33, 41, 42, 43 e os de leite equivalentes); posteriores = o resto.
 */
export type GrupoDente = "anteriores" | "posteriores";
export const grupoDoDente = (dente: number): GrupoDente => (ehAnterior(dente) ? "anteriores" : "posteriores");
export const NOME_GRUPO: Record<GrupoDente, { plural: string; singular: string; dentes: string }> = {
  anteriores: { plural: "Anteriores", singular: "anterior", dentes: "11–13, 21–23, 31–33, 41–43" },
  posteriores: { plural: "Posteriores", singular: "posterior", dentes: "pré-molares e molares" },
};

const NOMES_PERMANENTES = ["", "Incisivo central", "Incisivo lateral", "Canino", "1º pré-molar", "2º pré-molar", "1º molar", "2º molar", "3º molar (siso)"];
const NOMES_DECIDUOS = ["", "Incisivo central", "Incisivo lateral", "Canino", "1º molar", "2º molar"];

/** 16 → "1º molar superior direito" · 0 → "Boca toda" (procedimento geral) */
export function nomeDoDente(dente: number, regiao: Regiao = "boca"): string {
  if (dente === 0) return REGIOES[regiao].nome;
  const nome = (ehDeciduo(dente) ? NOMES_DECIDUOS : NOMES_PERMANENTES)[dente % 10] ?? "Dente";
  return `${nome}${ehDeciduo(dente) ? " decíduo" : ""} ${ehSuperior(dente) ? "superior" : "inferior"} ${ehLadoDireito(dente) ? "direito" : "esquerdo"}`;
}

/* ------------------------------------------------------------------ */
/* Faces                                                               */
/* ------------------------------------------------------------------ */

/** V = vestibular · L = lingual/palatina · M = mesial · D = distal · O = oclusal/incisal */
export type Face = "V" | "L" | "M" | "D" | "O";
export const FACES: Face[] = ["V", "L", "M", "D", "O"];

export function nomeDaFace(face: Face, dente: number): string {
  if (face === "V") return "Vestibular";
  if (face === "L") return ehSuperior(dente) ? "Palatina" : "Lingual";
  if (face === "M") return "Mesial";
  if (face === "D") return "Distal";
  return ehAnterior(dente) ? "Incisal" : "Oclusal";
}

export function letraDaFace(face: Face, dente: number): string {
  if (face === "L" && ehSuperior(dente)) return "P";
  if (face === "O" && ehAnterior(dente)) return "I";
  return face;
}

/** Posições no desenho (cima, baixo, esquerda, direita, centro) → face real do dente. */
export function facesNaTela(dente: number): { cima: Face; baixo: Face; esquerda: Face; direita: Face } {
  const superior = ehSuperior(dente);
  // A mesial fica sempre virada para o meio da boca
  const mesialADireita = ehLadoDireito(dente);
  return {
    cima: superior ? "V" : "L",
    baixo: superior ? "L" : "V",
    esquerda: mesialADireita ? "D" : "M",
    direita: mesialADireita ? "M" : "D",
  };
}

/* ------------------------------------------------------------------ */
/* Regiões (procedimentos gerais ficam no "dente 0")                   */
/* ------------------------------------------------------------------ */

export type Regiao = "boca" | "superior" | "inferior";

export const REGIOES: Record<Regiao, { nome: string; curto: string }> = {
  boca: { nome: "Boca toda", curto: "Boca" },
  superior: { nome: "Arcada superior", curto: "Sup." },
  inferior: { nome: "Arcada inferior", curto: "Inf." },
};

/* ------------------------------------------------------------------ */
/* Condições e procedimentos                                           */
/* ------------------------------------------------------------------ */

/**
 * As 8 condições da barra + os procedimentos gerais (limpeza, clareamento)
 * + "procedimento" (qualquer serviço do catálogo ou digitado pelo dentista).
 */
export type CondicaoId = "carie" | "restauracao" | "selante" | "canal" | "protese" | "implante" | "ausente" | "extracao" | "limpeza" | "clareamento" | "procedimento";
export type Estado = "planejado" | "realizado";

export interface Condicao {
  id: CondicaoId;
  nome: string;
  /**
   * "face"   → pinta faces do dente
   * "dente"  → vale para o dente inteiro
   * "regiao" → boca toda ou uma arcada (limpeza, clareamento)
   * "livre"  → dente ou região (procedimento do catálogo)
   */
  alvo: "face" | "dente" | "regiao" | "livre";
  icone: LucideIcon;
  /** Estado mais comum quando se marca (cárie é sempre "a fazer"). */
  estadoPadrao: Estado;
  /** Não tem "a fazer/feito" (ex.: dente ausente). */
  semEstado?: boolean;
  dica: string;
}

/** As condições da barra, na ordem (teclas 1 a 8). */
export const CONDICOES: Condicao[] = [
  { id: "carie", nome: "Cárie", alvo: "face", icone: Circle, estadoPadrao: "planejado", dica: "Pinte as faces com cárie" },
  { id: "restauracao", nome: "Restauração", alvo: "face", icone: Square, estadoPadrao: "realizado", dica: "Faces restauradas (azul) ou a restaurar (vermelho)" },
  { id: "selante", nome: "Selante", alvo: "face", icone: Hash, estadoPadrao: "planejado", dica: "Selante de fóssulas e fissuras" },
  { id: "canal", nome: "Endodontia", alvo: "dente", icone: Activity, estadoPadrao: "planejado", dica: "Tratamento de canal (endodontia)" },
  { id: "protese", nome: "Prótese", alvo: "dente", icone: Crown, estadoPadrao: "planejado", dica: "Prótese / coroa" },
  { id: "implante", nome: "Implante", alvo: "dente", icone: Bolt, estadoPadrao: "planejado", dica: "Implante dentário" },
  { id: "ausente", nome: "Ausente", alvo: "dente", icone: CircleDashed, estadoPadrao: "realizado", semEstado: true, dica: "Dente que não existe na boca" },
  { id: "extracao", nome: "Extração", alvo: "dente", icone: X, estadoPadrao: "planejado", dica: "Extração indicada (vermelho) ou feita (azul)" },
];

/** Procedimentos da boca toda (ou de uma arcada). */
export const PROCEDIMENTOS_GERAIS: Condicao[] = [
  { id: "limpeza", nome: "Limpeza", alvo: "regiao", icone: BrushCleaning, estadoPadrao: "planejado", dica: "Limpeza / profilaxia" },
  { id: "clareamento", nome: "Clareamento", alvo: "regiao", icone: Sparkles, estadoPadrao: "planejado", dica: "Clareamento dental" },
];

/** Qualquer procedimento do catálogo de Serviços (ou digitado). */
export const PROCEDIMENTO: Condicao = { id: "procedimento", nome: "Procedimento", alvo: "livre", icone: Stethoscope, estadoPadrao: "planejado", dica: "Qualquer procedimento dos Serviços ou digitado" };

export const CONDICAO_POR_ID = new Map([...CONDICOES, ...PROCEDIMENTOS_GERAIS, PROCEDIMENTO].map((condicao) => [condicao.id, condicao]));

/** Pode ser lançado na boca toda / arcada? */
export const vaiNaRegiao = (condicao: CondicaoId) => {
  const alvo = CONDICAO_POR_ID.get(condicao)?.alvo;
  return alvo === "regiao" || alvo === "livre";
};

/**
 * Estado = AMARELO (a fazer) e VERDE (feito / concluído). Essas duas cores
 * são só do estado: nenhuma condição usa amarelo ou verde.
 */
export const ESTADOS: Record<Estado, { rotulo: string; curto: string; texto: string; fundo: string; borda: string; preenchimento: string; traco: string; ponto: string }> = {
  planejado: {
    rotulo: "A fazer",
    curto: "A fazer",
    texto: "text-estado-fazer",
    fundo: "bg-estado-fazer/12",
    borda: "border-estado-fazer/40",
    preenchimento: "fill-estado-fazer",
    traco: "stroke-estado-fazer",
    ponto: "bg-estado-fazer",
  },
  realizado: {
    rotulo: "Feito / concluído",
    curto: "Feito",
    texto: "text-estado-feito",
    fundo: "bg-estado-feito/12",
    borda: "border-estado-feito/40",
    preenchimento: "fill-estado-feito",
    traco: "stroke-estado-feito",
    ponto: "bg-estado-feito",
  },
};

/* ------------------------------------------------------------------ */
/* Cor de cada condição                                                */
/* ------------------------------------------------------------------ */

/**
 * Cada condição tem a sua cor e o seu desenho (os mesmos da legenda):
 *   Cárie vermelho · Restauração azul · Selante rosa · Endodontia roxo · Prótese prata
 *   Implante ciano · Ausente cinza · Extração laranja · Procedimento magenta
 *   Limpeza azul-claro · Clareamento lavanda
 * O estado não usa cor de condição: ponto AMARELO piscando = a fazer, VERDE = feito.
 * No desenho: CHEIO = feito · LISTRADO ou TRACEJADO = a fazer.
 * As cores ficam em --color-cond-* (styles/global.css; versão do tema claro em estilos/tema.css).
 */
export interface CorCondicao {
  texto: string;
  fundo: string;
  borda: string;
  preenchimento: string;
  /** Preenchimento suave (coroa da prótese). */
  claro: string;
  traco: string;
  /** Bolinha (bg-). */
  ponto: string;
}

export const COR_CONDICAO: Record<CondicaoId, CorCondicao> = {
  carie: { texto: "text-cond-carie", fundo: "bg-cond-carie/12", borda: "border-cond-carie/45", preenchimento: "fill-cond-carie", claro: "fill-cond-carie/30", traco: "stroke-cond-carie", ponto: "bg-cond-carie" },
  restauracao: { texto: "text-cond-restauracao", fundo: "bg-cond-restauracao/12", borda: "border-cond-restauracao/45", preenchimento: "fill-cond-restauracao", claro: "fill-cond-restauracao/30", traco: "stroke-cond-restauracao", ponto: "bg-cond-restauracao" },
  selante: { texto: "text-cond-selante", fundo: "bg-cond-selante/12", borda: "border-cond-selante/45", preenchimento: "fill-cond-selante", claro: "fill-cond-selante/30", traco: "stroke-cond-selante", ponto: "bg-cond-selante" },
  canal: { texto: "text-cond-endodontia", fundo: "bg-cond-endodontia/12", borda: "border-cond-endodontia/45", preenchimento: "fill-cond-endodontia", claro: "fill-cond-endodontia/30", traco: "stroke-cond-endodontia", ponto: "bg-cond-endodontia" },
  protese: { texto: "text-cond-protese", fundo: "bg-cond-protese/12", borda: "border-cond-protese/45", preenchimento: "fill-cond-protese", claro: "fill-cond-protese/30", traco: "stroke-cond-protese", ponto: "bg-cond-protese" },
  implante: { texto: "text-cond-implante", fundo: "bg-cond-implante/12", borda: "border-cond-implante/45", preenchimento: "fill-cond-implante", claro: "fill-cond-implante/30", traco: "stroke-cond-implante", ponto: "bg-cond-implante" },
  ausente: { texto: "text-cond-ausente", fundo: "bg-cond-ausente/12", borda: "border-cond-ausente/45", preenchimento: "fill-cond-ausente", claro: "fill-cond-ausente/30", traco: "stroke-cond-ausente", ponto: "bg-cond-ausente" },
  extracao: { texto: "text-cond-extracao", fundo: "bg-cond-extracao/12", borda: "border-cond-extracao/45", preenchimento: "fill-cond-extracao", claro: "fill-cond-extracao/30", traco: "stroke-cond-extracao", ponto: "bg-cond-extracao" },
  limpeza: { texto: "text-cond-limpeza", fundo: "bg-cond-limpeza/12", borda: "border-cond-limpeza/45", preenchimento: "fill-cond-limpeza", claro: "fill-cond-limpeza/30", traco: "stroke-cond-limpeza", ponto: "bg-cond-limpeza" },
  clareamento: { texto: "text-cond-clareamento", fundo: "bg-cond-clareamento/12", borda: "border-cond-clareamento/45", preenchimento: "fill-cond-clareamento", claro: "fill-cond-clareamento/30", traco: "stroke-cond-clareamento", ponto: "bg-cond-clareamento" },
  procedimento: { texto: "text-cond-procedimento", fundo: "bg-cond-procedimento/12", borda: "border-cond-procedimento/45", preenchimento: "fill-cond-procedimento", claro: "fill-cond-procedimento/30", traco: "stroke-cond-procedimento", ponto: "bg-cond-procedimento" },
};

/** Traço dos desenhos "a fazer" (o feito é contínuo). */
export const TRACEJADO_A_FAZER = "3 2.2";
