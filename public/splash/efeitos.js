/**
 * Efeitos em canvas da splash:
 *  - rede de partículas ligadas por linhas (lembra uma rede neural / IA)
 *  - explosão de partículas douradas ao chegar em 100%
 */
(function () {
  "use strict";

  const CORES = ["56, 189, 248", "34, 211, 238", "245, 196, 81"];
  const QUANTIDADE = 60;
  const DISTANCIA_LIGACAO = 95;

  let canvas;
  let ctx;
  let largura = 0;
  let altura = 0;
  const pontos = [];
  const faiscas = [];

  function ajustarTamanho() {
    const escala = window.devicePixelRatio || 1;
    largura = canvas.clientWidth;
    altura = canvas.clientHeight;
    canvas.width = largura * escala;
    canvas.height = altura * escala;
    ctx.setTransform(escala, 0, 0, escala, 0, 0);
  }

  function criarPontos() {
    for (let i = 0; i < QUANTIDADE; i++) {
      pontos.push({
        x: Math.random() * largura,
        y: Math.random() * altura,
        vx: (Math.random() - 0.5) * 0.25,
        vy: (Math.random() - 0.5) * 0.25,
        raio: Math.random() * 1.4 + 0.6,
        cor: CORES[Math.floor(Math.random() * CORES.length)],
        fase: Math.random() * Math.PI * 2,
      });
    }
  }

  function desenharRede(tempo) {
    for (const p of pontos) {
      p.x += p.vx;
      p.y += p.vy;
      if (p.x < 0 || p.x > largura) p.vx *= -1;
      if (p.y < 0 || p.y > altura) p.vy *= -1;
    }

    // Linhas entre pontos próximos
    for (let i = 0; i < pontos.length; i++) {
      for (let j = i + 1; j < pontos.length; j++) {
        const a = pontos[i];
        const b = pontos[j];
        const distancia = Math.hypot(a.x - b.x, a.y - b.y);
        if (distancia < DISTANCIA_LIGACAO) {
          ctx.strokeStyle = `rgba(${a.cor}, ${(1 - distancia / DISTANCIA_LIGACAO) * 0.18})`;
          ctx.lineWidth = 0.6;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
        }
      }
    }

    // Pontos piscando suavemente
    for (const p of pontos) {
      const brilho = 0.35 + Math.sin(tempo / 700 + p.fase) * 0.25;
      ctx.fillStyle = `rgba(${p.cor}, ${brilho})`;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.raio, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  function desenharFaiscas() {
    for (let i = faiscas.length - 1; i >= 0; i--) {
      const f = faiscas[i];
      f.x += f.vx;
      f.y += f.vy;
      f.vx *= 0.97;
      f.vy = f.vy * 0.97 + 0.04; // leve gravidade
      f.vida -= 0.012;

      if (f.vida <= 0) {
        faiscas.splice(i, 1);
        continue;
      }

      ctx.fillStyle = `rgba(${f.cor}, ${f.vida})`;
      ctx.shadowColor = `rgba(${f.cor}, ${f.vida})`;
      ctx.shadowBlur = 8;
      ctx.beginPath();
      ctx.arc(f.x, f.y, f.raio * f.vida + 0.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
    }
  }

  function quadro(tempo) {
    ctx.clearRect(0, 0, largura, altura);
    desenharRede(tempo);
    desenharFaiscas();
    requestAnimationFrame(quadro);
  }

  window.EfeitosSplash = {
    iniciar(elemento) {
      canvas = elemento;
      ctx = canvas.getContext("2d");
      ajustarTamanho();
      criarPontos();
      window.addEventListener("resize", ajustarTamanho);
      requestAnimationFrame(quadro);
    },

    /** Explosão de faíscas a partir de um ponto (coordenadas do canvas). */
    explosao(x, y) {
      for (let i = 0; i < 90; i++) {
        const angulo = Math.random() * Math.PI * 2;
        const velocidade = Math.random() * 4.5 + 1;
        faiscas.push({
          x,
          y,
          vx: Math.cos(angulo) * velocidade,
          vy: Math.sin(angulo) * velocidade - 1,
          raio: Math.random() * 2.2 + 0.8,
          vida: 1,
          cor: Math.random() < 0.65 ? CORES[2] : CORES[1],
        });
      }
    },
  };
})();