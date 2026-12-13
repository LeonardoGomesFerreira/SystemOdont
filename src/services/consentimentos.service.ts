/**
 * Termo LGPD de cada paciente: consultorios/{id}/consentimentos/{pacienteId}
 *
 * Um documento por paciente com a situação atual (assinou? autorizou o quê?
 * pediu exclusão?) e um histórico curto de tudo o que mudou.
 */
import { doc, serverTimestamp, type DocumentData, type Timestamp } from "firebase/firestore";
import { VERSAO_TERMO_PACIENTE, type IdUsoOpcional } from "@/constants/lgpd";
import { auth } from "@/services/firebase/conexao";
import { minhaColecao } from "@/services/firebase/dados";
import { setDoc } from "@/services/firebase/gravacao";

export type FormaAssinatura = "tela" | "papel";

export interface EventoConsentimento {
  /** ISO */
  em: string;
  acao: "assinou" | "revogou" | "mudou-escolhas" | "pedido-exclusao";
  por: string;
  detalhe: string;
}

export interface Consentimento {
  pacienteId: string;
  /** null = ainda não assinou (ou revogou) */
  aceitoEm: Date | null;
  versao: string;
  forma: FormaAssinatura;
  /** Assinatura desenhada na tela (imagem PNG em data URL) */
  assinatura: string | null;
  /** Quem assinou (paciente ou responsável) */
  assinante: string;
  escolhas: Record<IdUsoOpcional, boolean>;
  registradoPor: string;
  /** Pedido de exclusão atendido: dados de contato apagados */
  restritoEm: Date | null;
  historico: EventoConsentimento[];
}

const paraData = (valor: unknown) => ((valor as Timestamp | null)?.toDate ? (valor as Timestamp).toDate() : null);

export function lerConsentimento(id: string, dados: DocumentData): Consentimento {
  const escolhas = (dados.escolhas ?? {}) as Partial<Record<IdUsoOpcional, boolean>>;
  return {
    pacienteId: typeof dados.pacienteId === "string" ? dados.pacienteId : id,
    aceitoEm: paraData(dados.aceitoEm),
    versao: typeof dados.versao === "string" ? dados.versao : "",
    forma: dados.forma === "papel" ? "papel" : "tela",
    assinatura: typeof dados.assinatura === "string" ? dados.assinatura : null,
    assinante: typeof dados.assinante === "string" ? dados.assinante : "",
    escolhas: { contato: escolhas.contato === true, imagens: escolhas.imagens === true },
    registradoPor: typeof dados.registradoPor === "string" ? dados.registradoPor : "",
    restritoEm: paraData(dados.restritoEm),
    historico: Array.isArray(dados.historico) ? (dados.historico as EventoConsentimento[]).slice(-30) : [],
  };
}

/** O termo está valendo (assinado na versão atual ou anterior e não revogado). */
export const termoAssinado = (consentimento: Consentimento | undefined) => Boolean(consentimento?.aceitoEm);

const quemEstaUsando = () => auth.currentUser?.displayName || auth.currentUser?.email || "";

function evento(acao: EventoConsentimento["acao"], detalhe: string): EventoConsentimento {
  return { em: new Date().toISOString(), acao, por: quemEstaUsando(), detalhe };
}

const referencia = (pacienteId: string) => doc(minhaColecao("consentimentos"), pacienteId);

export interface NovoTermo {
  forma: FormaAssinatura;
  assinatura: string | null;
  assinante: string;
  escolhas: Record<IdUsoOpcional, boolean>;
}

const resumoEscolhas = (escolhas: Record<IdUsoOpcional, boolean>) =>
  `Lembretes: ${escolhas.contato ? "sim" : "não"} · Imagens para ensino: ${escolhas.imagens ? "sim" : "não"}`;

/** Registra o termo assinado (na tela ou no papel). */
export async function salvarTermo(pacienteId: string, novo: NovoTermo, anterior: Consentimento | undefined): Promise<void> {
  await setDoc(
    referencia(pacienteId),
    {
      pacienteId,
      aceitoEm: serverTimestamp(),
      versao: VERSAO_TERMO_PACIENTE,
      forma: novo.forma,
      assinatura: novo.forma === "tela" ? novo.assinatura : null,
      assinante: novo.assinante.trim(),
      escolhas: novo.escolhas,
      registradoPor: quemEstaUsando(),
      historico: [...(anterior?.historico ?? []), evento("assinou", `${novo.forma === "papel" ? "No papel" : "Na tela"} · ${resumoEscolhas(novo.escolhas)}`)].slice(-30),
    },
    { merge: true },
  );
}

/** Muda só as autorizações opcionais (ex.: paciente pediu para não receber lembretes). */
export async function mudarEscolhas(pacienteId: string, escolhas: Record<IdUsoOpcional, boolean>, anterior: Consentimento): Promise<void> {
  await setDoc(
    referencia(pacienteId),
    { escolhas, historico: [...anterior.historico, evento("mudou-escolhas", resumoEscolhas(escolhas))].slice(-30) },
    { merge: true },
  );
}

/** O paciente revogou o consentimento: o termo deixa de valer (o prontuário continua, por lei). */
export async function revogarTermo(pacienteId: string, anterior: Consentimento): Promise<void> {
  await setDoc(
    referencia(pacienteId),
    {
      aceitoEm: null,
      assinatura: null,
      escolhas: { contato: false, imagens: false },
      historico: [...anterior.historico, evento("revogou", "Termo e autorizações revogados")].slice(-30),
    },
    { merge: true },
  );
}

/** Anota que o pedido de exclusão foi atendido. */
export async function marcarRestrito(pacienteId: string, anterior: Consentimento | undefined, detalhe: string): Promise<void> {
  await setDoc(
    referencia(pacienteId),
    {
      pacienteId,
      restritoEm: serverTimestamp(),
      escolhas: { contato: false, imagens: false },
      historico: [...(anterior?.historico ?? []), evento("pedido-exclusao", detalhe)].slice(-30),
    },
    { merge: true },
  );
}
