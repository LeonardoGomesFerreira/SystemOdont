/**
 * Backup do consultório: um .zip com
 *   1) backup-completo.json  → TUDO do consultório (clínica, equipe, pacientes,
 *      agenda, prontuários, orçamentos, documentos, financeiro, conversas).
 *      É este arquivo que o "Restaurar backup" lê para devolver os dados.
 *   2) pacientes/            → planilhas dos pacientes (abrem no Excel), com
 *      todos os dados do cadastro e o histórico com data e hora.
 *
 * Tudo é lido do servidor na hora (a foto mais atual do banco). Sem internet,
 * usa o que está salvo neste computador e avisa no arquivo.
 *
 * Backup automático: a cada 15 ou 30 dias (configurado na clínica, vale para
 * todos os computadores). Quem for administrador e abrir o sistema quando
 * estiver na hora baixa o arquivo sozinho.
 */
import { FirebaseError } from "firebase/app";
import {
  collection,
  doc,
  getDoc,
  getDocFromServer,
  getDocs,
  getDocsFromServer,
  serverTimestamp,
  setDoc,
  Timestamp,
  writeBatch,
  type CollectionReference,
  type DocumentData,
  type QuerySnapshot,
} from "firebase/firestore";
import { auth, db } from "@/services/firebase/conexao";
import { meuConsultorio, minhaColecao } from "@/services/firebase/dados";
import { useAuthStore } from "@/stores/auth.store";
import { registrarAcesso } from "@/services/auditoria.service";
import { criarZip, lerZip } from "@/utils/zip";

/* ------------------------------------------------------------------ */
/* O que entra no backup                                               */
/* ------------------------------------------------------------------ */

export const COLECOES_BACKUP = [
  { id: "pacientes", rotulo: "Pacientes" },
  { id: "agendamentos", rotulo: "Agendamentos" },
  { id: "anamneses", rotulo: "Anamneses" },
  { id: "odontogramas", rotulo: "Odontogramas" },
  { id: "evolucoes", rotulo: "Evoluções" },
  { id: "orcamentos", rotulo: "Orçamentos" },
  { id: "documentos", rotulo: "Receitas e atestados" },
  { id: "lancamentos", rotulo: "Financeiro" },
  { id: "servicos", rotulo: "Serviços" },
  { id: "conversas", rotulo: "Conversas do chat" },
  { id: "consentimentos", rotulo: "Termos LGPD" },
] as const;

export type IdColecaoBackup = (typeof COLECOES_BACKUP)[number]["id"];
const ROTULO = Object.fromEntries(COLECOES_BACKUP.map(({ id, rotulo }) => [id, rotulo])) as Record<IdColecaoBackup, string>;

export interface Registro {
  id: string;
  dados: Record<string, unknown>;
  /** Só nas conversas: as mensagens de dentro */
  mensagens?: Registro[];
}

export interface MembroBackup {
  id: string;
  nome: string;
  email: string;
  papel: string;
  ativo: boolean;
}

export interface Backup {
  sistema: "SystemOdont";
  tipo: "backup-completo";
  versao: 2;
  geradoEm: string;
  geradoPor: string;
  /** "servidor" = foto do banco na hora; "computador" = sem internet, cópia local */
  origem: "servidor" | "computador";
  consultorio: { id: string; nome: string; dados: Record<string, unknown> };
  equipe: MembroBackup[];
  colecoes: Record<IdColecaoBackup, Registro[]>;
  totais: Record<IdColecaoBackup, number> & { mensagens: number; equipe: number };
}

/* ------------------------------------------------------------------ */
/* Datas do Firestore <-> texto do arquivo (sem perder nada)          */
/* ------------------------------------------------------------------ */

const MARCA_DATA = "__data";

function codificar(valor: unknown): unknown {
  if (valor instanceof Timestamp) return { [MARCA_DATA]: valor.toDate().toISOString(), s: valor.seconds, ns: valor.nanoseconds };
  if (Array.isArray(valor)) return valor.map(codificar);
  if (valor && typeof valor === "object") {
    if (typeof (valor as { toDate?: unknown }).toDate === "function") return { [MARCA_DATA]: (valor as { toDate: () => Date }).toDate().toISOString() };
    return Object.fromEntries(Object.entries(valor).map(([chave, item]) => [chave, codificar(item)]));
  }
  return valor;
}

/** Cópias antigas (.json v1) guardavam as datas como texto "2026-05-10T14:30:00.000Z". */
const PARECE_DATA_HORA = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(\.\d+)?Z$/;

function decodificar(valor: unknown, antigo = false): unknown {
  if (Array.isArray(valor)) return valor.map((item) => decodificar(item, antigo));
  if (valor && typeof valor === "object") {
    const objeto = valor as Record<string, unknown>;
    if (typeof objeto[MARCA_DATA] === "string") {
      if (typeof objeto.s === "number") return new Timestamp(objeto.s, typeof objeto.ns === "number" ? objeto.ns : 0);
      return Timestamp.fromDate(new Date(objeto[MARCA_DATA] as string));
    }
    return Object.fromEntries(Object.entries(objeto).map(([chave, item]) => [chave, decodificar(item, antigo)]));
  }
  if (antigo && typeof valor === "string" && PARECE_DATA_HORA.test(valor)) return Timestamp.fromDate(new Date(valor));
  return valor;
}

/* ------------------------------------------------------------------ */
/* Ler o banco                                                         */
/* ------------------------------------------------------------------ */

let origemAtual: Backup["origem"] = "servidor";

/** Do servidor; sem internet, do computador (e marca o backup como local). */
async function lerColecao(colecao: CollectionReference): Promise<QuerySnapshot<DocumentData>> {
  if (navigator.onLine) {
    try {
      return await getDocsFromServer(colecao);
    } catch (erro) {
      if ((erro as FirebaseError)?.code === "permission-denied") throw erro;
    }
  }
  origemAtual = "computador";
  return getDocs(colecao);
}

const paraRegistro = (id: string, dados: DocumentData): Registro => ({ id, dados: codificar(dados) as Record<string, unknown> });

export interface ProgressoBackup {
  feitas: number;
  total: number;
  rotulo: string;
}

/** Lê o consultório inteiro. Só administradores (o financeiro é deles). */
export async function lerConsultorioInteiro(aoAvancar?: (progresso: ProgressoBackup) => void): Promise<Backup> {
  origemAtual = "servidor";
  const total = COLECOES_BACKUP.length + 2;
  let feitas = 0;
  const avancar = (rotulo: string) => aoAvancar?.({ feitas: feitas++, total, rotulo });

  avancar("Dados da clínica");
  const referencia = meuConsultorio();
  const clinica = navigator.onLine ? await getDocFromServer(referencia).catch(() => getDoc(referencia)) : await getDoc(referencia);
  const dadosClinica = (clinica.data() ?? {}) as Record<string, unknown>;

  avancar("Equipe");
  const membros = await lerColecao(collection(referencia, "membros"));
  const equipe: MembroBackup[] = membros.docs.map((membro) => {
    const dados = membro.data();
    return {
      id: membro.id,
      nome: typeof dados.nome === "string" ? dados.nome : "",
      email: typeof dados.email === "string" ? dados.email : "",
      papel: typeof dados.papel === "string" ? dados.papel : "funcionario",
      ativo: dados.ativo !== false,
    };
  });

  const colecoes = {} as Record<IdColecaoBackup, Registro[]>;
  let mensagens = 0;
  for (const { id, rotulo } of COLECOES_BACKUP) {
    avancar(rotulo);
    const resultado = await lerColecao(minhaColecao(id));
    if (id === "conversas") {
      colecoes[id] = [];
      for (const conversa of resultado.docs) {
        const dentro = await lerColecao(collection(conversa.ref, "mensagens"));
        mensagens += dentro.size;
        colecoes[id].push({ ...paraRegistro(conversa.id, conversa.data()), mensagens: dentro.docs.map((item) => paraRegistro(item.id, item.data())) });
      }
    } else {
      colecoes[id] = resultado.docs.map((item) => paraRegistro(item.id, item.data()));
    }
  }
  aoAvancar?.({ feitas: total, total, rotulo: "Pronto" });

  const totais = Object.fromEntries(COLECOES_BACKUP.map(({ id }) => [id, colecoes[id].length])) as Backup["totais"];
  totais.mensagens = mensagens;
  totais.equipe = equipe.length;
  const { donoId: _dono, backup: _config, ...restoClinica } = dadosClinica;

  return {
    sistema: "SystemOdont",
    tipo: "backup-completo",
    versao: 2,
    geradoEm: new Date().toISOString(),
    geradoPor: auth.currentUser?.displayName || auth.currentUser?.email || "",
    origem: origemAtual,
    consultorio: {
      id: referencia.id,
      nome: typeof dadosClinica.nome === "string" ? dadosClinica.nome : "",
      dados: codificar(restoClinica) as Record<string, unknown>,
    },
    equipe,
    colecoes,
    totais,
  };
}

/* ------------------------------------------------------------------ */
/* Planilhas dos pacientes                                             */
/* ------------------------------------------------------------------ */

const DOIS = (numero: number) => String(numero).padStart(2, "0");
const dataHoraBr = (data: Date) => `${DOIS(data.getDate())}/${DOIS(data.getMonth() + 1)}/${data.getFullYear()} ${DOIS(data.getHours())}:${DOIS(data.getMinutes())}`;
const PARECE_DIA = /^\d{4}-\d{2}-\d{2}$/;
const diaBr = (iso: string) => (PARECE_DIA.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : iso);

/** Data guardada no arquivo ({__data}) → Date */
function lerData(valor: unknown): Date | null {
  const marca = (valor as Record<string, unknown> | null)?.[MARCA_DATA];
  return typeof marca === "string" ? new Date(marca) : null;
}

/** Transforma qualquer valor num texto legível para a planilha. */
function textoDoValor(valor: unknown): string {
  if (valor === null || valor === undefined) return "";
  const data = lerData(valor);
  if (data) return dataHoraBr(data);
  if (typeof valor === "boolean") return valor ? "Sim" : "Não";
  if (typeof valor === "string") return diaBr(valor);
  if (typeof valor === "number") return String(valor);
  if (Array.isArray(valor)) return valor.map(textoDoValor).filter(Boolean).join(" | ");
  return Object.entries(valor as Record<string, unknown>)
    .map(([chave, item]) => [chave, textoDoValor(item)])
    .filter(([, texto]) => texto)
    .map(([chave, texto]) => `${chave}: ${texto}`)
    .join("; ");
}

const NOMES_CAMPOS: Record<string, string> = {
  nome: "Nome",
  cpf: "CPF",
  rg: "RG",
  nascimento: "Nascimento",
  sexo: "Sexo",
  ativo: "Em tratamento",
  telefone: "Telefone",
  email: "E-mail",
  responsavelNome: "Responsável",
  responsavelTelefone: "Telefone do responsável",
  observacoes: "Observações",
  criadoEm: "Cadastrado em",
  atualizadoEm: "Atualizado em",
  "endereco.cep": "CEP",
  "endereco.logradouro": "Rua",
  "endereco.numero": "Número",
  "endereco.complemento": "Complemento",
  "endereco.bairro": "Bairro",
  "endereco.cidade": "Cidade",
  "endereco.uf": "UF",
};

/** Achata o cadastro: endereco.cidade vira uma coluna própria, e assim por diante. */
function achatar(dados: Record<string, unknown>, prefixo = ""): [string, string][] {
  const saida: [string, string][] = [];
  for (const [chave, valor] of Object.entries(dados)) {
    const caminho = prefixo ? `${prefixo}.${chave}` : chave;
    if (valor && typeof valor === "object" && !Array.isArray(valor) && !lerData(valor)) saida.push(...achatar(valor as Record<string, unknown>, caminho));
    else saida.push([caminho, textoDoValor(valor)]);
  }
  return saida;
}

/** Planilha CSV que o Excel brasileiro abre direito (";" e acentos). */
function csv(linhas: Record<string, string>[], colunas: string[]): string {
  const celula = (valor: string) => `"${String(valor ?? "").replace(/"/g, '""')}"`;
  return `﻿${[colunas.map(celula).join(";"), ...linhas.map((linha) => colunas.map((coluna) => celula(linha[coluna] ?? "")).join(";"))].join("\r\n")}`;
}

const texto = (valor: unknown) => (typeof valor === "string" ? valor : "");

interface Acontecimento {
  pacienteId: string;
  quando: Date | null;
  /** Para ordenar: "AAAA-MM-DD HH:MM" */
  ordem: string;
  tipo: string;
  descricao: string;
  situacao: string;
}

/** Tudo o que aconteceu com cada paciente, com data e hora. */
function historico(backup: Backup): Acontecimento[] {
  const lista: Acontecimento[] = [];
  const quando = (dia: string, hora: string, criado: unknown) => {
    if (PARECE_DIA.test(dia)) {
      const [h, m] = (hora || "00:00").split(":").map(Number);
      const data = new Date(Number(dia.slice(0, 4)), Number(dia.slice(5, 7)) - 1, Number(dia.slice(8, 10)), h || 0, m || 0);
      return { quando: data, ordem: `${dia} ${hora || "00:00"}`, mostrar: hora ? dataHoraBr(data) : diaBr(dia) };
    }
    const data = lerData(criado);
    return { quando: data, ordem: data ? data.toISOString() : "", mostrar: data ? dataHoraBr(data) : "" };
  };
  const nomes = (lista: unknown) => (Array.isArray(lista) ? lista.map((item) => texto((item as Record<string, unknown>)?.nome) || texto((item as Record<string, unknown>)?.descricao)).filter(Boolean).join(", ") : "");

  for (const { dados } of backup.colecoes.agendamentos) {
    const tempo = quando(texto(dados.data), texto(dados.hora), dados.criadoEm);
    lista.push({ pacienteId: texto(dados.pacienteId), ...tempo, tipo: "Consulta", descricao: [nomes(dados.servicos), texto(dados.observacoes)].filter(Boolean).join(" · ") || "Consulta", situacao: texto(dados.status) });
  }
  for (const { dados } of backup.colecoes.evolucoes) {
    const tempo = quando(texto(dados.data), "", dados.criadoEm);
    const procedimentos = Array.isArray(dados.procedimentos) ? (dados.procedimentos as unknown[]).map(String).join(", ") : "";
    const dentes = Array.isArray(dados.dentes) && dados.dentes.length ? `dentes ${(dados.dentes as unknown[]).join(", ")}` : "";
    lista.push({ pacienteId: texto(dados.pacienteId), ...tempo, tipo: "Evolução do tratamento", descricao: [procedimentos, dentes, texto(dados.descricao)].filter(Boolean).join(" · "), situacao: "" });
  }
  for (const { dados } of backup.colecoes.orcamentos) {
    const tempo = quando("", "", dados.criadoEm);
    const status = texto(dados.status);
    lista.push({ pacienteId: texto(dados.pacienteId), ...tempo, tipo: "Orçamento", descricao: nomes(dados.itens), situacao: status === "aprovado" ? "Fechado" : status === "concluido" ? "Concluído" : status === "analise" ? "Em análise" : status === "recusado" ? "Recusado" : "Em aberto" });
  }
  for (const { dados } of backup.colecoes.documentos) {
    const tempo = quando(texto(dados.data), "", dados.criadoEm);
    const tipo = texto(dados.tipo);
    lista.push({ pacienteId: texto(dados.pacienteId), ...tempo, tipo: tipo === "atestado" ? "Atestado" : tipo === "declaracao" ? "Declaração" : "Receita", descricao: texto(dados.resumo), situacao: lerData(dados.enviadoEm) ? "Enviado pelo WhatsApp" : "" });
  }
  for (const { id, dados } of backup.colecoes.anamneses) {
    const tempo = quando("", "", dados.atualizadoEm ?? dados.criadoEm);
    lista.push({ pacienteId: texto(dados.pacienteId) || id, ...tempo, tipo: "Anamnese", descricao: texto(dados.queixaPrincipal) ? `Queixa: ${texto(dados.queixaPrincipal)}` : "Ficha preenchida", situacao: "" });
  }
  for (const { id, dados } of backup.colecoes.odontogramas) {
    const tempo = quando("", "", dados.atualizadoEm ?? dados.criadoEm);
    lista.push({ pacienteId: texto(dados.pacienteId) || id, ...tempo, tipo: "Odontograma", descricao: "Odontograma atualizado", situacao: "" });
  }
  return lista;
}

const SITUACAO_CONSULTA: Record<string, string> = { agendado: "Agendada", confirmado: "Confirmada", finalizado: "Atendida", cancelado: "Cancelada", faltou: "Faltou" };

/** As duas planilhas: cadastro completo + histórico com data e hora. */
export function planilhasDosPacientes(backup: Backup): { cadastro: string; historico: string } {
  const eventos = historico(backup);
  const porPaciente = new Map<string, Acontecimento[]>();
  for (const evento of eventos) porPaciente.set(evento.pacienteId, [...(porPaciente.get(evento.pacienteId) ?? []), evento]);

  const agora = new Date();
  const colunas = new Set<string>(["Nome"]);
  const linhas = backup.colecoes.pacientes
    .map(({ id, dados }) => {
      const linha: Record<string, string> = {};
      for (const [campo, valor] of achatar(dados)) {
        const coluna = NOMES_CAMPOS[campo] ?? campo;
        linha[coluna] = campo === "sexo" ? ({ feminino: "Feminino", masculino: "Masculino" }[valor] ?? (valor ? "Outro" : "")) : valor;
        colunas.add(coluna);
      }
      const dele = porPaciente.get(id) ?? [];
      const consultas = dele.filter((evento) => evento.tipo === "Consulta").sort((a, b) => a.ordem.localeCompare(b.ordem));
      const passadas = consultas.filter((evento) => evento.quando && evento.quando <= agora && evento.situacao !== "cancelado");
      const futuras = consultas.filter((evento) => evento.quando && evento.quando > agora && evento.situacao !== "cancelado");
      linha["Consultas"] = String(consultas.length);
      linha["Última consulta"] = passadas.at(-1)?.quando ? dataHoraBr(passadas.at(-1)!.quando!) : "";
      linha["Próxima consulta"] = futuras[0]?.quando ? dataHoraBr(futuras[0].quando!) : "";
      linha["Orçamentos"] = String(dele.filter((evento) => evento.tipo === "Orçamento").length);
      linha["Evoluções"] = String(dele.filter((evento) => evento.tipo === "Evolução do tratamento").length);
      linha["Receitas e atestados"] = String(dele.filter((evento) => ["Receita", "Atestado", "Declaração"].includes(evento.tipo)).length);
      linha["Anamnese"] = dele.some((evento) => evento.tipo === "Anamnese") ? "Sim" : "Não";
      linha["Código do paciente"] = id;
      return linha;
    })
    .sort((a, b) => (a.Nome ?? "").localeCompare(b.Nome ?? "", "pt-BR"));

  // Ordem das colunas: as principais primeiro, o resto (campos novos) depois
  const ordem = ["Nome", "CPF", "RG", "Nascimento", "Sexo", "Telefone", "E-mail", "Em tratamento", "Responsável", "Telefone do responsável", "CEP", "Rua", "Número", "Complemento", "Bairro", "Cidade", "UF", "Observações", "Cadastrado em", "Atualizado em"];
  const extras = ["Consultas", "Última consulta", "Próxima consulta", "Orçamentos", "Evoluções", "Receitas e atestados", "Anamnese", "Código do paciente"];
  const colunasFinais = [...ordem.filter((coluna) => colunas.has(coluna)), ...[...colunas].filter((coluna) => !ordem.includes(coluna)), ...extras];

  const nomeDe = new Map(backup.colecoes.pacientes.map(({ id, dados }) => [id, texto(dados.nome) || "Sem nome"]));
  const linhasHistorico = eventos
    .sort((a, b) => (nomeDe.get(a.pacienteId) ?? "").localeCompare(nomeDe.get(b.pacienteId) ?? "", "pt-BR") || b.ordem.localeCompare(a.ordem))
    .map((evento) => ({
      Paciente: nomeDe.get(evento.pacienteId) ?? "(paciente excluído)",
      "Data e hora": evento.quando ? (evento.ordem.length === 10 || evento.ordem.endsWith(" 00:00") ? diaBr(evento.ordem.slice(0, 10)) : dataHoraBr(evento.quando)) : "",
      Tipo: evento.tipo,
      Descrição: evento.descricao,
      Situação: SITUACAO_CONSULTA[evento.situacao] ?? evento.situacao,
    }));

  return {
    cadastro: csv(linhas, colunasFinais),
    historico: csv(linhasHistorico, ["Paciente", "Data e hora", "Tipo", "Descrição", "Situação"]),
  };
}

/* ------------------------------------------------------------------ */
/* Montar e baixar o .zip                                              */
/* ------------------------------------------------------------------ */

function nomeSeguro(texto: string): string {
  return (
    texto
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[^a-zA-Z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .toLowerCase()
      .slice(0, 40) || "consultorio"
  );
}

function leiaMe(backup: Backup): string {
  const geradoEm = dataHoraBr(new Date(backup.geradoEm));
  const linhas = COLECOES_BACKUP.map(({ id, rotulo }) => `  - ${rotulo}: ${backup.totais[id]}`);
  return [
    `BACKUP DO SYSTEMODONT — ${backup.consultorio.nome || "Consultório"}`,
    `Gerado em ${geradoEm}${backup.geradoPor ? ` por ${backup.geradoPor}` : ""}.`,
    backup.origem === "computador" ? "ATENÇÃO: feito sem internet, com os dados salvos neste computador." : "Dados lidos direto do servidor, no momento do backup.",
    "",
    "O QUE TEM AQUI",
    "  backup-completo.json   Tudo do consultório. É o arquivo usado para",
    "                         devolver os dados: Configurações -> Dados e cópia",
    "                         -> Restaurar backup (escolha este .zip inteiro).",
    "  pacientes/pacientes.csv               Cadastro completo de cada paciente.",
    "  pacientes/historico-dos-pacientes.csv Consultas, evoluções, orçamentos,",
    "                                        receitas e atestados, com data e hora.",
    "  (as planilhas abrem direto no Excel ou no Google Planilhas)",
    "",
    "QUANTIDADES",
    ...linhas,
    `  - Mensagens do chat: ${backup.totais.mensagens}`,
    `  - Pessoas na equipe: ${backup.totais.equipe}`,
    "",
    "Guarde este arquivo num lugar seguro (pen drive, Google Drive...).",
    "Ele tem dados de saúde dos pacientes: não envie para quem não deve ver.",
  ].join("\r\n");
}

export async function montarZip(backup: Backup): Promise<{ arquivo: Blob; nome: string }> {
  const { cadastro, historico } = planilhasDosPacientes(backup);
  const geradoEm = new Date(backup.geradoEm);
  const carimbo = `${geradoEm.getFullYear()}-${DOIS(geradoEm.getMonth() + 1)}-${DOIS(geradoEm.getDate())}_${DOIS(geradoEm.getHours())}h${DOIS(geradoEm.getMinutes())}`;
  const arquivo = await criarZip(
    [
      { nome: "LEIA-ME.txt", conteudo: leiaMe(backup) },
      { nome: "backup-completo.json", conteudo: JSON.stringify(backup) },
      { nome: "pacientes/pacientes.csv", conteudo: cadastro },
      { nome: "pacientes/historico-dos-pacientes.csv", conteudo: historico },
    ],
    geradoEm,
  );
  return { arquivo, nome: `systemodont-backup-${nomeSeguro(backup.consultorio.nome)}-${carimbo}.zip` };
}

export function baixarBlob(nome: string, arquivo: Blob) {
  const url = URL.createObjectURL(arquivo);
  const link = document.createElement("a");
  link.href = url;
  link.download = nome;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 10_000);
}

/** Faz o backup completo, baixa o .zip e anota a data na clínica. */
export async function fazerBackup(aoAvancar?: (progresso: ProgressoBackup) => void, automatico = false): Promise<Backup> {
  const backup = await lerConsultorioInteiro(aoAvancar);
  const { arquivo, nome } = await montarZip(backup);
  baixarBlob(nome, arquivo);
  registrarAcesso({ acao: "backup", area: "Backup do consultório", detalhe: `${automatico ? "Automático" : "Manual"} · ${totalDeRegistros(backup)} registros` });
  await anotarBackup(automatico).catch(() => undefined);
  return backup;
}

/* ------------------------------------------------------------------ */
/* Frequência e data do último backup (ficam na clínica)              */
/* ------------------------------------------------------------------ */

export type FrequenciaBackup = 0 | 15 | 30;

export interface ConfigBackup {
  frequenciaDias: FrequenciaBackup;
  ultimoEm: Date | null;
  ultimoPor: string;
  ultimoAutomatico: boolean;
}

export function lerConfigBackup(dadosClinica: DocumentData | undefined): ConfigBackup {
  const bruto = (dadosClinica?.backup ?? {}) as Record<string, unknown>;
  const dias = bruto.frequenciaDias;
  const ultimo = bruto.ultimoEm as Timestamp | null | undefined;
  return {
    frequenciaDias: dias === 15 || dias === 30 || dias === 0 ? dias : 30,
    ultimoEm: ultimo && typeof ultimo.toDate === "function" ? ultimo.toDate() : null,
    ultimoPor: typeof bruto.ultimoPor === "string" ? bruto.ultimoPor : "",
    ultimoAutomatico: bruto.ultimoAutomatico === true,
  };
}

export async function salvarFrequencia(dias: FrequenciaBackup): Promise<void> {
  await setDoc(meuConsultorio(), { backup: { frequenciaDias: dias } }, { merge: true });
}

async function anotarBackup(automatico: boolean): Promise<void> {
  const quem = auth.currentUser?.displayName || auth.currentUser?.email || "";
  await setDoc(meuConsultorio(), { backup: { ultimoEm: serverTimestamp(), ultimoPor: quem, ultimoAutomatico: automatico } }, { merge: true });
}

/** Já passou da hora do próximo backup automático? */
export function backupVencido(config: ConfigBackup, agora = Date.now()): boolean {
  if (config.frequenciaDias === 0) return false;
  if (!config.ultimoEm) return true;
  return agora - config.ultimoEm.getTime() >= config.frequenciaDias * 86_400_000;
}

/* ------------------------------------------------------------------ */
/* Abrir um arquivo de backup                                          */
/* ------------------------------------------------------------------ */

export interface BackupAberto {
  backup: Backup;
  /** Cópia antiga (.json, de antes deste backup novo) */
  antigo: boolean;
  nomeArquivo: string;
}

/** Aceita o .zip novo, o backup-completo.json tirado do zip e a cópia .json antiga. */
export async function abrirArquivoDeBackup(arquivo: File): Promise<BackupAberto> {
  let textoJson: string;
  const ehZip = arquivo.name.toLowerCase().endsWith(".zip") || arquivo.type.includes("zip");
  if (ehZip) {
    const conteudo = await lerZip(arquivo);
    const json = [...conteudo.entries()].find(([nome]) => nome.toLowerCase().endsWith("backup-completo.json"))?.[1];
    if (!json) throw new Error("Este .zip não é um backup do SystemOdont (falta o backup-completo.json).");
    textoJson = new TextDecoder().decode(json);
  } else {
    textoJson = await arquivo.text();
  }

  let bruto: Record<string, unknown>;
  try {
    bruto = JSON.parse(textoJson) as Record<string, unknown>;
  } catch {
    throw new Error("Não consegui ler o arquivo. Ele pode estar danificado.");
  }
  if (bruto.sistema !== "SystemOdont") throw new Error("Este arquivo não é um backup do SystemOdont.");

  if (bruto.tipo === "backup-completo") return { backup: bruto as unknown as Backup, antigo: false, nomeArquivo: arquivo.name };

  // Cópia antiga: { versao: 1, geradoEm, dados: { pacientes: [{ id, ...campos }] } }
  const dados = (bruto.dados ?? {}) as Record<string, Record<string, unknown>[]>;
  const colecoes = {} as Record<IdColecaoBackup, Registro[]>;
  for (const { id } of COLECOES_BACKUP) {
    colecoes[id] = (dados[id] ?? []).map(({ id: idRegistro, ...resto }) => ({ id: String(idRegistro), dados: resto }));
  }
  const totais = Object.fromEntries(COLECOES_BACKUP.map(({ id }) => [id, colecoes[id].length])) as Backup["totais"];
  totais.mensagens = 0;
  totais.equipe = 0;
  return {
    antigo: true,
    nomeArquivo: arquivo.name,
    backup: {
      sistema: "SystemOdont",
      tipo: "backup-completo",
      versao: 2,
      geradoEm: typeof bruto.geradoEm === "string" ? bruto.geradoEm : new Date().toISOString(),
      geradoPor: "",
      origem: "servidor",
      consultorio: { id: "", nome: "", dados: {} },
      equipe: [],
      colecoes,
      totais,
    },
  };
}

/* ------------------------------------------------------------------ */
/* Restaurar                                                           */
/* ------------------------------------------------------------------ */

export interface OpcoesRestauracao {
  /**
   * true  = o consultório fica IGUAL ao backup (apaga o que foi criado depois)
   * false = devolve o que está no backup e mantém o que foi criado depois
   */
  substituir: boolean;
  /** Devolver os dados da clínica (nome, logo, endereço...) */
  clinica: boolean;
  /** Recolocar na equipe quem estava no backup e saiu depois */
  equipe: boolean;
}

export interface ResultadoRestauracao {
  gravados: number;
  apagados: number;
  equipeDevolvida: number;
}

const POR_LOTE = 200;

/** Grava em lotes; se um lote for recusado, tenta um por um (para não perder o resto). */
async function gravarEmLotes(colecao: CollectionReference, registros: Registro[], antigo: boolean): Promise<number> {
  let gravados = 0;
  for (let inicio = 0; inicio < registros.length; inicio += POR_LOTE) {
    const parte = registros.slice(inicio, inicio + POR_LOTE);
    const lote = writeBatch(db);
    for (const { id, dados } of parte) lote.set(doc(colecao, id), decodificar(dados, antigo) as DocumentData);
    try {
      await lote.commit();
    } catch (erro) {
      if ((erro as FirebaseError)?.code !== "permission-denied" && (erro as FirebaseError)?.code !== "invalid-argument") throw erro;
      for (const { id, dados } of parte) await setDoc(doc(colecao, id), decodificar(dados, antigo) as DocumentData);
    }
    gravados += parte.length;
  }
  return gravados;
}

async function apagarSobrando(colecao: CollectionReference, manter: Set<string>, antesDeApagar?: (id: string) => Promise<void>): Promise<number> {
  const atuais = await getDocsFromServer(colecao);
  const sobrando = atuais.docs.filter((item) => !manter.has(item.id));
  for (const item of sobrando) if (antesDeApagar) await antesDeApagar(item.id);
  for (let inicio = 0; inicio < sobrando.length; inicio += POR_LOTE) {
    const lote = writeBatch(db);
    sobrando.slice(inicio, inicio + POR_LOTE).forEach((item) => lote.delete(item.ref));
    await lote.commit();
  }
  return sobrando.length;
}

export async function restaurarBackup(aberto: BackupAberto, opcoes: OpcoesRestauracao, aoAvancar?: (progresso: ProgressoBackup) => void): Promise<ResultadoRestauracao> {
  if (!navigator.onLine) throw new FirebaseError("unavailable", "Restaurar precisa de internet.");
  const papel = useAuthStore.getState().consultorio?.papel;
  if (papel !== "dono" && papel !== "adm") throw new FirebaseError("permission-denied", "Só administradores restauram backup.");

  const { backup, antigo } = aberto;
  const consultorio = meuConsultorio();
  const total = COLECOES_BACKUP.length + 2;
  let feitas = 0;
  const avancar = (rotulo: string) => aoAvancar?.({ feitas: feitas++, total, rotulo });
  const resultado: ResultadoRestauracao = { gravados: 0, apagados: 0, equipeDevolvida: 0 };

  avancar("Dados da clínica");
  if (opcoes.clinica && Object.keys(backup.consultorio.dados).length > 0) {
    const { donoId: _dono, backup: _config, criadoEm: _criado, ...dados } = decodificar(backup.consultorio.dados, antigo) as Record<string, unknown>;
    await setDoc(consultorio, { ...dados, atualizadoEm: serverTimestamp() }, { merge: true });
  }

  for (const { id, rotulo } of COLECOES_BACKUP) {
    avancar(rotulo);
    const registros = backup.colecoes[id] ?? [];
    const colecao = minhaColecao(id);
    if (opcoes.substituir) {
      const manter = new Set(registros.map((registro) => registro.id));
      resultado.apagados += await apagarSobrando(
        colecao,
        manter,
        id === "conversas" ? (conversa) => apagarSobrando(collection(colecao, conversa, "mensagens"), new Set()).then(() => undefined) : undefined,
      );
    }
    resultado.gravados += await gravarEmLotes(colecao, registros.map(({ id: idRegistro, dados }) => ({ id: idRegistro, dados })), antigo);
    if (id === "conversas") {
      for (const conversa of registros) {
        const mensagens = conversa.mensagens ?? [];
        const pasta = collection(colecao, conversa.id, "mensagens");
        if (opcoes.substituir) resultado.apagados += await apagarSobrando(pasta, new Set(mensagens.map((item) => item.id)));
        resultado.gravados += await gravarEmLotes(pasta, mensagens, antigo);
      }
    }
  }

  avancar("Equipe");
  // Só faz sentido no MESMO consultório (as contas da equipe apontam para ele)
  if (opcoes.equipe && backup.consultorio.id === consultorio.id) {
    const atuais = new Set((await getDocsFromServer(collection(consultorio, "membros"))).docs.map((item) => item.id));
    const souDono = papel === "dono";
    for (const membro of backup.equipe) {
      if (atuais.has(membro.id) || membro.papel === "dono") continue;
      if (membro.papel === "adm" && !souDono) continue;
      await setDoc(doc(consultorio, "membros", membro.id), {
        nome: membro.nome,
        email: membro.email,
        papel: membro.papel === "adm" ? "adm" : "funcionario",
        ativo: membro.ativo,
        criadoPor: auth.currentUser?.uid ?? "",
        criadoEm: serverTimestamp(),
      });
      resultado.equipeDevolvida += 1;
    }
  }
  aoAvancar?.({ feitas: total, total, rotulo: "Pronto" });
  registrarAcesso({ acao: "restaurou", area: "Backup do consultório", detalhe: `${opcoes.substituir ? "Deixou igual ao backup" : "Juntou"} · ${resultado.gravados} registros · backup de ${backup.geradoEm.slice(0, 10)}` });
  return resultado;
}

/** Quantos registros o backup tem (sem contar mensagens e equipe). */
export function totalDeRegistros(backup: Backup): number {
  return COLECOES_BACKUP.reduce((soma, { id }) => soma + (backup.totais[id] ?? 0), 0);
}

export { ROTULO as ROTULO_COLECAO };
