/* =====================================================================
   SystemOdont — PUBLICAR A VERSÃO WEB (Cloudflare Pages, grátis)

   COMO USAR (dentro da pasta SystemOdont):
       node publicar-site.cjs

   O que ele faz:
   1. Gera a versão web com o seu .env.local (pnpm build -> pasta dist)
   2. Na 1ª vez, abre o navegador para você entrar no Cloudflare e cria o site
   3. Envia o site e mostra o endereço (ex.: https://systemodont.pages.dev)
   Use sempre que quiser atualizar o site. Este arquivo não se apaga.
   ===================================================================== */
"use strict";
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const RAIZ = process.cwd();
const PROJETO = "systemodont";
const WIN = process.platform === "win32";
const PNPM = WIN ? "pnpm.cmd" : "pnpm";
const NPX = WIN ? "npx.cmd" : "npx";

const cor = (c) => (t) => `\x1b[${c}m${t}\x1b[0m`;
const verde = cor(32), vermelho = cor(31), amarelo = cor(33), negrito = cor(1), ciano = cor(36);
const ok = (t) => console.log(`  ${verde("✓")} ${t}`);
const etapa = (n, t) => console.log(`\n${negrito(ciano(`[${n}/3]`))} ${negrito(t)}`);
function parar(texto, dica) {
  console.log(`\n  ${vermelho("✗")} ${texto}`);
  if (dica) console.log(`    ${dica.split("\n").join("\n    ")}`);
  console.log(`\n  Mande esta tela para o Claude.\n`);
  process.exit(1);
}
function rodar(comando, mostrar = false) {
  const r = spawnSync(comando, { shell: true, encoding: "utf8", cwd: RAIZ, stdio: mostrar ? "inherit" : "pipe" });
  return { ok: r.status === 0, saida: `${r.stdout ?? ""}${r.stderr ?? ""}` };
}
const WRANGLER = `${NPX} --yes wrangler@4`;

console.log(`\n${negrito("SystemOdont — publicando o site")}`);

/* ------------------------------------------------------------------ */
etapa(1, "Gerando a versão web");
if (!fs.existsSync(path.join(RAIZ, "package.json"))) parar("Rode dentro da pasta SystemOdont (onde fica o package.json).");
const env = path.join(RAIZ, ".env.local");
if (!fs.existsSync(env) || !/VITE_FIREBASE/.test(fs.readFileSync(env, "utf8"))) {
  parar("Não achei as chaves do Firebase no .env.local.", "Sem elas o site abre mas não consegue entrar.");
}
if (!rodar(`${PNPM} build`, true).ok) parar("A geração da versão web falhou (veja as linhas vermelhas acima).");
if (!fs.existsSync(path.join(RAIZ, "dist", "index.html"))) parar("Não achei a pasta dist depois do build.");
ok("Versão web gerada (pasta dist)");

/* ------------------------------------------------------------------ */
etapa(2, "Entrando no Cloudflare");
if (!rodar(`${WRANGLER} whoami`).saida.match(/associated with the email|You are logged in/i)) {
  console.log("  Vai abrir o navegador: entre na sua conta do Cloudflare e clique em Allow.\n");
  if (!rodar(`${WRANGLER} login`, true).ok) parar("Não consegui entrar no Cloudflare.");
}
ok("Conectado ao Cloudflare");

const lista = rodar(`${WRANGLER} pages project list`);
if (!new RegExp(`\\b${PROJETO}\\b`).test(lista.saida)) {
  const criado = rodar(`${WRANGLER} pages project create ${PROJETO} --production-branch main`, true);
  if (!criado.ok) parar("Não consegui criar o site no Cloudflare.");
  ok(`Site "${PROJETO}" criado`);
} else ok(`Site "${PROJETO}" já existe`);

/* ------------------------------------------------------------------ */
etapa(3, "Enviando o site");
// Envia de dentro da pasta dist: assim o Cloudflare não confunde a pasta "functions"
// do projeto (Cloud Functions do Firebase) com as funções dele.
const envio = spawnSync(`${WRANGLER} pages deploy . --project-name ${PROJETO} --branch main --commit-dirty=true`, {
  shell: true,
  encoding: "utf8",
  cwd: path.join(RAIZ, "dist"),
  stdio: ["inherit", "pipe", "pipe"],
});
const saida = `${envio.stdout ?? ""}${envio.stderr ?? ""}`;
process.stdout.write(saida);
if (envio.status !== 0) parar("O envio falhou (veja a mensagem acima).");

console.log(`\n${verde(negrito("Site no ar!"))}  ${negrito(`https://${PROJETO}.pages.dev`)}`);
console.log(`  (o endereço exato também aparece logo acima, em "Deployment complete")\n`);
console.log(negrito("Só na 1ª vez — liberar o login nesse endereço:"));
console.log("  Firebase Console -> Authentication -> Configurações -> Domínios autorizados");
console.log(`  -> Adicionar domínio ->  ${negrito(`${PROJETO}.pages.dev`)}\n`);
console.log(amarelo("Para atualizar o site depois:  node publicar-site.cjs\n"));
