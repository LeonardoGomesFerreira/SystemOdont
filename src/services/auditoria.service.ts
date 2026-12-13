/**
 * Registro de acessos (LGPD): quem abriu, alterou, apagou ou exportou dados
 * de pacientes, com data e hora.
 *
 *   consultorios/{id}/auditoria/{auto}
 *     { em, uid, nome, papel, acao, area, pacienteId, pacienteNome, detalhe }
 *
 * Regras do banco: qualquer pessoa da equipe ESCREVE (só em nome dela), só o
 * dono e os administradores LEEM, e ninguém altera ou apaga um registro.
 *
 * As gravações são registradas sozinhas (via aoGravar, em gravacao.ts) e a
 * abertura da ficha/prontuário é registrada pelas telas.
 */
import {
  doc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  where,
  type DocumentData,
} from "firebase/firestore";
import { auth } from "@/services/firebase/conexao";
import { minhaColecao } from "@/services/firebase/dados";
import { aoGravar, type TipoGravacao } from "@/services/firebase/gravacao";
import { useAgendamentos } from "@/stores/agendamentos.store";
import { useAuthStore } from "@/stores/auth.store";
import { useDocumentos } from "@/stores/documentos.store";
import { useEvolucoes } from "@/stores/evolucoes.store";
import { useOrcamentos } from "@/stores/orcamentos.store";
import { usePacientes } from "@/stores/pacientes.store";

export type AcaoAuditoria = "abriu" | "salvou" | "editou" | "apagou" | "exportou" | "imprimiu" | "restringiu" | "backup" | "restaurou";

export const NOME_ACAO: Record<AcaoAuditoria, string> = {
  abriu: "Abriu",
  salvou: "Salvou",
  editou: "Alterou",
  apagou: "Apagou",
  exportou: "Exportou",
  imprimiu: "Gerou PDF",
  restringiu: "Pedido de exclusão",
  backup: "Fez backup",
  restaurou: "Restaurou backup",
};

/** Coleções com dados de pacientes (as outras não entram no registro). */
const AREAS: Record<string, string> = {
  pacientes: "Cadastro do paciente",
  anamneses: "Anamnese",
  odontogramas: "Odontograma",
  evolucoes: "Evolução do tratamento",
  orcamentos: "Orçamento",
  documentos: "Receita / atestado",
  agendamentos: "Agendamento",
  consentimentos: "Termo LGPD",
};

/** Nestas, o id do documento É o id do paciente. */
const ID_E_PACIENTE = new Set(["pacientes", "anamneses", "odontogramas", "consentimentos"]);

export interface RegistroAuditoria {
  id: string;
  em: Date | null;
  uid: string;
  nome: string;
  papel: string;
  acao: AcaoAuditoria;
  area: string;
  pacienteId: string;
  pacienteNome: string;
  detalhe: string;
}

function lerRegistro(id: string, dados: DocumentData): RegistroAuditoria {
  const em = dados.em as Timestamp | null | undefined;
  return {
    id,
    em: em?.toDate ? em.toDate() : null,
    uid: String(dados.uid ?? ""),
    nome: String(dados.nome ?? ""),
    papel: String(dados.papel ?? ""),
    acao: (dados.acao in NOME_ACAO ? dados.acao : "abriu") as AcaoAuditoria,
    area: String(dados.area ?? ""),
    pacienteId: String(dados.pacienteId ?? ""),
    pacienteNome: String(dados.pacienteNome ?? ""),
    detalhe: String(dados.detalhe ?? ""),
  };
}

/* ------------------------------------------------------------------ */
/* Registrar                                                           */
/* ------------------------------------------------------------------ */

/** Não repete o mesmo registro (mesma pessoa, ação e documento) dentro deste tempo. */
const INTERVALO_MINIMO = 3 * 60 * 1000;
const recentes = new Map<string, number>();

function nomeDoPaciente(id: string): string {
  return usePacientes.getState().pacientes.find((paciente) => paciente.id === id)?.nome ?? "";
}

export interface NovoRegistro {
  acao: AcaoAuditoria;
  area: string;
  pacienteId?: string;
  pacienteNome?: string;
  detalhe?: string;
  /** Chave para não repetir (ex.: "abriu:prontuario:ID") */
  chave?: string;
}

/** Grava um registro (não espera a nuvem; sem internet, sobe depois). */
export function registrarAcesso(novo: NovoRegistro): void {
  const usuario = auth.currentUser;
  const consultorio = useAuthStore.getState().consultorio;
  if (!usuario || !consultorio) return;

  if (novo.chave) {
    const agora = Date.now();
    const ultima = recentes.get(novo.chave) ?? 0;
    if (agora - ultima < INTERVALO_MINIMO) return;
    recentes.set(novo.chave, agora);
  }

  const pacienteId = novo.pacienteId ?? "";
  try {
    void setDoc(doc(minhaColecao("auditoria")), {
      em: serverTimestamp(),
      uid: usuario.uid,
      nome: usuario.displayName || usuario.email || "",
      papel: consultorio.papel,
      acao: novo.acao,
      area: novo.area,
      pacienteId,
      pacienteNome: novo.pacienteNome ?? (pacienteId ? nomeDoPaciente(pacienteId) : ""),
      detalhe: (novo.detalhe ?? "").slice(0, 300),
    }).catch((erro: unknown) => console.warn("Registro de acesso:", erro));
  } catch (erro) {
    console.warn("Registro de acesso:", erro);
  }
}

/** Abriu a ficha / prontuário / anamnese de um paciente. */
export function registrarAbertura(area: string, pacienteId: string, pacienteNome?: string) {
  registrarAcesso({ acao: "abriu", area, pacienteId, pacienteNome, chave: `abriu:${area}:${pacienteId}` });
}

/** Descobre de qual paciente é um documento (para as gravações sem pacienteId nos dados). */
function pacienteDoDocumento(colecao: string, id: string, dados: unknown): string {
  if (ID_E_PACIENTE.has(colecao)) return id;
  const doDado = (dados as { pacienteId?: unknown } | null)?.pacienteId;
  if (typeof doDado === "string" && doDado) return doDado;
  const lista =
    colecao === "evolucoes"
      ? useEvolucoes.getState().evolucoes
      : colecao === "orcamentos"
        ? useOrcamentos.getState().orcamentos
        : colecao === "documentos"
          ? useDocumentos.getState().documentos
          : colecao === "agendamentos"
            ? useAgendamentos.getState().agendamentos
            : [];
  return (lista as { id: string; pacienteId?: string }[]).find((item) => item.id === id)?.pacienteId ?? "";
}

let iniciado = false;

/** Liga o registro automático das gravações (chamado uma vez, no layout). */
export function iniciarRegistroDeAcessos() {
  if (iniciado) return;
  iniciado = true;
  aoGravar((caminho: string, tipo: TipoGravacao, dados: unknown) => {
    // consultorios/{id}/{colecao}/{documento}
    const partes = caminho.split("/");
    if (partes.length !== 4 || partes[0] !== "consultorios") return;
    const colecao = partes[2]!;
    const area = AREAS[colecao];
    if (!area) return;
    const documento = partes[3]!;
    const pacienteId = pacienteDoDocumento(colecao, documento, dados);
    registrarAcesso({ acao: tipo, area, pacienteId, chave: `${tipo}:${colecao}:${documento}` });
  });
}

/* ------------------------------------------------------------------ */
/* Ler (só dono e administradores)                                     */
/* ------------------------------------------------------------------ */

/** Registros dos últimos `dias`, mais novos primeiro (tempo real). */
export function ouvirRegistros(dias: number, quantos: number, aoMudar: (lista: RegistroAuditoria[]) => void, aoFalhar: (erro: unknown) => void) {
  const desde = Timestamp.fromDate(new Date(Date.now() - dias * 86_400_000));
  return onSnapshot(
    query(minhaColecao("auditoria"), where("em", ">=", desde), orderBy("em", "desc"), limit(quantos)),
    (foto) => aoMudar(foto.docs.map((item) => lerRegistro(item.id, item.data()))),
    aoFalhar,
  );
}

/** Os últimos registros de um paciente. */
export async function registrosDoPaciente(pacienteId: string): Promise<RegistroAuditoria[]> {
  const foto = await getDocs(query(minhaColecao("auditoria"), where("pacienteId", "==", pacienteId), limit(200)));
  return foto.docs
    .map((item) => lerRegistro(item.id, item.data()))
    .sort((a, b) => (b.em?.getTime() ?? Infinity) - (a.em?.getTime() ?? Infinity));
}
