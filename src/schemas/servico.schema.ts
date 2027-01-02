import { z } from "zod";

/** Validação do formulário de serviço (em tempo real, com mensagens em português). */
export const servicoSchema = z.object({
  nome: z
    .string()
    .trim()
    .min(2, { error: "Digite o nome do procedimento." })
    .max(80, { error: "Use no máximo 80 caracteres." }),
  // O valor chega como texto do campo ("150,90"). Pode ser 0,00 (ex.: avaliação gratuita).
  valor: z.string().trim().min(1, { error: "Informe o valor (pode ser 0,00)." }),
  categoria: z.string().trim().max(40, { error: "Use no máximo 40 caracteres." }),
  /** Minutos em texto ("30") ou "" quando não informado. */
  duracao: z.string().refine((valor) => !valor || (Number(valor) > 0 && Number(valor) <= 24 * 60), {
    error: "A duração máxima é 24 horas.",
  }),
  descricao: z.string().trim().max(300, { error: "Use no máximo 300 caracteres." }),
  /** Para quais dentes o procedimento vale (o odontograma usa para sugerir o certo). */
  dentes: z.enum(["todos", "anteriores", "posteriores"]),
});

export type DadosFormServico = z.infer<typeof servicoSchema>;
