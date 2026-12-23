/**
 * Impressão da anamnese (folha A4 branca, pronta para assinar).
 *
 * - Com respostas: imprime a ficha preenchida, com os alertas no topo.
 * - Sem respostas: imprime o questionário EM BRANCO para o paciente
 *   preencher à mão na recepção.
 * - Várias fichas de uma vez: uma por página.
 *
 * Usa um <iframe> escondido (funciona no navegador e no app desktop,
 * sem abrir janela nova).
 */
import { alertasDe, ESTILO_NIVEL, perguntasPara, SECOES_ANAMNESE, type Resposta } from "@/constants/anamnese";
import type { Paciente } from "@/services/pacientes.service";
import { isoParaDataBr } from "@/utils/brasil";
import { Printer } from "lucide-react";
import { calcularIdade } from "@/utils/tempo";
import { notificar } from "@/utils/notificar";

export interface FichaParaImprimir {
  paciente: Paciente | null;
  /** Nome a usar se o paciente não existir mais no cadastro. */
  pacienteNome?: string;
  respostas?: Record<string, Resposta>;
  detalhes?: Record<string, string>;
  queixaPrincipal?: string;
  ultimaConsulta?: string;
  pressaoArterial?: string;
  observacoes?: string;
  atualizadaEm?: Date | null;
}

export interface Assinatura {
  clinica: string;
  profissional: string;
  cro: string;
}

const escapar = (texto: string) =>
  texto.replace(/[&<>"']/g, (letra) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[letra]!);

const COR_NIVEL = { critico: "#dc2626", atencao: "#d97706", info: "#0891b2" } as const;

function pagina(ficha: FichaParaImprimir, assinatura: Assinatura): string {
  const { paciente } = ficha;
  const respostas = ficha.respostas ?? {};
  const detalhes = ficha.detalhes ?? {};
  const emBranco = Object.keys(respostas).length === 0 && !ficha.queixaPrincipal && !ficha.observacoes;
  const nome = paciente?.nome ?? ficha.pacienteNome ?? "";
  const idade = paciente ? calcularIdade(paciente.nascimento) : null;
  const alertas = alertasDe(respostas, detalhes).filter((alerta) => alerta.nivel !== "info");

  const caixa = (marcada: boolean) => `<span class="cx${marcada ? " on" : ""}">${marcada ? "✕" : ""}</span>`;
  const campo = (rotulo: string, valor: string, largo = false) =>
    `<div class="campo${largo ? " largo" : ""}"><div class="rot">${rotulo}</div><div class="val">${valor ? escapar(valor) : "&nbsp;"}</div></div>`;

  const secoes = SECOES_ANAMNESE.map((secao) => {
    const linhas = perguntasPara(paciente?.sexo, secao)
      .map((pergunta) => {
        const resposta = respostas[pergunta.id];
        const detalhe = detalhes[pergunta.id];
        const destaque = resposta === "sim" && pergunta.alerta && pergunta.alerta.nivel !== "info" ? ` style="color:${COR_NIVEL[pergunta.alerta.nivel]};font-weight:600"` : "";
        return `<tr>
          <td${destaque}>${escapar(pergunta.texto)}${
            resposta === "sim" && detalhe
              ? `<div class="det">${escapar(detalhe)}</div>`
              : pergunta.detalhe && emBranco
                ? `<div class="det linha">${escapar(pergunta.detalhe)} ____________________________</div>`
                : ""
          }</td>
          <td class="sn">${caixa(resposta === "sim")} Sim</td>
          <td class="sn">${caixa(resposta === "nao")} Não</td>
        </tr>`;
      })
      .join("");
    return `<section class="sec"><h3>${escapar(secao.titulo)}</h3><table>${linhas}</table></section>`;
  }).join("");

  const blocoAlertas =
    alertas.length > 0
      ? `<div class="alertas"><div class="alertas-tit">⚠ Atenção no atendimento</div>${alertas
          .map(
            (alerta) =>
              `<div class="alerta"><b style="color:${COR_NIVEL[alerta.nivel]}">${ESTILO_NIVEL[alerta.nivel].rotulo} · ${escapar(alerta.rotulo)}</b>${
                alerta.detalhe ? ` — ${escapar(alerta.detalhe)}` : ""
              }<span> ${escapar(alerta.nota)}</span></div>`,
          )
          .join("")}</div>`
      : "";

  const hoje = new Date().toLocaleDateString("pt-BR");

  return `<article class="folha">
    <header>
      <div>
        <div class="marca">${escapar(assinatura.clinica || "SystemOdont")}</div>
        <div class="sub">Ficha de anamnese${emBranco ? " — preencha com atenção" : ""}</div>
      </div>
      <div class="data">${ficha.atualizadaEm ? `Atualizada em ${ficha.atualizadaEm.toLocaleDateString("pt-BR")}` : `Data: ${emBranco ? "____/____/______" : hoje}`}</div>
    </header>

    <div class="grade">
      ${campo("Paciente", nome, true)}
      ${campo("Nascimento", paciente?.nascimento ? `${isoParaDataBr(paciente.nascimento)}${idade !== null ? ` (${idade} anos)` : ""}` : "")}
      ${campo("CPF", paciente?.cpf ?? "")}
      ${campo("Telefone", paciente?.telefone ?? "")}
      ${campo("Pressão arterial", ficha.pressaoArterial ?? "")}
      ${campo("Última ida ao dentista", ficha.ultimaConsulta ?? "")}
      ${campo("Queixa principal (o que trouxe o paciente)", ficha.queixaPrincipal ?? "", true)}
    </div>

    ${blocoAlertas}

    <div class="colunas">${secoes}</div>

    <div class="obs"><div class="rot">Observações</div><div class="obs-txt">${ficha.observacoes ? escapar(ficha.observacoes) : "&nbsp;<br/>&nbsp;"}</div></div>

    <p class="decl">Declaro que as informações acima são verdadeiras e que avisarei o(a) dentista sobre qualquer mudança no meu estado de saúde.</p>

    <div class="assin">
      <div><span></span>Paciente ou responsável</div>
      <div><span></span>${escapar(assinatura.profissional || "Cirurgião(ã)-dentista")}${assinatura.cro ? ` · CRO ${escapar(assinatura.cro)}` : ""}</div>
    </div>
  </article>`;
}

const ESTILO = `
  @page { size: A4; margin: 12mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: "Segoe UI", system-ui, -apple-system, Roboto, sans-serif; color: #0f172a; font-size: 10.5px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .folha { page-break-after: always; }
  .folha:last-child { page-break-after: auto; }
  header { display: flex; justify-content: space-between; align-items: flex-end; border-bottom: 2px solid #b8892b; padding-bottom: 8px; margin-bottom: 10px; }
  .marca { font-size: 18px; font-weight: 800; letter-spacing: -0.02em; }
  .sub { font-size: 10px; text-transform: uppercase; letter-spacing: .16em; color: #b8892b; font-weight: 700; margin-top: 2px; }
  .data { font-size: 10px; color: #64748b; }
  .grade { display: grid; grid-template-columns: repeat(4, 1fr); gap: 6px 10px; margin-bottom: 10px; }
  .campo { border-bottom: 1px solid #cbd5e1; padding-bottom: 3px; }
  .campo.largo { grid-column: span 2; }
  .rot { font-size: 8px; text-transform: uppercase; letter-spacing: .12em; color: #64748b; font-weight: 700; }
  .val { font-size: 11px; font-weight: 600; min-height: 14px; margin-top: 1px; }
  .alertas { border: 1.5px solid #fca5a5; background: #fef2f2; border-radius: 8px; padding: 8px 10px; margin-bottom: 10px; }
  .alertas-tit { font-weight: 800; color: #b91c1c; font-size: 10px; text-transform: uppercase; letter-spacing: .12em; margin-bottom: 4px; }
  .alerta { margin-top: 2px; line-height: 1.45; }
  .alerta span { color: #475569; }
  .colunas { column-count: 2; column-gap: 14px; }
  .sec { break-inside: avoid; margin-bottom: 10px; }
  .sec h3 { font-size: 9px; text-transform: uppercase; letter-spacing: .14em; color: #fff; background: #0f172a; padding: 4px 8px; border-radius: 4px; }
  table { width: 100%; border-collapse: collapse; }
  td { padding: 3.5px 4px; border-bottom: 1px solid #e2e8f0; vertical-align: top; line-height: 1.35; }
  td.sn { width: 40px; white-space: nowrap; color: #475569; }
  .cx { display: inline-grid; place-items: center; width: 10px; height: 10px; border: 1px solid #64748b; border-radius: 2px; font-size: 8px; line-height: 1; vertical-align: -1px; margin-right: 2px; }
  .cx.on { background: #0f172a; border-color: #0f172a; color: #fff; }
  .det { color: #475569; font-weight: 400; font-size: 9.5px; margin-top: 1px; }
  .det.linha { color: #94a3b8; }
  .obs { border: 1px solid #cbd5e1; border-radius: 6px; padding: 6px 8px; margin-top: 4px; }
  .obs-txt { white-space: pre-line; margin-top: 2px; min-height: 26px; }
  .decl { margin-top: 10px; font-size: 9.5px; color: #475569; font-style: italic; }
  .assin { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 34px; text-align: center; font-size: 9.5px; color: #475569; }
  .assin span { display: block; border-top: 1px solid #0f172a; margin-bottom: 3px; }
`;

/** Abre a janela de impressão com uma ou várias fichas. */
export function imprimirAnamneses(fichas: FichaParaImprimir[], assinatura: Assinatura) {
  if (fichas.length === 0) return;
  notificar.info("Abrindo a impressão", { id: "impressao", icone: Printer, duracao: 4000, descricao: fichas.length === 1 ? "Ficha de anamnese" : `${fichas.length} fichas de anamnese` });
  const titulo = fichas.length === 1 ? `Anamnese - ${fichas[0]!.paciente?.nome ?? fichas[0]!.pacienteNome ?? "em branco"}` : "Anamneses";
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"/><title>${escapar(titulo)}</title><style>${ESTILO}</style></head><body>${fichas
    .map((ficha) => pagina(ficha, assinatura))
    .join("")}</body></html>`;

  const quadro = document.createElement("iframe");
  quadro.setAttribute("aria-hidden", "true");
  quadro.className = "pointer-events-none fixed top-0 left-0 size-0 opacity-0";
  document.body.appendChild(quadro);

  const documento = quadro.contentDocument;
  if (!documento || !quadro.contentWindow) {
    quadro.remove();
    return;
  }
  documento.open();
  documento.write(html);
  documento.close();

  // Espera a fonte e o layout ficarem prontos antes de imprimir
  window.setTimeout(() => {
    quadro.contentWindow?.focus();
    quadro.contentWindow?.print();
    // Remove depois (o diálogo de impressão bloqueia até fechar)
    window.setTimeout(() => quadro.remove(), 1000);
  }, 250);
}
