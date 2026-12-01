import { z } from "zod";
import { dataBrParaIso } from "@/utils/brasil";
import { horaValida } from "@/utils/datas";

/** Validação do formulário de agendamento. */
export const agendamentoSchema = z.object({
  pacienteId: z.string().min(1, { error: "Escolha o paciente." }),
  /** Pelo menos um procedimento é conferido no formulário (consultas antigas podem não ter id). */
  servicoIds: z.array(z.string()),
  data: z
    .string()
    .min(1, { error: "Escolha a data." })
    .refine((data) => data.length === 10 && dataBrParaIso(data) !== null, { error: "Data inválida. Use dia/mês/ano." }),
  hora: z
    .string()
    .min(1, { error: "Escolha o horário." })
    .refine(horaValida, { error: "Horário inválido. Ex.: 14:30" }),
  duracao: z.string().refine((valor) => Number(valor) > 0 && Number(valor) <= 12 * 60, { error: "Informe a duração." }),
  status: z.enum(["agendado", "confirmado", "finalizado", "faltou", "cancelado"]),
  observacoes: z.string().trim().max(500, { error: "Use no máximo 500 caracteres." }),
});

export type DadosFormAgendamento = z.infer<typeof agendamentoSchema>;
