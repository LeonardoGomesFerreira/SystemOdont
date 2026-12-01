/**
 * Respostas rápidas (digite "/" no campo de mensagem).
 * As variáveis são preenchidas com os dados do paciente e da próxima consulta.
 */
import { CalendarCheck, CalendarClock, CalendarX2, Cake, HeartHandshake, Repeat, Sparkles, type LucideIcon } from "lucide-react";

export interface ContextoResposta {
  primeiroNome: string;
  /** "qui, 12 de nov" */
  data: string;
  hora: string;
  procedimento: string;
  clinica: string;
  temConsulta: boolean;
}

export interface RespostaRapida {
  id: string;
  atalho: string;
  titulo: string;
  icone: LucideIcon;
  cor: string;
  /** Só faz sentido quando há uma consulta marcada. */
  precisaConsulta?: boolean;
  montar: (contexto: ContextoResposta) => string;
}

export const RESPOSTAS: RespostaRapida[] = [
  {
    id: "lembrete",
    atalho: "lembrete",
    titulo: "Lembrete de consulta",
    icone: CalendarClock,
    cor: "text-ciano",
    precisaConsulta: true,
    montar: ({ primeiroNome, data, hora, procedimento }) =>
      `Olá, ${primeiroNome}! 😊\n\nPassando para lembrar da sua consulta:\n📅 *${data}* às *${hora}*\n🦷 ${procedimento}\n\nQualquer dúvida, estamos à disposição!`,
  },
  {
    id: "confirmar",
    atalho: "confirmar",
    titulo: "Pedir confirmação",
    icone: CalendarCheck,
    cor: "text-ouro",
    precisaConsulta: true,
    montar: ({ primeiroNome, data, hora }) => `Olá, ${primeiroNome}! Tudo bem?\n\nPodemos confirmar sua consulta de *${data}* às *${hora}*? Responda *SIM* para confirmar. ✅`,
  },
  {
    id: "remarcar",
    atalho: "remarcar",
    titulo: "Pedir para remarcar",
    icone: Repeat,
    cor: "text-aviso",
    montar: ({ primeiroNome }) => `Olá, ${primeiroNome}! 👋\n\nPrecisamos remarcar sua consulta. Quais dias e horários ficam melhores para você?`,
  },
  {
    id: "falta",
    atalho: "falta",
    titulo: "Paciente faltou",
    icone: CalendarX2,
    cor: "text-perigo",
    montar: ({ primeiroNome }) => `Olá, ${primeiroNome}! Sentimos sua falta na consulta. 😕\n\nQuer marcar um novo horário? É só responder aqui que encontramos o melhor dia para você.`,
  },
  {
    id: "pos",
    atalho: "pos",
    titulo: "Pós-atendimento",
    icone: HeartHandshake,
    cor: "text-sucesso",
    montar: ({ primeiroNome }) => `Olá, ${primeiroNome}! Como você está depois do atendimento de hoje? 🦷\n\nSe sentir qualquer desconforto, é só nos chamar por aqui.`,
  },
  {
    id: "boas-vindas",
    atalho: "boasvindas",
    titulo: "Boas-vindas",
    icone: Sparkles,
    cor: "text-grafico-3",
    montar: ({ primeiroNome, clinica }) => `Olá, ${primeiroNome}! 🎉\n\nSeja bem-vindo(a)${clinica ? ` à ${clinica}` : ""}! Ficamos felizes em cuidar do seu sorriso. Qualquer dúvida, pode nos chamar aqui. 😊`,
  },
  {
    id: "aniversario",
    atalho: "parabens",
    titulo: "Feliz aniversário",
    icone: Cake,
    cor: "text-grafico-3",
    montar: ({ primeiroNome, clinica }) => `Feliz aniversário, ${primeiroNome}! 🎂🎉\n\nToda a equipe${clinica ? ` da ${clinica}` : ""} deseja um dia lindo e muitos sorrisos!`,
  },
];
