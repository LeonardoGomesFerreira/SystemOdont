import { z } from "zod";
import { apenasNumeros, cpfValido, dataBrParaIso, telefoneValido, UFS } from "@/utils/brasil";
import { calcularIdade } from "@/utils/tempo";

/**
 * Validação do cadastro de paciente (em tempo real, mensagens em português).
 *
 * Regras que dependem da idade:
 * - Maior de 18: CPF obrigatório.
 * - Menor de 18: nome do responsável obrigatório.
 */
export const pacienteSchema = z
  .object({
    // ---------- Pessoal ----------
    nome: z
      .string()
      .trim()
      .min(3, { error: "Digite o nome do paciente." })
      .max(100, { error: "Use no máximo 100 caracteres." })
      .refine((nome) => nome.split(/\s+/).length >= 2, { error: "Digite nome e sobrenome." }),
    nascimento: z
      .string()
      .min(1, { error: "Digite a data de nascimento." })
      .refine((data) => data.length === 10 && dataBrParaIso(data) !== null, { error: "Data inválida. Use dia/mês/ano." })
      .refine(
        (data) => {
          const iso = dataBrParaIso(data);
          const idade = iso ? calcularIdade(iso) : null;
          return idade !== null && idade <= 130;
        },
        { error: "Confira o ano: a data não pode ser no futuro." },
      ),
    sexo: z.enum(["feminino", "masculino", "outro"], { error: "Escolha uma opção." }),
    cpf: z.string().refine((cpf) => !cpf || cpfValido(cpf), { error: "CPF inválido. Confira os números." }),
    rg: z.string().trim().max(20, { error: "RG muito longo." }),
    ativo: z.boolean(),

    // ---------- Contato ----------
    telefone: z
      .string()
      .min(1, { error: "Digite um telefone para contato." })
      .refine(telefoneValido, { error: "Telefone incompleto. Use DDD + número." }),
    email: z.union([z.literal(""), z.email({ error: "E-mail inválido." })]),
    responsavelNome: z.string().trim().max(100),
    responsavelTelefone: z.string().refine((telefone) => !telefone || telefoneValido(telefone), {
      error: "Telefone incompleto. Use DDD + número.",
    }),
    observacoes: z.string().trim().max(500, { error: "Use no máximo 500 caracteres." }),

    // ---------- Endereço ----------
    cep: z.string().refine((cep) => !cep || apenasNumeros(cep).length === 8, { error: "CEP incompleto." }),
    logradouro: z.string().trim().max(120),
    numero: z.string().trim().max(10),
    complemento: z.string().trim().max(60),
    bairro: z.string().trim().max(60),
    cidade: z.string().trim().max(60),
    uf: z.string().refine((uf) => !uf || (UFS as readonly string[]).includes(uf.toUpperCase()), { error: "UF inválida." }),
  })
  .superRefine((dados, contexto) => {
    const iso = dataBrParaIso(dados.nascimento);
    const idade = iso ? calcularIdade(iso) : null;
    if (idade === null) return;

    if (idade >= 18 && !dados.cpf) {
      contexto.addIssue({ code: "custom", path: ["cpf"], message: "CPF é obrigatório para maiores de 18 anos." });
    }
    if (idade < 18 && dados.responsavelNome.trim().length < 3) {
      contexto.addIssue({ code: "custom", path: ["responsavelNome"], message: "Paciente menor de idade: informe o responsável." });
    }
  });

export type DadosFormPaciente = z.infer<typeof pacienteSchema>;

/** Campos de cada etapa (para validar só a etapa atual ao clicar em "Próximo"). */
export const CAMPOS_ETAPA_PACIENTE: (keyof DadosFormPaciente)[][] = [
  ["nome", "nascimento", "sexo", "cpf", "rg"],
  ["telefone", "email", "responsavelNome", "responsavelTelefone", "observacoes"],
  ["cep", "logradouro", "numero", "complemento", "bairro", "cidade", "uf"],
  [],
];
