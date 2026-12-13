/**
 * Textos da LGPD (Lei 13.709/2018) usados no SystemOdont.
 *
 * - Termo do paciente: preenchido com os dados da clínica (Configurações → Clínica).
 * - Política de Privacidade e Termos de Uso do sistema.
 *
 * São MODELOS baseados na lei. Antes de usar com pacientes, vale pedir para
 * um advogado revisar. Mudou o texto? Suba a versão: quem já aceitou a
 * versão antiga é lembrado de aceitar a nova.
 */

export const VERSAO_TERMO_PACIENTE = "1.0";
export const VERSAO_TERMOS_SISTEMA = "2026-12";
export const EMAIL_PRIVACIDADE = "leonardogomesferreira161@gmail.com";

export interface SecaoTexto {
  titulo: string;
  paragrafos: string[];
}

/** O que a clínica é (o "controlador" dos dados dos pacientes). */
export interface ClinicaTermo {
  nome: string;
  cnpj: string;
  endereco: string;
  telefone: string;
  email: string;
  responsavel: string;
  cro: string;
}

export interface PacienteTermo {
  nome: string;
  cpf: string;
  /** Menor de idade: assina o responsável */
  responsavel: string;
}

/** Usos opcionais que o paciente pode aceitar ou recusar no termo. */
export const USOS_OPCIONAIS = [
  {
    id: "contato",
    titulo: "Lembretes e avisos",
    texto: "Receber lembretes de consulta, confirmações, retornos e avisos da clínica por WhatsApp, telefone, SMS ou e-mail.",
  },
  {
    id: "imagens",
    titulo: "Imagens para ensino",
    texto: "Uso de fotografias e radiografias do meu tratamento para fins didáticos e científicos, sempre SEM identificar meu rosto ou meu nome.",
  },
] as const;

export type IdUsoOpcional = (typeof USOS_OPCIONAIS)[number]["id"];

const ou = (texto: string, padrao: string) => (texto.trim() ? texto.trim() : padrao);

/** Termo de ciência e consentimento do paciente. */
export function textoTermoPaciente(clinica: ClinicaTermo): SecaoTexto[] {
  const nome = ou(clinica.nome, "a clínica");
  const identificacao = [clinica.cnpj && `CPF/CNPJ ${clinica.cnpj}`, clinica.endereco].filter(Boolean).join(", ");
  const contato = [clinica.telefone, clinica.email].filter(Boolean).join(" ou ") || "os contatos da recepção";
  return [
    {
      titulo: "1. Quem cuida dos seus dados",
      paragrafos: [
        `${nome}${identificacao ? ` (${identificacao})` : ""} é a responsável (controladora) pelos seus dados pessoais${clinica.responsavel ? `, sob a responsabilidade técnica de ${clinica.responsavel}${clinica.cro ? ` (${clinica.cro})` : ""}` : ""}. Dúvidas ou pedidos sobre seus dados podem ser feitos pelo ${contato}.`,
      ],
    },
    {
      titulo: "2. Quais dados guardamos",
      paragrafos: [
        "Dados de identificação e contato (nome, CPF, RG, data de nascimento, endereço, telefone e e-mail e, para menores, os dados do responsável); dados de saúde (anamnese, odontograma, evolução do tratamento, receitas, atestados, exames, fotografias e radiografias); e dados financeiros (orçamentos e pagamentos).",
      ],
    },
    {
      titulo: "3. Para que usamos e com qual base na lei",
      paragrafos: [
        "Para fazer seu atendimento, planejar e registrar o tratamento no prontuário — base legal: tutela da saúde e cumprimento de obrigação legal e regulatória (LGPD, art. 11, II, \"f\" e \"a\"). Esses usos NÃO dependem de consentimento, porque são necessários para cuidar de você e exigidos pelas normas da odontologia.",
        "Para orçamentos, cobranças e emissão de documentos do tratamento — base legal: execução de contrato (LGPD, art. 7º, V).",
        "Para lembretes, avisos e uso de imagens em ensino — SOMENTE se você autorizar abaixo (LGPD, art. 11, I). Você pode mudar essa escolha quando quiser.",
      ],
    },
    {
      titulo: "4. Com quem compartilhamos",
      paragrafos: [
        "Apenas quando necessário: laboratórios de prótese e de exames, seu convênio odontológico (se você usar), contador (só dados financeiros), autoridades quando a lei exigir e os serviços de tecnologia que guardam o prontuário eletrônico com segurança (sistema SystemOdont e servidores em nuvem). Nunca vendemos seus dados.",
      ],
    },
    {
      titulo: "5. Por quanto tempo",
      paragrafos: [
        "O prontuário é guardado pelo prazo exigido pela legislação e pelo Conselho Federal de Odontologia, mesmo depois do fim do tratamento. Os demais dados ficam guardados enquanto você for paciente ou até você pedir a exclusão, quando a lei permitir.",
      ],
    },
    {
      titulo: "6. Como protegemos",
      paragrafos: [
        "Acesso ao sistema só com login individual da equipe, registro de quem acessou cada prontuário, cópias de segurança e sigilo profissional de toda a equipe.",
      ],
    },
    {
      titulo: "7. Seus direitos",
      paragrafos: [
        "Você pode, a qualquer momento e de graça: confirmar se tratamos seus dados, ter acesso a eles e receber uma cópia, corrigir dados errados, saber com quem foram compartilhados, revogar as autorizações abaixo e pedir a exclusão dos dados que não precisamos guardar por lei (LGPD, art. 18). Se não for atendido, você pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).",
      ],
    },
  ];
}

/** Declaração final do termo (com as escolhas marcadas). */
export function declaracaoTermo(paciente: PacienteTermo, escolhas: Record<IdUsoOpcional, boolean>): string[] {
  const quem = paciente.responsavel.trim()
    ? `Eu, ${paciente.responsavel.trim()}, responsável legal por ${paciente.nome}${paciente.cpf ? ` (CPF ${paciente.cpf})` : ""},`
    : `Eu, ${paciente.nome}${paciente.cpf ? `, CPF ${paciente.cpf}` : ""},`;
  return [
    `${quem} declaro que li e entendi como meus dados pessoais e de saúde são tratados por esta clínica e que tive a oportunidade de tirar minhas dúvidas.`,
    ...USOS_OPCIONAIS.map((uso) => `[${escolhas[uso.id] ? "X" : "  "}] ${escolhas[uso.id] ? "AUTORIZO" : "NÃO autorizo"}: ${uso.texto}`),
  ];
}

/* ------------------------------------------------------------------ */
/* Política de Privacidade e Termos de Uso do sistema                  */
/* ------------------------------------------------------------------ */

export const POLITICA_PRIVACIDADE: SecaoTexto[] = [
  {
    titulo: "1. Sobre esta política",
    paragrafos: [
      "Esta política explica como o SystemOdont trata os dados pessoais de quem usa o sistema (dentistas e equipe) e os dados dos pacientes cadastrados pelas clínicas, conforme a Lei Geral de Proteção de Dados (Lei 13.709/2018 — LGPD).",
    ],
  },
  {
    titulo: "2. Quem é responsável por cada dado",
    paragrafos: [
      "Dados dos pacientes: a clínica que os cadastra é a CONTROLADORA. É ela quem decide como e para que esses dados são usados e quem responde aos pedidos dos pacientes. O SystemOdont atua como OPERADOR: guarda e processa esses dados apenas para que a clínica use o sistema.",
      "Dados da conta de quem usa o sistema (nome, e-mail, foto, CRO): o SystemOdont é o controlador, para criar e manter o acesso.",
    ],
  },
  {
    titulo: "3. Dados que tratamos",
    paragrafos: [
      "Da equipe: nome, e-mail, foto de perfil, CRO, especialidade, papel no consultório e registros de acesso. Dos pacientes: o que a clínica cadastrar (identificação, contato, dados de saúde, documentos e dados financeiros). Do aparelho: informações técnicas mínimas para o sistema funcionar (versão, sistema operacional) e preferências salvas no próprio computador.",
    ],
  },
  {
    titulo: "4. Onde os dados ficam",
    paragrafos: [
      "Os dados ficam nos servidores do Google Firebase (Google Cloud), com conexão criptografada. No aplicativo para computador, uma cópia fica salva no próprio computador para funcionar sem internet. Os servidores podem estar fora do Brasil, com as garantias previstas na LGPD para transferência internacional.",
    ],
  },
  {
    titulo: "5. Segurança",
    paragrafos: [
      "Cada pessoa entra com login próprio. Cada consultório só enxerga os próprios dados, por regras no banco de dados. Funcionários não veem o financeiro. Os acessos aos prontuários ficam registrados e o administrador pode consultá-los. O sistema permite backup completo dos dados.",
    ],
  },
  {
    titulo: "6. Compartilhamento",
    paragrafos: [
      "O SystemOdont não vende nem compartilha dados com terceiros para publicidade. Os dados só passam pelos serviços necessários ao funcionamento (Google Firebase para banco e login, Cloudflare para o site e, se a clínica conectar, a API oficial do WhatsApp) ou por exigência legal.",
    ],
  },
  {
    titulo: "7. Cookies e armazenamento local",
    paragrafos: [
      "Usamos apenas armazenamento essencial: manter o login, guardar preferências (como o tema) e permitir o uso sem internet. Não usamos cookies de propaganda nem de rastreamento.",
    ],
  },
  {
    titulo: "8. Guarda e exclusão",
    paragrafos: [
      "Os dados ficam guardados enquanto a conta existir. O dono pode excluir o consultório a qualquer momento em Configurações → Conta e segurança, o que apaga os dados e os logins. A clínica é responsável por manter os prontuários pelo prazo legal — por isso, antes de excluir, o sistema oferece um backup completo.",
    ],
  },
  {
    titulo: "9. Seus direitos e contato",
    paragrafos: [
      `Você pode pedir acesso, correção, portabilidade ou exclusão dos seus dados pelo e-mail ${EMAIL_PRIVACIDADE}. Pacientes devem procurar diretamente a clínica onde são atendidos, que é a responsável pelos dados deles. Também é possível reclamar à ANPD (Autoridade Nacional de Proteção de Dados).`,
    ],
  },
];

export const TERMOS_DE_USO: SecaoTexto[] = [
  {
    titulo: "1. O que é o SystemOdont",
    paragrafos: ["Sistema de gestão para consultórios odontológicos: pacientes, agenda, prontuário, orçamentos, documentos, financeiro e comunicação com pacientes."],
  },
  {
    titulo: "2. Conta e acesso",
    paragrafos: [
      "Cada pessoa usa o próprio login e é responsável por manter a senha em sigilo. O dono do consultório e os administradores criam e controlam o acesso da equipe e devem bloquear quem não trabalha mais na clínica.",
    ],
  },
  {
    titulo: "3. Responsabilidades da clínica",
    paragrafos: [
      "A clínica é a responsável pelos dados dos pacientes que cadastra: deve informar os pacientes sobre o uso dos dados (o sistema oferece um termo pronto), usar os dados só para fins legítimos, atender aos pedidos dos pacientes, manter o prontuário pelo prazo legal e seguir o Código de Ética Odontológica.",
      "As informações clínicas, documentos e prescrições são de responsabilidade do profissional que os registra.",
    ],
  },
  {
    titulo: "4. Uso permitido",
    paragrafos: [
      "Não é permitido usar o sistema para fins ilegais, enviar mensagens em massa não autorizadas pelos pacientes, tentar acessar dados de outros consultórios ou burlar a segurança do sistema.",
    ],
  },
  {
    titulo: "5. Disponibilidade e backup",
    paragrafos: [
      "Trabalhamos para manter o sistema sempre no ar, mas falhas de internet ou dos serviços de nuvem podem acontecer. Recomendamos manter o backup automático ligado e guardar os arquivos em local seguro.",
    ],
  },
  {
    titulo: "6. Atualizações",
    paragrafos: ["O sistema e estes termos podem ser atualizados. Mudanças importantes nos termos são avisadas no próprio sistema e pedem um novo aceite."],
  },
  {
    titulo: "7. Contato",
    paragrafos: [`Dúvidas: ${EMAIL_PRIVACIDADE}.`],
  },
];
