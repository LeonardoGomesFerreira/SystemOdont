/**
 * Perguntas da anamnese e os alertas clínicos que cada "Sim" gera.
 *
 * Para acrescentar uma pergunta, é só colocar aqui: o formulário,
 * os alertas, a impressão e a ficha do paciente usam esta lista.
 *
 * nivel do alerta:
 *   "critico"  → vermelho (alergias, sangramento, gestante...)
 *   "atencao"  → amarelo (pede cuidado no atendimento)
 *   "info"     → azul (bom saber, não é risco)
 */
import { Activity, HeartPulse, Pill, ShieldAlert, Smile, type LucideIcon } from "lucide-react";

export type NivelAlerta = "critico" | "atencao" | "info";
export type Resposta = "sim" | "nao";

export interface Pergunta {
  id: string;
  texto: string;
  /** Nome curto (alertas, chips, impressão). */
  curto: string;
  /** Lembrete clínico que aparece quando a resposta é "Sim". */
  alerta?: { nivel: NivelAlerta; nota: string };
  /** Se definido, ao marcar "Sim" aparece um campo para detalhar. */
  detalhe?: string;
  /** Só aparece para pacientes do sexo feminino (ou "outro"). */
  feminino?: boolean;
}

export interface SecaoAnamnese {
  id: string;
  titulo: string;
  descricao: string;
  icone: LucideIcon;
  /** Classes de cor da seção (ícone e destaques). */
  cor: string;
  perguntas: Pergunta[];
}

export const SECOES_ANAMNESE: SecaoAnamnese[] = [
  {
    id: "saude",
    titulo: "Saúde geral",
    descricao: "Doenças e condições que mudam o atendimento",
    icone: HeartPulse,
    cor: "text-ciano bg-ciano/10 border-ciano/25",
    perguntas: [
      { id: "tratamento_medico", texto: "Está em tratamento médico atualmente?", curto: "Em tratamento médico", detalhe: "Qual tratamento / com qual médico?", alerta: { nivel: "info", nota: "Saber o motivo e se há alguma restrição do médico." } },
      { id: "hipertensao", texto: "Tem pressão alta (hipertensão)?", curto: "Hipertensão", detalhe: "Está controlada? Qual remédio?", alerta: { nivel: "atencao", nota: "Aferir a pressão antes do atendimento. Cuidado com vasoconstritor no anestésico." } },
      { id: "diabetes", texto: "Tem diabetes?", curto: "Diabetes", detalhe: "Tipo, remédio / insulina", alerta: { nivel: "atencao", nota: "Confirmar se se alimentou e a glicemia do dia. A cicatrização pode ser mais lenta." } },
      { id: "cardiopatia", texto: "Tem algum problema no coração?", curto: "Cardiopatia", detalhe: "Qual problema?", alerta: { nivel: "critico", nota: "Avaliar profilaxia antibiótica e pedir liberação do cardiologista para procedimentos invasivos." } },
      { id: "marca_passo", texto: "Usa marca-passo?", curto: "Marca-passo", alerta: { nivel: "critico", nota: "Evitar bisturi elétrico e aparelhos com interferência eletromagnética." } },
      { id: "coagulacao", texto: "Sangra muito em cortes ou extrações? Tem problema de coagulação?", curto: "Problema de coagulação", alerta: { nivel: "critico", nota: "Risco de sangramento: planejar hemostasia e pedir exames antes de cirurgias." } },
      { id: "problema_renal", texto: "Tem problema nos rins?", curto: "Problema renal", detalhe: "Faz hemodiálise? Em quais dias?", alerta: { nivel: "atencao", nota: "Ajustar doses de medicamentos. Se faz hemodiálise, atender em dia sem diálise." } },
      { id: "problema_hepatico", texto: "Tem ou já teve problema no fígado (ex.: hepatite)?", curto: "Problema hepático", alerta: { nivel: "atencao", nota: "Cuidado com medicamentos metabolizados no fígado e com sangramento." } },
      { id: "respiratoria", texto: "Tem asma, bronquite ou outra doença respiratória?", curto: "Doença respiratória", alerta: { nivel: "atencao", nota: "Pedir que traga a bombinha. Evitar a posição totalmente deitada se houver falta de ar." } },
      { id: "epilepsia", texto: "Tem epilepsia ou convulsões?", curto: "Epilepsia", detalhe: "Quando foi a última crise?", alerta: { nivel: "atencao", nota: "Saber a medicação e a última crise. Ter o protocolo de crise à mão." } },
      { id: "cancer", texto: "Tem ou já teve câncer?", curto: "Câncer", detalhe: "Fez rádio ou quimioterapia? Em qual região?", alerta: { nivel: "critico", nota: "Radioterapia de cabeça e pescoço aumenta o risco de osteorradionecrose em extrações." } },
      { id: "hiv", texto: "Tem HIV?", curto: "HIV", alerta: { nivel: "atencao", nota: "Biossegurança padrão. Antes de cirurgias, conferir exames recentes com o médico." } },
      { id: "autoimune", texto: "Tem alguma doença autoimune (lúpus, artrite reumatoide...)?", curto: "Doença autoimune", detalhe: "Qual?", alerta: { nivel: "atencao", nota: "Pode haver uso de imunossupressores: cicatrização e defesa mais baixas." } },
      { id: "osteoporose", texto: "Tem osteoporose?", curto: "Osteoporose", alerta: { nivel: "info", nota: "Confirmar se usa medicação para os ossos (pergunta de medicamentos)." } },
      { id: "desmaios", texto: "Costuma desmaiar ou ter tonturas?", curto: "Desmaios", alerta: { nivel: "atencao", nota: "Atender reclinado, sem jejum prolongado, e levantar a cadeira devagar." } },
      { id: "cirurgia_internacao", texto: "Fez alguma cirurgia ou foi internado(a) recentemente?", curto: "Cirurgia / internação recente", detalhe: "Qual e quando?", alerta: { nivel: "info", nota: "Saber o motivo e se ainda há restrições." } },
    ],
  },
  {
    id: "medicamentos",
    titulo: "Medicamentos",
    descricao: "O que toma e o que pode interferir",
    icone: Pill,
    cor: "text-grafico-3 bg-grafico-3/10 border-grafico-3/25",
    perguntas: [
      { id: "usa_medicamentos", texto: "Toma algum remédio de uso contínuo?", curto: "Uso contínuo de remédios", detalhe: "Quais remédios e doses?", alerta: { nivel: "info", nota: "Conferir interações antes de prescrever." } },
      { id: "anticoagulante", texto: "Toma anticoagulante ou AAS (ex.: varfarina, Xarelto, AAS infantil)?", curto: "Anticoagulante", detalhe: "Qual?", alerta: { nivel: "critico", nota: "Risco de sangramento. Não suspender sem o médico; avaliar exames antes de cirurgias." } },
      { id: "bisfosfonato", texto: "Usa ou já usou remédio para osteoporose (ex.: alendronato)?", curto: "Bisfosfonato", alerta: { nivel: "critico", nota: "Risco de osteonecrose dos maxilares em extrações e implantes." } },
      { id: "corticoide", texto: "Usa corticoide com frequência?", curto: "Corticoide", alerta: { nivel: "atencao", nota: "Cicatrização mais lenta. Antes de cirurgias, conversar com o médico." } },
    ],
  },
  {
    id: "alergias",
    titulo: "Alergias",
    descricao: "O que NÃO pode ser usado",
    icone: ShieldAlert,
    cor: "text-perigo bg-perigo/10 border-perigo/25",
    perguntas: [
      { id: "alergia_anestesia", texto: "Tem alergia a anestesia local?", curto: "Alergia a anestésico", alerta: { nivel: "critico", nota: "Descobrir qual anestésico causou a reação antes de anestesiar." } },
      { id: "alergia_penicilina", texto: "Tem alergia a penicilina ou amoxicilina?", curto: "Alergia a penicilina", alerta: { nivel: "critico", nota: "Não prescrever penicilinas (amoxicilina, ampicilina...)." } },
      { id: "alergia_dipirona", texto: "Tem alergia a dipirona?", curto: "Alergia a dipirona", alerta: { nivel: "critico", nota: "Não prescrever dipirona." } },
      { id: "alergia_aine", texto: "Tem alergia a anti-inflamatório ou AAS?", curto: "Alergia a anti-inflamatório", alerta: { nivel: "critico", nota: "Evitar anti-inflamatórios (ibuprofeno, nimesulida...) e AAS." } },
      { id: "alergia_latex", texto: "Tem alergia a látex?", curto: "Alergia a látex", alerta: { nivel: "critico", nota: "Usar luvas e materiais sem látex." } },
      { id: "outras_alergias", texto: "Tem alguma outra alergia (remédio, alimento, material)?", curto: "Outras alergias", detalhe: "A quê?", alerta: { nivel: "critico", nota: "Ver o detalhe da alergia." } },
    ],
  },
  {
    id: "habitos",
    titulo: "Hábitos e condições",
    descricao: "Estilo de vida e fases especiais",
    icone: Activity,
    cor: "text-aviso bg-aviso/10 border-aviso/25",
    perguntas: [
      { id: "gestante", texto: "Está grávida ou pode estar?", curto: "Gestante", detalhe: "De quantos meses?", feminino: true, alerta: { nivel: "critico", nota: "Preferir o 2º trimestre para tratamentos. Raio-X só se necessário, com avental. Conferir medicações." } },
      { id: "amamentando", texto: "Está amamentando?", curto: "Amamentando", feminino: true, alerta: { nivel: "atencao", nota: "Prescrever só medicamentos compatíveis com a amamentação." } },
      { id: "fumante", texto: "Fuma?", curto: "Fumante", detalhe: "Quantos por dia?", alerta: { nivel: "info", nota: "Maior risco de doença na gengiva e de falha em implantes e cirurgias." } },
      { id: "alcool", texto: "Consome bebida alcoólica com frequência?", curto: "Álcool", alerta: { nivel: "info", nota: "Pode interferir na anestesia e na cicatrização." } },
    ],
  },
  {
    id: "odonto",
    titulo: "Histórico odontológico",
    descricao: "Experiências e queixas na boca",
    icone: Smile,
    cor: "text-sucesso bg-sucesso/10 border-sucesso/25",
    perguntas: [
      { id: "tratamento_anterior", texto: "Já fez tratamento odontológico antes?", curto: "Tratamento anterior" },
      { id: "reacao_anestesia", texto: "Já passou mal depois de uma anestesia no dentista?", curto: "Reação a anestesia", detalhe: "O que aconteceu?", alerta: { nivel: "atencao", nota: "Investigar o que aconteceu antes de anestesiar de novo." } },
      { id: "medo_dentista", texto: "Tem medo ou ansiedade de ir ao dentista?", curto: "Ansiedade", alerta: { nivel: "info", nota: "Explicar cada passo e combinar um sinal para pausar." } },
      { id: "bruxismo", texto: "Range ou aperta os dentes (bruxismo)?", curto: "Bruxismo", alerta: { nivel: "info", nota: "Avaliar desgaste e indicação de placa." } },
      { id: "sangramento_gengiva", texto: "A gengiva sangra ao escovar?", curto: "Sangramento gengival", alerta: { nivel: "info", nota: "Avaliar a saúde da gengiva (periodonto)." } },
      { id: "dor_atm", texto: "Sente dor ou estalo na articulação da mandíbula (ATM)?", curto: "Dor na ATM", alerta: { nivel: "info", nota: "Evitar abertura de boca prolongada; avaliar a ATM." } },
      { id: "sensibilidade", texto: "Tem sensibilidade nos dentes (frio, doce)?", curto: "Sensibilidade" },
    ],
  },
];

/** Todas as perguntas numa lista só, e um atalho por id. */
export const PERGUNTAS: Pergunta[] = SECOES_ANAMNESE.flatMap((secao) => secao.perguntas);
export const PERGUNTA_POR_ID = new Map(PERGUNTAS.map((pergunta) => [pergunta.id, pergunta]));

/** Depois deste tempo, a ficha deve ser revisada com o paciente. */
export const DIAS_PARA_REVISAR = 180;

export const ESTILO_NIVEL: Record<NivelAlerta, { rotulo: string; chip: string; ponto: string; texto: string }> = {
  critico: { rotulo: "Crítico", chip: "border-perigo/30 bg-perigo/10 text-perigo", ponto: "bg-perigo", texto: "text-perigo" },
  atencao: { rotulo: "Atenção", chip: "border-aviso/30 bg-aviso/10 text-aviso", ponto: "bg-aviso", texto: "text-aviso" },
  info: { rotulo: "Bom saber", chip: "border-ciano/25 bg-ciano/8 text-ciano", ponto: "bg-ciano", texto: "text-ciano" },
};

const ORDEM_NIVEL: Record<NivelAlerta, number> = { critico: 0, atencao: 1, info: 2 };

export interface AlertaClinico {
  id: string;
  rotulo: string;
  nota: string;
  nivel: NivelAlerta;
  /** O que o paciente detalhou (ex.: "Losartana 50 mg"). */
  detalhe: string;
}

/** Os alertas que as respostas "Sim" geram — os mais graves primeiro. */
export function alertasDe(respostas: Record<string, Resposta | undefined>, detalhes: Record<string, string> = {}): AlertaClinico[] {
  const lista: AlertaClinico[] = [];
  for (const pergunta of PERGUNTAS) {
    if (respostas[pergunta.id] !== "sim" || !pergunta.alerta) continue;
    lista.push({
      id: pergunta.id,
      rotulo: pergunta.curto,
      nota: pergunta.alerta.nota,
      nivel: pergunta.alerta.nivel,
      detalhe: (detalhes[pergunta.id] ?? "").trim(),
    });
  }
  return lista.sort((a, b) => ORDEM_NIVEL[a.nivel] - ORDEM_NIVEL[b.nivel]);
}

/** Perguntas que valem para este paciente (as de gestante só para o sexo feminino/outro). */
export function perguntasPara(sexo: "feminino" | "masculino" | "outro" | undefined, secao: SecaoAnamnese): Pergunta[] {
  return secao.perguntas.filter((pergunta) => !pergunta.feminino || sexo !== "masculino");
}

/** Quantas perguntas deste paciente já foram respondidas. */
export function progressoDe(respostas: Record<string, Resposta | undefined>, sexo?: "feminino" | "masculino" | "outro"): { respondidas: number; total: number } {
  let respondidas = 0;
  let total = 0;
  for (const secao of SECOES_ANAMNESE) {
    for (const pergunta of perguntasPara(sexo, secao)) {
      total += 1;
      if (respostas[pergunta.id]) respondidas += 1;
    }
  }
  return { respondidas, total };
}

/** A ficha passou do prazo de revisão? */
export function precisaRevisar(atualizadaEm: Date | null, hoje = new Date()): boolean {
  if (!atualizadaEm) return false;
  return hoje.getTime() - atualizadaEm.getTime() > DIAS_PARA_REVISAR * 24 * 60 * 60 * 1000;
}

/* ------------------------------------------------------------------ */
/* Última ida ao dentista                                              */
/* ------------------------------------------------------------------ */

/** Respostas rápidas (o campo continua aceitando texto livre). */
export const ULTIMA_CONSULTA_OPCOES = ["Menos de 6 meses", "6 meses a 1 ano", "1 a 2 anos", "Mais de 2 anos", "Nunca foi"] as const;

/* ------------------------------------------------------------------ */
/* Pressão arterial                                                    */
/* ------------------------------------------------------------------ */

export interface Pressao {
  sistolica: number;
  diastolica: number;
}

/**
 * "120/80", "120x80", "12/8" e "12 x 8" → { 120, 80 }.
 * (No dia a dia se fala em "12 por 8": valores pequenos são multiplicados por 10.)
 */
export function lerPressao(texto: string): Pressao | null {
  const achado = texto.match(/(\d{1,3}(?:[.,]\d)?)\s*[/xX]\s*(\d{1,3}(?:[.,]\d)?)/);
  if (!achado) return null;
  let sistolica = Number(achado[1]!.replace(",", "."));
  let diastolica = Number(achado[2]!.replace(",", "."));
  if (sistolica < 30) sistolica *= 10;
  if (diastolica < 20) diastolica *= 10;
  sistolica = Math.round(sistolica);
  diastolica = Math.round(diastolica);
  if (sistolica < 60 || sistolica > 260 || diastolica < 30 || diastolica > 160 || diastolica >= sistolica) return null;
  return { sistolica, diastolica };
}

export type FaixaPressao = "baixa" | "normal" | "elevada" | "estagio1" | "estagio2" | "crise";

export interface ClassePressao {
  faixa: FaixaPressao;
  rotulo: string;
  /** Classes do selo. */
  chip: string;
  /** Vira alerta clínico? */
  alerta?: { nivel: NivelAlerta; nota: string };
}

/** Faixas de referência (adulto). A conduta é sempre do(a) dentista. */
export function classificarPressao({ sistolica, diastolica }: Pressao): ClassePressao {
  if (sistolica >= 180 || diastolica >= 120) {
    return {
      faixa: "crise",
      rotulo: "Muito alta",
      chip: ESTILO_NIVEL.critico.chip,
      alerta: { nivel: "critico", nota: "Pressão muito alta: adiar procedimentos eletivos e orientar avaliação médica." },
    };
  }
  if (sistolica >= 140 || diastolica >= 90) {
    return { faixa: "estagio2", rotulo: "Alta", chip: ESTILO_NIVEL.atencao.chip, alerta: { nivel: "atencao", nota: "Pressão alta hoje: medir de novo antes de anestesiar; cuidado com vasoconstritor." } };
  }
  if (sistolica >= 130 || diastolica >= 80) return { faixa: "estagio1", rotulo: "Um pouco alta", chip: ESTILO_NIVEL.atencao.chip, alerta: { nivel: "info", nota: "Pressão um pouco acima do ideal hoje." } };
  if (sistolica >= 120) return { faixa: "elevada", rotulo: "Limítrofe", chip: ESTILO_NIVEL.atencao.chip };
  if (sistolica < 90 || diastolica < 60) return { faixa: "baixa", rotulo: "Baixa", chip: ESTILO_NIVEL.info.chip, alerta: { nivel: "info", nota: "Pressão baixa: atenção a tontura ao levantar da cadeira." } };
  return { faixa: "normal", rotulo: "Normal", chip: "border-sucesso/30 bg-sucesso/10 text-sucesso" };
}

/** Alerta gerado pela pressão medida (ou null). */
export function alertaDaPressao(texto: string): AlertaClinico | null {
  const pressao = lerPressao(texto);
  if (!pressao) return null;
  const classe = classificarPressao(pressao);
  if (!classe.alerta) return null;
  return { id: "pressao_arterial", rotulo: `Pressão ${classe.rotulo.toLowerCase()}`, nota: classe.alerta.nota, nivel: classe.alerta.nivel, detalhe: `${pressao.sistolica}/${pressao.diastolica} mmHg` };
}
