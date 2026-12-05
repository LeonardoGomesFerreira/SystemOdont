/* =====================================================================
   SystemOdont — PUBLICAR UM LANÇAMENTO NO GITHUB (atualização automática)

   COMO USAR (dentro da pasta SystemOdont):
       node publicar.cjs            -> publica o lançamento mais novo da pasta lancamentos
       node publicar.cjs 1.0.1      -> publica a versão 1.0.1

   Precisa (uma vez só):
       winget install --id GitHub.cli     (depois feche e abra o terminal)
       gh auth login                      (GitHub.com -> HTTPS -> Login with a web browser)

   O que ele faz:
   1. Confere se o gh está instalado e logado
   2. Confere se o repositório é público (os apps dos dentistas precisam baixar sem login)
   3. Cria o lançamento v<versão> no GitHub com o instalador, o .msi, o portátil
      e o latest.json — os apps instalados passam a se atualizar sozinhos
   Este arquivo não se apaga: use em toda versão nova.
   ===================================================================== */
"use strict";
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const RAIZ = process.cwd();
const cor = (c) => (t) => `\x1b[${c}m${t}\x1b[0m`;
const verde = cor(32), vermelho = cor(31), amarelo = cor(33), negrito = cor(1), cinza = cor(90);
const ok = (t) => console.log(`  ${verde("✓")} ${t}`);
function parar(texto, dica) {
  console.log(`\n  ${vermelho("✗")} ${texto}`);
  if (dica) console.log(`    ${dica.split("\n").join("\n    ")}`);
  console.log("");
  process.exit(1);
}
/** Lê uma linha do teclado (sem precisar de async). */
function perguntar(pergunta) {
  process.stdout.write(pergunta);
  const buffer = Buffer.alloc(256);
  let texto = "";
  for (;;) {
    let lidos = 0;
    try {
      lidos = fs.readSync(0, buffer, 0, buffer.length, null);
    } catch (erro) {
      if (erro.code === "EAGAIN") continue;
      break;
    }
    if (!lidos) break;
    texto += buffer.toString("utf8", 0, lidos);
    if (texto.includes("\n")) break;
  }
  return texto.trim();
}
function rodar(comando, mostrar = false) {
  const r = spawnSync(comando, { shell: true, encoding: "utf8", cwd: RAIZ, stdio: mostrar ? "inherit" : "pipe" });
  return { ok: r.status === 0, saida: `${r.stdout ?? ""}${r.stderr ?? ""}`.trim() };
}
const comparar = (a, b) => {
  const pa = a.split(".").map(Number), pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i += 1) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
};

console.log(`\n${negrito("SystemOdont — publicando no GitHub")}\n`);

// Lançamento
const pastaLancamentos = path.join(RAIZ, "lancamentos");
const versoes = fs.existsSync(pastaLancamentos)
  ? fs.readdirSync(pastaLancamentos).filter((n) => /^v\d+\.\d+\.\d+$/.test(n)).map((n) => n.slice(1)).sort(comparar)
  : [];
const versao = process.argv[2]?.replace(/^v/, "") || versoes[versoes.length - 1];
if (!versao) parar("Não achei nenhum lançamento na pasta lancamentos.", "Gere antes:  node gerar-exe.cjs patch");
const pasta = path.join(pastaLancamentos, `v${versao}`);
if (!fs.existsSync(pasta)) parar(`Não achei a pasta lancamentos\\v${versao}.`, `Versões disponíveis: ${versoes.join(", ") || "nenhuma"}`);

const latestPath = path.join(pasta, "latest.json");
if (!fs.existsSync(latestPath)) parar("Esse lançamento não tem o latest.json (saiu sem a assinatura da atualização).", `Gere de novo:  node gerar-exe.cjs ${versao}`);
const latest = JSON.parse(fs.readFileSync(latestPath, "utf8"));
const url = latest.platforms?.["windows-x86_64"]?.url ?? "";
const github = url.match(/github\.com\/([^/]+)\/([^/]+)\/releases\/download\/([^/]+)\//i);
if (!github) parar("O latest.json não aponta para o GitHub.", `Endereço: ${url}`);
const [, dono, nomeRepo, tag] = github;
const repo = `${dono}/${nomeRepo}`;
if (tag !== `v${versao}`) parar(`O latest.json é da ${tag}, mas a pasta é da v${versao}.`, `Gere de novo:  node gerar-exe.cjs ${versao}`);
ok(`Lançamento v${versao} encontrado`);

// gh instalado e logado
if (!rodar("gh --version").ok) {
  parar("O GitHub CLI (gh) não está instalado.", "Instale:  winget install --id GitHub.cli\nDepois FECHE e abra o terminal de novo e rode:  gh auth login");
}
if (!rodar("gh auth status").ok) {
  parar("Você ainda não entrou no GitHub pelo terminal.", "Rode:  gh auth login\nEscolha: GitHub.com -> HTTPS -> Yes -> Login with a web browser\n(ele mostra um código; cole no navegador que abrir)");
}
ok("GitHub CLI pronto e logado");

// Repositório público?
const visto = rodar(`gh repo view ${repo} --json visibility,nameWithOwner`);
if (!visto.ok) parar(`Não consegui abrir o repositório ${repo}.`, visto.saida.split("\n").slice(-3).join("\n"));
const { visibility } = JSON.parse(visto.saida);
if (visibility !== "PUBLIC") {
  console.log(`\n  ${amarelo("!")} O repositório ${repo} é ${negrito("PRIVADO")}.`);
  console.log("    O instalador vai para os Releases e VOCÊ consegue baixar (logado no GitHub),");
  console.log("    mas outras pessoas e a atualização automática dos apps não conseguem.");
  console.log("    Para os dentistas, mande o -setup.exe direto (WhatsApp, Drive...).\n");
  const resposta = perguntar("    Publicar mesmo assim? (S/n) ");
  if (/^n/i.test(resposta)) parar("Cancelado. Nada foi enviado.");
} else ok(`Repositório ${repo} é público`);

// Arquivos
const arquivos = fs.readdirSync(pasta).filter((n) => /\.(exe|msi|json|sig)$/i.test(n)).map((n) => path.join(pasta, n));
console.log(cinza(`  enviando: ${arquivos.map((a) => path.basename(a)).join(", ")}`));

const existe = rodar(`gh release view v${versao} --repo ${repo}`).ok;
const lista = arquivos.map((a) => `"${a}"`).join(" ");
const notas = `Versão ${versao} do SystemOdont.\n\nBaixe o SystemOdont_${versao}_x64-setup.exe e dê dois cliques para instalar.\nQuem já tem o app instalado recebe esta versão automaticamente.`;
fs.writeFileSync(path.join(pasta, "notas.md"), notas, "utf8");

const ok2 = existe
  ? rodar(`gh release upload v${versao} ${lista} --repo ${repo} --clobber`, true).ok
  : rodar(`gh release create v${versao} ${lista} --repo ${repo} --title "SystemOdont ${versao}" --notes-file "${path.join(pasta, "notas.md")}" --latest`, true).ok;
fs.rmSync(path.join(pasta, "notas.md"), { force: true });
if (!ok2) parar("O GitHub recusou o envio.", "Olhe a mensagem acima. Se for falta de permissão, rode:  gh auth refresh -s repo");

// Confere se o endereço que o app usa responde
const link = `https://github.com/${repo}/releases/latest/download/latest.json`;
console.log("");
ok(`Publicado: ${negrito(`https://github.com/${repo}/releases/tag/v${versao}`)}`);
ok(`O app procura atualização em: ${link}`);
console.log(`\n${verde(negrito("Pronto!"))} Quem tiver uma versão mais antiga instalada recebe a v${versao} sozinho.`);
console.log(`Para mandar a um dentista novo, use o link da página acima (arquivo -setup.exe).\n`);
console.log(amarelo("Da próxima vez:  node gerar-exe.cjs patch   e depois   node publicar.cjs\n"));
