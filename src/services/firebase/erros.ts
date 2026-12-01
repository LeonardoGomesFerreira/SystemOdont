import { FirebaseError } from "firebase/app";

/** Mensagens em português para os erros de login do Firebase. */
const MENSAGENS: Record<string, string> = {
  "auth/invalid-credential": "E-mail ou senha incorretos.",
  "auth/wrong-password": "E-mail ou senha incorretos.",
  "auth/user-not-found": "E-mail ou senha incorretos.",
  "auth/invalid-email": "Este e-mail não é válido.",
  "auth/missing-password": "Digite sua senha.",
  "auth/user-disabled": "Esta conta foi desativada. Fale com o administrador da clínica.",
  "auth/too-many-requests": "Muitas tentativas seguidas. Aguarde alguns minutos e tente de novo.",
  "auth/network-request-failed": "Sem conexão com a internet. Verifique a rede e tente de novo.",
  "auth/email-already-in-use": "Já existe uma conta com este e-mail. Tente entrar.",
  "auth/weak-password": "Senha fraca. Use pelo menos 8 caracteres.",
  "auth/popup-blocked": "A janela de login foi bloqueada. Permita pop-ups e tente de novo.",
  "auth/account-exists-with-different-credential":
    "Este e-mail já está cadastrado com outro método de login. Entre com ele primeiro.",
  "auth/operation-not-allowed": "Este método de login ainda não foi ativado no Firebase.",
  "auth/unauthorized-domain": "Este endereço não está autorizado no Firebase (Domínios autorizados).",
  "auth/tempo-esgotado": "O login no navegador demorou demais. Tente de novo.",
  "auth/navegador-nao-abriu": "Não consegui abrir o navegador para fazer o login.",
  "auth/internal-error": "Não foi possível concluir o login. Tente de novo.",
  "auth/operation-not-supported-in-this-environment":
    "Este método de login ainda não funciona neste aplicativo.",
};

/** Erros em que o usuário só desistiu: não precisa mostrar mensagem. */
const CANCELAMENTOS = new Set(["auth/popup-closed-by-user", "auth/cancelled-popup-request", "auth/user-cancelled"]);

/** Diz se o erro foi só o usuário fechando a janela de login. */
export function foiCancelado(erro: unknown): boolean {
  return erro instanceof FirebaseError && CANCELAMENTOS.has(erro.code);
}

/** Converte qualquer erro em uma mensagem amigável. */
export function mensagemDeErro(erro: unknown): string {
  if (erro instanceof FirebaseError) {
    return MENSAGENS[erro.code] ?? `Não foi possível concluir (${erro.code}).`;
  }
  return "Algo deu errado. Tente novamente.";
}