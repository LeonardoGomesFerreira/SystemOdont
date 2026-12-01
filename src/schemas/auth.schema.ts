import { z } from "zod";
import { croValido, telefoneValido } from "@/utils/brasil";

/** Regras de validação das telas de login (usadas em tempo real nos formulários). */

const email = z
  .string()
  .trim()
  .min(1, "Digite seu e-mail.")
  .pipe(z.email({ error: "Digite um e-mail válido." }));

/* ---------------- Entrar ---------------- */

export const entrarSchema = z.object({
  email,
  senha: z.string().min(1, "Digite sua senha."),
  lembrar: z.boolean(),
});

/* ---------------- Recuperar senha ---------------- */

export const recuperarSenhaSchema = z.object({ email });

/* ---------------- Cadastro (3 etapas) ---------------- */

/** Senhas que qualquer um tentaria primeiro. */
const SENHAS_COMUNS = ["12345678", "123456789", "senha123", "password", "qwerty123", "abc12345", "11111111", "dentista"];

/** Diz se a senha é fácil de adivinhar (comum, ou feita com o nome/e-mail). */
export function senhaObvia(senha: string, nome: string, emailDigitado: string): string | null {
  const s = senha.toLowerCase();
  if (!s) return null;
  if (SENHAS_COMUNS.some((comum) => s.includes(comum))) return "Essa senha é muito comum.";
  const partesDoNome = nome
    .toLowerCase()
    .split(/\s+/)
    .filter((parte) => parte.length >= 4);
  if (partesDoNome.some((parte) => s.includes(parte))) return "Não use seu nome na senha.";
  const usuario = emailDigitado.toLowerCase().split("@")[0] ?? "";
  if (usuario.length >= 4 && s.includes(usuario)) return "Não use seu e-mail na senha.";
  return null;
}

/** Força da senha de 0 a 6 (uma barrinha por ponto no medidor). */
export function forcaDaSenha(senha: string): number {
  if (!senha) return 0;
  let pontos = 0;
  if (senha.length >= 8) pontos++;
  if (senha.length >= 12) pontos++;
  if (/[a-z]/.test(senha)) pontos++;
  if (/[A-Z]/.test(senha)) pontos++;
  if (/\d/.test(senha)) pontos++;
  if (/[^A-Za-z0-9]/.test(senha)) pontos++;
  return pontos;
}

export const cadastroSchema = z
  .object({
    // Etapa 1 — Seus dados
    nome: z
      .string()
      .trim()
      .min(4, "Digite seu nome completo.")
      .max(70, "Nome muito longo.")
      .refine((valor) => valor.split(/\s+/).filter((parte) => parte.length >= 2).length >= 2, "Digite nome e sobrenome."),
    email,
    telefone: z
      .string()
      .trim()
      .refine((valor) => valor === "" || telefoneValido(valor), "Telefone inválido. Confira o DDD."),
    // Etapa 2 — Perfil profissional
    especialidade: z
      .string()
      .trim()
      .refine((valor) => valor === "" || valor.length >= 3, "Use pelo menos 3 letras."),
    cro: z
      .string()
      .trim()
      .refine((valor) => valor === "" || croValido(valor), "Use a sigla do estado e o número. Ex.: PR-12345"),
    // Etapa 3 — Segurança
    senha: z
      .string()
      .min(8, "A senha precisa ter pelo menos 8 caracteres.")
      .regex(/[a-z]/, "Use pelo menos uma letra minúscula.")
      .regex(/[A-Z]/, "Use pelo menos uma letra maiúscula.")
      .regex(/\d/, "Use pelo menos um número."),
    confirmacao: z.string().min(1, "Repita a senha."),
  })
  .superRefine((dados, contexto) => {
    const obvia = senhaObvia(dados.senha, dados.nome, dados.email);
    if (obvia) contexto.addIssue({ code: "custom", path: ["senha"], message: obvia });
    if (dados.confirmacao && dados.senha !== dados.confirmacao) {
      contexto.addIssue({ code: "custom", path: ["confirmacao"], message: "As senhas não são iguais." });
    }
  });

/** Quais campos cada etapa precisa ter certos antes de avançar. */
export const CAMPOS_POR_ETAPA = [
  ["nome", "email", "telefone"],
  ["especialidade", "cro"],
  ["senha", "confirmacao"],
] as const;

export type DadosEntrar = z.infer<typeof entrarSchema>;
export type DadosRecuperarSenha = z.infer<typeof recuperarSenhaSchema>;
export type DadosCadastro = z.infer<typeof cadastroSchema>;
