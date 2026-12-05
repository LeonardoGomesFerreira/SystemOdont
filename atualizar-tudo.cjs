/* =====================================================================
   SystemOdont — ATUALIZAR TUDO DE UMA VEZ

   COMO USAR (dentro da pasta SystemOdont):
       node atualizar-tudo.cjs          -> código no GitHub + site
                                           (e pergunta se quer versão nova do app)
       node atualizar-tudo.cjs --app    -> código + site + versão nova do app, sem perguntar
       node atualizar-tudo.cjs --so-site -> código + site, sem perguntar do app

   Ordem:
   1. node subir-github.cjs        (salva o código no GitHub)
   2. node publicar-site.cjs       (atualiza systemodont.pages.dev)
   3. node gerar-exe.cjs patch     (versão nova do app: 1.0.1 -> 1.0.2)  ┐ só se você
   4. node publicar.cjs            (instalador nos Releases do GitHub)    ┘ quiser
   Se uma etapa falhar, ele para ali e mostra o motivo.
   Este arquivo não se apaga: use sempre que terminar uma atualização.
   ===================================================================== */
"use strict";
const fs = require("fs");
const path = require("path");
const { spawnSync } = require("child_process");

const RAIZ = process.cwd();
const args = process.argv.slice(2);
const cor = (c) => (t) => `\x1b[${c}m${t}\x1b[0m`;
const verde = cor(32), vermelho = cor(31), negrito = cor(1), magenta = cor(35), cinza = cor(90);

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

const concluidas = [];
function etapa(titulo, script, extras = []) {
  console.log(`\n${magenta("━".repeat(64))}\n${negrito(magenta(`▶ ${titulo}`))}\n${magenta("━".repeat(64))}`);
  if (!fs.existsSync(path.join(RAIZ, script))) {
    console.log(`\n  ${vermelho("✗")} Não achei o ${script} nesta pasta. Coloque ele aqui e rode de novo.\n`);
    process.exit(1);
  }
  const r = spawnSync(process.execPath, [script, ...extras], { cwd: RAIZ, stdio: "inherit" });
  if (r.status !== 0) {
    console.log(`\n  ${vermelho("✗")} Parou em: ${titulo}.`);
    if (concluidas.length) console.log(`  ${cinza(`Já tinha feito: ${concluidas.join(", ")}`)}`);
    console.log(`  Corrija o que apareceu acima e rode  node atualizar-tudo.cjs  de novo.\n`);
    process.exit(1);
  }
  concluidas.push(titulo);
}

if (!fs.existsSync(path.join(RAIZ, "package.json"))) {
  console.log(`\n  ${vermelho("✗")} Rode dentro da pasta SystemOdont (onde fica o package.json).\n`);
  process.exit(1);
}

console.log(`\n${negrito("SystemOdont — atualizando tudo")}`);

let comApp = args.includes("--app");
if (!comApp && !args.includes("--so-site")) {
  console.log("\n  Código e site sempre são atualizados.");
  console.log(`  ${negrito("Gerar também uma versão nova do app desktop?")}`);
  console.log(cinza("  (faça isso quando a mudança for para os dentistas receberem no app; leva uns minutos)"));
  comApp = /^s/i.test(perguntar("  Versão nova do app? (s/N) "));
}

etapa("Código no GitHub", "subir-github.cjs");
etapa("Site (systemodont.pages.dev)", "publicar-site.cjs");
if (comApp) {
  etapa("App desktop — gerar versão nova", "gerar-exe.cjs", ["patch"]);
  etapa("App desktop — publicar nos Releases", "publicar.cjs");
  // gerar-exe muda a versão no package.json/tauri.conf: salva isso no GitHub também
  etapa("Código no GitHub (número da versão nova)", "subir-github.cjs");
}

console.log(`\n${verde(negrito("✔ Tudo atualizado!"))}`);
concluidas.forEach((c) => console.log(`  ${verde("✓")} ${c}`));
console.log(`\n  🌐 Site:     https://systemodont.pages.dev`);
console.log(`  💻 Código:   https://github.com/LeonardoGomesFerreira/SystemOdont`);
if (comApp) console.log(`  ⬇️  Download: https://github.com/LeonardoGomesFerreira/SystemOdont/releases/latest`);
console.log("");
