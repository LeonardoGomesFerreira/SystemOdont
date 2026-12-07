/**
 * Configurações: perfil, clínica, conta (senha/e-mail) e cópia dos dados.
 *
 * Perfil fica em usuarios/{id} (é da pessoa). A clínica fica em
 * consultorios/{id} (é do consultório, igual para toda a equipe).
 * Senha e e-mail são do Firebase Auth (pedem a senha atual por segurança).
 */
import {
  EmailAuthProvider,
  getAuth,
  reauthenticateWithCredential,
  sendEmailVerification,
  updatePassword,
  updateProfile,
  verifyBeforeUpdateEmail,
  type User,
} from "firebase/auth";
import { doc, getDocs, serverTimestamp } from "firebase/firestore";
import { setDoc } from "@/services/firebase/gravacao";
import { db } from "@/services/firebase/conexao";
import { meuConsultorio, minhaColecao } from "@/services/firebase/dados";
import { useAuthStore } from "@/stores/auth.store";
import type { DadosClinica } from "@/stores/perfil.store";

const autenticacao = () => getAuth(db.app);

function usuarioAtual(): User {
  const usuario = autenticacao().currentUser;
  if (!usuario) throw new Error("Entre na sua conta de novo.");
  return usuario;
}

/* ------------------------------------------------------------------ */
/* Perfil e clínica                                                    */
/* ------------------------------------------------------------------ */

export interface DadosPerfil {
  nome: string;
  /** "Dr.", "Dra." ou "" (sem título). */
  tratamento?: "" | "Dr." | "Dra.";
  especialidade: string;
  cro: string;
  telefone: string;
  /** null = tirar a foto. undefined = não mexer. */
  foto?: string | null;
}

export async function salvarPerfil(dados: DadosPerfil): Promise<void> {
  const usuario = usuarioAtual();
  await setDoc(doc(db, "usuarios", usuario.uid), { ...dados, atualizadoEm: serverTimestamp() }, { merge: true });
  // O dono é o dentista responsável: receitas da equipe sem CRO saem no nome dele
  if (useAuthStore.getState().consultorio?.papel === "dono") {
    await setDoc(
      meuConsultorio(),
      { responsavel: { nome: dados.nome, tratamento: dados.tratamento ?? "", cro: dados.cro, especialidade: dados.especialidade } },
      { merge: true },
    );
  }
  // O nome também vai para o login (aparece no Google, e-mails do Firebase...)
  if (dados.nome && dados.nome !== usuario.displayName) await updateProfile(usuario, { displayName: dados.nome }).catch(() => undefined);
}

export async function salvarClinica(nome: string, dados: DadosClinica): Promise<void> {
  await setDoc(meuConsultorio(), { nome, dadosClinica: dados, atualizadoEm: serverTimestamp() }, { merge: true });
}

/* ------------------------------------------------------------------ */
/* Conta                                                               */
/* ------------------------------------------------------------------ */

export interface InfoConta {
  email: string;
  confirmado: boolean;
  /** "password", "google.com", "facebook.com"... */
  provedores: string[];
  criadaEm: string | null;
  ultimoAcesso: string | null;
}

export function infoDaConta(): InfoConta | null {
  const usuario = autenticacao().currentUser;
  if (!usuario) return null;
  return {
    email: usuario.email ?? "",
    confirmado: usuario.emailVerified,
    provedores: usuario.providerData.map((item) => item.providerId),
    criadaEm: usuario.metadata.creationTime ?? null,
    ultimoAcesso: usuario.metadata.lastSignInTime ?? null,
  };
}

/** Erros do Firebase em português. */
export function mensagemDeErroAuth(erro: unknown): string {
  const codigo = (erro as { code?: string })?.code ?? "";
  if (codigo.includes("wrong-password") || codigo.includes("invalid-credential")) return "A senha atual não confere.";
  if (codigo.includes("too-many-requests")) return "Muitas tentativas. Espere alguns minutos e tente de novo.";
  if (codigo.includes("weak-password")) return "Senha fraca: use pelo menos 6 caracteres.";
  if (codigo.includes("email-already-in-use")) return "Esse e-mail já está em uso em outra conta.";
  if (codigo.includes("invalid-email")) return "E-mail inválido.";
  if (codigo.includes("requires-recent-login")) return "Por segurança, saia e entre de novo antes de fazer isso.";
  if (codigo.includes("network")) return "Sem conexão com a internet.";
  return erro instanceof Error ? erro.message : "Não deu certo. Tente de novo.";
}

async function confirmarSenha(senhaAtual: string): Promise<User> {
  const usuario = usuarioAtual();
  await reauthenticateWithCredential(usuario, EmailAuthProvider.credential(usuario.email ?? "", senhaAtual));
  return usuario;
}

export async function trocarSenha(senhaAtual: string, novaSenha: string): Promise<void> {
  const usuario = await confirmarSenha(senhaAtual);
  await updatePassword(usuario, novaSenha);
}

/** Manda um link para o e-mail novo; a troca só vale quando a pessoa clicar. */
export async function trocarEmail(senhaAtual: string, novoEmail: string): Promise<void> {
  const usuario = await confirmarSenha(senhaAtual);
  await verifyBeforeUpdateEmail(usuario, novoEmail);
}

export async function reenviarConfirmacao(): Promise<void> {
  await sendEmailVerification(usuarioAtual());
}

/* ------------------------------------------------------------------ */
/* Cópia dos dados                                                     */
/* ------------------------------------------------------------------ */

export const COLECOES_COPIA = [
  { id: "pacientes", rotulo: "Pacientes" },
  { id: "agendamentos", rotulo: "Agendamentos" },
  { id: "servicos", rotulo: "Serviços" },
  { id: "anamneses", rotulo: "Anamneses" },
  { id: "odontogramas", rotulo: "Odontogramas" },
  { id: "evolucoes", rotulo: "Evoluções" },
  { id: "orcamentos", rotulo: "Orçamentos" },
  { id: "documentos", rotulo: "Receitas e atestados" },
  { id: "lancamentos", rotulo: "Financeiro" },
  { id: "conversas", rotulo: "Conversas" },
] as const;

/** Datas do Firestore viram texto ISO no arquivo. */
function limpar(valor: unknown): unknown {
  if (valor && typeof valor === "object") {
    if (typeof (valor as { toDate?: unknown }).toDate === "function") return (valor as { toDate: () => Date }).toDate().toISOString();
    if (Array.isArray(valor)) return valor.map(limpar);
    return Object.fromEntries(Object.entries(valor).map(([chave, item]) => [chave, limpar(item)]));
  }
  return valor;
}

/** Lê tudo e devolve um objeto pronto para virar JSON. Avisa o progresso. */
export async function copiaCompleta(aoAvancar?: (feitas: number, total: number) => void): Promise<{ geradoEm: string; dados: Record<string, unknown[]>; totais: Record<string, number> }> {
  const dados: Record<string, unknown[]> = {};
  const totais: Record<string, number> = {};
  let feitas = 0;
  for (const { id } of COLECOES_COPIA) {
    const resultado = await getDocs(minhaColecao(id)).catch(() => null);
    dados[id] = resultado ? resultado.docs.map((documento) => ({ id: documento.id, ...(limpar(documento.data()) as object) })) : [];
    totais[id] = dados[id]!.length;
    feitas += 1;
    aoAvancar?.(feitas, COLECOES_COPIA.length);
  }
  return { geradoEm: new Date().toISOString(), dados, totais };
}

/** Baixa um arquivo gerado na hora (JSON, CSV...). */
export function baixarArquivo(nome: string, conteudo: string, tipo: string) {
  const url = URL.createObjectURL(new Blob([conteudo], { type: tipo }));
  const link = document.createElement("a");
  link.href = url;
  link.download = nome;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 2000);
}

/** Planilha CSV que o Excel brasileiro abre direito (";" e acentos). */
export function paraCsv(linhas: Record<string, string | number>[]): string {
  if (linhas.length === 0) return "";
  const colunas = Object.keys(linhas[0]!);
  const celula = (valor: string | number) => `"${String(valor ?? "").replace(/"/g, '""')}"`;
  return `﻿${[colunas.map(celula).join(";"), ...linhas.map((linha) => colunas.map((coluna) => celula(linha[coluna] ?? "")).join(";"))].join("\r\n")}`;
}

/* ------------------------------------------------------------------ */
/* Imagens (foto e logo)                                               */
/* ------------------------------------------------------------------ */

/**
 * Diminui a imagem antes de salvar (cabe no Firestore e carrega rápido).
 * Foto: recorta quadrada. Logo: mantém a proporção e a transparência.
 */
export function reduzirImagem(arquivo: File, opcoes: { tamanho: number; quadrada: boolean; formato: "image/jpeg" | "image/png" }): Promise<string> {
  return new Promise((resolver, rejeitar) => {
    if (!arquivo.type.startsWith("image/")) {
      rejeitar(new Error("Escolha um arquivo de imagem (PNG, JPG...)."));
      return;
    }
    if (arquivo.size > 8 * 1024 * 1024) {
      rejeitar(new Error("Imagem muito grande (máximo 8 MB)."));
      return;
    }
    const url = URL.createObjectURL(arquivo);
    const imagem = new Image();
    imagem.onload = () => {
      const { tamanho, quadrada, formato } = opcoes;
      const lado = Math.min(imagem.width, imagem.height);
      const escala = quadrada ? tamanho / lado : Math.min(1, tamanho / Math.max(imagem.width, imagem.height));
      const largura = quadrada ? tamanho : Math.round(imagem.width * escala);
      const altura = quadrada ? tamanho : Math.round(imagem.height * escala);
      const tela = document.createElement("canvas");
      tela.width = largura;
      tela.height = altura;
      const contexto = tela.getContext("2d");
      if (!contexto) {
        rejeitar(new Error("Não consegui ler a imagem."));
        return;
      }
      contexto.imageSmoothingQuality = "high";
      if (quadrada) contexto.drawImage(imagem, (imagem.width - lado) / 2, (imagem.height - lado) / 2, lado, lado, 0, 0, tamanho, tamanho);
      else contexto.drawImage(imagem, 0, 0, largura, altura);
      URL.revokeObjectURL(url);
      resolver(tela.toDataURL(formato, 0.86));
    };
    imagem.onerror = () => {
      URL.revokeObjectURL(url);
      rejeitar(new Error("Não consegui abrir essa imagem."));
    };
    imagem.src = url;
  });
}
