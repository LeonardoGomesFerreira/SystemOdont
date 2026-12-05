import {
  CalendarClock,
  CalendarDays,
  ClipboardList,
  FilePenLine,
  FileText,
  HeartPulse,
  LayoutDashboard,
  MessageCircle,
  Settings,
  Smile,
  Stethoscope,
  TrendingUp,
  UserPlus,
  type LucideIcon,
} from "lucide-react";

export interface TelaDoSistema {
  rota: string;
  rotulo: string;
  descricao: string;
  icone: LucideIcon;
  /** Outras palavras que a pessoa pode digitar procurando esta tela. */
  apelidos: string[];
}

/** Telas do SystemOdont (usadas na busca e no "Você quis dizer?" da página 404). */
export const TELAS: TelaDoSistema[] = [
  { rota: "/", rotulo: "Dashboard", descricao: "Resumo do dia e da clínica", icone: LayoutDashboard, apelidos: ["inicio", "painel", "home", "resumo"] },
  { rota: "/pacientes", rotulo: "Pacientes", descricao: "Cadastro e fichas", icone: UserPlus, apelidos: ["cadastro", "paciente", "clientes"] },
  { rota: "/agenda", rotulo: "Agendamento", descricao: "Marcar e confirmar consultas", icone: CalendarClock, apelidos: ["agendamento", "consultas", "horarios", "marcar"] },
  { rota: "/calendario", rotulo: "Calendário", descricao: "Visão do mês e da semana", icone: CalendarDays, apelidos: ["mes", "semana", "agenda"] },
  { rota: "/anamnese", rotulo: "Anamnese", descricao: "Histórico de saúde", icone: HeartPulse, apelidos: ["saude", "historico", "ficha"] },
  { rota: "/prontuario", rotulo: "Prontuário", descricao: "Tudo do paciente num lugar", icone: ClipboardList, apelidos: ["prontuario", "evolucao", "tratamento"] },
  { rota: "/odontograma", rotulo: "Odontograma", descricao: "Mapa dos dentes", icone: Smile, apelidos: ["dentes", "odonto", "arcada"] },
  { rota: "/orcamentos", rotulo: "Orçamentos", descricao: "Planos de tratamento e PDF", icone: FileText, apelidos: ["orcamento", "plano", "valores"] },
  { rota: "/documentos", rotulo: "Documentos", descricao: "Receitas, atestados e declarações", icone: FilePenLine, apelidos: ["receita", "receituario", "atestado", "declaracao"] },
  { rota: "/financeiro", rotulo: "Financeiro", descricao: "Entradas, despesas e contas", icone: TrendingUp, apelidos: ["caixa", "contas", "pagamentos", "despesas"] },
  { rota: "/servicos", rotulo: "Procedimentos", descricao: "Serviços e valores", icone: Stethoscope, apelidos: ["servicos", "procedimento", "precos"] },
  { rota: "/chat", rotulo: "Chat", descricao: "Conversas com pacientes", icone: MessageCircle, apelidos: ["mensagens", "whatsapp", "conversa"] },
  { rota: "/configuracoes", rotulo: "Configurações", descricao: "Perfil, clínica e aparência", icone: Settings, apelidos: ["config", "perfil", "clinica", "tema", "conta"] },
];

/** "Orçamentos" -> "orcamentos" (sem acento, minúsculo). */
export function normalizar(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

/** Quantas letras precisam mudar para uma palavra virar a outra. */
function distancia(a: string, b: string): number {
  const linha = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i += 1) {
    let anterior = linha[0];
    linha[0] = i;
    for (let j = 1; j <= b.length; j += 1) {
      const guardado = linha[j];
      linha[j] = Math.min(linha[j] + 1, linha[j - 1] + 1, anterior + (a[i - 1] === b[j - 1] ? 0 : 1));
      anterior = guardado;
    }
  }
  return linha[b.length];
}

/** Palavras pelas quais cada tela pode ser encontrada. */
function palavrasDa(tela: TelaDoSistema): string[] {
  return [normalizar(tela.rota.replace("/", "")), normalizar(tela.rotulo), ...tela.apelidos.map(normalizar)].filter(Boolean);
}

/**
 * "Você quis dizer?": acha a tela mais parecida com o endereço digitado errado.
 * Ex.: /pacientess -> Pacientes, /financero -> Financeiro, /receita -> Documentos.
 */
export function sugerirTela(caminho: string): TelaDoSistema | null {
  const pedaco = normalizar(caminho.split("/").filter(Boolean)[0] ?? "");
  if (pedaco.length < 3) return null;
  let melhor: { tela: TelaDoSistema; nota: number } | null = null;
  for (const tela of TELAS) {
    for (const palavra of palavrasDa(tela)) {
      const contem = palavra.includes(pedaco) || pedaco.includes(palavra);
      const nota = contem ? 0.1 : distancia(pedaco, palavra) / Math.max(pedaco.length, palavra.length);
      if (!melhor || nota < melhor.nota) melhor = { tela, nota };
    }
  }
  return melhor && melhor.nota <= 0.4 ? melhor.tela : null;
}

/** Busca da página 404: filtra as telas pelo que foi digitado. */
export function buscarTelas(termo: string): TelaDoSistema[] {
  const busca = normalizar(termo);
  if (!busca) return TELAS;
  return TELAS.filter((tela) => palavrasDa(tela).some((palavra) => palavra.includes(busca)) || normalizar(tela.descricao).includes(busca));
}
