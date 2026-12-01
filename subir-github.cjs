/* =====================================================================
   SystemOdont — SUBIR O PROJETO PARA O GITHUB (com segurança)

   COMO USAR (dentro da pasta SystemOdont):
       node subir-github.cjs

   Precisa: Git (git-scm.com) e o GitHub CLI logado (gh auth login).

   O que ele faz:
   1. Monta um .gitignore completo: NÃO sobem node_modules, builds, instaladores,
      .env.local (chaves do Firebase), chaves .key, contas de serviço, backups
   2. Cria o .env.example (a lista das variáveis, sem os valores) para a versão web
   3. Procura segredos nos arquivos antes de subir — se achar algum, PARA e mostra onde
   4. git init + primeiro commit
   5. Envia TUDO para a branch main de github.com/LeonardoGomesFerreira/SystemOdont
      (se lá tiver outra coisa, ex.: um README criado pelo site, a main vira o seu projeto)
      e apaga branches que sobraram (sistema-novo, versao-antiga)
   Pode rodar de novo quando quiser: ele só envia o que mudou.
   ===================================================================== */
"use strict";
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const RAIZ = process.cwd();
const REPO = "LeonardoGomesFerreira/SystemOdont";
const SOBRAS = ["sistema-novo", "versao-antiga"];

const cor = (c) => (t) => `\x1b[${c}m${t}\x1b[0m`;
const verde = cor(32), vermelho = cor(31), amarelo = cor(33), negrito = cor(1), cinza = cor(90), ciano = cor(36);
const ok = (t) => console.log(`  ${verde("✓")} ${t}`);
const aviso = (t) => console.log(`  ${amarelo("!")} ${t}`);
const info = (t) => console.log(`  ${cinza("·")} ${t}`);
const etapa = (n, t) => console.log(`\n${negrito(ciano(`[${n}/6]`))} ${negrito(t)}`);
function parar(texto, dica) {
  console.log(`\n  ${vermelho("✗")} ${texto}`);
  if (dica) console.log(`    ${dica.split("\n").join("\n    ")}`);
  console.log(`\n  Nada foi enviado. Se precisar, mande esta tela para o Claude.\n`);
  process.exit(1);
}
function rodar(comando, mostrar = false) {
  const r = spawnSync(comando, { shell: true, encoding: "utf8", cwd: RAIZ, stdio: mostrar ? "inherit" : "pipe", maxBuffer: 64 * 1024 * 1024 });
  return { ok: r.status === 0, saida: `${r.stdout ?? ""}${r.stderr ?? ""}`.trim(), stdout: (r.stdout ?? "").trim() };
}

console.log(`\n${negrito("SystemOdont — subindo o projeto para o GitHub")}`);

/* ------------------------------------------------------------------ */
etapa(1, "Conferindo as ferramentas");
if (!fs.existsSync(path.join(RAIZ, "package.json"))) parar("Rode dentro da pasta SystemOdont (onde fica o package.json).");
const git = rodar("git --version");
if (!git.ok) parar("O Git não está instalado.", "Instale:  winget install --id Git.Git\nDepois feche e abra o terminal de novo.");
ok(git.stdout);
if (!rodar("gh --version").ok) parar("O GitHub CLI (gh) não está instalado.", "Instale:  winget install --id GitHub.cli\nDepois feche e abra o terminal e rode:  gh auth login");
if (!rodar("gh auth status").ok) parar("Você ainda não entrou no GitHub pelo terminal.", "Rode:  gh auth login   (GitHub.com -> HTTPS -> Yes -> Login with a web browser)");
rodar("gh auth setup-git"); // o git passa a usar o login do gh no push
ok("GitHub CLI logado");

/* ------------------------------------------------------------------ */
etapa(2, "Protegendo o que não pode subir (.gitignore)");
const REGRAS = [
  "# Dependências e builds",
  "node_modules/",
  "dist/",
  "dist-ssr/",
  "src-tauri/target/",
  "src-tauri/gen/schemas/",
  "functions/lib/",
  "servidor-whatsapp/",
  "*.tsbuildinfo",
  ".vite/",
  "",
  "# Instaladores gerados (vão para os Releases, não para o código)",
  "lancamentos/",
  "*.msi",
  "*.exe",
  "",
  "# SEGREDOS — nunca no git",
  ".env",
  ".env.*",
  "!.env.example",
  "*.key",
  "*.key.pub",
  "*.key.antiga-*",
  "*.pem",
  "*.p12",
  "*.pfx",
  "*-firebase-adminsdk-*.json",
  "*adminsdk*.json",
  "service-account*.json",
  "serviceAccount*.json",
  "credenciais*.json",
  ".dev.vars",
  "",
  "# Firebase / Vercel locais",
  ".firebase/",
  "firebase-debug.log*",
  "firestore-debug.log*",
  "ui-debug.log*",
  ".vercel/",
  "",
  "# Backups e restos de instaladores",
  "*.backup.json",
  "tauri.conf.antes-*.json",
  "instalar-*.cjs",
  "trocar-*.cjs",
  "configurar-*.cjs",
  "voltar-*.cjs",
  "",
  "# Sistema e editor",
  ".DS_Store",
  "Thumbs.db",
  "desktop.ini",
  "*.log",
  "npm-debug.log*",
  "pnpm-debug.log*",
  ".idea/",
  ".vscode/*",
  "!.vscode/extensions.json",
  "!.vscode/settings.json",
];
const caminhoIgnore = path.join(RAIZ, ".gitignore");
const atual = fs.existsSync(caminhoIgnore) ? fs.readFileSync(caminhoIgnore, "utf8") : "";
const linhasAtuais = new Set(atual.split(/\r?\n/).map((l) => l.trim()));
const faltando = REGRAS.filter((r) => r && !r.startsWith("#") && !linhasAtuais.has(r));
if (faltando.length) {
  const bloco = REGRAS.filter((r) => !r || r.startsWith("#") || faltando.includes(r)).join("\n").replace(/\n{3,}/g, "\n\n");
  fs.writeFileSync(caminhoIgnore, `${atual.trimEnd()}${atual ? "\n\n" : ""}# --- SystemOdont (subir-github.cjs) ---\n${bloco.trim()}\n`, "utf8");
  ok(`.gitignore atualizado (${faltando.length} regras novas)`);
} else ok(".gitignore já estava completo");

// .env.example: só os nomes das variáveis
const envLocal = path.join(RAIZ, ".env.local");
const envExemplo = path.join(RAIZ, ".env.example");
if (fs.existsSync(envLocal) && !fs.existsSync(envExemplo)) {
  const nomes = fs.readFileSync(envLocal, "utf8").split(/\r?\n/).filter((l) => /^\s*[A-Z0-9_]+\s*=/.test(l)).map((l) => `${l.split("=")[0].trim()}=`);
  fs.writeFileSync(envExemplo, `# Copie para .env.local e preencha (Firebase Console -> Configurações do projeto -> Seus apps)\n${nomes.join("\n")}\n`, "utf8");
  ok(`.env.example criado (${nomes.length} variáveis, sem os valores)`);
}

/* ------------------------------------------------------------------ */
etapa(3, "Procurando segredos nos arquivos que vão subir");
if (!fs.existsSync(path.join(RAIZ, ".git"))) {
  const init = rodar("git init -b main");
  if (!init.ok) parar("Não consegui criar o repositório git.", init.saida);
  ok("git init (branch main)");
} else ok("Repositório git já existia");

const listados = rodar("git ls-files --cached --others --exclude-standard -z");
const arquivos = listados.stdout.split("\0").filter(Boolean);
const SEGREDOS = [
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----/, "chave privada (PEM)"],
  [/"private_key"\s*:\s*"/, "conta de serviço do Firebase/Google"],
  [/(rsign|minisign) encrypted secret key/i, "chave secreta da atualização (Tauri)"],
  [/untrusted comment:[^\n]*secret key/i, "chave secreta da atualização (Tauri)"],
  [/\bEAA[A-Za-z0-9]{60,}/, "token do WhatsApp/Meta"],
  [/\bghp_[A-Za-z0-9]{30,}|\bgithub_pat_[A-Za-z0-9_]{30,}/, "token do GitHub"],
  [/\bsk_live_[A-Za-z0-9]{20,}/, "chave secreta de pagamento"],
  [/TAURI_SIGNING_PRIVATE_KEY\s*=\s*["']?[A-Za-z0-9+/=]{40,}/, "chave da atualização escrita no código"],
];
const NOMES_PERIGOSOS = /(^|\/)(\.env(\.(?!example$)[^/]*)?|[^/]*\.(key|pem|p12|pfx)|[^/]*adminsdk[^/]*\.json|service-?account[^/]*\.json)$/i;
const achados = [];
let grandes = [];
// As ferramentas do projeto citam esses padrões só para procurá-los
const FERRAMENTAS = new Set(["subir-github.cjs", "gerar-exe.cjs", "publicar.cjs"]);
for (const arquivo of arquivos) {
  if (FERRAMENTAS.has(arquivo)) continue;
  const completo = path.join(RAIZ, arquivo);
  let tamanho = 0;
  try {
    tamanho = fs.statSync(completo).size;
  } catch {
    continue;
  }
  if (tamanho > 50 * 1024 * 1024) grandes.push([arquivo, tamanho]);
  if (NOMES_PERIGOSOS.test(arquivo)) {
    achados.push([arquivo, "arquivo de segredo pelo nome"]);
    continue;
  }
  if (tamanho > 2 * 1024 * 1024) continue;
  const conteudo = fs.readFileSync(completo);
  if (conteudo.includes(0)) continue; // binário
  const texto = conteudo.toString("utf8");
  for (const [regra, tipo] of SEGREDOS) if (regra.test(texto)) achados.push([arquivo, tipo]);
}
if (achados.length) {
  parar(
    "Achei segredos em arquivos que iriam para o GitHub:",
    [
      ...achados.map(([a, t]) => `- ${a}   (${t})`),
      "",
      "Tire esses arquivos da pasta do projeto (ou apague o segredo deles) e rode de novo.",
      "Se algum deles é o JSON da conta de serviço do Firebase, revogue essa chave no Google Cloud.",
    ].join("\n"),
  );
}
const enormes = grandes.filter(([, t]) => t > 95 * 1024 * 1024);
if (enormes.length) parar("Tem arquivo grande demais para o GitHub (limite 100 MB):", enormes.map(([a, t]) => `- ${a} (${(t / 1048576).toFixed(0)} MB)`).join("\n"));
grandes.forEach(([a, t]) => aviso(`arquivo grande: ${a} (${(t / 1048576).toFixed(0)} MB)`));
ok(`${arquivos.length} arquivos conferidos — nenhum segredo encontrado`);

/* ------------------------------------------------------------------ */
etapa(4, "Criando o commit");
if (!rodar("git config user.email").stdout) {
  const eu = rodar('gh api user --jq ".id,.login,.name"');
  const [id, login, nome] = eu.stdout.split(/\r?\n/);
  if (!id || !login) parar("Não consegui ler seu usuário do GitHub.", eu.saida);
  rodar(`git config user.name "${(nome && nome !== "null" ? nome : login).replace(/"/g, "")}"`);
  rodar(`git config user.email "${id}+${login}@users.noreply.github.com"`);
  ok(`Autor dos commits: ${nome && nome !== "null" ? nome : login} ${cinza("(e-mail privado do GitHub)")}`);
}
rodar("git add -A");
const pendente = rodar("git status --porcelain").stdout;
const versao = (() => {
  try {
    return JSON.parse(fs.readFileSync(path.join(RAIZ, "src-tauri", "tauri.conf.json"), "utf8")).version;
  } catch {
    return "";
  }
})();
if (pendente) {
  const temCommit = rodar("git rev-parse --verify HEAD").ok;
  const mensagem = temCommit ? `SystemOdont ${versao}: atualizações` : `SystemOdont ${versao}: sistema completo (desktop + web)`;
  const commit = rodar(`git commit -q -m "${mensagem}"`);
  if (!commit.ok) parar("O commit falhou.", commit.saida);
  ok(`Commit: ${mensagem} ${cinza(`(${pendente.split("\n").length} arquivos)`)}`);
} else ok("Nada novo desde o último commit");
const branchLocal = rodar("git branch --show-current").stdout || "main";

/* ------------------------------------------------------------------ */
etapa(5, "Conferindo o repositório no GitHub");
const visto = rodar(`gh repo view ${REPO} --json visibility,isEmpty,defaultBranchRef`);
let vazio = true;
let visibilidade = "PRIVATE";
let branchPadrao = "main";
if (!visto.ok) {
  info(`${REPO} não existe — criando como PRIVADO`);
  const criado = rodar(`gh repo create ${REPO} --private --description "SystemOdont — gestão para clínicas odontológicas"`);
  if (!criado.ok) parar("Não consegui criar o repositório.", criado.saida);
  ok("Repositório criado (privado)");
} else {
  const dados = JSON.parse(visto.stdout);
  vazio = dados.isEmpty;
  visibilidade = dados.visibility;
  branchPadrao = dados.defaultBranchRef?.name || "main";
  ok(`${REPO} existe — ${visibilidade === "PUBLIC" ? "PÚBLICO" : "PRIVADO"}${vazio ? ", vazio" : `, já tem conteúdo (branch ${branchPadrao})`}`);
}

const urlRemoto = `https://github.com/${REPO}.git`;
const remotoAtual = rodar("git config --get remote.origin.url");
if (!remotoAtual.ok) rodar(`git remote add origin ${urlRemoto}`);
else if (!remotoAtual.stdout.toLowerCase().includes(REPO.toLowerCase())) rodar(`git remote set-url origin ${urlRemoto}`);

/* ------------------------------------------------------------------ */
etapa(6, "Enviando para a main");
// O projeto sempre fica na main
if (branchLocal !== "main") {
  rodar(`git branch -M ${branchLocal} main`);
  info(`branch ${branchLocal} renomeada para main`);
}
let envio;
const mainRemota = rodar("git ls-remote --heads origin main").stdout.split(/\s+/)[0] || "";
if (!mainRemota) {
  envio = rodar("git push -u origin main", true);
} else {
  rodar("git fetch -q origin main");
  const estaContida = rodar(`git merge-base --is-ancestor ${mainRemota} HEAD`).ok;
  if (estaContida) {
    envio = rodar("git push -u origin main", true);
  } else {
    aviso("A main do GitHub tinha outro conteúdo — substituindo pelo seu projeto.");
    envio = rodar(`git push -u --force-with-lease=main:${mainRemota} origin main`, true);
  }
}
if (!envio.ok) {
  parar(
    "O envio foi recusado.",
    'Se a mensagem fala em "protected branch": no GitHub, Settings -> Branches (ou Rules),\ndesligue a proteção da main e rode de novo.',
  );
}
rodar(`gh repo edit ${REPO} --default-branch main`);
for (const sobra of SOBRAS) {
  if (rodar(`git ls-remote --heads origin ${sobra}`).stdout) {
    rodar(`git push -q origin --delete ${sobra}`);
    ok(`branch ${sobra} apagada no GitHub`);
  }
  rodar(`git branch -D ${sobra}`);
}
rodar("git fetch -q --prune origin");
rodar("git branch -u origin/main main");

console.log(`\n${verde(negrito("Projeto no GitHub!"))}  https://github.com/${REPO}/tree/main\n`);
if (visibilidade !== "PUBLIC") {
  console.log(cinza("O repositório é privado: o código fica só com você.\n"));
}
console.log(amarelo("Da próxima vez que quiser salvar no GitHub:  node subir-github.cjs\n"));
