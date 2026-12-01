/**
 * Documentos clínicos: receituário, atestado e declaração de comparecimento.
 *
 * O catálogo de medicamentos e os modelos são SUGESTÕES para agilizar:
 * tudo pode ser editado antes de emitir, e quem decide dose e tempo
 * é sempre o(a) cirurgião(ã)-dentista.
 */
import { FileCheck2, FileHeart, Pill, type LucideIcon } from "lucide-react";

export type TipoDocumento = "receita" | "atestado" | "declaracao";

export const TIPOS_DOCUMENTO: { id: TipoDocumento; rotulo: string; curto: string; descricao: string; icone: LucideIcon }[] = [
  { id: "receita", rotulo: "Receituário", curto: "Receita", descricao: "Medicamentos e orientações", icone: Pill },
  { id: "atestado", rotulo: "Atestado", curto: "Atestado", descricao: "Afastamento por dias ou pelo período", icone: FileHeart },
  { id: "declaracao", rotulo: "Declaração de comparecimento", curto: "Declaração", descricao: "Comprova que esteve na consulta", icone: FileCheck2 },
];
export const TIPO_POR_ID = new Map(TIPOS_DOCUMENTO.map((tipo) => [tipo.id, tipo]));

/* ------------------------------------------------------------------ */
/* Receita                                                             */
/* ------------------------------------------------------------------ */

export type ViaUso = "oral" | "topico" | "sublingual" | "externo";
export const VIAS: { id: ViaUso; rotulo: string }[] = [
  { id: "oral", rotulo: "Uso oral" },
  { id: "sublingual", rotulo: "Uso sublingual" },
  { id: "topico", rotulo: "Uso tópico (bucal)" },
  { id: "externo", rotulo: "Uso externo" },
];

export interface ItemReceita {
  id: string;
  /** "Amoxicilina 500 mg" */
  nome: string;
  /** "21 cápsulas", "1 frasco" */
  quantidade: string;
  /** "Tomar 1 cápsula de 8 em 8 horas, por 7 dias." */
  posologia: string;
  via: ViaUso;
}

/** Perguntas da anamnese que pedem cuidado com o medicamento. */
export type ChaveAlerta = "alergia_penicilina" | "alergia_dipirona" | "alergia_aine" | "anticoagulante" | "gestante";

export interface Medicamento extends Omit<ItemReceita, "id"> {
  grupo: "Antibiótico" | "Analgésico" | "Anti-inflamatório" | "Corticoide" | "Antisséptico" | "Outros";
  /** Quais respostas "Sim" na anamnese geram aviso. */
  cuidados?: ChaveAlerta[];
  /** Exige receita de controle especial (2 vias). */
  controle?: boolean;
}

export const MEDICAMENTOS: Medicamento[] = [
  // Antibióticos
  { grupo: "Antibiótico", nome: "Amoxicilina 500 mg", quantidade: "21 cápsulas", via: "oral", posologia: "Tomar 1 cápsula de 8 em 8 horas, por 7 dias.", cuidados: ["alergia_penicilina"] },
  { grupo: "Antibiótico", nome: "Amoxicilina 875 mg + Clavulanato de potássio 125 mg", quantidade: "14 comprimidos", via: "oral", posologia: "Tomar 1 comprimido de 12 em 12 horas, por 7 dias.", cuidados: ["alergia_penicilina"] },
  { grupo: "Antibiótico", nome: "Amoxicilina 500 mg (profilaxia)", quantidade: "4 cápsulas", via: "oral", posologia: "Tomar 4 cápsulas (2 g) em dose única, 1 hora antes do procedimento.", cuidados: ["alergia_penicilina"] },
  { grupo: "Antibiótico", nome: "Azitromicina 500 mg", quantidade: "3 comprimidos", via: "oral", posologia: "Tomar 1 comprimido ao dia, por 3 dias." },
  { grupo: "Antibiótico", nome: "Clindamicina 300 mg", quantidade: "28 cápsulas", via: "oral", posologia: "Tomar 1 cápsula de 6 em 6 horas, por 7 dias." },
  { grupo: "Antibiótico", nome: "Metronidazol 400 mg", quantidade: "21 comprimidos", via: "oral", posologia: "Tomar 1 comprimido de 8 em 8 horas, por 7 dias. Não ingerir bebida alcoólica durante o tratamento.", cuidados: ["gestante"] },
  // Analgésicos
  { grupo: "Analgésico", nome: "Dipirona sódica 500 mg", quantidade: "1 caixa", via: "oral", posologia: "Tomar 1 comprimido de 6 em 6 horas, em caso de dor.", cuidados: ["alergia_dipirona"] },
  { grupo: "Analgésico", nome: "Dipirona sódica 1 g", quantidade: "1 caixa", via: "oral", posologia: "Tomar 1 comprimido de 6 em 6 horas, em caso de dor.", cuidados: ["alergia_dipirona"] },
  { grupo: "Analgésico", nome: "Paracetamol 750 mg", quantidade: "1 caixa", via: "oral", posologia: "Tomar 1 comprimido de 6 em 6 horas, em caso de dor." },
  { grupo: "Analgésico", nome: "Paracetamol 500 mg + Codeína 30 mg", quantidade: "12 comprimidos", via: "oral", posologia: "Tomar 1 comprimido de 6 em 6 horas, em caso de dor intensa, por até 3 dias.", controle: true },
  // Anti-inflamatórios
  { grupo: "Anti-inflamatório", nome: "Ibuprofeno 600 mg", quantidade: "9 comprimidos", via: "oral", posologia: "Tomar 1 comprimido de 8 em 8 horas, por 3 dias, após as refeições.", cuidados: ["alergia_aine", "anticoagulante", "gestante"] },
  { grupo: "Anti-inflamatório", nome: "Nimesulida 100 mg", quantidade: "6 comprimidos", via: "oral", posologia: "Tomar 1 comprimido de 12 em 12 horas, por 3 dias, após as refeições.", cuidados: ["alergia_aine", "anticoagulante", "gestante"] },
  { grupo: "Anti-inflamatório", nome: "Cetorolaco de trometamol 10 mg", quantidade: "10 comprimidos", via: "sublingual", posologia: "Dissolver 1 comprimido embaixo da língua de 8 em 8 horas, por até 3 dias.", cuidados: ["alergia_aine", "anticoagulante", "gestante"] },
  { grupo: "Anti-inflamatório", nome: "Nimesulida gel", quantidade: "1 bisnaga", via: "externo", posologia: "Aplicar uma fina camada na região do rosto 3 vezes ao dia, por 5 dias.", cuidados: ["alergia_aine"] },
  // Corticoide
  { grupo: "Corticoide", nome: "Dexametasona 4 mg", quantidade: "2 comprimidos", via: "oral", posologia: "Tomar 2 comprimidos (8 mg) em dose única, 1 hora antes do procedimento." },
  { grupo: "Corticoide", nome: "Betametasona 2 mg", quantidade: "2 comprimidos", via: "oral", posologia: "Tomar 2 comprimidos em dose única, 1 hora antes do procedimento." },
  // Antissépticos e tópicos
  { grupo: "Antisséptico", nome: "Digluconato de clorexidina 0,12%", quantidade: "1 frasco", via: "topico", posologia: "Bochechar 15 mL por 1 minuto, de 12 em 12 horas, por 7 dias. Não comer nem beber por 30 minutos após o bochecho." },
  { grupo: "Antisséptico", nome: "Triancinolona acetonida 1 mg/g (pomada orabase)", quantidade: "1 bisnaga", via: "topico", posologia: "Aplicar sobre a lesão 3 vezes ao dia, após as refeições, por 5 dias." },
  { grupo: "Outros", nome: "Aciclovir creme 50 mg/g", quantidade: "1 bisnaga", via: "externo", posologia: "Aplicar sobre a lesão do lábio 5 vezes ao dia, por 5 dias." },
  { grupo: "Outros", nome: "Fluoreto de sódio 0,05% (enxaguante)", quantidade: "1 frasco", via: "topico", posologia: "Bochechar 10 mL por 1 minuto, 1 vez ao dia, à noite, após a escovação." },
];

/** Avisos de cada resposta "Sim" da anamnese ao prescrever. */
export const TEXTO_ALERTA: Record<ChaveAlerta, string> = {
  alergia_penicilina: "Alergia a penicilina na anamnese",
  alergia_dipirona: "Alergia a dipirona na anamnese",
  alergia_aine: "Alergia a anti-inflamatório na anamnese",
  anticoagulante: "Usa anticoagulante/AAS: anti-inflamatório aumenta o risco de sangramento",
  gestante: "Paciente gestante: confira se o medicamento é seguro na gestação",
};

export interface ModeloReceita {
  id: string;
  nome: string;
  descricao: string;
  itens: string[];
  orientacoes: string;
}

/** Combinações comuns. Os nomes batem com o catálogo acima. */
export const MODELOS_RECEITA: ModeloReceita[] = [
  {
    id: "pos-exodontia",
    nome: "Pós-extração",
    descricao: "Analgésico, anti-inflamatório e bochecho",
    itens: ["Dipirona sódica 500 mg", "Ibuprofeno 600 mg", "Digluconato de clorexidina 0,12%"],
    orientacoes:
      "Morder a gaze por 30 minutos. Nas primeiras 24 horas, não bochechar, não cuspir e não usar canudo. Aplicar compressa de gelo no rosto (20 minutos sim, 20 não) no primeiro dia. Alimentação líquida/pastosa e fria nos primeiros dias. Evitar esforço físico e não fumar.",
  },
  {
    id: "infeccao",
    nome: "Infecção / abscesso",
    descricao: "Antibiótico + analgésico",
    itens: ["Amoxicilina 500 mg", "Dipirona sódica 500 mg"],
    orientacoes: "Tomar o antibiótico nos horários certos e até o fim, mesmo que melhore antes. Procurar a clínica se houver piora do inchaço, febre ou dificuldade para engolir.",
  },
  {
    id: "endodontia",
    nome: "Dor após canal",
    descricao: "Anti-inflamatório + analgésico",
    itens: ["Ibuprofeno 600 mg", "Paracetamol 750 mg"],
    orientacoes: "É normal sentir o dente sensível por alguns dias. Evitar mastigar alimentos duros do lado tratado até a restauração definitiva.",
  },
  {
    id: "implante",
    nome: "Cirurgia / implante",
    descricao: "Profilaxia, corticoide, analgésico e bochecho",
    itens: ["Amoxicilina 500 mg (profilaxia)", "Dexametasona 4 mg", "Dipirona sódica 500 mg", "Digluconato de clorexidina 0,12%"],
    orientacoes: "Seguir os cuidados pós-cirúrgicos: gelo no primeiro dia, dieta líquida/pastosa e fria, sem esforço físico por 3 dias, sem fumar. Não escovar sobre os pontos nos primeiros dias.",
  },
  {
    id: "afta",
    nome: "Afta / lesão na boca",
    descricao: "Pomada e bochecho",
    itens: ["Triancinolona acetonida 1 mg/g (pomada orabase)", "Digluconato de clorexidina 0,12%"],
    orientacoes: "Evitar alimentos ácidos, apimentados e muito quentes até a cicatrização.",
  },
];

export interface DadosReceita {
  itens: ItemReceita[];
  orientacoes: string;
  /** Duas vias (farmácia e paciente) com identificação do comprador. */
  controleEspecial: boolean;
  /** "AAAA-MM-DD" */
  data: string;
}

/* ------------------------------------------------------------------ */
/* Atestado e declaração                                               */
/* ------------------------------------------------------------------ */

export interface DadosAtestado {
  data: string;
  /** "08:30" */
  horaInicio: string;
  horaFim: string;
  /** 0 = só o período do atendimento. */
  dias: number;
  /** Mostra o CID (só com autorização do paciente). */
  mostrarCid: boolean;
  cid: string;
  observacao: string;
}

export interface DadosDeclaracao {
  data: string;
  horaInicio: string;
  horaFim: string;
  /** Declaração para quem ACOMPANHOU o paciente (mãe, pai, cuidador...). */
  paraAcompanhante: boolean;
  acompanhanteNome: string;
  acompanhanteDocumento: string;
  observacao: string;
}

/** CIDs mais comuns no consultório (K00–K14: boca e dentes). */
export const CIDS_COMUNS: { codigo: string; nome: string }[] = [
  { codigo: "K02.1", nome: "Cárie da dentina" },
  { codigo: "K04.0", nome: "Pulpite" },
  { codigo: "K04.7", nome: "Abscesso periapical sem fístula" },
  { codigo: "K05.1", nome: "Gengivite crônica" },
  { codigo: "K05.3", nome: "Periodontite crônica" },
  { codigo: "K01.1", nome: "Dente impactado" },
  { codigo: "K08.1", nome: "Perda de dentes por acidente, extração ou doença periodontal" },
  { codigo: "K07.6", nome: "Transtornos da articulação temporomandibular" },
  { codigo: "K12.0", nome: "Estomatite aftosa recidivante" },
  { codigo: "S02.5", nome: "Fratura de dente" },
  { codigo: "Z01.2", nome: "Exame dentário" },
];

/** 1 → "um", 15 → "quinze" (até 30, para os dias do atestado). */
export function numeroPorExtenso(numero: number): string {
  const nomes = ["zero", "um", "dois", "três", "quatro", "cinco", "seis", "sete", "oito", "nove", "dez", "onze", "doze", "treze", "catorze", "quinze", "dezesseis", "dezessete", "dezoito", "dezenove", "vinte"];
  if (numero <= 20) return nomes[numero] ?? String(numero);
  if (numero < 30) return `vinte e ${nomes[numero - 20]}`;
  if (numero === 30) return "trinta";
  return String(numero);
}
