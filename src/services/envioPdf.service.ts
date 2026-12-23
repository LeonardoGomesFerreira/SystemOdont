/**
 * Baixar, imprimir e mandar PDFs (orçamento, receita, atestado...) pelo WhatsApp.
 *
 * Envio pelo WhatsApp:
 * - WhatsApp CONECTADO (API oficial, tela do Chat): o PDF vai direto para o
 *   paciente e aparece na conversa do Chat com ✓, ✓✓...
 * - Modo SIMPLES: o PDF é baixado e o WhatsApp do computador abre na conversa
 *   do paciente com a mensagem pronta — é só arrastar o arquivo.
 */
import { collection, doc, serverTimestamp } from "firebase/firestore";
import { getFunctions, httpsCallable } from "firebase/functions";
import { db } from "@/services/firebase/conexao";
import { minhaColecao } from "@/services/firebase/dados";
import { setDoc, writeBatch } from "@/services/firebase/gravacao";
import { telefoneInternacional } from "@/services/whatsapp.service";
import { useConversas } from "@/stores/conversas.store";
import { FileCheck2, Printer } from "lucide-react";
import { abrirLink, linkWhatsApp } from "@/utils/links";
import { notificar } from "@/utils/notificar";

const funcoes = () => getFunctions(db.app, "southamerica-east1");

/** Aviso de que a impressão está abrindo (todo botão de imprimir mostra). */
export function avisarImpressao(descricao = "Escolha a impressora — ou \"Salvar como PDF\".") {
  notificar.info("Abrindo a impressão", { id: "impressao", icone: Printer, duracao: 4000, descricao });
}

/** Salva o PDF na pasta Downloads (e avisa, a não ser que `avisar` seja false). */
export function baixarPdf(pdf: Blob, nome: string, { avisar = true } = {}) {
  if (avisar) notificar.sucesso("PDF salvo em Downloads", { id: "pdf-salvo", icone: FileCheck2, descricao: nome });
  const url = URL.createObjectURL(pdf);
  const link = document.createElement("a");
  link.href = url;
  link.download = nome;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 4000);
}

/** Abre a janela de impressão do PDF (sem sair da tela). */
export function imprimirPdf(pdf: Blob) {
  avisarImpressao();
  const url = URL.createObjectURL(pdf);
  const quadro = document.createElement("iframe");
  quadro.style.cssText = "position:fixed;right:0;bottom:0;width:0;height:0;border:0;opacity:0";
  quadro.src = url;
  quadro.onload = () => {
    window.setTimeout(() => {
      try {
        quadro.contentWindow?.focus();
        quadro.contentWindow?.print();
      } catch {
        // Sem impressão direta: abre o PDF para imprimir de lá
        window.open(url, "_blank");
      }
    }, 300);
  };
  document.body.appendChild(quadro);
  window.setTimeout(() => {
    quadro.remove();
    URL.revokeObjectURL(url);
  }, 120_000);
}

function paraBase64(pdf: Blob): Promise<string> {
  return new Promise((pronto, falhou) => {
    const leitor = new FileReader();
    leitor.onload = () => pronto(String(leitor.result).split(",")[1] ?? "");
    leitor.onerror = () => falhou(leitor.error ?? new Error("Não consegui ler o PDF."));
    leitor.readAsDataURL(pdf);
  });
}

export interface EnvioPdf {
  paciente: { id: string; nome: string; telefone: string };
  pdf: Blob;
  nomeArquivo: string;
  /** Texto que vai junto do PDF. */
  legenda: string;
}

export type ResultadoEnvio = "enviado" | "manual";

/** O WhatsApp oficial está conectado e o paciente falou com a clínica nas últimas 24 h? */
export function podeEnviarDireto(pacienteId: string): { conectado: boolean; janelaAberta: boolean } {
  const { integracao, conversas } = useConversas.getState();
  const conversa = conversas.find((item) => item.id === pacienteId || item.pacienteId === pacienteId);
  return { conectado: integracao.conectado, janelaAberta: Boolean(conversa?.janelaAte && conversa.janelaAte.getTime() > Date.now()) };
}

/** Modo simples: baixa o PDF e abre o WhatsApp do computador na conversa. */
export async function enviarPeloComputador({ paciente, pdf, nomeArquivo, legenda }: EnvioPdf): Promise<ResultadoEnvio> {
  baixarPdf(pdf, nomeArquivo, { avisar: false });
  await abrirLink(linkWhatsApp(paciente.telefone, legenda));
  return "manual";
}

/**
 * Manda o PDF. Com o WhatsApp conectado e a janela de 24 h aberta, vai direto;
 * senão, cai no modo simples (baixa + abre o WhatsApp do computador).
 */
export async function enviarPdfWhatsApp(envio: EnvioPdf, { forcarComputador = false } = {}): Promise<ResultadoEnvio> {
  const { paciente, pdf, nomeArquivo, legenda } = envio;
  if (!paciente.telefone.trim()) throw new Error("Paciente sem telefone no cadastro.");
  const { conectado, janelaAberta } = podeEnviarDireto(paciente.id);
  if (forcarComputador || !conectado || !janelaAberta) return enviarPeloComputador(envio);

  // Conversa do paciente (cria se for a primeira vez) + mensagem com o reloginho
  const conversaRef = doc(minhaColecao("conversas"), paciente.id);
  const mensagemRef = doc(collection(conversaRef, "mensagens"));
  const textoChat = `📄 ${nomeArquivo}${legenda ? `\n${legenda}` : ""}`;
  const lote = writeBatch(db);
  lote.set(conversaRef, { pacienteId: paciente.id, nome: paciente.nome, telefone: telefoneInternacional(paciente.telefone), atualizadaEm: serverTimestamp() }, { merge: true });
  lote.set(mensagemRef, { de: "clinica", texto: textoChat, tipo: "midia", modelo: "", status: "enviando", erro: "", criadaEm: serverTimestamp() });
  lote.set(conversaRef, { ultimaMensagem: { texto: textoChat, de: "clinica", status: "enviando" }, ultimaMensagemId: mensagemRef.id }, { merge: true });
  await lote.commit();

  try {
    await httpsCallable(funcoes(), "enviarDocumentoWhatsApp")({
      conversaId: conversaRef.id,
      mensagemId: mensagemRef.id,
      nomeArquivo,
      legenda,
      pdfBase64: await paraBase64(pdf),
    });
    return "enviado";
  } catch (erro) {
    await setDoc(mensagemRef, { status: "falhou", erro: erro instanceof Error ? erro.message : "Não foi possível enviar" }, { merge: true }).catch(() => undefined);
    throw erro;
  }
}
