/**
 * Roteiros do assistente (guias passo a passo).
 *
 * Cada guia pertence a uma tela (rota). Cada passo aponta para um pedaço
 * da tela (alvo) e explica o que ele faz. Sem alvo — ou se o alvo não
 * estiver na tela (ex.: lista vazia, tela pequena) — o assistente fala no
 * meio da tela, sem destacar nada.
 *
 * Como achar o alvo (o primeiro que existir e estiver visível):
 *   css:   seletor CSS  ('a[href="/agenda"]', '[data-guia="ajuda"]')
 *   texto: [seletor, texto]  → o elemento que contém aquele texto
 */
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
  Sparkles,
  Stethoscope,
  TrendingUp,
  UserPlus,
  type LucideIcon,
} from "lucide-react";

export interface AlvoGuia {
  css?: string;
  texto?: [seletor: string, texto: string];
}

export interface PassoGuia {
  titulo: string;
  texto: string;
  /** Lugares possíveis, na ordem de preferência. */
  alvos?: AlvoGuia[];
  /** Dica curta embaixo do texto (atalho, truque). */
  dica?: string;
}

export interface Guia {
  id: string;
  /** Tela onde o guia acontece ("*" = em qualquer tela). */
  rota: string;
  titulo: string;
  /** Uma linha: para que serve a tela. */
  resumo: string;
  icone: LucideIcon;
  /** Só para dono e administradores. */
  soAdministrador?: boolean;
  passos: PassoGuia[];
}

const titulo = (texto: string): AlvoGuia => ({ texto: ["main h2", texto] });
const botao = (texto: string): AlvoGuia => ({ texto: ["main button, main a", texto] });
const menu = (rota: string): AlvoGuia => ({ css: `[data-guia="menu"] a[href="${rota}"]` });

/** Boas-vindas: o passeio pelo sistema inteiro (primeiro acesso). */
export const GUIA_BOAS_VINDAS: Guia = {
  id: "boas-vindas",
  rota: "*",
  titulo: "Conhecer o SystemOdont",
  resumo: "Um passeio rápido por tudo que o sistema faz",
  icone: Sparkles,
  passos: [
    {
      titulo: "Oi! Eu sou o seu assistente",
      texto: "Vou te mostrar em menos de um minuto onde fica cada coisa. Use as setas do teclado ou os botões aqui embaixo para andar.",
      dica: "Pode sair quando quiser com Esc — eu fico guardado em Configurações › Ajuda.",
    },
    {
      titulo: "O menu do sistema",
      texto: "Tudo fica aqui do lado: pacientes, agenda, orçamentos, financeiro… Clique no nome para abrir a tela.",
      alvos: [{ css: '[data-guia="menu"]' }],
    },
    {
      titulo: "Dashboard",
      texto: "O resumo da clínica em tempo real: consultas de hoje, aniversariantes e números do mês.",
      alvos: [menu("/")],
    },
    {
      titulo: "Pacientes",
      texto: "Aqui ficam o cadastro, o agendamento, a anamnese e o prontuário com o odontograma de cada paciente.",
      alvos: [{ texto: ['[data-guia="menu"] button', "Pacientes"] }, menu("/pacientes")],
    },
    {
      titulo: "Calendário e Chat",
      texto: "Veja o mês inteiro de consultas no Calendário e converse com os pacientes pelo Chat.",
      alvos: [menu("/calendario"), menu("/chat")],
    },
    {
      titulo: "Orçamentos e Documentos",
      texto: "Monte orçamentos com o plano de tratamento e emita receitas, atestados e declarações em PDF.",
      alvos: [menu("/orcamentos"), menu("/documentos")],
    },
    {
      titulo: "Serviços",
      texto: "Cadastre os procedimentos e valores da clínica. Eles aparecem na agenda, nos orçamentos e no odontograma.",
      alvos: [menu("/servicos")],
    },
    {
      titulo: "Sempre salvo",
      texto: "Este selo mostra se está tudo salvo na nuvem. Sem internet, o sistema continua funcionando e envia depois.",
      alvos: [{ css: '[data-guia="sincronizacao"]' }],
    },
    {
      titulo: "Precisa de ajuda? É aqui",
      texto: "Em qualquer tela, clique neste botão (ou aperte F1) e eu te mostro como ela funciona.",
      alvos: [{ css: '[data-guia="ajuda"]' }],
      dica: "Em Configurações › Ajuda tem a lista de todos os guias e os primeiros passos.",
    },
    {
      titulo: "Tudo pronto!",
      texto: "Sugestão para começar: cadastre seus serviços, depois o primeiro paciente e marque uma consulta. Bom trabalho!",
    },
  ],
};

/** Um guia para cada tela. */
export const GUIAS_DAS_TELAS: Guia[] = [
  {
    id: "painel",
    rota: "/",
    titulo: "Dashboard",
    resumo: "O resumo da clínica em tempo real",
    icone: LayoutDashboard,
    passos: [
      { titulo: "Seu resumo do dia", texto: "Aqui aparece a saudação e o que importa hoje. Tudo se atualiza sozinho conforme a equipe trabalha.", alvos: [{ css: "main h2" }] },
      { titulo: "Atalhos rápidos", texto: "Comece um cadastro ou um orçamento direto daqui, sem procurar no menu.", alvos: [botao("Novo paciente"), botao("Novo orçamento")] },
      { titulo: "Números e agenda", texto: "Role a tela para ver as consultas de hoje, os aniversariantes e o perfil dos pacientes." },
    ],
  },
  {
    id: "pacientes",
    rota: "/pacientes",
    titulo: "Cadastro de pacientes",
    resumo: "Fichas, contatos e dados de cada paciente",
    icone: UserPlus,
    passos: [
      { titulo: "Cadastro de pacientes", texto: "Todos os pacientes da clínica ficam aqui, com nome, contato, endereço e observações.", alvos: [titulo("Cadastro de pacientes")] },
      { titulo: "Novo paciente", texto: "Comece por aqui. Só o nome é obrigatório — o resto você completa quando quiser.", alvos: [botao("Novo paciente")], dica: "Atalho: tecla N." },
      { titulo: "Busca", texto: "Ache qualquer paciente pelo nome, CPF, telefone ou e-mail. Os filtros ao lado mostram ativos, inativos e aniversariantes.", alvos: [{ css: 'main input[aria-label="Buscar paciente"]' }] },
      { titulo: "PDF da lista e das fichas", texto: "Gere a lista de pacientes ou as fichas completas em PDF, para baixar ou imprimir.", alvos: [botao("Gerar PDF")] },
      { titulo: "Abrir a ficha", texto: "Clique num paciente para ver a ficha completa: dados, anamnese, termo da LGPD e histórico." },
    ],
  },
  {
    id: "agenda",
    rota: "/agenda",
    titulo: "Agendamento",
    resumo: "Marcar, confirmar e remarcar consultas",
    icone: CalendarClock,
    passos: [
      { titulo: "Agendamento", texto: "As consultas do dia e a lista completa, com status de cada uma: agendado, confirmado, finalizado ou faltou.", alvos: [titulo("Agendamento")] },
      { titulo: "Marcar uma consulta", texto: "Escolha o paciente, os serviços, o dia e o horário. O sistema avisa se o horário já estiver ocupado.", alvos: [botao("Novo agendamento")], dica: "Atalho: tecla N." },
      { titulo: "Dia ou lista", texto: "Troque entre a visão do dia e a lista com filtros por período e status.", alvos: [{ css: 'main [aria-label="Visualização"]' }] },
      { titulo: "Busca", texto: "Procure por paciente ou procedimento em todas as consultas.", alvos: [{ css: 'main input[aria-label="Buscar agendamento"]' }] },
      { titulo: "Agenda em PDF", texto: "Imprima a agenda do dia para a recepção ou a lista filtrada.", alvos: [botao("Gerar PDF")] },
    ],
  },
  {
    id: "anamnese",
    rota: "/anamnese",
    titulo: "Anamnese",
    resumo: "Histórico de saúde e alertas de cada paciente",
    icone: ClipboardList,
    passos: [
      { titulo: "Anamnese", texto: "A ficha de saúde de cada paciente. As respostas geram alertas (alergias, pressão, anticoagulantes…) que aparecem no sistema inteiro.", alvos: [titulo("Anamnese")] },
      { titulo: "Nova anamnese", texto: "Responda com o paciente: S para Sim, N para Não. Os alertas aparecem na hora, do lado direito.", alvos: [botao("Nova anamnese")] },
      { titulo: "Ficha em branco", texto: "Prefere no papel? Imprima a ficha em branco para o paciente preencher.", alvos: [botao("Ficha em branco")] },
      { titulo: "Busca e filtros", texto: "Ache fichas com alerta crítico, para revisar (mais de 6 meses) ou pacientes sem anamnese.", alvos: [{ css: 'main input[aria-label="Buscar anamnese"]' }] },
    ],
  },
  {
    id: "prontuario",
    rota: "/prontuario",
    titulo: "Prontuário",
    resumo: "Odontograma, evolução e consultas do paciente",
    icone: HeartPulse,
    passos: [
      { titulo: "Prontuário", texto: "Escolha um paciente para ver tudo dele num lugar só: resumo, odontograma, evolução, consultas e anamnese.", alvos: [titulo("Prontuário")] },
      { titulo: "As partes do prontuário", texto: "Use estas abas para trocar entre resumo, odontograma, evolução, consultas e anamnese.", alvos: [{ css: 'main [aria-label="Partes do prontuário"]' }] },
      {
        titulo: "Odontograma",
        texto: "Escolha a condição na barra (teclas 1 a 9) e clique nos dentes. Ponto amarelo piscando = a fazer; verde = feito.",
        dica: "Para lançar um tratamento antigo: escolha \"Feito\", a data e \"Outro consultório\".",
      },
      { titulo: "Evolução", texto: "Registre o que foi feito em cada consulta. Os procedimentos podem ir direto para o odontograma." },
    ],
  },
  {
    id: "calendario",
    rota: "/calendario",
    titulo: "Calendário",
    resumo: "O mês e a semana de consultas de uma vez",
    icone: CalendarDays,
    passos: [
      { titulo: "Calendário", texto: "Veja as consultas do mês ou da semana. Clique num dia para ver os horários.", alvos: [titulo("Calendário")] },
      { titulo: "Mês ou semana", texto: "Troque a visão aqui.", alvos: [{ css: 'main [aria-label="Visão"]' }] },
      { titulo: "Filtrar", texto: "Mostre só um paciente ou um serviço no calendário.", alvos: [{ css: 'main input[placeholder^="Filtrar"]' }] },
    ],
  },
  {
    id: "chat",
    rota: "/chat",
    titulo: "Chat",
    resumo: "Conversas com os pacientes",
    icone: MessageCircle,
    passos: [
      { titulo: "Chat", texto: "Converse com os pacientes e envie documentos e orçamentos em PDF.", alvos: [titulo("Chat")] },
      { titulo: "Conversas", texto: "Escolha uma conversa na lista. O painel do contato mostra os alertas da anamnese do paciente." },
    ],
  },
  {
    id: "orcamentos",
    rota: "/orcamentos",
    titulo: "Orçamentos",
    resumo: "Funil da clínica e pagamento por procedimento",
    icone: FileText,
    passos: [
      { titulo: "Orçamentos", texto: "Todas as propostas da clínica, etapa por etapa: em aberto → em análise → fechado (em tratamento) → concluído. Recusados e vencidos ficam à parte.", alvos: [titulo("Orçamentos")] },
      { titulo: "Funil da clínica", texto: "Quantos orçamentos e quanto dinheiro há em cada etapa. Clique numa etapa para ver só ela.", alvos: [{ css: 'section[aria-label="Orçamentos da clínica por etapa"]' }] },
      { titulo: "Novo orçamento", texto: "Monte um orçamento avulso aqui. O orçamento do odontograma nasce no odontograma do paciente (botão “Orçamento”), só com o que foi lançado lá e os preços dos Serviços.", alvos: [botao("Novo orçamento")] },
      { titulo: "Busca e filtros", texto: "Procure por paciente, número ou procedimento e filtre pela situação.", alvos: [{ css: 'main input[aria-label="Buscar orçamento"]' }] },
      { titulo: "PDF e envio", texto: "Gere o relatório ou o orçamento completo em PDF. Pelo menu ⋮ de cada um dá para enviar no WhatsApp.", alvos: [botao("Gerar PDF")] },
    ],
  },
  {
    id: "documentos",
    rota: "/documentos",
    titulo: "Documentos",
    resumo: "Receitas, atestados e declarações",
    icone: FilePenLine,
    passos: [
      { titulo: "Documentos", texto: "Emita receitas, atestados e declarações com o seu nome, CRO e a logo da clínica.", alvos: [titulo("Documentos")] },
      { titulo: "Tipo de documento", texto: "Escolha o que vai emitir. O formulário muda para cada tipo.", alvos: [{ css: 'main [aria-label="Tipo de documento"]' }] },
      { titulo: "Baixar, imprimir ou enviar", texto: "Com o paciente escolhido, gere o PDF, imprima (Ctrl+P) ou envie pelo WhatsApp. Tudo fica no histórico.", alvos: [botao("Gerar PDF")] },
    ],
  },
  {
    id: "financeiro",
    rota: "/financeiro",
    titulo: "Financeiro",
    resumo: "Entradas, despesas e lucro por período",
    icone: TrendingUp,
    soAdministrador: true,
    passos: [
      { titulo: "Financeiro", texto: "Orçamentos fechados viram faturamento sozinhos — e, se o paciente paga por procedimento, cada um entra na data em que foi pago. Aqui você vê entradas, despesas, o lucro e o que falta receber.", alvos: [titulo("Financeiro")] },
      { titulo: "Período", texto: "Escolha dia, semana, mês ou ano e ande pelas datas.", alvos: [{ css: 'main [aria-label="Período"]' }] },
      { titulo: "Lançar", texto: "Registre uma entrada avulsa (tecla E) ou uma despesa (tecla D), inclusive contas a pagar.", alvos: [botao("Nova despesa"), botao("Entrada avulsa")] },
      { titulo: "Relatório em PDF", texto: "Gere o relatório do período ou as contas a pagar.", alvos: [botao("Gerar PDF")] },
    ],
  },
  {
    id: "servicos",
    rota: "/servicos",
    titulo: "Serviços",
    resumo: "Procedimentos e valores da clínica",
    icone: Stethoscope,
    passos: [
      { titulo: "Serviços e procedimentos", texto: "A tabela de preços da clínica. Ela é usada na agenda, nos orçamentos e no odontograma.", alvos: [titulo("Serviços")] },
      { titulo: "Novo serviço", texto: "Cadastre nome, valor, categoria e duração. A duração ajuda a montar a agenda.", alvos: [botao("Novo serviço")] },
      { titulo: "Busca", texto: "Ache um serviço pelo nome, categoria ou descrição.", alvos: [{ css: 'main input[aria-label="Buscar serviço"]' }] },
    ],
  },
  {
    id: "configuracoes",
    rota: "/configuracoes",
    titulo: "Configurações",
    resumo: "Perfil, clínica, equipe, aparência e dados",
    icone: Settings,
    passos: [
      { titulo: "Configurações", texto: "Ajuste seu perfil, os dados da clínica (que saem nos PDFs), a equipe, o tema e os backups.", alvos: [titulo("Configurações")] },
      { titulo: "As seções", texto: "Cada assunto tem a sua aba aqui do lado.", alvos: [{ css: 'main nav[aria-label="Seções"]' }] },
      { titulo: "Ajuda", texto: "Na aba Ajuda ficam todos os guias, os primeiros passos e o passeio de boas-vindas.", alvos: [{ texto: ['main nav[aria-label="Seções"] button', "Ajuda"] }] },
    ],
  },
];

export const TODOS_OS_GUIAS: Guia[] = [GUIA_BOAS_VINDAS, ...GUIAS_DAS_TELAS];
export const GUIA_POR_ID = new Map(TODOS_OS_GUIAS.map((guia) => [guia.id, guia]));

/** O guia da tela (rota) — o de boas-vindas não conta. */
export const guiaDaRota = (rota: string) => GUIAS_DAS_TELAS.find((guia) => guia.rota === rota) ?? null;

/** Acha o alvo do passo na tela (o primeiro visível). */
export function acharAlvo(alvos: AlvoGuia[] | undefined): HTMLElement | null {
  for (const alvo of alvos ?? []) {
    const candidatos: HTMLElement[] = [];
    if (alvo.css) candidatos.push(...document.querySelectorAll<HTMLElement>(alvo.css));
    if (alvo.texto) {
      const [seletor, texto] = alvo.texto;
      const procurado = texto.toLowerCase();
      // Do mais "de dentro" para fora: o menor elemento que contém o texto
      const achados = [...document.querySelectorAll<HTMLElement>(seletor)].filter((elemento) => elemento.textContent?.toLowerCase().includes(procurado));
      candidatos.push(...achados.sort((a, b) => (a.textContent?.length ?? 0) - (b.textContent?.length ?? 0)));
    }
    for (const candidato of candidatos) {
      const elemento = visivel(candidato) ? candidato : candidato.firstElementChild instanceof HTMLElement && visivel(candidato.firstElementChild) ? candidato.firstElementChild : null;
      if (elemento) return elemento;
    }
  }
  return null;
}

function visivel(elemento: HTMLElement): boolean {
  const caixa = elemento.getBoundingClientRect();
  if (caixa.width < 4 || caixa.height < 4) return false;
  const estilo = getComputedStyle(elemento);
  return estilo.visibility !== "hidden" && estilo.display !== "none" && Number(estilo.opacity) > 0.05;
}
