/* =====================================================================
   SystemOdont — GERAR O INSTALADOR (.exe) PARA WINDOWS

   COMO USAR (no terminal, dentro da pasta SystemOdont):

       node gerar-exe.cjs                 -> gera com a versão atual
       node gerar-exe.cjs 1.0.1           -> muda a versão para 1.0.1 e gera
       node gerar-exe.cjs patch           -> sobe a versão: 1.0.0 -> 1.0.1
       node gerar-exe.cjs minor           -> sobe a versão: 1.0.1 -> 1.1.0
       node gerar-exe.cjs 1.0.0 --nova-chave -> cria uma chave nova da atualização (com senha
                                               que você escolhe), coloca no projeto e gera
       node gerar-exe.cjs 1.0.1 --publicar  -> gera e publica no GitHub Releases
                                              (só se o app usa atualização automática
                                               pelo GitHub e o "gh" estiver instalado)

   O que ele faz:
   1. Confere o computador (Node, pnpm, Rust) e o projeto (.env.local, src-tauri)
   2. Ajusta o instalador: em português, com ícone, e já levando o WebView2
      (funciona até em PC sem internet na hora de instalar)
   3. Compila o app em modo final (a 1ª vez demora de 5 a 15 minutos)
   4. Junta tudo em  lancamentos\v<versão>\  e abre a pasta no Explorer:
        - SystemOdont_<versão>_x64-setup.exe   <- este é o que você manda para o dentista
        - SystemOdont.exe (portátil, sem instalar)
        - latest.json + .sig  (atualização automática, se estiver ativada)

   Este arquivo NÃO se apaga: guarde-o na pasta para gerar as próximas versões.
   A chave secreta da atualização automática NUNCA aparece na tela nem é salva.
   ===================================================================== */
"use strict";
const fs = require("fs");
const os = require("os");
const path = require("path");
const readline = require("readline");
const { spawnSync, spawn } = require("child_process");

const RAIZ = process.cwd();
const WIN = process.platform === "win32";
const PNPM = WIN ? "pnpm.cmd" : "pnpm";
const argumentos = process.argv.slice(2);
const PUBLICAR = argumentos.includes("--publicar");
const NOVA_CHAVE = argumentos.includes("--nova-chave");
const pedidoVersao = argumentos.find((arg) => !arg.startsWith("--"));

const cor = (codigo) => (texto) => `\x1b[${codigo}m${texto}\x1b[0m`;
const verde = cor(32), vermelho = cor(31), amarelo = cor(33), ciano = cor(36), negrito = cor(1), cinza = cor(90);
const ok = (texto) => console.log(`  ${verde("✓")} ${texto}`);
const aviso = (texto) => console.log(`  ${amarelo("!")} ${texto}`);
const info = (texto) => console.log(`  ${cinza("·")} ${texto}`);
const etapa = (numero, texto) => console.log(`\n${negrito(ciano(`[${numero}/5]`))} ${negrito(texto)}`);
function parar(texto, dica) {
  console.log(`\n  ${vermelho("✗")} ${texto}`);
  if (dica) console.log(`    ${dica.split("\n").join("\n    ")}`);
  console.log(`\n  Se não souber resolver, mande esta tela inteira para o Claude.\n`);
  process.exit(1);
}

/** Roda um comando e devolve a saída (sem mostrar na tela). */
function rodarQuieto(comando) {
  const r = spawnSync(comando, { shell: true, encoding: "utf8", cwd: RAIZ });
  return { ok: r.status === 0, saida: `${r.stdout ?? ""}${r.stderr ?? ""}`.trim() };
}

/** Roda um comando mostrando tudo na tela (para a compilação). */
function rodarVisivel(comando, ambiente = {}) {
  return new Promise((resolver) => {
    const filho = spawn(comando, { shell: true, stdio: "inherit", cwd: RAIZ, env: { ...process.env, ...ambiente } });
    filho.on("close", (codigo) => resolver(codigo === 0));
  });
}

/** Fila de linhas quando a entrada não é um terminal (testes / entrada redirecionada). */
let leitorLinhas = null;
const linhasGuardadas = [];
const esperandoLinha = [];
function proximaLinha() {
  if (!leitorLinhas) {
    leitorLinhas = readline.createInterface({ input: process.stdin });
    leitorLinhas.on("line", (linha) => (esperandoLinha.length ? esperandoLinha.shift()(linha) : linhasGuardadas.push(linha)));
    leitorLinhas.on("close", () => esperandoLinha.splice(0).forEach((fn) => fn("")));
  }
  if (linhasGuardadas.length) return Promise.resolve(linhasGuardadas.shift());
  return new Promise((resolver) => esperandoLinha.push(resolver));
}

/** Pergunta sem mostrar o que é digitado (senha). Lê tecla por tecla. */
function perguntarSegredo(pergunta) {
  return new Promise((resolver) => {
    const entrada = process.stdin;
    process.stdout.write(pergunta);
    if (!entrada.isTTY) {
      // Sem terminal interativo (ex.: testes): lê a próxima linha
      proximaLinha().then((linha) => {
        process.stdout.write("\n");
        resolver(linha.trim());
      });
      return;
    }
    let senha = "";
    entrada.setRawMode(true);
    entrada.resume();
    entrada.setEncoding("utf8");
    const aoDigitar = (texto) => {
      for (const letra of texto) {
        if (letra === "\r" || letra === "\n") {
          entrada.setRawMode(false);
          entrada.pause();
          entrada.removeListener("data", aoDigitar);
          process.stdout.write("\n");
          resolver(senha);
          return;
        }
        if (letra === "\u0003") {
          process.stdout.write("\n");
          process.exit(1);
        }
        if (letra === "\u0008" || letra === "\u007f") {
          if (senha) {
            senha = senha.slice(0, -1);
            process.stdout.write("\b \b");
          }
          continue;
        }
        if (letra >= " ") {
          senha += letra;
          process.stdout.write("*");
        }
      }
    };
    entrada.on("data", aoDigitar);
  });
}

function perguntar(pergunta) {
  if (!process.stdin.isTTY) {
    process.stdout.write(pergunta);
    return proximaLinha().then((linha) => linha.trim());
  }
  return new Promise((resolver) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout });
    rl.question(pergunta, (resposta) => {
      rl.close();
      resolver(resposta.trim());
    });
  });
}

const lerJson = (arquivo) => JSON.parse(fs.readFileSync(arquivo, "utf8").replace(/^\uFEFF/, ""));
const gravarJson = (arquivo, dados) => fs.writeFileSync(arquivo, `${JSON.stringify(dados, null, 2)}\n`, "utf8");

function proximaVersao(atual, pedido) {
  if (!pedido) return atual;
  const [maior = 0, menor = 0, correcao = 0] = atual.split(".").map((parte) => parseInt(parte, 10) || 0);
  if (pedido === "patch") return `${maior}.${menor}.${correcao + 1}`;
  if (pedido === "minor") return `${maior}.${menor + 1}.0`;
  if (pedido === "major") return `${maior + 1}.0.0`;
  if (!/^\d+\.\d+\.\d+$/.test(pedido)) parar(`Versão "${pedido}" inválida.`, "Use o formato 1.0.1 (três números com ponto), ou patch / minor / major.");
  return pedido;
}

function compararVersoes(a, b) {
  const pa = a.split(".").map(Number), pb = b.split(".").map(Number);
  for (let i = 0; i < 3; i += 1) if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
  return 0;
}

function procurarArquivos(pasta, filtro) {
  if (!fs.existsSync(pasta)) return [];
  return fs.readdirSync(pasta).filter(filtro).map((nome) => path.join(pasta, nome));
}

(async () => {
  console.log(`\n${negrito("SystemOdont — gerando o instalador para Windows")}`);

  /* ------------------------------------------------------------------ */
  etapa(1, "Conferindo o computador e o projeto");

  const caminhoPackage = path.join(RAIZ, "package.json");
  const pastaTauri = path.join(RAIZ, "src-tauri");
  const caminhoConf = path.join(pastaTauri, "tauri.conf.json");
  if (!fs.existsSync(caminhoPackage) || !fs.existsSync(caminhoConf)) {
    parar("Não achei o package.json e o src-tauri\\tauri.conf.json aqui.", "Rode este arquivo dentro da pasta do projeto (a mesma onde você roda pnpm.cmd tauri dev).");
  }

  const node = parseInt(process.versions.node.split(".")[0], 10);
  if (node < 20) parar(`Seu Node é o ${process.versions.node}. Precisa do 20 ou mais novo.`, "Baixe em https://nodejs.org (versão LTS).");
  ok(`Node ${process.versions.node}`);

  const pnpm = rodarQuieto(`${PNPM} --version`);
  if (!pnpm.ok) parar("Não achei o pnpm.", "Instale com:  npm install -g pnpm");
  ok(`pnpm ${pnpm.saida.split("\n").pop()}`);

  const cargo = rodarQuieto("cargo --version");
  if (!cargo.ok) parar("Não achei o Rust (cargo).", "Instale em https://rustup.rs e abra um terminal novo depois.");
  ok(cargo.saida.split("\n").pop());

  if (!fs.existsSync(path.join(RAIZ, "node_modules"))) {
    info("Instalando as dependências (pnpm install)...");
    if (!(await rodarVisivel(`${PNPM} install`))) parar("O pnpm install falhou.");
  }
  ok("Dependências instaladas");

  const envLocal = path.join(RAIZ, ".env.local");
  if (!fs.existsSync(envLocal) || !/VITE_FIREBASE/i.test(fs.readFileSync(envLocal, "utf8"))) {
    parar(
      "Não achei as chaves do Firebase no .env.local.",
      "Sem elas o app abre sem conseguir entrar nem salvar nada.\nConfira se o arquivo .env.local está na pasta do projeto com as linhas VITE_FIREBASE_...",
    );
  }
  ok("Chaves do Firebase encontradas (.env.local) — vão junto no app");

  /* ------------------------------------------------------------------ */
  etapa(2, "Preparando versão e instalador");

  const conf = lerJson(caminhoConf);
  const pacote = lerJson(caminhoPackage);
  const versaoAtual = conf.version || pacote.version || "0.1.0";
  const versao = proximaVersao(versaoAtual, pedidoVersao);
  const nomeProduto = conf.productName || pacote.name || "SystemOdont";

  // Backup do tauri.conf.json antes de mexer
  const backupConf = path.join(pastaTauri, "tauri.conf.backup.json");
  fs.copyFileSync(caminhoConf, backupConf);

  let mudou = false;
  const marcar = (texto) => {
    mudou = true;
    info(texto);
  };

  if (conf.version !== versao) {
    conf.version = versao;
    marcar(`versão ${versaoAtual} -> ${negrito(versao)}`);
  }
  if (pacote.version !== versao) {
    pacote.version = versao;
    gravarJson(caminhoPackage, pacote);
  }
  const cargoToml = path.join(pastaTauri, "Cargo.toml");
  if (fs.existsSync(cargoToml)) {
    const texto = fs.readFileSync(cargoToml, "utf8");
    const novo = texto.replace(/(\[package\][^[]*?\nversion\s*=\s*")[^"]*(")/, `$1${versao}$2`);
    if (novo !== texto) fs.writeFileSync(cargoToml, novo, "utf8");
  }

  conf.bundle ??= {};
  const bundle = conf.bundle;
  if (bundle.active !== true) {
    bundle.active = true;
    marcar("empacotamento ligado");
  }
  const alvos = bundle.targets;
  if (alvos !== "all" && !(Array.isArray(alvos) && alvos.includes("nsis")) && alvos !== "nsis") {
    bundle.targets = Array.isArray(alvos) ? [...new Set([...alvos, "nsis"])] : ["nsis"];
    marcar("instalador NSIS (o -setup.exe) ligado");
  }
  if (!bundle.publisher) {
    bundle.publisher = "SystemOdont";
    marcar('fabricante: "SystemOdont"');
  }
  if (!bundle.shortDescription) {
    bundle.shortDescription = "Gestão completa para clínicas odontológicas";
    marcar("descrição curta preenchida");
  }
  if (!bundle.copyright) {
    bundle.copyright = `© ${new Date().getFullYear()} SystemOdont`;
    marcar("copyright preenchido");
  }
  if (!bundle.category) bundle.category = "Business";

  bundle.windows ??= {};
  const windows = bundle.windows;
  if (!windows.webviewInstallMode) {
    // Leva o instalador do WebView2 junto (~1,8 MB): instala mesmo em PC antigo
    windows.webviewInstallMode = { type: "embedBootstrapper" };
    marcar("WebView2 embutido (funciona em Windows sem ele)");
  }
  windows.nsis ??= {};
  const nsis = windows.nsis;
  if (!nsis.languages) {
    nsis.languages = ["PortugueseBR"];
    nsis.displayLanguageSelector = false;
    marcar("instalador em português");
  }
  if (!nsis.installMode) {
    nsis.installMode = "currentUser"; // não pede senha de administrador
    marcar("instala sem pedir senha de administrador");
  }
  windows.wix ??= {};
  if (!windows.wix.language) {
    windows.wix.language = "pt-BR";
    marcar("instalador .msi em português");
  }
  const icone = path.join(pastaTauri, "icons", "icon.ico");
  if (!nsis.installerIcon && fs.existsSync(icone)) {
    nsis.installerIcon = "icons/icon.ico";
    marcar("instalador com o ícone do app");
  }

  // Atualização automática
  const updater = conf.plugins?.updater;
  let temUpdater = Boolean(updater?.pubkey && Array.isArray(updater.endpoints) && updater.endpoints.length);
  if (temUpdater && bundle.createUpdaterArtifacts !== true) {
    bundle.createUpdaterArtifacts = true;
    marcar("arquivos da atualização automática ligados");
  }

  if (mudou) gravarJson(caminhoConf, conf);
  ok(`${nomeProduto} ${negrito(`v${versao}`)}`);

  if (/\.app$/i.test(conf.identifier || "")) {
    aviso(`O identificador "${conf.identifier}" termina com .app — o Windows aceita, mas o macOS não.`);
  }

  // Aviso: mesma versão de um lançamento anterior
  const pastaLancamentos = path.join(RAIZ, "lancamentos");
  const anteriores = fs.existsSync(pastaLancamentos)
    ? fs.readdirSync(pastaLancamentos).filter((nome) => /^v\d+\.\d+\.\d+$/.test(nome)).map((nome) => nome.slice(1))
    : [];
  const ultima = anteriores.sort(compararVersoes).pop();
  if (ultima && compararVersoes(versao, ultima) <= 0) {
    aviso(`Já existe o lançamento v${ultima}. Para os dentistas receberem atualização, use uma versão maior:`);
    console.log(`      node gerar-exe.cjs patch`);
    if (temUpdater || PUBLICAR) {
      const resposta = await perguntar("    Continuar mesmo assim? (s/N) ");
      if (!/^s/i.test(resposta)) {
        fs.copyFileSync(backupConf, caminhoConf);
        parar("Cancelado. Nada foi alterado.");
      }
    }
  }

  // Chave secreta da atualização automática (só na memória, nunca na tela)
  const ambiente = {};
  const pastaChaves = path.join(os.homedir(), ".tauri");
  const chavePadrao = path.join(pastaChaves, "systemodont.key");

  if (NOVA_CHAVE) {
    console.log(`\n    ${negrito("Criando uma chave nova da atualização automática.")}`);
    console.log("    Escolha uma senha só com letras e números (mínimo 6). Anote num lugar seguro!");
    let senha = "";
    for (;;) {
      senha = await perguntarSegredo("    Nova senha: ");
      if (!/^[A-Za-z0-9]{6,}$/.test(senha)) {
        aviso("Use só letras e números, com pelo menos 6 caracteres.");
        continue;
      }
      const repetida = await perguntarSegredo("    Repita a senha: ");
      if (repetida === senha) break;
      aviso("As senhas não são iguais. Vamos de novo.");
    }
    fs.mkdirSync(pastaChaves, { recursive: true });
    if (fs.existsSync(chavePadrao)) {
      const carimbo = new Date().toISOString().slice(0, 19).replace(/[:T]/g, "-");
      fs.renameSync(chavePadrao, `${chavePadrao}.antiga-${carimbo}`);
      if (fs.existsSync(`${chavePadrao}.pub`)) fs.renameSync(`${chavePadrao}.pub`, `${chavePadrao}.pub.antiga-${carimbo}`);
      info("chave antiga guardada com o final .antiga-<data>");
    }
    // Chama o Tauri direto (o pnpm repetiria o comando na tela, com a senha)
    const tauriBin = path.join(RAIZ, "node_modules", ".bin", WIN ? "tauri.cmd" : "tauri");
    const gerou = rodarQuieto(`"${tauriBin}" signer generate -w "${chavePadrao}" -p ${senha} -f --ci`);
    if (!gerou.ok || !fs.existsSync(`${chavePadrao}.pub`)) {
      parar("Não consegui criar a chave nova.", gerou.saida.split("\n").filter((l) => !l.includes(senha)).slice(-6).join("\n"));
    }
    const publica = fs.readFileSync(`${chavePadrao}.pub`, "utf8").trim();
    conf.plugins ??= {};
    conf.plugins.updater ??= {};
    conf.plugins.updater.pubkey = publica;
    bundle.createUpdaterArtifacts = true;
    gravarJson(caminhoConf, conf);
    ok("Chave nova criada e colocada no src-tauri\\tauri.conf.json");
    ambiente.TAURI_SIGNING_PRIVATE_KEY = fs.readFileSync(chavePadrao, "utf8").trim();
    ambiente.TAURI_SIGNING_PRIVATE_KEY_PASSWORD = senha;
  }

  const updaterFinal = conf.plugins?.updater;
  const atualizacaoLigada = Boolean(updaterFinal?.pubkey);
  if (!NOVA_CHAVE && atualizacaoLigada) {
    if (!process.env.TAURI_SIGNING_PRIVATE_KEY) {
      const candidatas = [
        ...procurarArquivos(pastaChaves, (nome) => nome.endsWith(".key")),
        ...procurarArquivos(pastaTauri, (nome) => nome.endsWith(".key")),
      ];
      let caminhoChave = candidatas.includes(chavePadrao) ? chavePadrao : candidatas[0];
      if (candidatas.length > 1 && !candidatas.includes(chavePadrao)) {
        console.log("    Achei mais de uma chave:");
        candidatas.forEach((c, i) => console.log(`      ${i + 1}. ${c}`));
        const escolha = parseInt(await perguntar("    Qual usar? (número) "), 10);
        caminhoChave = candidatas[(escolha || 1) - 1];
      }
      if (!caminhoChave || !fs.existsSync(caminhoChave)) {
        parar(
          "Não achei a chave secreta da atualização automática.",
          `Crie uma nova (leva 1 minuto):  node gerar-exe.cjs ${versao} --nova-chave`,
        );
      }
      ambiente.TAURI_SIGNING_PRIVATE_KEY = fs.readFileSync(caminhoChave, "utf8").trim();
      ok(`Chave da atualização encontrada (${path.basename(caminhoChave)})`);
    }
    if (process.env.TAURI_SIGNING_PRIVATE_KEY_PASSWORD === undefined) {
      ambiente.TAURI_SIGNING_PRIVATE_KEY_PASSWORD = await perguntarSegredo("    Senha da chave da atualização: ");
    }
  } else if (!atualizacaoLigada) {
    info("Atualização automática não configurada — gerando só o instalador.");
  }

  temUpdater = Boolean(conf.plugins?.updater?.pubkey && Array.isArray(conf.plugins.updater.endpoints) && conf.plugins.updater.endpoints.length);
  const updaterAtivo = conf.plugins?.updater;

  /* ------------------------------------------------------------------ */
  etapa(3, "Compilando (a 1ª vez demora de 5 a 15 minutos — pode ir tomar um café)");
  const inicio = Date.now();
  const compilou = await rodarVisivel(`${PNPM} tauri build`, ambiente);
  if (!compilou) {
    if (atualizacaoLigada) {
      console.log(`\n  ${amarelo("!")} Se acima apareceu ${negrito("incorrect updater private key password")}: o instalador até saiu,`);
      console.log("    mas a senha não bate com a chave. Crie uma chave nova com senha (1 minuto) e gere de novo:");
      console.log(`      ${negrito(`node gerar-exe.cjs ${versao} --nova-chave`)}`);
    }
    parar(
      "A compilação falhou.",
      [
        "Olhe as linhas vermelhas acima. Os motivos mais comuns:",
        "- erro de TypeScript (o build não deixa passar nenhum)",
        '- "link.exe not found": instale o Visual Studio Build Tools com "Desenvolvimento para desktop com C++"',
        "- sem internet na 1ª vez (o Tauri baixa o NSIS e o WebView2)",
        "- app aberto: feche o SystemOdont e o pnpm tauri dev e tente de novo",
      ].join("\n"),
    );
  }
  const minutos = ((Date.now() - inicio) / 60000).toFixed(1);
  ok(`Compilado em ${minutos} min`);

  /* ------------------------------------------------------------------ */
  etapa(4, "Juntando os arquivos do lançamento");
  const pastaRelease = path.join(pastaTauri, "target", "release");
  const pastaNsis = path.join(pastaRelease, "bundle", "nsis");
  const pastaMsi = path.join(pastaRelease, "bundle", "msi");
  const setups = procurarArquivos(pastaNsis, (nome) => nome.endsWith("-setup.exe") && nome.includes(versao));
  if (setups.length === 0) parar("A compilação terminou, mas não achei o -setup.exe.", `Procure em ${pastaNsis}`);

  const destino = path.join(pastaLancamentos, `v${versao}`);
  fs.mkdirSync(destino, { recursive: true });
  const copiar = (origem, nome = path.basename(origem)) => {
    fs.copyFileSync(origem, path.join(destino, nome));
    return nome;
  };

  const setup = copiar(setups[0]);
  ok(`${negrito(setup)}  ${cinza(`(${(fs.statSync(setups[0]).size / 1048576).toFixed(1)} MB)`)}  <- mande este`);
  const msis = procurarArquivos(pastaMsi, (nome) => nome.endsWith(".msi") && nome.includes(versao));
  if (msis[0]) ok(`${copiar(msis[0])}  ${cinza("(instalador para empresas/TI)")}`);

  const binarios = procurarArquivos(pastaRelease, (nome) => nome.endsWith(".exe"));
  const portatil = binarios.find((b) => /systemodont/i.test(path.basename(b))) || binarios[0];
  if (portatil) ok(`${copiar(portatil, `${nomeProduto.replace(/[^\w.-]+/g, "")}-portatil-v${versao}.exe`)}  ${cinza("(abre sem instalar)")}`);

  let latest = null;
  if (temUpdater) {
    const assinatura = `${setups[0]}.sig`;
    if (!fs.existsSync(assinatura)) {
      aviso("Não saiu o arquivo .sig — a atualização automática não vai funcionar nesta versão.");
    } else {
      copiar(assinatura);
      const endpoint = updaterAtivo.endpoints[0];
      const github = endpoint.match(/github\.com\/([^/]+)\/([^/]+)\/releases/i);
      // O GitHub troca espaços por pontos no nome dos arquivos enviados
      const nomeNoServidor = setup.replace(/ /g, ".");
      const url = github
        ? `https://github.com/${github[1]}/${github[2]}/releases/download/v${versao}/${nomeNoServidor}`
        : `${endpoint.replace(/[^/]*$/, "")}${encodeURIComponent(setup)}`;
      latest = {
        version: versao,
        notes: `SystemOdont ${versao}`,
        pub_date: new Date().toISOString(),
        platforms: {
          "windows-x86_64": { signature: fs.readFileSync(assinatura, "utf8").trim(), url },
        },
      };
      gravarJson(path.join(destino, "latest.json"), latest);
      ok("latest.json (atualização automática)");
      info(`o app procura atualização em: ${endpoint}`);
      info(`e baixa daqui:                ${url}`);
    }
  }

  // Lançamentos fora do git
  const gitignore = path.join(RAIZ, ".gitignore");
  if (fs.existsSync(gitignore) && !/^\/?lancamentos\/?$/m.test(fs.readFileSync(gitignore, "utf8"))) {
    fs.appendFileSync(gitignore, "\n# Instaladores gerados pelo gerar-exe.cjs\nlancamentos/\n*.key\n");
  }
  fs.rmSync(backupConf, { force: true });

  /* ------------------------------------------------------------------ */
  etapa(5, PUBLICAR ? "Publicando no GitHub Releases" : "Pronto");

  if (PUBLICAR) {
    const github = temUpdater && updaterAtivo.endpoints[0].match(/github\.com\/([^/]+)\/([^/]+)\/releases/i);
    if (!github) {
      aviso("--publicar só funciona quando a atualização automática aponta para o GitHub. Publique os arquivos à mão.");
    } else if (!rodarQuieto("gh --version").ok) {
      aviso('Não achei o GitHub CLI. Instale com  winget install GitHub.cli  e rode  gh auth login  uma vez.');
    } else {
      const repo = `${github[1]}/${github[2]}`;
      const arquivos = fs.readdirSync(destino).map((nome) => `"${path.join(destino, nome)}"`).join(" ");
      const publicou = await rodarVisivel(`gh release create v${versao} ${arquivos} --repo ${repo} --title "SystemOdont ${versao}" --notes "SystemOdont ${versao}" --latest`);
      if (publicou) ok(`Publicado em https://github.com/${repo}/releases/tag/v${versao} — os apps instalados vão se atualizar sozinhos`);
      else aviso("Não consegui publicar. Os arquivos estão na pasta do lançamento; dá para enviar à mão no GitHub.");
    }
  }

  console.log(`\n${verde(negrito("Instalador pronto!"))}  ${destino}\n`);
  console.log(negrito("Antes de mandar para os dentistas:"));
  console.log("  1. Instale você mesmo (dois cliques no -setup.exe) e teste entrar, salvar e o PDF");
  console.log(`  2. ${negrito("Login com Google/Facebook no app instalado:")} no Firebase Console ->`);
  console.log("     Authentication -> Settings -> Authorized domains -> Add domain ->  tauri.localhost");
  console.log("     (sem isso dá erro auth/unauthorized-domain; e-mail e senha funcionam mesmo assim)");
  console.log("  3. O Windows pode mostrar \"O Windows protegeu o computador\" porque o app ainda não tem");
  console.log("     certificado de assinatura: clique em \"Mais informações\" -> \"Executar assim mesmo\"");
  if (latest && !PUBLICAR) {
    console.log(`  4. Para a atualização automática: suba o -setup.exe e o latest.json no endereço acima`);
    console.log(`     (ou rode da próxima vez:  node gerar-exe.cjs patch --publicar)`);
  }
  console.log("");

  leitorLinhas?.close();
  if (WIN) spawn("explorer.exe", [destino], { detached: true, stdio: "ignore" }).unref();
})().catch((erro) => parar(`Erro inesperado: ${erro.message}`));
