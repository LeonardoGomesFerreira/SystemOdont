/**
 * Tudo o que envolve login fica aqui.
 * As telas nunca chamam o Firebase direto: chamam estas funções.
 *
 * Toda forma de entrar (e-mail, Google ou Facebook) termina garantindo
 * que a pessoa tem o próprio perfil em usuarios/{id da conta}.
 * É dentro desse espaço que ficam os dados dela, e só dela.
 */
import { FirebaseError, SDK_VERSION } from "firebase/app";
import { invoke, isTauri } from "@tauri-apps/api/core";
import {
  browserSessionPersistence,
  createUserWithEmailAndPassword,
  EmailAuthProvider,
  FacebookAuthProvider,
  GoogleAuthProvider,
  indexedDBLocalPersistence,
  reauthenticateWithCredential,
  reauthenticateWithPopup,
  sendPasswordResetEmail,
  setPersistence,
  signInWithCredential,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type AuthCredential,
  type User,
} from "firebase/auth";
import { doc, getDoc, serverTimestamp } from "firebase/firestore";
import { setDoc } from "@/services/firebase/gravacao";
import { app, auth, db } from "@/services/firebase/conexao";

// E-mails do Firebase (recuperar senha etc.) em português
auth.languageCode = "pt-BR";

type Provedor = "email" | "google" | "facebook";

/**
 * "Manter conectado":
 * - marcado: o login fica salvo no computador
 * - desmarcado: o login some quando o app/navegador é fechado
 */
async function aplicarLembrar(lembrar: boolean): Promise<void> {
  await setPersistence(auth, lembrar ? indexedDBLocalPersistence : browserSessionPersistence);
}

/**
 * Cria o perfil usuarios/{id} se ele ainda não existir.
 * Usado no primeiro login pelo Google/Facebook (que não passam pelo cadastro)
 * e em contas antigas que ficaram sem perfil.
 * Se falhar (sem internet, regras não publicadas), o login continua.
 */
async function garantirPerfil(usuario: User, provedor: Provedor): Promise<void> {
  try {
    const referencia = doc(db, "usuarios", usuario.uid);
    const existente = await getDoc(referencia);
    if (existente.exists()) return;

    await setDoc(referencia, {
      nome: usuario.displayName?.trim() || usuario.email?.split("@")[0] || "Dentista",
      email: usuario.email?.toLowerCase() ?? null,
      foto: usuario.photoURL ?? null,
      telefone: null,
      especialidade: null,
      cro: null,
      provedor,
      criadoEm: serverTimestamp(),
    });
  } catch (erro) {
    console.warn("Não consegui conferir/criar o perfil no Firestore:", erro);
  }
}

export async function entrarComEmail(email: string, senha: string, lembrar: boolean): Promise<User> {
  await aplicarLembrar(lembrar);
  const credencial = await signInWithEmailAndPassword(auth, email.trim(), senha);
  await garantirPerfil(credencial.user, "email");
  return credencial.user;
}

export interface NovoCadastro {
  nome: string;
  email: string;
  senha: string;
  telefone: string;
  especialidade: string;
  cro: string;
}

/**
 * Cria a conta (Authentication) e guarda o perfil do dentista
 * no Firestore, em usuarios/{id da conta}.
 * Retorna se o perfil foi salvo (a conta é criada de qualquer jeito).
 */
export async function criarConta(dados: NovoCadastro): Promise<{ usuario: User; perfilSalvo: boolean }> {
  await aplicarLembrar(true);
  const credencial = await createUserWithEmailAndPassword(auth, dados.email.trim(), dados.senha);
  const nome = dados.nome.trim().replace(/\s+/g, " ");
  await updateProfile(credencial.user, { displayName: nome });

  try {
    await setDoc(doc(db, "usuarios", credencial.user.uid), {
      nome,
      email: dados.email.trim().toLowerCase(),
      foto: null,
      telefone: dados.telefone.trim() || null,
      especialidade: dados.especialidade.trim() || null,
      cro: dados.cro.trim().toUpperCase() || null,
      provedor: "email" satisfies Provedor,
      criadoEm: serverTimestamp(),
    });
    return { usuario: credencial.user, perfilSalvo: true };
  } catch (erro) {
    console.warn("Conta criada, mas o perfil não foi salvo no Firestore:", erro);
    return { usuario: credencial.user, perfilSalvo: false };
  }
}

export async function recuperarSenha(email: string): Promise<void> {
  await sendPasswordResetEmail(auth, email.trim());
}

/* ---------------------------------------------------------------------
   Google e Facebook
   - Na WEB: abre a janelinha (pop-up) do Google/Facebook.
   - No DESKTOP: a janela do app não abre pop-ups, então o login acontece
     no navegador padrão do computador (veja src-tauri/src/login_externo.rs)
     e o app recebe a credencial de volta.
   --------------------------------------------------------------------- */

/** true no app desktop: o login social vai acontecer no navegador. */
export const loginSocialPeloNavegador = isTauri();

interface CredencialExterna {
  idToken?: string | null;
  accessToken?: string | null;
}

/** Abre o login no navegador (desktop) e devolve a credencial da conta escolhida. */
async function credencialPeloNavegador(provedor: "google" | "facebook"): Promise<AuthCredential> {
  let recebida: CredencialExterna;
  try {
    recebida = await invoke<CredencialExterna>("login_externo", {
      provedor,
      configuracao: app.options,
      versao: SDK_VERSION,
    });
  } catch (erro) {
    // O Rust devolve códigos no formato do Firebase (ex.: "auth/user-cancelled")
    const codigo = typeof erro === "string" ? erro : "auth/internal-error";
    throw new FirebaseError(codigo, codigo);
  }

  return provedor === "google"
    ? GoogleAuthProvider.credential(recebida.idToken ?? null, recebida.accessToken ?? null)
    : FacebookAuthProvider.credential(recebida.accessToken ?? "");
}

async function entrarPeloNavegador(provedor: "google" | "facebook"): Promise<User> {
  const credencial = await credencialPeloNavegador(provedor);
  const resultado = await signInWithCredential(auth, credencial);
  await garantirPerfil(resultado.user, provedor);
  return resultado.user;
}

/** Botão "Cancelar" enquanto o login acontece no navegador (só desktop). */
export async function cancelarLoginNoNavegador(): Promise<void> {
  if (loginSocialPeloNavegador) await invoke("cancelar_login_externo");
}

export async function entrarComGoogle(): Promise<User> {
  await aplicarLembrar(true);
  if (loginSocialPeloNavegador) return entrarPeloNavegador("google");

  const provedor = new GoogleAuthProvider();
  // Sempre pergunta qual conta usar (útil em computador compartilhado da clínica)
  provedor.setCustomParameters({ prompt: "select_account" });
  const credencial = await signInWithPopup(auth, provedor);
  await garantirPerfil(credencial.user, "google");
  return credencial.user;
}

export async function entrarComFacebook(): Promise<User> {
  await aplicarLembrar(true);
  if (loginSocialPeloNavegador) return entrarPeloNavegador("facebook");

  const provedor = new FacebookAuthProvider();
  provedor.addScope("email");
  const credencial = await signInWithPopup(auth, provedor);
  await garantirPerfil(credencial.user, "facebook");
  return credencial.user;
}

export async function sair(): Promise<void> {
  await signOut(auth);
}

/* ---------------------------------------------------------------------
   Confirmar identidade de novo
   O Firebase só deixa fazer coisas sensíveis (ex.: excluir a conta) se
   a pessoa acabou de provar quem é. Com senha: digita a senha. Com
   Google/Facebook: escolhe a conta de novo (no desktop, pelo navegador).
   --------------------------------------------------------------------- */

export type ConfirmacaoIdentidade = { tipo: "senha"; senha: string } | { tipo: "google" | "facebook" };

export async function confirmarIdentidade(confirmacao: ConfirmacaoIdentidade): Promise<void> {
  const usuario = auth.currentUser;
  if (!usuario) throw new FirebaseError("auth/no-current-user", "Ninguém está logado.");

  if (confirmacao.tipo === "senha") {
    await reauthenticateWithCredential(usuario, EmailAuthProvider.credential(usuario.email ?? "", confirmacao.senha));
    return;
  }

  if (loginSocialPeloNavegador) {
    // Escolheu outra conta no navegador? O Firebase responde auth/user-mismatch.
    await reauthenticateWithCredential(usuario, await credencialPeloNavegador(confirmacao.tipo));
    return;
  }

  const provedor = confirmacao.tipo === "google" ? new GoogleAuthProvider() : new FacebookAuthProvider();
  if (provedor instanceof GoogleAuthProvider) provedor.setCustomParameters({ prompt: "select_account" });
  await reauthenticateWithPopup(usuario, provedor);
}