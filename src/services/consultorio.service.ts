/**
 * Consultório: o "banco de dados" passa a ser DO CONSULTÓRIO, não da pessoa.
 *
 *   consultorios/{id}                      -> dados da clínica (nome, logo, endereço...)
 *   consultorios/{id}/membros/{idPessoa}   -> quem faz parte e o papel (dono, adm, funcionário)
 *   consultorios/{id}/pacientes/...        -> pacientes, agenda, orçamentos... (compartilhados)
 *   usuarios/{idPessoa}                    -> perfil pessoal + consultorioId (em qual consultório está)
 *
 * O id do consultório é o id da conta do dono. Cada consultório tem o seu
 * próprio espaço: o Leonardo e a equipe dele nunca veem nada do William.
 */
import { deleteApp, FirebaseError, getApp, initializeApp } from "firebase/app";
import {
  createUserWithEmailAndPassword,
  deleteUser,
  inMemoryPersistence,
  initializeAuth,
  sendPasswordResetEmail,
  signOut,
  updateProfile,
  type User,
} from "firebase/auth";
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  getDocs,
  getFirestore,
  onSnapshot,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  type DocumentData,
} from "firebase/firestore";
import { auth, db } from "@/services/firebase/conexao";

export type Papel = "dono" | "adm" | "funcionario";

export const NOME_PAPEL: Record<Papel, string> = {
  dono: "Dono",
  adm: "Administrador",
  funcionario: "Funcionário",
};

/** Dono e adm enxergam tudo; funcionário não vê o financeiro nem a administração. */
export const ehAdministrador = (papel: Papel | null | undefined): boolean => papel === "dono" || papel === "adm";

export type ResultadoConsultorio =
  | { situacao: "pronto"; id: string; papel: Papel }
  | { situacao: "sem-acesso"; motivo: "removido" | "bloqueado" };

/** Coleções que existiam em usuarios/{id}/... e passam para consultorios/{id}/... */
const COLECOES_ANTIGAS = [
  "pacientes",
  "agendamentos",
  "servicos",
  "anamneses",
  "odontogramas",
  "evolucoes",
  "orcamentos",
  "lancamentos",
  "documentos",
  "conversas",
  "integracoes",
] as const;

const POR_LOTE = 400;

function lerPapel(valor: unknown): Papel {
  return valor === "dono" || valor === "adm" ? valor : "funcionario";
}

/** Copia uma coleção inteira (mesmos ids, mesmos dados) de um lugar para outro. */
async function copiarColecao(origem: string[], destino: string[]): Promise<string[]> {
  const [primeiro, ...restoOrigem] = origem;
  const [primeiroDestino, ...restoDestino] = destino;
  const instantaneo = await getDocs(collection(db, primeiro!, ...restoOrigem));
  const ids: string[] = [];
  for (let inicio = 0; inicio < instantaneo.docs.length; inicio += POR_LOTE) {
    const lote = writeBatch(db);
    for (const documento of instantaneo.docs.slice(inicio, inicio + POR_LOTE)) {
      lote.set(doc(db, primeiroDestino!, ...restoDestino, documento.id), documento.data());
      ids.push(documento.id);
    }
    await lote.commit();
  }
  return ids;
}

/**
 * Descobre (ou cria) o consultório de quem acabou de entrar.
 *
 * - Já tem consultório: confere se ainda é membro e qual o papel.
 * - Não tem (dentista novo, ou conta de antes desta versão): vira DONO do
 *   próprio consultório e, se tiver dados antigos, eles são copiados para lá.
 */
export async function prepararConsultorio(
  usuario: User,
  aoAvancar?: (feitas: number, total: number) => void,
): Promise<ResultadoConsultorio> {
  const referenciaPerfil = doc(db, "usuarios", usuario.uid);
  let perfil = await getDoc(referenciaPerfil);
  // Conta acabou de ser criada: o cadastro grava o perfil (nome, CRO...) logo em
  // seguida. Espera um pouco por ele em vez de criar um perfil por cima.
  for (let tentativa = 0; !perfil.exists() && tentativa < 8 && navigator.onLine; tentativa += 1) {
    await new Promise((resolver) => setTimeout(resolver, 400));
    perfil = await getDoc(referenciaPerfil);
  }
  const dadosPerfil: DocumentData = perfil.data() ?? {};
  const consultorioId = typeof dadosPerfil.consultorioId === "string" ? dadosPerfil.consultorioId : "";

  if (consultorioId) {
    const membro = await getDoc(doc(db, "consultorios", consultorioId, "membros", usuario.uid)).catch((erro: unknown) => {
      // Sem permissão para ler = não é mais membro
      if ((erro as { code?: string })?.code === "permission-denied") return null;
      throw erro;
    });
    if (!membro?.exists()) return { situacao: "sem-acesso", motivo: "removido" };
    const dados = membro.data();
    if (dados.ativo === false) return { situacao: "sem-acesso", motivo: "bloqueado" };
    return { situacao: "pronto", id: consultorioId, papel: lerPapel(dados.papel) };
  }

  // ---------- Vira dono do próprio consultório ----------
  if (!navigator.onLine) throw new FirebaseError("unavailable", "Sem internet para preparar o consultório.");
  const id = usuario.uid;
  const nome = (typeof dadosPerfil.nome === "string" && dadosPerfil.nome) || usuario.displayName || usuario.email?.split("@")[0] || "Dentista";
  const total = COLECOES_ANTIGAS.length + 2;
  let feitas = 0;
  const avancar = () => aoAvancar?.(++feitas, total);

  // 1. O consultório (com os dados da clínica que estavam no perfil)
  const referenciaConsultorio = doc(db, "consultorios", id);
  const consultorio = await getDoc(referenciaConsultorio).catch(() => null);
  if (!consultorio?.exists()) {
    await setDoc(referenciaConsultorio, {
      nome: typeof dadosPerfil.clinica === "string" ? dadosPerfil.clinica : "",
      dadosClinica: dadosPerfil.dadosClinica ?? {},
      donoId: id,
      responsavel: {
        nome,
        tratamento: dadosPerfil.tratamento ?? "",
        cro: dadosPerfil.cro ?? "",
        especialidade: dadosPerfil.especialidade ?? "",
      },
      criadoEm: serverTimestamp(),
    });
  }
  // 2. O dono como primeiro membro
  await setDoc(doc(db, "consultorios", id, "membros", id), {
    nome,
    email: usuario.email?.toLowerCase() ?? "",
    papel: "dono",
    ativo: true,
    criadoEm: serverTimestamp(),
  });
  avancar();

  // 3. Dados antigos (usuarios/{id}/...) para o consultório
  for (const colecao of COLECOES_ANTIGAS) {
    const ids = await copiarColecao(["usuarios", id, colecao], ["consultorios", id, colecao]);
    if (colecao === "conversas") {
      for (const conversa of ids) {
        await copiarColecao(["usuarios", id, "conversas", conversa, "mensagens"], ["consultorios", id, "conversas", conversa, "mensagens"]);
      }
    }
    avancar();
  }

  // 4. Marca no perfil em qual consultório a pessoa está
  const marcarConsultorio = () => setDoc(referenciaPerfil, { consultorioId: id, migradoEm: serverTimestamp() }, { merge: true });
  if (perfil.exists()) {
    await marcarConsultorio();
  } else {
    await setDoc(referenciaPerfil, {
      nome,
      email: usuario.email?.toLowerCase() ?? null,
      foto: usuario.photoURL ?? null,
      telefone: null,
      especialidade: null,
      cro: null,
      provedor: usuario.providerData[0]?.providerId === "google.com" ? "google" : usuario.providerData[0]?.providerId === "facebook.com" ? "facebook" : "email",
      consultorioId: id,
      criadoEm: serverTimestamp(),
    }).catch(async (erro: unknown) => {
      // O cadastro gravou o perfil nesse meio-tempo: só marca o consultório nele
      if ((erro as { code?: string })?.code !== "permission-denied") throw erro;
      await marcarConsultorio();
    });
  }
  avancar();

  return { situacao: "pronto", id, papel: "dono" };
}

/* ===================================================================== */
/* Equipe                                                                 */
/* ===================================================================== */

export interface MembroEquipe {
  id: string;
  nome: string;
  email: string;
  papel: Papel;
  ativo: boolean;
  criadoEm: Date | null;
}

const ordemDoPapel: Record<Papel, number> = { dono: 0, adm: 1, funcionario: 2 };

/** Acompanha a equipe do consultório em tempo real. Devolve a função para parar. */
export function ouvirEquipe(consultorioId: string, aoMudar: (membros: MembroEquipe[]) => void, aoFalhar: (erro: unknown) => void): () => void {
  return onSnapshot(
    collection(db, "consultorios", consultorioId, "membros"),
    (instantaneo) => {
      const membros = instantaneo.docs.map((documento) => {
        const dados = documento.data({ serverTimestamps: "estimate" });
        return {
          id: documento.id,
          nome: typeof dados.nome === "string" ? dados.nome : "",
          email: typeof dados.email === "string" ? dados.email : "",
          papel: lerPapel(dados.papel),
          ativo: dados.ativo !== false,
          criadoEm: typeof dados.criadoEm?.toDate === "function" ? dados.criadoEm.toDate() : null,
        };
      });
      membros.sort((a, b) => ordemDoPapel[a.papel] - ordemDoPapel[b.papel] || a.nome.localeCompare(b.nome, "pt-BR"));
      aoMudar(membros);
    },
    aoFalhar,
  );
}

export interface NovoMembro {
  nome: string;
  email: string;
  senha: string;
  papel: Exclude<Papel, "dono">;
}

/**
 * O administrador cria o login e a senha do funcionário.
 *
 * Usa uma conexão SEPARADA e temporária com o Firebase só para criar a conta
 * nova — assim quem está cadastrando continua logado na própria conta.
 */
export async function criarMembro(consultorioId: string, novo: NovoMembro): Promise<void> {
  if (!navigator.onLine) throw new FirebaseError("unavailable", "Cadastrar alguém na equipe precisa de internet.");
  const quemCadastra = auth.currentUser?.uid ?? "";
  const temporario = initializeApp(getApp().options, `equipe-${Date.now()}`);
  try {
    const authTemporario = initializeAuth(temporario, { persistence: inMemoryPersistence });
    const { user: conta } = await createUserWithEmailAndPassword(authTemporario, novo.email.trim(), novo.senha);
    await updateProfile(conta, { displayName: novo.nome.trim() }).catch(() => undefined);
    try {
      // Perfil pessoal (gravado pela própria conta nova, que é quem pode criar o dela)
      await setDoc(doc(getFirestore(temporario), "usuarios", conta.uid), {
        nome: novo.nome.trim(),
        email: novo.email.trim().toLowerCase(),
        foto: null,
        telefone: null,
        especialidade: null,
        cro: null,
        provedor: "email",
        consultorioId,
        criadoEm: serverTimestamp(),
      });
      // Entra na equipe (gravado por quem está cadastrando: dono/adm)
      await setDoc(doc(db, "consultorios", consultorioId, "membros", conta.uid), {
        nome: novo.nome.trim(),
        email: novo.email.trim().toLowerCase(),
        papel: novo.papel,
        ativo: true,
        criadoPor: quemCadastra,
        criadoEm: serverTimestamp(),
      });
    } catch (erro) {
      // Não deu para colocar na equipe: desfaz a conta criada (não fica login "solto")
      await deleteUser(conta).catch(() => undefined);
      throw erro;
    }
    await signOut(authTemporario).catch(() => undefined);
  } finally {
    await deleteApp(temporario).catch(() => undefined);
  }
}

const cadastroDoMembro = (consultorioId: string, idPessoa: string) => doc(db, "consultorios", consultorioId, "membros", idPessoa);

/** Promove a administrador ou volta para funcionário (só o dono). */
export async function mudarPapel(consultorioId: string, idPessoa: string, papel: Exclude<Papel, "dono">): Promise<void> {
  await updateDoc(cadastroDoMembro(consultorioId, idPessoa), { papel, atualizadoEm: serverTimestamp() });
}

/** Bloqueia ou libera o acesso (a pessoa continua na lista, mas não entra). */
export async function definirAcesso(consultorioId: string, idPessoa: string, ativo: boolean): Promise<void> {
  await updateDoc(cadastroDoMembro(consultorioId, idPessoa), { ativo, atualizadoEm: serverTimestamp() });
}

/** Tira da equipe: a pessoa não consegue mais entrar no consultório. */
export async function removerDaEquipe(consultorioId: string, idPessoa: string): Promise<void> {
  await deleteDoc(cadastroDoMembro(consultorioId, idPessoa));
}

/** Manda para o e-mail da pessoa um link para ela criar uma senha nova. */
export async function enviarRedefinicaoDeSenha(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email);
}

/** Senha forte e fácil de ditar: sem letras parecidas (0/O, 1/l/I). */
export function gerarSenha(tamanho = 10): string {
  const letras = "abcdefghjkmnpqrstuvwxyzABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  const aleatorio = new Uint32Array(tamanho);
  crypto.getRandomValues(aleatorio);
  return Array.from(aleatorio, (numero) => letras[numero % letras.length]).join("");
}

/** Erros da equipe em português. */
export function mensagemDeErroEquipe(erro: unknown): string {
  const codigo = (erro as { code?: string })?.code ?? "";
  if (codigo.includes("email-already-in-use")) return "Esse e-mail já tem uma conta no SystemOdont. Use outro e-mail para esta pessoa.";
  if (codigo.includes("invalid-email")) return "E-mail inválido. Confira se digitou certo.";
  if (codigo.includes("weak-password")) return "Senha fraca. Use pelo menos 6 caracteres (melhor: clique em Gerar).";
  if (codigo.includes("permission-denied")) return "Você não tem permissão para fazer isso na equipe.";
  if (codigo.includes("unavailable") || codigo.includes("network")) return "Sem conexão com a internet. Tente de novo quando a internet voltar.";
  if (codigo.includes("too-many-requests")) return "Muitas tentativas seguidas. Espere alguns minutos.";
  return erro instanceof Error ? erro.message : "Não deu certo. Tente de novo.";
}
