/**
 * Lógica da splash: título letra a letra, sorriso de progresso de 0% a 100%,
 * mensagens digitadas e conversa com o Rust para trocar pela janela principal.
 */
(function () {
  "use strict";

  // ===== Ajuste fino do ritmo (em milissegundos) =====
  const FASE_CARREGANDO_MS = 4000; // a marca vai para o canto e o painel sobe
  const INICIO_PROGRESSO_MS = 5200; // quando os dentes já terminaram de nascer
  const TEMPO_MINIMO_MS = 10000; // a splash nunca chega a 100% antes disso
  const VELOCIDADE_DIGITACAO_MS = 34; // por letra
  const PAUSA_ENTRE_MENSAGENS_MS = 1300;
  const PAUSA_APOS_100_MS = 1600; // tempo para curtir o "100%"
  const DURACAO_SAIDA_MS = 900; // igual à transição .cartao.saindo no CSS

  // ===== Sorriso de progresso =====
  const QUANTIDADE_DENTES = 16;
  const CURVA_SORRISO_PX = 18; // o quanto o centro do sorriso desce
  const INCLINACAO_MAXIMA_GRAUS = 14; // inclinação dos dentes das pontas
  // Cores do contorno, da esquerda para a direita (dourado → ciano → azul)
  const CORES_SORRISO = ["#f5c451", "#ffe7a3", "#22d3ee", "#3b82f6"];

  // Dentro do Tauri existe window.__TAURI__ (withGlobalTauri: true).
  // No navegador não existe: a splash simula o carregamento para testes.
  const tauri = window.__TAURI__;

  const cartao = document.querySelector(".cartao");
  const logo = document.querySelector(".logo");
  const titulo = document.querySelector(".titulo");
  const elNumero = document.querySelector(".percentual-numero");
  const elBarra = document.querySelector(".barra");
  const elSorriso = document.querySelector(".sorriso");
  const elTexto = document.querySelector(".mensagem-texto");
  const elRotulo = document.querySelector(".carregamento-rotulo");
  const clarao = document.querySelector(".clarao");
  const canvas = document.querySelector(".efeitos");

  const inicio = performance.now();
  let progresso = 0;
  let ultimaDezena = 0;
  let sistemaPronto = false;
  let finalizando = false;
  let versaoMensagem = 0;

  const esperar = (ms) => new Promise((resolver) => setTimeout(resolver, ms));

  // ---------- Efeitos de fundo ----------
  window.EfeitosSplash.iniciar(canvas);

  // ---------- Título letra a letra ----------
  function montarTitulo() {
    const partes = [
      { texto: titulo.dataset.textoA, dourada: false },
      { texto: titulo.dataset.textoB, dourada: true },
    ];
    let indice = 0;

    for (const parte of partes) {
      [...parte.texto].forEach((caractere, posicao) => {
        const letra = document.createElement("span");
        letra.className = parte.dourada ? "letra dourada" : "letra";
        letra.textContent = caractere;
        letra.style.animationDelay = `${2300 + indice * 65}ms`;
        if (parte.dourada) {
          // Cada letra mostra um "pedaço" do degradê, como se fosse uma peça só
          letra.style.backgroundPosition = `${(posicao / (parte.texto.length - 1)) * 100}% 0`;
        }
        titulo.appendChild(letra);
        indice++;
      });
    }
    titulo.setAttribute("aria-label", partes.map((p) => p.texto).join(""));
  }

  montarTitulo();

  // ---------- Sorriso: cria os dentes ----------

  /** Mistura duas cores hexadecimais (t de 0 a 1). */
  function misturarCores(corA, corB, t) {
    const a = parseInt(corA.slice(1), 16);
    const b = parseInt(corB.slice(1), 16);
    const canal = (deslocamento) => {
      const x = (a >> deslocamento) & 255;
      const y = (b >> deslocamento) & 255;
      return Math.round(x + (y - x) * t);
    };
    return `rgb(${canal(16)}, ${canal(8)}, ${canal(0)})`;
  }

  /** Cor do degradê numa posição de 0 a 1 ao longo do sorriso. */
  function corNaPosicao(posicao) {
    const trechos = CORES_SORRISO.length - 1;
    const trecho = Math.min(trechos - 1, Math.floor(posicao * trechos));
    const t = posicao * trechos - trecho;
    return misturarCores(CORES_SORRISO[trecho], CORES_SORRISO[trecho + 1], t);
  }

  function criarDente(indice) {
    // posição de -1 (ponta esquerda) a 1 (ponta direita)
    const posicao = (indice / (QUANTIDADE_DENTES - 1)) * 2 - 1;

    const dente = document.createElement("span");
    dente.className = "dente-p";
    dente.style.setProperty("--i", String(indice));
    // Curva do sorriso: o centro desce, as pontas sobem
    dente.style.setProperty("--y", `${CURVA_SORRISO_PX * (1 - posicao * posicao)}px`);
    // Os dentes acompanham a curva, inclinando nas pontas
    dente.style.setProperty("--giro", `${-posicao * INCLINACAO_MAXIMA_GRAUS}deg`);
    dente.style.setProperty("--cor", corNaPosicao(indice / (QUANTIDADE_DENTES - 1)));
    // Nascem em sequência, do centro para as pontas, quando o painel sobe
    dente.style.animationDelay = `${FASE_CARREGANDO_MS + 500 + Math.abs(posicao) * 450}ms`;

    dente.innerHTML = `
      <svg class="dente-base" viewBox="0 0 64 64"><use href="#forma-dente" /></svg>
      <span class="dente-luz">
        <svg class="dente-esmalte" viewBox="0 0 64 64"><use href="#forma-dente" /></svg>
      </span>
      <i class="faisca"></i>
    `;
    return dente;
  }

  const dentes = Array.from({ length: QUANTIDADE_DENTES }, (_, i) => {
    const dente = criarDente(i);
    elSorriso.appendChild(dente);
    return dente;
  });

  // ---------- Troca de fase: abertura → carregamento ----------
  setTimeout(() => cartao.classList.add("fase-carregando"), FASE_CARREGANDO_MS);

  // ---------- 1. Saber quando o sistema terminou de carregar ----------
  function marcarPronto() {
    sistemaPronto = true;
  }

  if (tauri) {
    tauri.event.listen("splash:pronto", marcarPronto);
    tauri.core
      .invoke("esta_pronto")
      .then((pronto) => pronto && marcarPronto())
      .catch(() => {});
  } else {
    setTimeout(marcarPronto, 6000); // modo navegador
  }

  // ---------- 2. Progresso 0% → 100% ----------
  function alvoDoProgresso(decorrido) {
    if (decorrido < INICIO_PROGRESSO_MS) return 0;
    if (sistemaPronto && decorrido >= TEMPO_MINIMO_MS) return 100;
    // Sobe desacelerando e nunca passa de 92% enquanto o sistema não avisar
    const tempoDeProgresso = decorrido - INICIO_PROGRESSO_MS;
    return 92 * (1 - Math.exp(-tempoDeProgresso / 2300));
  }

  function atualizarDentes() {
    const porDente = 100 / QUANTIDADE_DENTES;

    dentes.forEach((dente, i) => {
      // Quanto deste dente já foi "clareado" (0 a 1)
      const preenchido = Math.min(1, Math.max(0, (progresso - i * porDente) / porDente));
      dente.style.setProperty("--preenchido", preenchido.toFixed(3));

      const cheio = preenchido >= 1;
      const ativo = preenchido > 0 && !cheio;

      // Ficou cheio agora: "estalo" + faísca
      if (cheio && !dente.classList.contains("cheio")) {
        dente.classList.add("cheio", "estalou");
        setTimeout(() => dente.classList.remove("estalou"), 900);
      }
      dente.classList.toggle("ativo", ativo);
    });
  }

  function atualizarTela() {
    const inteiro = Math.floor(progresso);
    elNumero.textContent = String(inteiro);
    elBarra.style.setProperty("--progresso", `${progresso}%`);
    atualizarDentes();

    // "Pulinho" no número a cada dezena
    const dezena = Math.floor(inteiro / 10);
    if (dezena !== ultimaDezena) {
      ultimaDezena = dezena;
      elNumero.classList.remove("pulso");
      void elNumero.offsetWidth;
      elNumero.classList.add("pulso");
    }
  }

  function quadro(agora) {
    const decorrido = agora - inicio;
    const alvo = alvoDoProgresso(decorrido);
    const velocidade = alvo === 100 ? 0.04 : 0.03 + Math.random() * 0.03;

    progresso += (alvo - progresso) * velocidade;
    if (alvo === 100 && progresso > 99.7) progresso = 100;

    atualizarTela();

    if (progresso >= 100) {
      void finalizar();
      return;
    }
    requestAnimationFrame(quadro);
  }

  requestAnimationFrame(quadro);

  // ---------- 3. Mensagens digitadas (estilo IA) ----------
  async function digitar(texto) {
    const minhaVersao = ++versaoMensagem;
    elTexto.textContent = "";
    elTexto.classList.remove("entrando");
    void elTexto.offsetWidth;
    elTexto.classList.add("entrando");

    for (const letra of texto) {
      if (minhaVersao !== versaoMensagem) return;
      elTexto.textContent += letra;
      await esperar(VELOCIDADE_DIGITACAO_MS + Math.random() * 22);
    }
  }

  async function cicloDeMensagens() {
    await esperar(INICIO_PROGRESSO_MS);
    if (!finalizando) await digitar(window.GeradorMensagens.abertura());

    while (!finalizando) {
      await esperar(PAUSA_ENTRE_MENSAGENS_MS);
      if (finalizando) break;
      await digitar(window.GeradorMensagens.meio());
    }
  }

  void cicloDeMensagens();

  // ---------- 4. Comemoração e saída ----------
  function explodirNaLogo() {
    const areaCanvas = canvas.getBoundingClientRect();
    const areaLogo = logo.getBoundingClientRect();
    const x = areaLogo.left + areaLogo.width / 2 - areaCanvas.left;
    const y = areaLogo.top + areaLogo.height / 2 - areaCanvas.top;
    window.EfeitosSplash.explosao(x, y);
  }

  async function finalizar() {
    if (finalizando) return;
    finalizando = true;

    // Tira o "ativo" de todos para a "ola" começar do mesmo tamanho
    dentes.forEach((dente) => dente.classList.remove("ativo"));
    elBarra.classList.add("concluida");
    elRotulo.textContent = "Concluído";
    elRotulo.classList.add("concluido");
    logo.classList.add("comemorando");
    clarao.classList.add("ativo");
    explodirNaLogo();

    await digitar(window.GeradorMensagens.final());
    await esperar(PAUSA_APOS_100_MS);

    if (tauri) {
      // Mostra a janela principal ATRÁS da splash...
      await tauri.core.invoke("mostrar_principal").catch(() => {});
    }

    // ...a splash se desfaz, revelando o sistema...
    cartao.classList.add("saindo");
    await esperar(DURACAO_SAIDA_MS);

    if (tauri) {
      // ...e só então é fechada de verdade.
      await tauri.core.invoke("fechar_splash").catch(() => {});
    } else {
      setTimeout(() => location.reload(), 1000); // navegador: recomeça
    }
  }
})();