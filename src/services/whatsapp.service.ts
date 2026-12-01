/**
 * Chat com os pacientes pelo WhatsApp Business (API oficial da Meta).
 *
 * Onde fica cada coisa no Firestore:
 *   usuarios/{id}/conversas/{conversaId}                 → uma conversa por paciente
 *   usuarios/{id}/conversas/{conversaId}/mensagens/{id}  → as mensagens
 *   usuarios/{id}/integracoes/whatsapp                   → número conectado (sem o token)
 *
 * O TOKEN da Meta nunca fica no app: quem fala com a Meta é o servidor
 * (pasta functions/, Cloud Functions do Firebase).
 *
 * Dois modos:
 *   CONECTADO → envia e recebe aqui dentro (com ✓✓ de entregue/lida)
 *   SIMPLES   → sem conexão: a mensagem fica no histórico e abre no WhatsApp do computador
 */
import { collection, doc, getDoc, getDocs, serverTimestamp, type Timestamp } from "firebase/firestore";
import { setDoc, updateDoc, writeBatch } from "@/services/firebase/gravacao";
import { getFunctions, httpsCallable } from "firebase/functions";
import { db } from "@/services/firebase/conexao";
import { minhaColecao } from "@/services/firebase/dados";
import type { Paciente } from "@/services/pacientes.service";
import { abrirLink, linkWhatsApp } from "@/utils/links";

/** Região das funções (São Paulo: mais perto, mais rápido). */
const funcoes = () => getFunctions(db.app, "southamerica-east1");

export type StatusMensagem = "enviando" | "enviada" | "entregue" | "lida" | "falhou" | "manual";

export interface Mensagem {
  id: string;
  de: "clinica" | "paciente";
  texto: string;
  tipo: "texto" | "modelo" | "midia";
  /** Nome do modelo aprovado (quando tipo = "modelo"). */
  modelo: string;
  status: StatusMensagem;
  erro: string;
  criadaEm: Date;
}

export interface Conversa {
  id: string;
  pacienteId: string | null;
  nome: string;
  /** Só números, com o 55 na frente: "5511988887777". */
  telefone: string;
  ultimaMensagem: { texto: string; de: "clinica" | "paciente"; status: StatusMensagem } | null;
  naoLidas: number;
  /** Até quando dá para mandar mensagem livre (24 h depois da última do paciente). */
  janelaAte: Date | null;
  atualizadaEm: Date | null;
}

export interface IntegracaoWhatsApp {
  conectado: boolean;
  numero: string;
  nomeVerificado: string;
  phoneNumberId: string;
  wabaId: string;
}

export interface ModeloWhatsApp {
  nome: string;
  idioma: string;
  categoria: string;
  /** Texto do corpo, com {{1}}, {{2}}... */
  corpo: string;
  variaveis: number;
}

/* ------------------------------------------------------------------ */
/* Leitura                                                             */
/* ------------------------------------------------------------------ */

const texto = (valor: unknown) => (typeof valor === "string" ? valor : "");
const data = (valor: unknown): Date | null => {
  const marca = valor as Timestamp | null | undefined;
  return marca && typeof marca.toDate === "function" ? marca.toDate() : null;
};
const STATUS: StatusMensagem[] = ["enviando", "enviada", "entregue", "lida", "falhou", "manual"];

export function lerConversa(id: string, dados: Record<string, unknown>): Conversa {
  const ultima = dados.ultimaMensagem as Record<string, unknown> | undefined;
  return {
    id,
    pacienteId: texto(dados.pacienteId) || null,
    nome: texto(dados.nome) || "Contato",
    telefone: texto(dados.telefone),
    ultimaMensagem: ultima
      ? {
          texto: texto(ultima.texto),
          de: ultima.de === "paciente" ? "paciente" : "clinica",
          status: STATUS.includes(ultima.status as StatusMensagem) ? (ultima.status as StatusMensagem) : "enviada",
        }
      : null,
    naoLidas: typeof dados.naoLidas === "number" ? dados.naoLidas : 0,
    janelaAte: data(dados.janelaAte),
    atualizadaEm: data(dados.atualizadaEm),
  };
}

export function lerMensagem(id: string, dados: Record<string, unknown>): Mensagem {
  return {
    id,
    de: dados.de === "paciente" ? "paciente" : "clinica",
    texto: texto(dados.texto),
    tipo: dados.tipo === "modelo" || dados.tipo === "midia" ? dados.tipo : "texto",
    modelo: texto(dados.modelo),
    status: STATUS.includes(dados.status as StatusMensagem) ? (dados.status as StatusMensagem) : "enviada",
    erro: texto(dados.erro),
    // Enquanto o servidor não confirma, o horário é "agora"
    criadaEm: data(dados.criadaEm) ?? new Date(),
  };
}

export function lerIntegracao(dados: Record<string, unknown> | undefined): IntegracaoWhatsApp {
  return {
    conectado: dados?.conectado === true,
    numero: texto(dados?.numero),
    nomeVerificado: texto(dados?.nomeVerificado),
    phoneNumberId: texto(dados?.phoneNumberId),
    wabaId: texto(dados?.wabaId),
  };
}

/* ------------------------------------------------------------------ */
/* Telefones                                                           */
/* ------------------------------------------------------------------ */

/** "(11) 98888-7777" → "5511988887777" */
export function telefoneInternacional(telefone: string): string {
  const numeros = telefone.replace(/\D/g, "");
  if (!numeros) return "";
  return numeros.startsWith("55") && numeros.length >= 12 ? numeros : `55${numeros}`;
}

/** Id da conversa: o do paciente (ou "wa_<número>" para quem não está cadastrado). */
export const idDaConversa = (paciente: Pick<Paciente, "id">) => paciente.id;

/* ------------------------------------------------------------------ */
/* Conversas                                                           */
/* ------------------------------------------------------------------ */

/** Garante que existe a conversa do paciente (cria se for a primeira vez). */
export function abrirConversa(paciente: Paciente): Promise<void> {
  return setDoc(
    doc(minhaColecao("conversas"), idDaConversa(paciente)),
    { pacienteId: paciente.id, nome: paciente.nome, telefone: telefoneInternacional(paciente.telefone), atualizadaEm: serverTimestamp() },
    { merge: true },
  );
}

export function marcarComoLida(conversaId: string): Promise<void> {
  return updateDoc(doc(minhaColecao("conversas"), conversaId), { naoLidas: 0 });
}

/** Cópia completa das conversas (com as mensagens) para o "Desfazer". */
export interface BackupConversa {
  id: string;
  dados: Record<string, unknown>;
  mensagens: { id: string; dados: Record<string, unknown> }[];
}

/** Exclui conversas inteiras. Devolve a cópia para poder desfazer. */
export async function excluirConversas(lista: Conversa[]): Promise<BackupConversa[]> {
  const backup: BackupConversa[] = [];
  for (const conversa of lista) {
    const referencia = doc(minhaColecao("conversas"), conversa.id);
    const [atual, mensagens] = await Promise.all([getDoc(referencia), getDocs(collection(referencia, "mensagens"))]);
    backup.push({
      id: conversa.id,
      dados: atual.data() ?? {},
      mensagens: mensagens.docs.map((mensagem) => ({ id: mensagem.id, dados: mensagem.data() })),
    });
    // Lotes de até 450 (o limite do Firestore é 500)
    const documentos = [...mensagens.docs.map((mensagem) => mensagem.ref), referencia];
    for (let inicio = 0; inicio < documentos.length; inicio += 450) {
      const lote = writeBatch(db);
      for (const item of documentos.slice(inicio, inicio + 450)) lote.delete(item);
      await lote.commit();
    }
  }
  return backup;
}

export async function restaurarConversas(backup: BackupConversa[]): Promise<void> {
  for (const conversa of backup) {
    const referencia = doc(minhaColecao("conversas"), conversa.id);
    const operacoes: [ReturnType<typeof doc>, Record<string, unknown>][] = [
      [referencia, conversa.dados],
      ...conversa.mensagens.map((mensagem): [ReturnType<typeof doc>, Record<string, unknown>] => [doc(collection(referencia, "mensagens"), mensagem.id), mensagem.dados]),
    ];
    for (let inicio = 0; inicio < operacoes.length; inicio += 450) {
      const lote = writeBatch(db);
      for (const [alvo, dados] of operacoes.slice(inicio, inicio + 450)) lote.set(alvo, dados);
      await lote.commit();
    }
  }
}

/* ------------------------------------------------------------------ */
/* Enviar                                                              */
/* ------------------------------------------------------------------ */

interface Envio {
  conversa: Conversa;
  texto: string;
  /** Modelo aprovado da Meta (obrigatório fora da janela de 24 h). */
  modelo?: { nome: string; idioma: string; parametros: string[] };
  conectado: boolean;
}

/**
 * Coloca a mensagem na conversa NA HORA (aparece com o reloginho) e:
 * - conectado: o servidor envia pela API e atualiza para ✓, ✓✓...
 * - simples: abre o WhatsApp do computador com o texto pronto
 */
export async function enviarMensagem({ conversa, texto: conteudo, modelo, conectado }: Envio): Promise<void> {
  const conversaRef = doc(minhaColecao("conversas"), conversa.id);
  const mensagemRef = doc(collection(conversaRef, "mensagens"));
  const status: StatusMensagem = conectado ? "enviando" : "manual";

  const lote = writeBatch(db);
  lote.set(mensagemRef, { de: "clinica", texto: conteudo, tipo: modelo ? "modelo" : "texto", modelo: modelo?.nome ?? "", status, criadaEm: serverTimestamp() });
  lote.set(conversaRef, { ultimaMensagem: { texto: conteudo, de: "clinica", status }, ultimaMensagemId: mensagemRef.id, atualizadaEm: serverTimestamp() }, { merge: true });
  // Sem esperar o servidor: funciona offline e a tela atualiza na hora
  void lote.commit();

  if (!conectado) {
    await abrirLink(linkWhatsApp(conversa.telefone, conteudo));
    return;
  }

  try {
    await httpsCallable(funcoes(), "enviarWhatsApp")({ conversaId: conversa.id, mensagemId: mensagemRef.id, modelo: modelo ?? null });
  } catch (erro) {
    // Se o servidor nem respondeu, marca a falha aqui mesmo
    await updateDoc(mensagemRef, { status: "falhou", erro: erro instanceof Error ? erro.message : "Não foi possível enviar" }).catch(() => undefined);
    throw erro;
  }
}

/** Tenta de novo uma mensagem que falhou. */
export async function reenviarMensagem(conversa: Conversa, mensagem: Mensagem): Promise<void> {
  const mensagemRef = doc(collection(doc(minhaColecao("conversas"), conversa.id), "mensagens"), mensagem.id);
  await updateDoc(mensagemRef, { status: "enviando", erro: "" });
  await httpsCallable(funcoes(), "enviarWhatsApp")({ conversaId: conversa.id, mensagemId: mensagem.id, modelo: null });
}

/** Conta uma mensagem recebida como lida também para o paciente (✓✓ azul do lado dele). */
export function avisarLeitura(conversaId: string): Promise<unknown> {
  return httpsCallable(funcoes(), "lerWhatsApp")({ conversaId }).catch(() => undefined);
}

/* ------------------------------------------------------------------ */
/* Conexão com a Meta                                                  */
/* ------------------------------------------------------------------ */

export interface DadosConexao {
  token: string;
  phoneNumberId: string;
  wabaId: string;
}

export async function conectarWhatsApp(dados: DadosConexao): Promise<IntegracaoWhatsApp> {
  const resposta = await httpsCallable<DadosConexao, Record<string, unknown>>(funcoes(), "conectarWhatsApp")(dados);
  return lerIntegracao(resposta.data);
}

export function desconectarWhatsApp(): Promise<unknown> {
  return httpsCallable(funcoes(), "desconectarWhatsApp")({});
}

export async function listarModelos(): Promise<ModeloWhatsApp[]> {
  const resposta = await httpsCallable<Record<string, never>, ModeloWhatsApp[]>(funcoes(), "modelosWhatsApp")({});
  return resposta.data;
}
