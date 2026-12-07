/**
 * O "banco de dados" de cada consultório.
 *
 * Tudo que for salvo no SystemOdont (pacientes, agenda, orçamentos...)
 * passa por aqui, e SEMPRE vai para dentro de:
 *
 *   consultorios/{id do consultório de quem está logado}/...
 *
 * O dono, os administradores e os funcionários do MESMO consultório
 * leem e gravam no mesmo lugar. Um consultório nunca vê os dados de outro:
 * mesmo que alguém tente "burlar" pelo código, as regras do firestore.rules
 * conferem se a pessoa é membro daquele consultório.
 *
 *   const pacientes = minhaColecao("pacientes");
 *   await addDoc(pacientes, { nome: "Maria" });
 */
import { collection, doc, type CollectionReference, type DocumentReference } from "firebase/firestore";
import { auth, db } from "@/services/firebase/conexao";
import { useAuthStore } from "@/stores/auth.store";

/** Id da conta logada. Dá erro claro se ninguém estiver logado. */
export function idDoUsuarioLogado(): string {
  const usuario = auth.currentUser;
  if (!usuario) throw new Error("Ninguém está logado. Entre na sua conta para continuar.");
  return usuario.uid;
}

/** Id do consultório de quem está logado. */
export function idDoConsultorio(): string {
  const consultorio = useAuthStore.getState().consultorio;
  if (!consultorio) throw new Error("O consultório ainda não carregou. Espere um instante e tente de novo.");
  return consultorio.id;
}

/** Documento do perfil PESSOAL de quem está logado: usuarios/{id}. */
export function meuPerfil(): DocumentReference {
  return doc(db, "usuarios", idDoUsuarioLogado());
}

/** Documento do consultório (nome, logo, endereço...): consultorios/{id}. */
export function meuConsultorio(): DocumentReference {
  return doc(db, "consultorios", idDoConsultorio());
}

/** Uma coleção do consultório: consultorios/{id}/{nome}. */
export function minhaColecao(nome: string): CollectionReference {
  return collection(db, "consultorios", idDoConsultorio(), nome);
}
