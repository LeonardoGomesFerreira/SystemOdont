/**
 * O orçamento "para fora": folha A4 para imprimir/salvar em PDF
 * e o texto para mandar pelo WhatsApp.
 *
 * A impressão usa um <iframe> escondido (funciona no navegador e no app
 * desktop). Para PDF: na janela de impressão escolha "Salvar como PDF".
 */
import { calcularTotais, FORMA_POR_ID, SITUACOES, textoPagamento, type Desconto, type ItemOrcamento, type Pagamento, type SituacaoOrcamento } from "@/constants/orcamentos";
import { isoParaDataBr } from "@/utils/brasil";
import { Printer } from "lucide-react";
import { formatarReais } from "@/utils/dinheiro";
import { notificar } from "@/utils/notificar";
import { enderecoDaClinica, nomeComTratamento, profissaoDe, type EstadoPerfil } from "@/stores/perfil.store";

export interface DocumentoOrcamento {
  numero: string;
  criadoEm: Date | null;
  validade: string;
  situacao: SituacaoOrcamento;
  paciente: { nome: string; cpf: string; telefone: string; email: string };
  itens: ItemOrcamento[];
  desconto: Desconto;
  pagamento: Pagamento;
  observacoes: string;
}

export interface Assinatura {
  clinica: string;
  profissional: string;
  cro: string;
  especialidade: string;
  email: string;
  /** Dados da clínica (Configurações → Clínica). */
  logo?: string | null;
  cnpj?: string;
  telefone?: string;
  endereco?: string;
  /** "Cirurgiã-Dentista" / "Cirurgião-Dentista". */
  profissao?: string;
  /** Para "Cidade/UF, 30 de novembro de 2026" nos documentos. */
  cidade?: string;
  uf?: string;
}

/** Monta a assinatura do documento a partir do perfil e da clínica. */
export function assinaturaDoPerfil(perfil: EstadoPerfil): Assinatura {
  const clinica = perfil.dadosClinica;
  // Quem gera o documento não tem CRO (ex.: recepção)? Sai no nome do dentista responsável.
  const assina = !perfil.cro.trim() && perfil.responsavel.cro.trim() ? perfil.responsavel : perfil;
  return {
    clinica: perfil.clinica,
    profissional: nomeComTratamento(assina.tratamento, assina.nome),
    profissao: profissaoDe(assina.tratamento, assina.nome),
    cro: assina.cro,
    especialidade: assina.especialidade,
    email: clinica.email || perfil.email,
    logo: clinica.logo,
    cnpj: clinica.cnpj,
    telefone: [clinica.telefone, clinica.whatsapp && clinica.whatsapp !== clinica.telefone ? `WhatsApp ${clinica.whatsapp}` : ""].filter(Boolean).join(" · "),
    endereco: enderecoDaClinica(clinica),
    cidade: clinica.cidade,
    uf: clinica.uf,
  };
}

const escapar = (texto: string) =>
  texto.replace(/[&<>"']/g, (letra) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[letra]!);

const dataLonga = (data: Date) => data.toLocaleDateString("pt-BR", { day: "2-digit", month: "long", year: "numeric" });

function pagina(orcamento: DocumentoOrcamento, assinatura: Assinatura): string {
  const totais = calcularTotais(orcamento.itens, orcamento.desconto, orcamento.pagamento);
  const { paciente } = orcamento;
  const temDentes = orcamento.itens.some((item) => item.dente !== null);
  const temQuantidade = orcamento.itens.some((item) => item.quantidade > 1);
  const clinica = assinatura.clinica || assinatura.profissional || "Clínica odontológica";
  const responsavel = [assinatura.profissional, assinatura.cro && `CRO ${assinatura.cro}`].filter(Boolean).join(" · ");
  const situacao = SITUACOES[orcamento.situacao];
  const selo = orcamento.situacao === "pendente" ? "" : `<span class="selo s-${orcamento.situacao}">${situacao.rotulo}</span>`;

  const linhas = orcamento.itens
    .map(
      (item, indice) => `<tr>
        <td class="n">${indice + 1}</td>
        <td>${escapar(item.descricao || "Item")}</td>
        ${temDentes ? `<td class="c">${item.dente ?? "—"}</td>` : ""}
        ${temQuantidade ? `<td class="c">${item.quantidade}</td><td class="r m">${formatarReais(item.valorCentavos)}</td>` : ""}
        <td class="r b">${formatarReais(item.valorCentavos * item.quantidade)}</td>
      </tr>`,
    )
    .join("");

  const campo = (rotulo: string, valor: string) => (valor ? `<div><div class="rot">${rotulo}</div><div class="val">${escapar(valor)}</div></div>` : "");

  return `<section class="folha">
  <header>
    <div class="ident">
      ${assinatura.logo ? `<img class="logo" src="${assinatura.logo}" alt=""/>` : ""}
      <div>
      <div class="marca">${escapar(clinica)}</div>
      <div class="sub">${escapar([responsavel, assinatura.especialidade].filter(Boolean).join(" · "))}</div>
      ${assinatura.cnpj || assinatura.telefone ? `<div class="sub">${escapar([assinatura.cnpj && `CNPJ ${assinatura.cnpj}`, assinatura.telefone].filter(Boolean).join(" · "))}</div>` : ""}
      ${assinatura.endereco || assinatura.email ? `<div class="sub">${escapar([assinatura.endereco, assinatura.email].filter(Boolean).join(" · "))}</div>` : ""}
      </div>
    </div>
    <div class="dir">
      <div class="tag">ORÇAMENTO ${selo}</div>
      <div class="num">Nº ${escapar(orcamento.numero)}</div>
      <div class="sub">Emitido em ${dataLonga(orcamento.criadoEm ?? new Date())}</div>
    </div>
  </header>
  <div class="faixa"></div>

  <div class="paciente">
    ${campo("Paciente", paciente.nome)}
    ${campo("CPF", paciente.cpf)}
    ${campo("Telefone", paciente.telefone)}
    ${campo("E-mail", paciente.email)}
  </div>

  <h2>Plano de tratamento</h2>
  <table>
    <thead><tr>
      <th class="n">#</th><th>Procedimento</th>
      ${temDentes ? '<th class="c">Dente</th>' : ""}
      ${temQuantidade ? '<th class="c">Qtd.</th><th class="r">Unitário</th>' : ""}
      <th class="r">Valor</th>
    </tr></thead>
    <tbody>${linhas}</tbody>
  </table>

  <div class="baixo">
    <div class="pag">
      <div class="rot">Forma de pagamento</div>
      <div class="val">${escapar(textoPagamento(orcamento.pagamento, totais, formatarReais))}</div>
      ${orcamento.validade ? `<div class="rot topo">Validade</div><div class="val">Até ${isoParaDataBr(orcamento.validade)}</div>` : ""}
    </div>
    <div class="totais">
      <div class="lin"><span>Subtotal (${totais.quantidade} ${totais.quantidade === 1 ? "item" : "itens"})</span><span>${formatarReais(totais.subtotal)}</span></div>
      ${totais.desconto > 0 ? `<div class="lin desc"><span>Desconto${orcamento.desconto.tipo === "percentual" ? ` (${orcamento.desconto.valor}%)` : ""}</span><span>− ${formatarReais(totais.desconto)}</span></div>` : ""}
      <div class="total"><span>TOTAL</span><span>${formatarReais(totais.total)}</span></div>
    </div>
  </div>

  ${orcamento.observacoes ? `<div class="obs"><div class="rot">Observações</div><div class="obs-txt">${escapar(orcamento.observacoes)}</div></div>` : ""}

  <p class="aceite">Declaro que fui informado(a) sobre o tratamento proposto, seus valores e condições de pagamento, e estou de acordo com este orçamento.</p>
  <div class="assin">
    <div><span></span>${escapar(paciente.nome)}<br/>Paciente</div>
    <div><span></span>${escapar(assinatura.profissional || clinica)}<br/>${escapar(assinatura.cro ? `CRO ${assinatura.cro}` : "Responsável")}</div>
  </div>
  <footer>Local e data: ______________________________, ____/____/________</footer>
</section>`;
}

const ESTILO = `
  @page { size: A4; margin: 14mm; }
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body { font-family: "Segoe UI", system-ui, -apple-system, Roboto, Arial, sans-serif; color: #0f172a; font-size: 11.5px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
  .folha { page-break-after: always; }
  .folha:last-child { page-break-after: auto; }
  header { display: flex; justify-content: space-between; align-items: flex-start; gap: 24px; padding: 18px 22px; border-radius: 12px; background: #0b1220; color: #fff; }
  .ident { display: flex; align-items: center; gap: 14px; }
  .logo { height: 46px; max-width: 120px; object-fit: contain; }
  .marca { font-size: 20px; font-weight: 800; letter-spacing: -0.02em; }
  .sub { color: #94a3b8; font-size: 10.5px; margin-top: 3px; }
  .dir { text-align: right; }
  .tag { display: inline-flex; align-items: center; gap: 8px; font-size: 10px; font-weight: 800; letter-spacing: 0.22em; color: #e8b949; }
  .num { font-size: 15px; font-weight: 800; margin-top: 4px; font-variant-numeric: tabular-nums; }
  .selo { letter-spacing: 0.06em; border-radius: 999px; padding: 2px 8px; font-size: 9.5px; }
  .s-aprovado, .s-concluido { background: #16a34a; color: #fff; }
  .s-analise { background: #0891b2; color: #fff; }
  .s-recusado { background: #dc2626; color: #fff; }
  .s-vencido { background: #64748b; color: #fff; }
  .faixa { height: 3px; margin: 10px 0 16px; border-radius: 3px; background: linear-gradient(90deg, #e8b949, #b8862b 60%, transparent); }
  .paciente { display: grid; grid-template-columns: 2fr 1fr 1fr; gap: 10px 18px; padding: 12px 16px; border: 1px solid #e2e8f0; border-radius: 10px; background: #f8fafc; }
  .paciente > div:nth-child(4) { grid-column: 1 / -1; }
  .rot { font-size: 8.5px; font-weight: 700; letter-spacing: 0.14em; text-transform: uppercase; color: #94a3b8; }
  .rot.topo { margin-top: 10px; }
  .val { font-size: 12px; font-weight: 600; margin-top: 2px; }
  h2 { font-size: 9.5px; font-weight: 800; letter-spacing: 0.16em; text-transform: uppercase; color: #64748b; margin: 18px 0 8px; display: flex; align-items: center; gap: 8px; }
  h2::before { content: ""; width: 3px; height: 12px; border-radius: 2px; background: #e8b949; }
  table { width: 100%; border-collapse: separate; border-spacing: 0; border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden; }
  th { background: #f1f5f9; text-align: left; font-size: 8.5px; font-weight: 800; letter-spacing: 0.12em; text-transform: uppercase; color: #475569; padding: 8px 10px; }
  td { padding: 8px 10px; border-top: 1px solid #f1f5f9; }
  tbody tr:nth-child(even) td { background: #fafbfc; }
  .n { width: 26px; color: #94a3b8; }
  .c { text-align: center; width: 54px; }
  .r { text-align: right; white-space: nowrap; }
  .m { color: #64748b; }
  .b { font-weight: 700; }
  .baixo { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 14px; align-items: start; }
  .pag { border: 1px solid #e2e8f0; border-radius: 10px; padding: 12px 14px; }
  .totais { border: 1px solid #e2e8f0; border-radius: 10px; overflow: hidden; }
  .lin { display: flex; justify-content: space-between; padding: 7px 14px; color: #475569; }
  .lin + .lin { border-top: 1px dashed #e2e8f0; }
  .desc span:last-child { color: #dc2626; font-weight: 700; }
  .total { display: flex; justify-content: space-between; align-items: center; padding: 11px 14px; background: #0b1220; color: #fff; font-weight: 800; }
  .total span:first-child { font-size: 10px; letter-spacing: 0.18em; color: #e8b949; }
  .total span:last-child { font-size: 19px; letter-spacing: -0.02em; }
  .obs { margin-top: 14px; border: 1px solid #fde68a; background: #fffbeb; border-radius: 10px; padding: 10px 14px; }
  .obs-txt { white-space: pre-line; margin-top: 3px; color: #78350f; line-height: 1.6; }
  .aceite { margin-top: 22px; font-size: 10px; color: #475569; font-style: italic; }
  .assin { display: grid; grid-template-columns: 1fr 1fr; gap: 48px; margin-top: 38px; text-align: center; font-size: 10px; color: #475569; }
  .assin span { display: block; border-top: 1px solid #0f172a; margin-bottom: 4px; }
  footer { margin-top: 22px; font-size: 10px; color: #64748b; }
`;

/** Abre a janela de impressão com um ou vários orçamentos (um por página). */
export function imprimirOrcamentos(orcamentos: DocumentoOrcamento[], assinatura: Assinatura) {
  if (orcamentos.length === 0) return;
  notificar.info("Abrindo a impressão", { id: "impressao", icone: Printer, duracao: 4000, descricao: orcamentos.length === 1 ? `Orçamento ${orcamentos[0]!.numero}` : `${orcamentos.length} orçamentos` });
  const titulo = orcamentos.length === 1 ? `Orçamento ${orcamentos[0]!.numero} - ${orcamentos[0]!.paciente.nome}` : "Orçamentos";
  const html = `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"/><title>${escapar(titulo)}</title><style>${ESTILO}</style></head><body>${orcamentos.map((item) => pagina(item, assinatura)).join("")}</body></html>`;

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
  window.setTimeout(() => {
    quadro.contentWindow?.focus();
    quadro.contentWindow?.print();
    window.setTimeout(() => quadro.remove(), 1000);
  }, 250);
}

/** Texto do orçamento para o WhatsApp (com *negrito* do próprio WhatsApp). */
export function mensagemDoOrcamento(orcamento: DocumentoOrcamento, clinica: string): string {
  const totais = calcularTotais(orcamento.itens, orcamento.desconto, orcamento.pagamento);
  const primeiro = orcamento.paciente.nome.trim().split(/\s+/)[0] ?? "";
  const itens = orcamento.itens.map((item) => `• ${item.descricao || "Item"}${item.dente ? ` (dente ${item.dente})` : ""}${item.quantidade > 1 ? ` ×${item.quantidade}` : ""}: ${formatarReais(item.valorCentavos * item.quantidade)}`).join("\n");
  const forma = FORMA_POR_ID.get(orcamento.pagamento.forma);
  return [
    `Olá, ${primeiro}! 😊`,
    "",
    `Segue o seu orçamento${clinica ? ` da ${clinica}` : ""} (nº ${orcamento.numero}):`,
    "",
    itens,
    "",
    totais.desconto > 0 ? `Subtotal: ${formatarReais(totais.subtotal)}\nDesconto: − ${formatarReais(totais.desconto)}` : "",
    `*Total: ${formatarReais(totais.total)}*`,
    forma ? `💳 ${textoPagamento(orcamento.pagamento, totais, formatarReais)}` : "",
    orcamento.validade ? `📅 Válido até ${isoParaDataBr(orcamento.validade)}` : "",
    "",
    "Qualquer dúvida, é só responder por aqui!",
  ]
    .filter((linha, indice, lista) => linha !== "" || (lista[indice - 1] ?? "") !== "")
    .join("\n");
}

/** Mensagem curta que vai junto do PDF do orçamento no WhatsApp. */
export function legendaDoOrcamento(orcamento: DocumentoOrcamento, clinica: string): string {
  const totais = calcularTotais(orcamento.itens, orcamento.desconto, orcamento.pagamento);
  const nome = orcamento.paciente.nome.trim().split(/\s+/)[0] ?? "";
  return `Olá${nome ? `, ${nome}` : ""}! Segue o seu orçamento${clinica ? ` da ${clinica}` : ""} (${orcamento.numero}), no valor de ${formatarReais(totais.total)}${orcamento.validade ? `, válido até ${isoParaDataBr(orcamento.validade)}` : ""}. Qualquer dúvida, é só responder por aqui. 😊`;
}
