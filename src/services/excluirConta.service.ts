/**
 * Excluir a conta (só o DONO): apaga o CONSULTÓRIO inteiro e o login dele.
 *
 * Ordem (pensada para as regras do banco e para nunca deixar "pela metade"):
 *   1. confirmarIdentidade()  — o Firebase exige login recente para excluir
 *   2. apaga cada coleção de consultorios/{id}/... (as mensagens de cada conversa antes)
 *   3. tira a equipe, apaga os dados da clínica e, por último, o cadastro do
 *      próprio dono (ele precisa continuar membro até aqui para ter permissão)
 *   4. apaga os dados antigos (usuarios/{id}/..., de antes da equipe) e o perfil
 *   5. apaga o login (Authentication)
 * Os funcionários perdem o acesso na hora (o consultório deixa de existir).
 *
 * Tudo espera a confirmação do servidor (não vale o "salvo no computador"
 * do modo offline): por isso exige internet.
 */
import { FirebaseError } from "firebase/app";
import { deleteUser } from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getCountFromServer,
  getDocsFromServer,
  limit,
  query,
  writeBatch,
  type CollectionReference,
} from "firebase/firestore";
import { auth, db } from "@/services/firebase/conexao";
import { meuConsultorio, meuPerfil, minhaColecao } from "@/services/firebase/dados";
import { useAuthStore } from "@/stores/auth.store";

/** Tudo o que fica dentro de usuarios/{id}. Nova coleção no sistema? Coloque aqui também. */
export const DADOS_DA_CONTA = [
  { id: "pacientes", rotulo: "Pacientes", singular: "paciente", plural: "pacientes" },
  { id: "agendamentos", rotulo: "Agendamentos", singular: "agendamento", plural: "agendamentos" },
  { id: "anamneses", rotulo: "Anamneses", singular: "anamnese", plural: "anamneses" },
  { id: "odontogramas", rotulo: "Odontogramas", singular: "odontograma", plural: "odontogramas" },
  { id: "evolucoes", rotulo: "Evoluções do tratamento", singular: "evolução", plural: "evoluções" },
  { id: "orcamentos", rotulo: "Orçamentos", singular: "orçamento", plural: "orçamentos" },
  { id: "documentos", rotulo: "Receitas e atestados", singular: "documento", plural: "documentos" },
  { id: "lancamentos", rotulo: "Financeiro", singular: "lançamento", plural: "lançamentos" },
  { id: "servicos", rotulo: "Serviços", singular: "serviço", plural: "serviços" },
  { id: "conversas", rotulo: "Conversas do chat", singular: "conversa", plural: "conversas" },
  { id: "integracoes", rotulo: "Integrações (WhatsApp)", singular: "integração", plural: "integrações" },
  { id: "consentimentos", rotulo: "Termos LGPD dos pacientes", singular: "termo", plural: "termos" },
  { id: "auditoria", rotulo: "Registro de acessos", singular: "registro", plural: "registros" },
] as const;

export type IdDado = (typeof DADOS_DA_CONTA)[number]["id"];

/** Quantos itens a conta tem em cada coleção (para o aviso antes de excluir). */
export async function contarMeusDados(): Promise<Record<IdDado, number>> {
  const pares = await Promise.all(
    DADOS_DA_CONTA.map(async ({ id }) => {
      try {
        const resposta = await getCountFromServer(minhaColecao(id));
        return [id, resposta.data().count] as const;
      } catch {
        return [id, 0] as const;
      }
    }),
  );
  return Object.fromEntries(pares) as Record<IdDado, number>;
}

const POR_LOTE = 400; // o Firestore aceita até 500 operações por lote

/** Apaga todos os documentos de uma coleção, em lotes. Devolve quantos apagou. */
async function apagarColecao(colecao: CollectionReference, antesDeCada?: (id: string) => Promise<void>): Promise<number> {
  let apagados = 0;
  for (;;) {
    const pagina = await getDocsFromServer(query(colecao, limit(POR_LOTE)));
    if (pagina.empty) return apagados;
    if (antesDeCada) for (const documento of pagina.docs) await antesDeCada(documento.id);
    const lote = writeBatch(db);
    pagina.docs.forEach((documento) => lote.delete(documento.ref));
    await lote.commit();
    apagados += pagina.size;
  }
}

export interface ProgressoExclusao {
  /** Índice da etapa em DADOS_DA_CONTA; DADOS_DA_CONTA.length = perfil/login */
  etapa: number;
  total: number;
  rotulo: string;
}

/**
 * Apaga tudo. Chame DEPOIS de confirmarIdentidade() (senão o último passo,
 * apagar o login, é recusado pelo Firebase).
 */
export async function excluirMinhaConta(aoAvancar: (progresso: ProgressoExclusao) => void): Promise<void> {
  if (!navigator.onLine) throw new FirebaseError("unavailable", "Sem conexão com a internet.");
  const usuario = auth.currentUser;
  if (!usuario) throw new FirebaseError("auth/no-current-user", "Ninguém está logado.");
  if (useAuthStore.getState().consultorio?.papel !== "dono") {
    throw new FirebaseError("permission-denied", "Só o dono pode excluir o consultório.");
  }

  const consultorio = meuConsultorio();
  const total = DADOS_DA_CONTA.length + 2;
  for (const [indice, { id, rotulo }] of DADOS_DA_CONTA.entries()) {
    aoAvancar({ etapa: indice, total, rotulo });
    if (id === "conversas") {
      // As mensagens ficam dentro de cada conversa: apaga elas primeiro
      await apagarColecao(minhaColecao("conversas"), (conversa) =>
        apagarColecao(collection(consultorio, "conversas", conversa, "mensagens")).then(() => undefined),
      );
    } else {
      await apagarColecao(minhaColecao(id));
    }
  }

  aoAvancar({ etapa: DADOS_DA_CONTA.length, total, rotulo: "Equipe, clínica e perfil" });
  // A equipe (menos o dono, que precisa continuar membro até o fim)
  const equipe = await getDocsFromServer(collection(consultorio, "membros"));
  for (const membro of equipe.docs) if (membro.id !== usuario.uid) await deleteDoc(membro.ref);
  await deleteDoc(consultorio);
  await deleteDoc(doc(consultorio, "membros", usuario.uid));
  // Dados de antes da equipe (usuarios/{id}/...) e o perfil pessoal
  for (const { id } of DADOS_DA_CONTA) {
    const antiga = collection(db, "usuarios", usuario.uid, id);
    if (id === "conversas") {
      await apagarColecao(antiga, (conversa) => apagarColecao(collection(db, "usuarios", usuario.uid, "conversas", conversa, "mensagens")).then(() => undefined));
    } else {
      await apagarColecao(antiga);
    }
  }
  await deleteDoc(meuPerfil());

  aoAvancar({ etapa: DADOS_DA_CONTA.length + 1, total, rotulo: "Login da conta" });
  await deleteUser(usuario);

  // Preferências deste computador (fica só o tema, que não é dado de ninguém)
  try {
    Object.keys(localStorage)
      .filter((chave) => chave.startsWith("systemodont") && chave !== "systemodont-tema")
      .forEach((chave) => localStorage.removeItem(chave));
  } catch {
    // sem localStorage: nada a limpar
  }
}

/** Erros da exclusão em português. */
export function mensagemDeErroExclusao(erro: unknown): string {
  const codigo = (erro as { code?: string })?.code ?? "";
  if (codigo.includes("wrong-password") || codigo.includes("invalid-credential")) return "A senha não confere.";
  if (codigo.includes("user-mismatch")) return "Essa não é a conta que está logada. Escolha a mesma conta.";
  if (codigo.includes("user-cancelled") || codigo.includes("popup-closed") || codigo.includes("cancelled-popup")) return "Confirmação cancelada.";
  if (codigo.includes("requires-recent-login")) return "Por segurança, confirme sua identidade de novo.";
  if (codigo.includes("too-many-requests")) return "Muitas tentativas. Espere alguns minutos e tente de novo.";
  if (codigo.includes("unavailable") || codigo.includes("network")) return "Sem conexão com a internet. Excluir a conta precisa de internet.";
  if (codigo.includes("permission-denied")) return "O servidor recusou a exclusão. Saia, entre de novo e tente outra vez.";
  return erro instanceof Error ? erro.message : "Não deu certo. Tente de novo.";
}
