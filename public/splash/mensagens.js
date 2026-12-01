/**
 * Gerador de mensagens da splash do SystemOdont.
 *
 * Em vez de uma lista fixa, as frases são MONTADAS na hora, combinando peças
 * (verbo + objeto + complemento), o horário, o dia da semana e datas especiais.
 * São milhares de combinações, e as últimas exibidas ficam guardadas para
 * nunca repetir em seguida.
 *
 * Preparado para IA: se existir uma lista em localStorage na chave
 * "systemodont:mensagens-ia", ela é usada primeiro. Mais adiante, o sistema
 * vai gerar essas frases com IA em segundo plano e guardar ali para a próxima
 * abertura.
 */
(function () {
  "use strict";

  const CHAVE_HISTORICO = "systemodont:splash-historico";
  const CHAVE_IA = "systemodont:mensagens-ia";
  const TAMANHO_HISTORICO = 60;

  // ---------- Utilitários ----------

  function sortear(lista) {
    return lista[Math.floor(Math.random() * lista.length)];
  }

  function numeroEntre(min, max) {
    return Math.floor(Math.random() * (max - min + 1)) + min;
  }

  function lerLista(chave) {
    try {
      const valor = JSON.parse(localStorage.getItem(chave) || "[]");
      return Array.isArray(valor) ? valor : [];
    } catch {
      return [];
    }
  }

  function salvarLista(chave, lista) {
    try {
      localStorage.setItem(chave, JSON.stringify(lista));
    } catch {
      /* armazenamento indisponível: segue sem histórico */
    }
  }

  function primeiraMaiuscula(texto) {
    return texto.charAt(0).toUpperCase() + texto.slice(1);
  }

  // ---------- Contexto do momento ----------

  const agora = new Date();
  const hora = agora.getHours();
  const diaSemana = agora.getDay(); // 0 = domingo
  const dia = agora.getDate();
  const mes = agora.getMonth() + 1;

  function periodo() {
    if (hora < 5) return "madrugada";
    if (hora < 12) return "manha";
    if (hora < 18) return "tarde";
    return "noite";
  }

  const saudacoes = {
    madrugada: [
      "Trabalhando de madrugada? Isso é dedicação",
      "O consultório dorme, mas você não",
      "Madrugada produtiva à vista",
      "Café forte e foco total",
    ],
    manha: [
      "Bom dia! Vamos começar com o pé direito",
      "Bom dia! Que hoje seja cheio de sorrisos",
      "Bom dia! Agenda nova, energia nova",
      "Bom dia! O café já está pronto?",
    ],
    tarde: [
      "Boa tarde! Bora para a segunda metade do dia",
      "Boa tarde! Ainda tem muito sorriso pela frente",
      "Boa tarde! Seguimos firmes",
    ],
    noite: [
      "Boa noite! Hora de colocar tudo em ordem",
      "Boa noite! Fechando o dia com chave de ouro",
      "Boa noite! Vamos conferir como foi o dia",
    ],
  };

  const dosDiasDaSemana = {
    0: ["Domingo e você aqui? Isso é amor pela profissão"],
    1: ["Segunda-feira: semana nova, sorrisos novos", "Segunda-feira chegou. Vamos com tudo"],
    3: ["Quarta-feira: metade da semana já foi"],
    5: ["Sexta-feira! Último gás da semana", "Sextou no consultório"],
    6: ["Sábado de plantão? Respeito total"],
  };

  // Datas comemorativas (dia/mês)
  const datasEspeciais = {
    "20/3": "Hoje é o Dia Mundial da Saúde Bucal",
    "25/10": "Feliz Dia do Dentista! 🦷",
    "25/12": "Feliz Natal! Que o ano termine com muitos sorrisos",
    "1/1": "Feliz Ano-Novo! Que venham muitos sorrisos",
  };

  // ---------- Peças da gramática ----------

  const acoes = [
    { verbos: ["Polindo", "Esterilizando", "Organizando", "Afiando"], objeto: "os instrumentais" },
    { verbos: ["Organizando", "Sincronizando", "Conferindo"], objeto: "a agenda do dia" },
    { verbos: ["Desenhando", "Mapeando", "Atualizando"], objeto: "o odontograma" },
    { verbos: ["Revisando", "Organizando", "Carregando"], objeto: "as fichas dos pacientes" },
    { verbos: ["Calculando", "Conferindo", "Preparando"], objeto: "os orçamentos" },
    { verbos: ["Ajustando", "Regulando", "Higienizando"], objeto: "a cadeira odontológica" },
    { verbos: ["Revelando", "Iluminando", "Carregando"], objeto: "as radiografias" },
    { verbos: ["Agendando", "Preparando", "Conferindo"], objeto: "os lembretes de retorno" },
    { verbos: ["Fechando", "Conferindo", "Equilibrando"], objeto: "o fluxo de caixa" },
    { verbos: ["Aquecendo", "Ligando", "Calibrando"], objeto: "o fotopolimerizador" },
    { verbos: ["Separando", "Conferindo", "Repondo"], objeto: "o estoque de materiais" },
    { verbos: ["Preparando", "Aquecendo", "Ensaiando"], objeto: "os sorrisos de hoje" },
    { verbos: ["Escovando", "Lustrando", "Ajustando"], objeto: "os detalhes da interface" },
    { verbos: ["Sincronizando", "Protegendo", "Conectando"], objeto: "os dados da clínica" },
    { verbos: ["Montando", "Revisando", "Organizando"], objeto: "os planos de tratamento" },
    { verbos: ["Conferindo", "Preparando", "Organizando"], objeto: "os termos de consentimento" },
    { verbos: ["Aquecendo", "Preparando", "Testando"], objeto: "o motor de alta rotação" },
    { verbos: ["Organizando", "Conferindo", "Atualizando"], objeto: "as evoluções clínicas" },
  ];

  const complementos = [
    "",
    "",
    "",
    "com precisão milimétrica",
    "com todo o cuidado",
    "para um dia produtivo",
    "em alta definição",
    "tim-tim por tim-tim",
    "como manda o protocolo",
    "num piscar de olhos",
    "com a técnica certa",
    "com capricho",
    "sem deixar nada para trás",
    "para você não se preocupar",
  ];

  const brincadeiras = [
    () => "Anestesiando os bugs. Eles não vão sentir nada",
    () => "Passando fio dental entre as linhas de código",
    () => "Removendo o tártaro do cache",
    () => "Fazendo profilaxia nos servidores",
    () => "Tratando as cáries do código",
    () => "Clareando as telas para você",
    () => "Ajustando o aparelho... digo, o aplicativo",
    () => "Fazendo canal nos dados. Com calma, sem dor",
    () => `${numeroEntre(3, 12)} brocas afiadas, 0 bugs encontrados`,
    () => `Contando dentes: ${numeroEntre(28, 32)} de 32. Faltam os sisos`,
    () => `Esterilizando ${numeroEntre(12, 48)} instrumentais digitais`,
    () => `Verificando ${numeroEntre(2, 9)} camadas de segurança`,
  ];

  const curiosidades = [
    "Você sabia? O esmalte é o tecido mais duro do corpo humano",
    "Você sabia? Adultos têm 32 dentes; crianças, 20 dentes de leite",
    "Você sabia? A escova com cerdas de náilon surgiu em 1938",
    "Você sabia? 25 de outubro é o Dia do Dentista no Brasil",
  ];

  const finais = [
    "Tudo pronto! Bom atendimento",
    "Pronto! Que venham os sorrisos",
    "Tudo certo. Pode entrar",
    "Prontinho! Bom trabalho",
    "Consultório aberto. Vamos lá",
  ];

  // ---------- Geração ----------

  function fraseCombinada() {
    const acao = sortear(acoes);
    const complemento = sortear(complementos);
    return [sortear(acao.verbos), acao.objeto, complemento].filter(Boolean).join(" ");
  }

  function fraseDoMeio() {
    const sorteio = Math.random();
    if (sorteio < 0.55) return fraseCombinada();
    if (sorteio < 0.82) return sortear(brincadeiras)();
    return sortear(curiosidades);
  }

  const historico = lerLista(CHAVE_HISTORICO);

  /** Gera frases até achar uma que não apareceu recentemente. */
  function semRepetir(gerador) {
    let frase = gerador();
    for (let tentativa = 0; tentativa < 15 && historico.includes(frase); tentativa++) {
      frase = gerador();
    }
    historico.push(frase);
    while (historico.length > TAMANHO_HISTORICO) historico.shift();
    salvarLista(CHAVE_HISTORICO, historico);
    return primeiraMaiuscula(frase);
  }

  /** Pega uma frase gerada por IA guardada antes, se existir. */
  function fraseDaIA() {
    const lista = lerLista(CHAVE_IA);
    if (lista.length === 0) return null;
    const frase = lista.shift();
    salvarLista(CHAVE_IA, lista);
    return typeof frase === "string" && frase.trim() ? frase.trim() : null;
  }

  window.GeradorMensagens = {
    /** Primeira mensagem: data especial, dia da semana ou saudação. */
    abertura() {
      const especial = datasEspeciais[`${dia}/${mes}`];
      if (especial) return especial;

      const doDia = dosDiasDaSemana[diaSemana];
      if (doDia && Math.random() < 0.5) return semRepetir(() => sortear(doDia));

      return semRepetir(() => sortear(saudacoes[periodo()]));
    },

    /** Mensagens enquanto carrega. */
    meio() {
      return fraseDaIA() || semRepetir(fraseDoMeio);
    },

    /** Mensagem ao chegar em 100%. */
    final() {
      return semRepetir(() => sortear(finais));
    },
  };
})();