# SystemOdont

Sistema de gestão para clínicas odontológicas. O mesmo código gera o **app desktop** (Tauri) e a **versão web**.

## Comandos

| Comando | O que faz |
|---|---|
| `pnpm tauri dev` | Abre o app desktop em modo de desenvolvimento |
| `pnpm dev` | Abre só a versão web no navegador (http://localhost:1420) |
| `pnpm build` | Gera a versão web (pasta `dist`) |
| `pnpm tauri build` | Gera o instalador do Windows |

## Mapa das pastas

```
SystemOdont/
├── public/                   Arquivos entregues do jeito que estão
│   ├── imagens/              Logo e imagens da marca
│   └── splash/               Splash screen (só no desktop)
│       ├── index.html        Estrutura
│       ├── splash.css        Visual e animações
│       ├── splash.js         Progresso e conversa com o Rust
│       ├── efeitos.js        Partículas e explosão
│       └── mensagens.js      Gerador das frases
│
├── src/                      Código do app (React + TypeScript)
│   ├── components/           Peças visuais usadas em várias telas
│   │   ├── layout/           Estrutura das telas (carregando, menu, cabeçalho)
│   │   └── ui/               Botão, campo de texto, caixa de seleção...
│   ├── constants/            Valores fixos (caminhos das imagens)
│   ├── desktop/              O que só existe no app desktop (splash...)
│   ├── pages/                TELAS: uma pasta para cada tela
│   │   ├── inicio/           Tela depois do login (provisória)
│   │   └── login/            Tela de login
│   │       └── components/   Partes usadas só nesta tela
│   ├── schemas/              Regras de validação dos formulários
│   ├── services/             Banco de dados e login
│   │   └── firebase/         Conexão com o Firebase e tradução dos erros
│   ├── stores/               Estado global (quem está logado...)
│   ├── styles/               Tema: cores, fonte e estilos globais
│   ├── utils/                Funções auxiliares
│   ├── App.tsx               Decide a tela: login ou sistema
│   ├── main.tsx              Ponto de partida do app
│   └── vite-env.d.ts         Tipos das variáveis do .env.local
│
├── src-tauri/                Parte desktop (Rust)
│   ├── capabilities/         Permissões de cada janela
│   ├── icons/                Ícones do app
│   ├── src/
│   │   ├── lib.rs            Monta o app: plugins e comandos
│   │   ├── main.rs           Ponto de partida (não precisa mexer)
│   │   └── splash.rs         Comandos da splash screen
│   └── tauri.conf.json       Janelas, nome, versão e atualizações
│
├── .env.local                Chaves do Firebase (fica fora do Git)
├── .env.example              Modelo do .env.local
├── index.html                Página base do app
├── package.json              Dependências e comandos
└── vite.config.ts            Configuração do Vite e do Tailwind
```

## Onde está...

| Quero mexer em... | Onde fica |
|---|---|
| Cores, fonte e tema | `src/styles/global.css` |
| Logo e imagens | `public/imagens/` |
| Tela de login | `src/pages/login/` |
| Regras dos campos do login | `src/schemas/auth.schema.ts` |
| Entrar, criar conta, Google, Facebook | `src/services/auth.service.ts` |
| Mensagens de erro do Firebase | `src/services/firebase/erros.ts` |
| Chaves do Firebase | `.env.local` |
| Splash screen | `public/splash/` |
| Tamanho das janelas | `src-tauri/tauri.conf.json` |

## Onde colocar coisas novas

| Vou criar... | Coloco em |
|---|---|
| Uma tela nova | `src/pages/<tela>/<Tela>Page.tsx` (partes só dela em `components/` dentro da pasta) |
| Uma peça visual usada em várias telas | `src/components/ui/` |
| Acesso ao banco de dados | `src/services/<assunto>.service.ts` |
| Regras de um formulário | `src/schemas/<assunto>.schema.ts` |
| Estado compartilhado entre telas | `src/stores/<assunto>.store.ts` |
| Uma imagem | `public/imagens/` e o caminho em `src/constants/imagens.ts` |
| Algo que só funciona no desktop | `src/desktop/` (React) e `src-tauri/src/` (Rust) |

## Padrão de nomes

- **Componentes e telas:** começam com letra maiúscula → `BotaoSalvar.tsx`, `PacientesPage.tsx`
- **Demais arquivos:** tudo minúsculo → `pacientes.service.ts`, `datas.ts`
- **Imports:** sempre com `@/` (é a pasta `src`) → `import { cn } from "@/utils/classes";`
