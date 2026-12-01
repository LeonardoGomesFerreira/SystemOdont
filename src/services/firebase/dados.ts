/**
 * O "banco de dados" de cada dentista.
 *
 * Tudo que for salvo no SystemOdont (pacientes, agenda, orçamentos...)
 * passa por aqui, e SEMPRE vai para dentro de:
 *
 *   usuarios/{id de quem está logado}/...
 *
 * Assim uma pessoa nunca vê os dados de outra. E mesmo que alguém
 * tente "burlar" pelo código, as regras do firestore.rules bloqueiam.
 *
 * Exemplo de uso (quando fizermos a tela de pacientes):
 *
 *   const pacientes = minhaColecao("pacientes");
 *   await addDoc(pacientes, { nome: "Maria" });
 */
import { collection, doc, type CollectionReference, type DocumentReference } from "firebase/firestore";
import { auth, db } from "@/services/firebase/conexao";

/** Id da conta logada. Dá erro claro se ninguém estiver logado. */
export function idDoUsuarioLogado(): string {
  const usuario = auth.currentUser;
  if (!usuario) throw new Error("Ninguém está logado. Entre na sua conta para continuar.");
  return usuario.uid;
}

/** Documento do perfil de quem está logado: usuarios/{id}. */
export function meuPerfil(): DocumentReference {
  return doc(db, "usuarios", idDoUsuarioLogado());
}

/** Uma coleção dentro do espaço de quem está logado: usuarios/{id}/{nome}. */
export function minhaColecao(nome: string): CollectionReference {
  return collection(db, "usuarios", idDoUsuarioLogado(), nome);
}