<div align="center">

<img src="src-tauri/icons/icon.png" alt="Logo do SystemOdont" width="132" />

# SystemOdont

### Gestão completa para clínicas odontológicas — no computador e no navegador

Pacientes, agenda, prontuário com odontograma, orçamentos, receitas e atestados em PDF,<br/>
financeiro e conversas com os pacientes, tudo num só lugar, funcionando até sem internet.

<br/>

![Versão](https://img.shields.io/badge/vers%C3%A3o-1.0.1-c6972c?style=for-the-badge)
![Plataforma](https://img.shields.io/badge/Windows%20%2B%20Web-0b7590?style=for-the-badge&logo=windows&logoColor=white)
![Licença](https://img.shields.io/badge/licen%C3%A7a-propriet%C3%A1ria-10292b?style=for-the-badge)

![Tauri](https://img.shields.io/badge/Tauri_2-24C8D8?style=flat-square&logo=tauri&logoColor=white)
![React](https://img.shields.io/badge/React_19-20232A?style=flat-square&logo=react&logoColor=61DAFB)
![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-646CFF?style=flat-square&logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_v4-06B6D4?style=flat-square&logo=tailwindcss&logoColor=white)
![Firebase](https://img.shields.io/badge/Firebase-DD2C00?style=flat-square&logo=firebase&logoColor=white)
![Rust](https://img.shields.io/badge/Rust-000000?style=flat-square&logo=rust&logoColor=white)
![pnpm](https://img.shields.io/badge/pnpm-F69220?style=flat-square&logo=pnpm&logoColor=white)

<br/>

<a href="https://systemodont.pages.dev"><img src="https://img.shields.io/badge/🌐%20Acessar%20o%20site-systemodont.pages.dev-0b7590?style=for-the-badge" alt="Acessar o site" /></a>
&nbsp;
<a href="https://github.com/LeonardoGomesFerreira/SystemOdont/releases/latest"><img src="https://img.shields.io/badge/⬇️%20Baixar%20para%20Windows-instalador%20.exe-c6972c?style=for-the-badge" alt="Baixar para Windows" /></a>

<br/><br/>

[Funcionalidades](#-funcionalidades) •
[Tecnologias](#-tecnologias) •
[Começando](#-começando) •
[Comandos](#-comandos) •
[Estrutura](#-estrutura-de-pastas) •
[Banco de dados](#-banco-de-dados) •
[Lançamentos](#-gerando-e-publicando-uma-versão) •
[Problemas comuns](#-problemas-comuns)

</div>

---

## 📑 Sumário

- [Sobre o projeto](#-sobre-o-projeto)
- [Como usar](#-como-usar)
- [Funcionalidades](#-funcionalidades)
- [Tecnologias](#-tecnologias)
- [Arquitetura](#-arquitetura)
- [Começando](#-começando)
  - [Pré-requisitos](#pré-requisitos)
  - [Instalação](#instalação)
  - [Variáveis de ambiente](#variáveis-de-ambiente)
  - [Configurando o Firebase](#configurando-o-firebase)
- [Comandos](#-comandos)
- [Scripts de automação](#-scripts-de-automação)
- [Estrutura de pastas](#-estrutura-de-pastas)
- [Onde está cada coisa](#-onde-está-cada-coisa)
- [Onde colocar coisas novas](#-onde-colocar-coisas-novas)
- [Banco de dados](#-banco-de-dados)
- [Funcionamento offline](#-funcionamento-offline)
- [Documentos em PDF](#-documentos-em-pdf)
- [Tema claro e escuro](#-tema-claro-e-escuro)
- [Gerando e publicando uma versão](#-gerando-e-publicando-uma-versão)
- [Padrões de código](#-padrões-de-código)
- [Segurança](#-segurança)
- [Problemas comuns](#-problemas-comuns)
- [Roadmap](#-roadmap)
- [Licença e autor](#-licença-e-autor)

---

## 🦷 Sobre o projeto

O **SystemOdont** é um software para dentistas e clínicas odontológicas organizarem o dia a dia: do primeiro contato com o paciente ao pagamento do tratamento.

> **SystemOdont é o nome do produto, não de uma clínica.** Cada dentista cria a própria conta e cadastra a sua clínica. A partir daí, o nome e a logo da clínica aparecem no sistema inteiro: no menu, nos orçamentos, nas receitas e nos atestados.

**Um código, duas plataformas:**

| | App desktop (Windows) | Versão web |
|---|---|---|
| Como usa | Instala com um `-setup.exe` | Abre no navegador |
| Tecnologia | Tauri 2 (Rust + WebView2) | O mesmo React, publicado como site |
| Exclusivo | Splash screen animada, ícone na barra de tarefas, atualização automática | Acesso de qualquer computador |
| Dados | Os mesmos, sincronizados pelo Firebase | Os mesmos, sincronizados pelo Firebase |

**Princípios do projeto:**

- 🔐 **Dados isolados por conta:** cada pessoa que entra (e-mail, Google ou Facebook) enxerga só os dados dela.
- ⚡ **Tempo real:** o painel e as listas se atualizam sozinhos quando os dados mudam. Nenhum número fica fixo no código.
- 📴 **Funciona offline:** sem internet, o sistema continua salvando e sincroniza sozinho quando a conexão volta.
- 🎨 **UI/UX em primeiro lugar:** interface moderna, flat e animada, com tema claro e escuro.
- 🗑️ **Exclusão em massa com desfazer** em todos os cadastros.

---

## 🖥️ Como usar

| | Como acessar |
|---|---|
| 🌐 **Versão web** | Abra **[systemodont.pages.dev](https://systemodont.pages.dev)** em qualquer navegador e entre com sua conta |
| 💻 **App para Windows** | Vá em **[Releases → última versão](https://github.com/LeonardoGomesFerreira/SystemOdont/releases/latest)**, baixe o `SystemOdont_<versão>_x64-setup.exe` e dê dois cliques |

> A mesma conta funciona nos dois: o que você cadastra no app aparece no site e vice-versa.

---

## ✨ Funcionalidades

<table>
<tr>
<td width="50%" valign="top">

### 📊 Dashboard
- Saudação, data e atalhos rápidos
- Pacientes, consultas do dia e do mês e faturamento, com comparação ao mês anterior
- Perfil dos pacientes: sexo, faixa etária e situação
- **Radar da clínica:** aniversariantes (com botão "Parabenizar"), contas vencidas, mensagens não lidas, consultas de amanhã sem confirmação e orçamentos vencendo

### 👤 Pacientes (Cadastro)
- Ficha completa com CPF, telefone, endereço (busca por CEP) e nascimento
- Busca por nome, CPF ou telefone
- Ativos e inativos, exclusão em massa com desfazer

### 📅 Agendamento e Calendário
- Consultas com um ou vários procedimentos (combobox com chips)
- Status: agendado, confirmado, finalizado, faltou e cancelado
- Calendário do mês e da semana, **arrastar para remarcar**
- Feriados nacionais e aniversários no calendário
- Atalhos de teclado (← → período, ↑ ↓ dia, T hoje)

### 🩺 Anamnese e Prontuário
- Anamnese por seções de saúde, com **alertas de risco**
- Prontuário com tudo do paciente num lugar só
- **Odontograma animado**, com dentição adulta e infantil
- Evolução do tratamento

</td>
<td width="50%" valign="top">

### 💰 Orçamentos
- Plano de tratamento com procedimentos, dentes e quantidades
- Formas de pagamento: PIX, crédito, boleto parcelado e entrada
- Status: em aberto, aprovado, recusado e vencido
- **PDF profissional** com o cabeçalho da clínica, enviado pelo WhatsApp
- Orçamento aprovado entra sozinho no financeiro

### 📄 Documentos
- **Receituário** (simples e controle especial em 2 vias), com modelos prontos e lista de medicamentos
- **Atestado** odontológico por dias ou período, com CID opcional
- **Declaração de comparecimento**
- Prévia ao vivo, histórico e envio pelo WhatsApp

### 📈 Financeiro
- Visão de hoje, da semana, do mês e do ano
- Faturamento × despesas, lucro e contas a pagar
- Entradas avulsas, despesas e vencimentos
- Gráfico dia a dia

### 💬 Chat e ⚙️ Configurações
- Conversas com pacientes e mensagens prontas (lembrete, confirmação)
- Envio pelo WhatsApp do computador (modo simples)
- Perfil com título **Dr./Dra.**, CRO e especialidade
- Dados e logo da clínica, aparência (claro, escuro ou automático), conta, backup e planilhas

</td>
</tr>
</table>

---

## 🧰 Tecnologias

| Camada | Tecnologia | Para quê |
|---|---|---|
| **Desktop** | [Tauri 2](https://tauri.app) + Rust | App leve para Windows (~10 MB), splash screen, atualização automática |
| **Interface** | [React 19](https://react.dev) + [TypeScript](https://www.typescriptlang.org) | Telas e componentes, com tipagem em tudo |
| **Build** | [Vite](https://vite.dev) | Servidor de desenvolvimento e build de produção |
| **Estilo** | [Tailwind CSS v4](https://tailwindcss.com) | Design system por variáveis (tema claro e escuro) |
| **Animações** | [Motion](https://motion.dev) | Transições e micro-interações |
| **Componentes** | [Radix UI](https://www.radix-ui.com) + [Lucide](https://lucide.dev) | Popovers, diálogos e menus acessíveis, e ícones |
| **Estado** | [Zustand](https://zustand.docs.pmnd.rs) | Estado global (sessão, perfil, dados em tempo real) |
| **Rotas** | [React Router](https://reactrouter.com) | Navegação entre as telas |
| **Validação** | [Zod](https://zod.dev) | Regras dos formulários |
| **Banco e login** | [Firebase](https://firebase.google.com) (Auth + Firestore) | Contas, dados em tempo real e cache offline |
| **PDF** | [jsPDF](https://github.com/parallax/jsPDF) | Orçamentos, receitas, atestados e declarações |
| **Gerenciador** | [pnpm](https://pnpm.io) | Dependências rápidas e econômicas |

---

## 🏗️ Arquitetura

```mermaid
flowchart LR
    subgraph Cliente["💻 Computador do dentista"]
        direction TB
        UI["React 19 + Tailwind<br/>(telas em src/pages)"]
        ST["Zustand<br/>(src/stores)"]
        SV["Serviços<br/>(src/services)"]
        CACHE[("Cache offline<br/>IndexedDB")]
        UI --> ST --> SV
        SV <--> CACHE
    end

    subgraph Desktop["🦀 Tauri 2 (só no desktop)"]
        SPLASH["Splash screen"]
        UPD["Atualização automática"]
    end

    subgraph Nuvem["☁️ Firebase"]
        AUTH["Authentication<br/>e-mail, Google, Facebook"]
        FS[("Firestore<br/>usuarios/{uid}/...")]
    end

    SV <-->|tempo real| FS
    SV --> AUTH
    Desktop -.-> UI
    UI -->|PDF + link| WA["WhatsApp"]
```

**Fluxo de um dado:** a tela chama um **serviço**, o serviço grava no **Firestore** (ou no cache, se estiver offline) e o Firestore avisa as **stores** em tempo real. Todas as telas que usam aquele dado se atualizam sozinhas.

---

## 🚀 Começando

### Pré-requisitos

| Ferramenta | Versão | Download |
|---|---|---|
| **Node.js** | 20 ou mais nova (o projeto usa a 24) | [nodejs.org](https://nodejs.org) |
| **pnpm** | 10 ou mais nova | `npm install -g pnpm` |
| **Rust** | estável | [rustup.rs](https://rustup.rs) |
| **Visual Studio Build Tools** | carga *Desenvolvimento para desktop com C++* | [visualstudio.microsoft.com](https://visualstudio.microsoft.com/visual-cpp-build-tools/) |
| **Git** | qualquer recente | [git-scm.com](https://git-scm.com/download/win) |
| **GitHub CLI** *(opcional)* | qualquer recente | [cli.github.com](https://cli.github.com) |

> 💡 Para trabalhar só na **versão web**, bastam Node.js e pnpm. Rust e Build Tools são para o app desktop.

> ⚠️ No PowerShell, use `pnpm.cmd` no lugar de `pnpm` se aparecer *"a execução de scripts foi desabilitada"*. Outra opção é rodar uma vez `Set-ExecutionPolicy -Scope CurrentUser RemoteSigned`.

### Instalação

```bash
# 1. Clonar o repositório
git clone https://github.com/LeonardoGomesFerreira/SystemOdont.git
cd SystemOdont

# 2. Instalar as dependências
pnpm install

# 3. Criar o arquivo de chaves a partir do modelo
copy .env.example .env.local      # Windows
# cp .env.example .env.local      # macOS / Linux

# 4. Preencher o .env.local (veja abaixo) e abrir o app
pnpm tauri dev
```

### Variáveis de ambiente

O arquivo **`.env.local`** guarda as chaves do Firebase. Ele **não vai para o Git**; o modelo com os nomes está em `.env.example`.

| Variável | Onde encontrar |
|---|---|
| `VITE_FIREBASE_API_KEY` | Firebase Console → ⚙️ Configurações do projeto → Seus apps → `apiKey` |
| `VITE_FIREBASE_AUTH_DOMAIN` | mesmo lugar → `authDomain` |
| `VITE_FIREBASE_PROJECT_ID` | mesmo lugar → `projectId` |
| `VITE_FIREBASE_STORAGE_BUCKET` | mesmo lugar → `storageBucket` |
| `VITE_FIREBASE_MESSAGING_SENDER_ID` | mesmo lugar → `messagingSenderId` |
| `VITE_FIREBASE_APP_ID` | mesmo lugar → `appId` |

> As variáveis com prefixo `VITE_` vão para dentro do app no build. Elas identificam o projeto do Firebase, mas **quem protege os dados são as regras do Firestore** (veja [Segurança](#-segurança)). Nunca coloque no `.env.local` chaves de servidor, como conta de serviço ou token do WhatsApp.

### Configurando o Firebase

1. **Authentication → Método de login:** ative **E-mail/senha**, **Google** e **Facebook**.
2. **Authentication → Configurações → Domínios autorizados:** adicione:
   - `localhost` (desenvolvimento, já vem por padrão)
   - `tauri.localhost` (**app desktop instalado**: sem isso, o login com Google e Facebook falha)
   - `systemodont.pages.dev` (**versão web** hospedada no Cloudflare Pages)
3. **Firestore Database:** crie o banco e publique as regras de [Segurança](#-segurança).

---

## ⌨️ Comandos

| Comando | O que faz |
|---|---|
| `pnpm tauri dev` | Abre o **app desktop** em modo de desenvolvimento, com recarga automática |
| `pnpm dev` | Abre só a **versão web** no navegador (http://localhost:1420) |
| `pnpm build` | Confere o TypeScript e gera a **versão web** na pasta `dist/` |
| `pnpm tauri build` | Gera o **instalador do Windows** (prefira o `gerar-exe.cjs`, abaixo) |
| `pnpm tauri icon <imagem>` | Gera todos os ícones do app a partir de uma imagem quadrada |

---

## 🤖 Scripts de automação

Scripts prontos na raiz do projeto, rodados com `node <arquivo>`. Eles mostram tudo em português, conferem os pré-requisitos e **nunca mostram nem salvam segredos**.

| Script | O que faz |
|---|---|
| `node subir-github.cjs` | Salva o código no GitHub (branch **main**). Monta o `.gitignore`, **procura segredos antes de enviar**, faz o commit e o push |
| `node gerar-exe.cjs patch` | Sobe a versão (1.0.1 → 1.0.2), compila e gera o instalador em `lancamentos/v<versão>/` |
| `node gerar-exe.cjs 1.2.0` | O mesmo, escolhendo a versão |
| `node gerar-exe.cjs patch --nova-chave` | Cria uma chave nova da atualização automática (com senha) antes de gerar |
| `node publicar.cjs` | Publica o instalador mais recente no GitHub Releases (botão "Baixar para Windows") |
| `node publicar-site.cjs` | Gera a versão web e publica no **Cloudflare Pages** → [systemodont.pages.dev](https://systemodont.pages.dev) |

---

## 📁 Estrutura de pastas

```text
SystemOdont/
│
├── public/                         Arquivos entregues como estão
│   ├── imagens/                    Logo e imagens da marca
│   └── splash/                     Splash screen (só no desktop)
│       ├── index.html              Estrutura
│       ├── splash.css              Visual e animações
│       ├── splash.js               Progresso e conversa com o Rust
│       ├── efeitos.js              Partículas e explosão
│       └── mensagens.js            Gerador das frases
│
├── src/                            Código do app (React + TypeScript)
│   ├── components/                 Peças usadas em várias telas
│   │   ├── layout/                 Menu lateral, cabeçalho, indicador de sincronização
│   │   └── ui/                     Campo, CampoData, Calendario, CampoReais, CampoDuracao,
│   │                               CaixaSelecao, BotaoTema, Notificacoes...
│   │
│   ├── constants/                  Valores fixos (anamnese, odontograma, documentos,
│   │                               financeiro, orçamentos, imagens)
│   ├── desktop/                    O que só existe no app desktop (splash...)
│   ├── hooks/                      Hooks reutilizáveis (saudação, menu compacto...)
│   │
│   ├── pages/                      TELAS: uma pasta para cada tela
│   │   ├── painel/                 Dashboard
│   │   ├── pacientes/              Cadastro de pacientes
│   │   ├── agenda/                 Agendamento
│   │   ├── calendario/             Visão do mês e da semana
│   │   ├── anamnese/               Histórico de saúde
│   │   ├── prontuario/             Prontuário do paciente
│   │   ├── odontograma/            Odontograma animado
│   │   ├── orcamentos/             Orçamentos e PDF
│   │   ├── documentos/             Receitas, atestados e declarações
│   │   ├── financeiro/             Entradas, despesas e contas
│   │   ├── servicos/               Procedimentos e valores
│   │   ├── chat/                   Conversas com pacientes
│   │   ├── configuracoes/          Perfil, clínica, aparência, conta e dados
│   │   ├── login/                  Entrar e criar conta
│   │   └── em-breve/               Telas ainda em construção
│   │       (cada tela: <Tela>Page.tsx + components/ só dela)
│   │
│   ├── rotas/                      Rotas.tsx: qual endereço abre qual tela
│   ├── schemas/                    Regras dos formulários (Zod)
│   │
│   ├── services/                   Acesso ao banco de dados, um arquivo por assunto
│   │   ├── firebase/
│   │   │   ├── conexao.ts          Inicializa o Firebase
│   │   │   ├── offline.ts          Cache offline (persistentLocalCache)
│   │   │   ├── gravacao.ts         Gravações que funcionam com ou sem internet
│   │   │   ├── dados.ts            Caminho das coleções do usuário logado
│   │   │   └── erros.ts            Erros do Firebase traduzidos
│   │   ├── auth.service.ts         Entrar, criar conta, Google, Facebook
│   │   ├── pacientes.service.ts    ... e um service para cada assunto
│   │   ├── cep.service.ts          Busca de endereço por CEP
│   │   ├── envioPdf.service.ts     Baixar PDF e abrir o WhatsApp
│   │   └── whatsapp.service.ts     Mensagens e links do WhatsApp
│   │
│   ├── stores/                     Estado global em tempo real (Zustand)
│   │                               auth, perfil, pacientes, agendamentos, orcamentos,
│   │                               lancamentos, documentos, sincronizacao, tema...
│   │
│   ├── estilos/                    Tema claro (tema.css)
│   ├── styles/                     Cores, fonte e estilos globais (global.css)
│   ├── utils/                      Funções auxiliares
│   │   ├── pdf/                    Motor dos PDFs (folha.ts) e cada documento
│   │   ├── brasil.ts               Máscaras e validação (CPF, CNPJ, telefone, CEP)
│   │   ├── datas.ts · tempo.ts     Datas, prazos e "há 2 dias"
│   │   ├── dinheiro.ts             Formatação em reais
│   │   ├── feriados.ts             Feriados nacionais
│   │   └── notificar.tsx           Notificações do sistema
│   │
│   ├── App.tsx                     Decide a tela: login ou sistema
│   ├── main.tsx                    Ponto de partida do app
│   └── vite-env.d.ts               Tipos das variáveis do .env.local
│
├── src-tauri/                      Parte desktop (Rust)
│   ├── capabilities/               Permissões de cada janela
│   ├── icons/                      Ícones do app (gerados pelo `tauri icon`)
│   ├── src/
│   │   ├── lib.rs                  Monta o app: plugins e comandos
│   │   ├── main.rs                 Ponto de partida (não precisa mexer)
│   │   └── splash.rs               Comandos da splash screen
│   ├── Cargo.toml                  Dependências do Rust
│   └── tauri.conf.json             Janelas, nome, versão, instalador e atualizações
│
├── functions/                      Cloud Functions (só funcionam no plano Blaze)
├── lancamentos/                    Instaladores gerados (fora do Git)
│
├── .env.local                      Chaves do Firebase (fora do Git)
├── .env.example                    Modelo do .env.local
├── gerar-exe.cjs                   Gera o instalador
├── publicar.cjs                    Publica o instalador no GitHub Releases
├── publicar-site.cjs               Publica a versão web no Cloudflare Pages
├── subir-github.cjs                Salva o código no GitHub
├── index.html                      Página base do app
├── package.json                    Dependências e comandos
└── vite.config.ts                  Configuração do Vite e do Tailwind
```

---

## 🧭 Onde está cada coisa

| Quero mexer em... | Onde fica |
|---|---|
| Cores, fonte e tema escuro | `src/styles/global.css` |
| Tema claro | `src/estilos/tema.css` |
| Logo e imagens | `public/imagens/` e `src/constants/imagens.ts` |
| Menu lateral | `src/components/layout/LayoutSistema.tsx` |
| Rotas das telas | `src/rotas/Rotas.tsx` |
| Tela de login | `src/pages/login/` |
| Entrar, criar conta, Google e Facebook | `src/services/auth.service.ts` |
| Mensagens de erro do Firebase | `src/services/firebase/erros.ts` |
| Funcionamento offline | `src/services/firebase/offline.ts` e `gravacao.ts` |
| Cabeçalho e layout dos PDFs | `src/utils/pdf/folha.ts` |
| Medicamentos e modelos de receita | `src/constants/documentos.ts` |
| Perfil (Dr./Dra., CRO) e dados da clínica | `src/stores/perfil.store.ts` |
| Notificações | `src/utils/notificar.tsx` |
| Splash screen | `public/splash/` |
| Tamanho das janelas, versão e instalador | `src-tauri/tauri.conf.json` |

---

## ➕ Onde colocar coisas novas

| Vou criar... | Coloco em |
|---|---|
| Uma tela nova | `src/pages/<tela>/<Tela>Page.tsx` (partes só dela em `components/` dentro da pasta) e a rota em `src/rotas/Rotas.tsx` |
| Uma peça visual usada em várias telas | `src/components/ui/` |
| Acesso ao banco de dados | `src/services/<assunto>.service.ts` |
| Estado compartilhado entre telas | `src/stores/<assunto>.store.ts` |
| Regras de um formulário | `src/schemas/<assunto>.schema.ts` |
| Valores fixos | `src/constants/<assunto>.ts` |
| Uma imagem | `public/imagens/` e o caminho em `src/constants/imagens.ts` |
| Algo que só funciona no desktop | `src/desktop/` (React) e `src-tauri/src/` (Rust) |

---

## 🗄️ Banco de dados

O banco é o **Cloud Firestore**. Os dados de cada conta ficam **dentro do documento do próprio usuário**, então uma conta nunca enxerga os dados de outra:

```text
usuarios/{uid}                        ← perfil: nome, Dr./Dra., CRO, especialidade, clínica, logo
 ├── pacientes/{id}
 ├── agendamentos/{id}
 ├── servicos/{id}                    ← procedimentos e valores
 ├── anamneses/{id}
 ├── odontogramas/{id}
 ├── evolucoes/{id}
 ├── orcamentos/{id}
 ├── lancamentos/{id}                 ← entradas, despesas e contas a pagar
 ├── documentos/{id}                  ← histórico de receitas, atestados e declarações
 └── conversas/{id}
      └── mensagens/{id}
```

- Os serviços acessam as coleções com `minhaColecao("<nome>")` (`src/services/firebase/dados.ts`), que já aponta para `usuarios/{uid}/<nome>`.
- As telas **não leem o banco direto**: elas usam as **stores**, que escutam o Firestore em tempo real (`onSnapshot`).

---

## 📴 Funcionamento offline

O SystemOdont foi feito para **não parar quando a internet cai**:

1. O Firestore usa **cache local persistente** (IndexedDB), compartilhado entre abas e sem limite de tamanho.
2. Sem internet, toda gravação é **salva na hora** no computador e entra numa fila.
3. O **indicador de sincronização**, no topo da tela, mostra o estado: *online*, *offline* ou *enviando N alterações*.
4. Quando a conexão volta, a fila é enviada sozinha. Se algo for recusado pelo servidor, o sistema avisa com uma notificação.

---

## 📄 Documentos em PDF

Todos os PDFs usam o mesmo motor (`src/utils/pdf/folha.ts`) e saem com:

- **Cabeçalho da clínica:** logo, nome da clínica, **Dr./Dra. + nome** em destaque, profissão (Cirurgião/Cirurgiã-Dentista), CRO, especialidade, endereço e contatos.
- Caixa com os dados do paciente, cidade e data por extenso.
- Assinatura do profissional.
- Rodapé com contatos e numeração de páginas.

Os dados vêm de **Configurações → Meu perfil** e **Configurações → Clínica**, e a aba Clínica mostra uma prévia do cabeçalho de cada documento.

**Envio pelo WhatsApp (modo simples):** o PDF é baixado e o WhatsApp do computador abre na conversa do paciente com a mensagem pronta. É só anexar e enviar. O envio direto pela API oficial do WhatsApp exige Cloud Functions, que só funcionam no plano Blaze do Firebase.

---

## 🎨 Tema claro e escuro

- **Escuro** (padrão): definido em `src/styles/global.css` com variáveis do Tailwind v4 (`--color-fundo`, `--color-texto`, `--color-ouro`...).
- **Claro**: `src/estilos/tema.css` troca o valor dessas variáveis quando o `<html>` tem a classe `claro`. A paleta é verde-água suave, sem branco puro, para não cansar a vista no consultório.
- **Automático**: segue o tema do Windows.

Para mudar uma cor do sistema inteiro, mude a variável; **nenhuma tela precisa ser alterada**.

---

## 📦 Gerando e publicando uma versão

```mermaid
flowchart LR
    A["✍️ Programar"] --> B["node subir-github.cjs<br/><sub>salva o código</sub>"]
    B --> C["node gerar-exe.cjs patch<br/><sub>gera o instalador</sub>"]
    C --> D["Testar o -setup.exe"]
    D --> E["node publicar.cjs<br/><sub>publica a versão</sub>"]
    E --> F["⬇️ Disponível em<br/>Releases"]
    B --> G["node publicar-site.cjs<br/><sub>atualiza o site</sub>"]
```

**O que o `gerar-exe.cjs` entrega em `lancamentos/v<versão>/`:**

| Arquivo | Para quê |
|---|---|
| `SystemOdont_<versão>_x64-setup.exe` | **O instalador que vai para os dentistas** (em português, sem pedir senha de administrador, já com o WebView2) |
| `SystemOdont_<versão>_x64_pt-BR.msi` | Instalador para empresas e TI |
| `SystemOdont-portatil-v<versão>.exe` | Abre sem instalar |
| `latest.json` + `.sig` | Usados pela atualização automática (assinatura digital) |

**Regras da atualização automática:**

- 🔑 A **chave secreta** fica em `C:\Users\<você>\.tauri\systemodont.key` e **nunca** vai para o Git. **Faça backup dela e da senha**: se perder, os apps instalados não aceitam mais atualizações.
- 🔢 Cada versão nova precisa de um número **maior** que o anterior (`patch`, `minor`, `major`).
- 🌐 O endereço de atualização (`plugins.updater.endpoints` no `tauri.conf.json`) precisa ser **público**. Com o código num repositório privado, publique os instaladores num repositório público à parte.

> Na primeira instalação, o Windows pode mostrar *"O Windows protegeu o computador"*, porque o app ainda não tem certificado de assinatura de código. Clique em **Mais informações → Executar assim mesmo**.

---

## 📐 Padrões de código

**Nomes**

- **Componentes e telas:** começam com maiúscula → `BotaoSalvar.tsx`, `PacientesPage.tsx`
- **Demais arquivos:** tudo minúsculo → `pacientes.service.ts`, `datas.ts`
- **Código e textos em português**, para quem mantém o projeto se achar fácil.
- **Imports sempre com `@/`** (é a pasta `src`) → `import { cn } from "@/utils/classes";`

**Qualidade**

- ✅ **Zero erros** de TypeScript e ESLint (o `pnpm build` não deixa passar nenhum).
- ✅ **Tailwind v4 com classes canônicas** (`bg-linear-to-r`, `z-9999`...).
- ✅ **Sem `style={{}}`** nos componentes. Estilo sempre por classes.
- ✅ **Sem componentes definidos dentro de outros componentes.**
- ✅ Toda notificação passa pelo `notificar` (`src/utils/notificar.tsx`).
- ✅ Todo cadastro tem **exclusão em massa com desfazer**.
- ✅ Nenhum dado fixo ou de exemplo nas telas: tudo vem do banco.

---

## 🔒 Segurança

**Nunca vão para o Git** (o `.gitignore` e o `subir-github.cjs` garantem):

| Arquivo | Por quê |
|---|---|
| `.env.local` | Configuração do Firebase deste ambiente |
| `*.key` | Chave secreta da atualização automática |
| `*adminsdk*.json`, `service-account*.json` | Conta de serviço do Firebase (acesso total ao projeto) |
| `lancamentos/`, `*.exe`, `*.msi` | Instaladores (vão para os Releases) |

O `subir-github.cjs` **procura segredos em todos os arquivos antes de enviar**: chaves privadas, contas de serviço, tokens do WhatsApp/Meta e do GitHub. Se achar algum, ele **para sem enviar nada**.

**Regras do Firestore** (Firebase Console → Firestore → Regras). Cada usuário só lê e grava dentro de `usuarios/{seu uid}`:

```javascript
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /usuarios/{uid}/{documento=**} {
      allow read, write: if request.auth != null && request.auth.uid == uid;
    }
  }
}
```

> 🚨 Se um segredo vazar (por exemplo, colado num chat ou num commit), **revogue na hora**: conta de serviço em *Google Cloud → IAM → Contas de serviço → Chaves*; chave do Tauri gerando uma nova com `node gerar-exe.cjs patch --nova-chave`.

---

## 🛠️ Problemas comuns

<details>
<summary><b>"a execução de scripts foi desabilitada neste sistema" ao rodar pnpm</b></summary>

Use `pnpm.cmd` no lugar de `pnpm`, ou libere uma vez:
```powershell
Set-ExecutionPolicy -Scope CurrentUser RemoteSigned
```
</details>

<details>
<summary><b><code>auth/unauthorized-domain</code> ao entrar com Google ou Facebook no app instalado</b></summary>

Adicione `tauri.localhost` em **Firebase Console → Authentication → Configurações → Domínios autorizados**.
</details>

<details>
<summary><b><code>incorrect updater private key password</code> ao gerar o instalador</b></summary>

A senha digitada não corresponde à chave. Crie uma chave nova com senha:
```bash
node gerar-exe.cjs patch --nova-chave
```
Digite a senha no teclado, sem colar. No Windows, chaves **sem senha** podem dar esse erro mesmo estando certas.
</details>

<details>
<summary><b><code>link.exe not found</code> ao compilar</b></summary>

Instale o **Visual Studio Build Tools** com a carga **Desenvolvimento para desktop com C++** e abra um terminal novo.
</details>

<details>
<summary><b>O app abre, mas não consegue entrar nem salvar</b></summary>

Confira se o `.env.local` existe e tem todas as variáveis `VITE_FIREBASE_...`. Elas entram no app **no momento do build**: depois de corrigir, gere o instalador de novo. Na versão web hospedada, cadastre as mesmas variáveis no painel da hospedagem.
</details>

<details>
<summary><b>"O Windows protegeu o computador" ao instalar</b></summary>

É normal para apps sem certificado de assinatura de código. Clique em **Mais informações → Executar assim mesmo**.
</details>

<details>
<summary><b>A primeira compilação demora muito</b></summary>

Na primeira vez o Rust compila cerca de 400 pacotes (5 a 15 minutos). Depois fica em cache e leva 1 a 2 minutos.
</details>

---

## 🗺️ Roadmap

- [x] App desktop (Tauri 2) e versão web com o mesmo código
- [x] Login com e-mail, Google e Facebook, com dados isolados por conta
- [x] Pacientes, agenda, calendário, anamnese, prontuário e odontograma
- [x] Orçamentos, documentos em PDF e financeiro
- [x] Funcionamento offline com sincronização automática
- [x] Tema claro, escuro e automático
- [x] Instalador em português e atualização automática
- [x] Versão web publicada no Cloudflare Pages
- [ ] Aviso de atualização disponível dentro do app
- [ ] Envio e recebimento de WhatsApp direto na tela de chat
- [ ] Divisão do código em partes menores (abertura mais rápida)
- [ ] Certificado de assinatura de código no Windows
- [ ] App mobile (Flutter)

---

## 📜 Licença e autor

**Software proprietário. © 2026 SystemOdont. Todos os direitos reservados.**<br/>
É proibido copiar, distribuir ou modificar este código sem autorização do autor.

<div align="center">

<br/>

Desenvolvido por **Leonardo Gomes Ferreira**

[![GitHub](https://img.shields.io/badge/GitHub-LeonardoGomesFerreira-181717?style=for-the-badge&logo=github)](https://github.com/LeonardoGomesFerreira)

<sub>Feito com 🦷 para dentistas que querem tempo para cuidar de sorrisos, não de papelada.</sub>

</div>
