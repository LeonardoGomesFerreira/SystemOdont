/**
 * Odontograma: numeração dos dentes (FDI), nomes, faces e as condições
 * que podem ser marcadas.
 *
 * Convenção usada no Brasil:
 *   VERMELHO = a fazer (planejado)      AZUL = já feito / existente
 */
import { Activity, Bolt, Circle, CircleDashed, Crown, Hash, Layers, Square, X, Zap, type LucideIcon } from "lucide-react";

/* ------------------------------------------------------------------ */
/* Dentes                                                              */
/* ------------------------------------------------------------------ */

/**
 * "idade"      → a boca como ela é naquela idade (decíduos, permanentes e os
 *                que ainda vão nascer, pela época média de erupção)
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
  /** Ainda não nasceu nesta idade (aparece apagado). */
  futuro: boolean;
}

export interface FileiraDentes {
  id: string;
  superior: boolean;
  /** Sempre 16 posições (null = vazio, ex.: nas pontas da dentição decídua). */
  vagas: (Vaga | null)[];
}

const presentes = (dentes: number[]) => dentes.map((dente) => ({ dente, futuro: false }));
const centralizar = (vagas: Vaga[]) => [null, null, null, ...vagas, null, null, null];

/** Na ordem da tela: quadrante direito de trás para frente, depois o esquerdo. */
function ordemDaFileira(quadranteDireito: number, quadranteEsquerdo: number): [number, number][] {
  return [...[8, 7, 6, 5, 4, 3, 2, 1].map((posicao): [number, number] => [quadranteDireito, posicao]), ...[1, 2, 3, 4, 5, 6, 7, 8].map((posicao): [number, number] => [quadranteEsquerdo, posicao])];
}

/**
 * Qual dente fica em cada posição, para a idade do paciente.
 * Se o paciente já tem marcação num dos dois dentes daquela posição
 * (o de leite ou o permanente), mostra o que tem marcação.
 */
function vagaPelaIdade(quadrantePermanente: number, posicao: number, idade: number, marcados: Set<number>): Vaga | null {
  const permanente = quadrantePermanente * 10 + posicao;
  const deciduo = posicao <= 5 ? (quadrantePermanente + 4) * 10 + posicao : null;

  if (deciduo !== null && marcados.has(deciduo) && !marcados.has(permanente)) return { dente: deciduo, futuro: idade < idadeDeErupcao(deciduo) };
  if (marcados.has(permanente) && (deciduo === null || !marcados.has(deciduo))) return { dente: permanente, futuro: idade < idadeDeErupcao(permanente) };

  if (idade >= idadeDeErupcao(permanente)) return { dente: permanente, futuro: false };
  if (deciduo !== null) return { dente: deciduo, futuro: idade < idadeDeErupcao(deciduo) };
  // Molares permanentes de uma criança pequena ainda estão longe de nascer: não poluem o desenho
  if (idade < 5) return null;
  return { dente: permanente, futuro: true };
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

const NOMES_PERMANENTES = ["", "Incisivo central", "Incisivo lateral", "Canino", "1º pré-molar", "2º pré-molar", "1º molar", "2º molar", "3º molar (siso)"];
const NOMES_DECIDUOS = ["", "Incisivo central", "Incisivo lateral", "Canino", "1º molar", "2º molar"];

/** 16 → "1º molar superior direito" */
export function nomeDoDente(dente: number): string {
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
/* Condições                                                           */
/* ------------------------------------------------------------------ */

export type CondicaoId = "carie" | "restauracao" | "selante" | "canal" | "extracao" | "ausente" | "coroa" | "implante" | "fratura" | "protese";
export type Estado = "planejado" | "realizado";

export interface Condicao {
  id: CondicaoId;
  nome: string;
  /** "face": marca faces · "dente": vale para o dente inteiro */
  alvo: "face" | "dente";
  icone: LucideIcon;
  /** Estado mais comum quando se marca (cárie é sempre "a fazer"). */
  estadoPadrao: Estado;
  /** Não tem "a fazer/feito" (ex.: dente ausente). */
  semEstado?: boolean;
  dica: string;
}

export const CONDICOES: Condicao[] = [
  { id: "carie", nome: "Cárie", alvo: "face", icone: Circle, estadoPadrao: "planejado", dica: "Pinte as faces com cárie" },
  { id: "restauracao", nome: "Restauração", alvo: "face", icone: Square, estadoPadrao: "realizado", dica: "Faces restauradas (azul) ou a restaurar (vermelho)" },
  { id: "selante", nome: "Selante", alvo: "face", icone: Hash, estadoPadrao: "planejado", dica: "Selante de fóssulas e fissuras" },
  { id: "canal", nome: "Canal", alvo: "dente", icone: Activity, estadoPadrao: "planejado", dica: "Tratamento de canal (endodontia)" },
  { id: "extracao", nome: "Extração", alvo: "dente", icone: X, estadoPadrao: "planejado", dica: "Extração indicada (vermelho) ou feita (azul)" },
  { id: "ausente", nome: "Ausente", alvo: "dente", icone: CircleDashed, estadoPadrao: "realizado", semEstado: true, dica: "Dente que não existe na boca" },
  { id: "coroa", nome: "Coroa", alvo: "dente", icone: Crown, estadoPadrao: "planejado", dica: "Coroa / prótese fixa unitária" },
  { id: "implante", nome: "Implante", alvo: "dente", icone: Bolt, estadoPadrao: "planejado", dica: "Implante dentário" },
  { id: "fratura", nome: "Fratura", alvo: "dente", icone: Zap, estadoPadrao: "planejado", dica: "Dente fraturado / trincado" },
  { id: "protese", nome: "Prótese", alvo: "dente", icone: Layers, estadoPadrao: "planejado", dica: "Prótese removível / ponte" },
];

export const CONDICAO_POR_ID = new Map(CONDICOES.map((condicao) => [condicao.id, condicao]));

export const ESTADOS: Record<Estado, { rotulo: string; curto: string; texto: string; fundo: string; borda: string; preenchimento: string; traco: string }> = {
  planejado: {
    rotulo: "A fazer",
    curto: "A fazer",
    texto: "text-perigo",
    fundo: "bg-perigo/12",
    borda: "border-perigo/35",
    preenchimento: "fill-perigo",
    traco: "stroke-perigo",
  },
  realizado: {
    rotulo: "Feito / existente",
    curto: "Feito",
    texto: "text-info",
    fundo: "bg-info/12",
    borda: "border-info/35",
    preenchimento: "fill-info",
    traco: "stroke-info",
  },
};
