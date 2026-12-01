/**
 * Servidor do SystemOdont: WhatsApp Business (API oficial da Meta / Cloud API).
 *
 * Por que existe: o TOKEN da Meta dá acesso total ao número da clínica.
 * Ele não pode ficar no app (qualquer um extrairia). Fica só aqui, no servidor.
 *
 * Funções:
 *   conectarWhatsApp     → confere o token na Meta e guarda (protegido)
 *   desconectarWhatsApp  → apaga o token
 *   enviarWhatsApp       → envia texto ou modelo aprovado
 *   lerWhatsApp          → marca como lida (✓✓ azul para o paciente)
 *   modelosWhatsApp      → lista os modelos aprovados
 *   enviarDocumentoWhatsApp → manda PDF (orçamento, receita, atestado...)
 *   webhookWhatsApp      → a Meta chama aqui quando chega mensagem ou muda status
 *
 * Coleções só do servidor (as regras do Firestore bloqueiam o app):
 *   whatsappSegredos/{uid}            → token, phoneNumberId, wabaId
 *   whatsappNumeros/{phoneNumberId}   → { uid }  (de quem é o número)
 *   whatsappMensagens/{wamid}         → { uid, conversaId, mensagemId }
 */
import { createHmac, timingSafeEqual } from "node:crypto";
import { initializeApp } from "firebase-admin/app";
import { FieldValue, getFirestore, Timestamp, type DocumentReference } from "firebase-admin/firestore";
import { setGlobalOptions } from "firebase-functions/v2";
import { HttpsError, onCall, onRequest, type CallableRequest } from "firebase-functions/v2/https";
import { defineSecret } from "firebase-functions/params";
import { logger } from "firebase-functions";

setGlobalOptions({ region: "southamerica-east1", maxInstances: 10 });
initializeApp();
const db = getFirestore();

/** Definidos com: firebase functions:secrets:set NOME */
const VERIFY_TOKEN = defineSecret("WHATSAPP_VERIFY_TOKEN");
const APP_SECRET = defineSecret("WHATSAPP_APP_SECRET");

const GRAPH = "https://graph.facebook.com/v23.0";
const JANELA_MS = 24 * 60 * 60 * 1000;

/* ------------------------------------------------------------------ */
/* Ajudantes                                                           */
/* ------------------------------------------------------------------ */

interface Segredo {
  token: string;
  phoneNumberId: string;
  wabaId: string;
}

type Status = "enviando" | "enviada" | "entregue" | "lida" | "falhou" | "manual";
const ORDEM: Record<string, number> = { enviando: 0, manual: 0, enviada: 1, entregue: 2, lida: 3, falhou: 4 };

function exigirLogin(req: CallableRequest): string {
  if (!req.auth?.uid) throw new HttpsError("unauthenticated", "Entre na sua conta de novo.");
  return req.auth.uid;
}

const texto = (valor: unknown, limite = 4096) => (typeof valor === "string" ? valor.trim().slice(0, limite) : "");
const conversaRef = (uid: string, conversaId: string) => db.doc(`usuarios/${uid}/conversas/${conversaId}`);

async function segredoDe(uid: string): Promise<Segredo> {
  const documento = await db.doc(`whatsappSegredos/${uid}`).get();
  const dados = documento.data() as Segredo | undefined;
  if (!dados?.token) throw new HttpsError("failed-precondition", "O WhatsApp não está conectado. Conecte na tela do Chat.");
  return dados;
}

/** Mensagens da Meta traduzidas para algo que a recepção entende. */
function traduzirErro(codigo: number | undefined, original: string): string {
  switch (codigo) {
    case 131047:
      return "Passaram 24 h da última mensagem do paciente. Envie um modelo aprovado.";
    case 131026:
      return "Esse número não recebe mensagens (pode não ter WhatsApp).";
    case 131030:
      return "Número de teste: adicione este telefone na lista de destinatários do app na Meta.";
    case 131056:
      return "Muitas mensagens seguidas para este paciente. Espere um pouco.";
    case 132000:
    case 132012:
      return "As variáveis do modelo não batem com o cadastrado na Meta.";
    case 132001:
      return "Esse modelo não existe ou ainda não foi aprovado nesse idioma.";
    case 190:
      return "O token da Meta expirou ou foi revogado. Conecte de novo com um token permanente.";
    case 131031:
      return "A conta do WhatsApp Business está bloqueada. Veja no Gerenciador do WhatsApp.";
    case 131042:
      return "Falta configurar a forma de pagamento na conta do WhatsApp Business.";
    default:
      return original || "A Meta recusou a mensagem.";
  }
}

class ErroMeta extends Error {
  constructor(
    mensagem: string,
    readonly codigo?: number,
  ) {
    super(mensagem);
  }
}

/** Chamada à API da Meta (Graph API). */
async function graph<T>(caminho: string, token: string, corpo?: unknown): Promise<T> {
  const resposta = await fetch(`${GRAPH}/${caminho}`, {
    method: corpo === undefined ? "GET" : "POST",
    headers: { Authorization: `Bearer ${token}`, ...(corpo === undefined ? {} : { "Content-Type": "application/json" }) },
    body: corpo === undefined ? undefined : JSON.stringify(corpo),
  });
  const dados = (await resposta.json().catch(() => ({}))) as { error?: { message?: string; code?: number; error_data?: { details?: string } } };
  if (!resposta.ok || dados.error) {
    const codigo = dados.error?.code;
    const original = dados.error?.error_data?.details || dados.error?.message || `HTTP ${resposta.status}`;
    throw new ErroMeta(traduzirErro(codigo, original), codigo);
  }
  return dados as T;
}

/** Celular brasileiro: o WhatsApp às vezes manda sem o 9. Compara DDD + 8 últimos dígitos. */
function chaveDoTelefone(numero: string): string {
  let digitos = numero.replace(/\D/g, "");
  if (digitos.startsWith("55") && digitos.length >= 12) digitos = digitos.slice(2);
  if (digitos.length < 10) return digitos;
  return digitos.slice(0, 2) + digitos.slice(-8);
}

/* ------------------------------------------------------------------ */
/* Conectar / desconectar                                              */
/* ------------------------------------------------------------------ */

export const conectarWhatsApp = onCall(async (req) => {
  const uid = exigirLogin(req);
  const token = texto(req.data?.token, 1000);
  const phoneNumberId = texto(req.data?.phoneNumberId, 40).replace(/\D/g, "");
  const wabaId = texto(req.data?.wabaId, 40).replace(/\D/g, "");
  if (!token || !phoneNumberId || !wabaId) throw new HttpsError("invalid-argument", "Preencha o Phone Number ID, o WABA ID e o token.");

  // O número já é de outra conta do SystemOdont?
  const dono = await db.doc(`whatsappNumeros/${phoneNumberId}`).get();
  if (dono.exists && dono.get("uid") !== uid) throw new HttpsError("already-exists", "Esse número já está conectado em outra conta.");

  let numero: { display_phone_number?: string; verified_name?: string };
  try {
    numero = await graph(`${phoneNumberId}?fields=display_phone_number,verified_name`, token);
  } catch (erro) {
    throw new HttpsError("permission-denied", erro instanceof ErroMeta ? erro.message : "Não consegui falar com a Meta. Confira o token e o Phone Number ID.");
  }

  // Inscreve o app na conta para a Meta mandar as mensagens recebidas ao webhook
  try {
    await graph(`${wabaId}/subscribed_apps`, token, {});
  } catch (erro) {
    throw new HttpsError("permission-denied", `O token não tem acesso à conta (WABA ID). ${erro instanceof Error ? erro.message : ""}`.trim());
  }

  // Trocou de número: libera o antigo
  const anterior = (await db.doc(`whatsappSegredos/${uid}`).get()).data() as Segredo | undefined;

  const integracao = {
    conectado: true,
    numero: numero.display_phone_number ?? "",
    nomeVerificado: numero.verified_name ?? "",
    phoneNumberId,
    wabaId,
    conectadoEm: FieldValue.serverTimestamp(),
  };
  const lote = db.batch();
  if (anterior && anterior.phoneNumberId !== phoneNumberId) lote.delete(db.doc(`whatsappNumeros/${anterior.phoneNumberId}`));
  lote.set(db.doc(`whatsappSegredos/${uid}`), { token, phoneNumberId, wabaId, atualizadoEm: FieldValue.serverTimestamp() });
  lote.set(db.doc(`whatsappNumeros/${phoneNumberId}`), { uid });
  lote.set(db.doc(`usuarios/${uid}/integracoes/whatsapp`), integracao);
  await lote.commit();

  const { conectadoEm: _, ...resposta } = integracao;
  return resposta;
});

export const desconectarWhatsApp = onCall(async (req) => {
  const uid = exigirLogin(req);
  const anterior = (await db.doc(`whatsappSegredos/${uid}`).get()).data() as Segredo | undefined;
  const lote = db.batch();
  if (anterior?.phoneNumberId) lote.delete(db.doc(`whatsappNumeros/${anterior.phoneNumberId}`));
  lote.delete(db.doc(`whatsappSegredos/${uid}`));
  lote.set(db.doc(`usuarios/${uid}/integracoes/whatsapp`), { conectado: false, numero: "", nomeVerificado: "", phoneNumberId: "", wabaId: "" });
  await lote.commit();
  return { ok: true };
});

/* ------------------------------------------------------------------ */
/* Enviar                                                              */
/* ------------------------------------------------------------------ */

interface ModeloEnvio {
  nome: string;
  idioma: string;
  parametros: string[];
}

export const enviarWhatsApp = onCall(async (req) => {
  const uid = exigirLogin(req);
  const conversaId = texto(req.data?.conversaId, 200);
  const mensagemId = texto(req.data?.mensagemId, 200);
  const modeloBruto = req.data?.modelo as ModeloEnvio | null | undefined;
  if (!conversaId || !mensagemId || conversaId.includes("/") || mensagemId.includes("/")) throw new HttpsError("invalid-argument", "Mensagem inválida.");

  const segredo = await segredoDe(uid);
  const refConversa = conversaRef(uid, conversaId);
  const refMensagem = refConversa.collection("mensagens").doc(mensagemId);
  const [conversa, mensagem] = await Promise.all([refConversa.get(), refMensagem.get()]);
  if (!conversa.exists || !mensagem.exists) throw new HttpsError("not-found", "Conversa ou mensagem não encontrada.");

  const para = texto(conversa.get("waId"), 20) || texto(conversa.get("telefone"), 20);
  if (!para) return falhar(refMensagem, "Paciente sem telefone.");

  // Modelo: o que veio agora (envio) ou o que ficou salvo na mensagem (reenvio)
  const modelo: ModeloEnvio | null =
    modeloBruto && typeof modeloBruto.nome === "string"
      ? { nome: texto(modeloBruto.nome, 512), idioma: texto(modeloBruto.idioma, 20) || "pt_BR", parametros: (Array.isArray(modeloBruto.parametros) ? modeloBruto.parametros : []).map((valor) => texto(valor, 1024)) }
      : (mensagem.get("envioModelo") as ModeloEnvio | undefined) ?? null;

  if (!modelo) {
    const janela = conversa.get("janelaAte") as Timestamp | undefined;
    if (!janela || janela.toMillis() < Date.now()) return falhar(refMensagem, traduzirErro(131047, ""));
  }

  const corpo = modelo
    ? {
        messaging_product: "whatsapp",
        to: para,
        type: "template",
        template: {
          name: modelo.nome,
          language: { code: modelo.idioma },
          ...(modelo.parametros.length > 0 ? { components: [{ type: "body", parameters: modelo.parametros.map((valor) => ({ type: "text", text: valor })) }] } : {}),
        },
      }
    : { messaging_product: "whatsapp", to: para, type: "text", text: { body: texto(mensagem.get("texto")), preview_url: true } };

  try {
    const resposta = await graph<{ messages?: { id: string }[] }>(`${segredo.phoneNumberId}/messages`, segredo.token, corpo);
    const wamid = resposta.messages?.[0]?.id;
    if (!wamid) throw new ErroMeta("A Meta não confirmou o envio.");

    const lote = db.batch();
    lote.update(refMensagem, { status: "enviada" satisfies Status, wamid, erro: "", ...(modelo ? { envioModelo: modelo } : {}) });
    lote.set(db.doc(`whatsappMensagens/${wamid}`), { uid, conversaId, mensagemId, criadoEm: FieldValue.serverTimestamp() });
    if (conversa.get("ultimaMensagemId") === mensagemId) lote.update(refConversa, { "ultimaMensagem.status": "enviada" });
    await lote.commit();
    return { wamid };
  } catch (erro) {
    logger.warn("Falha ao enviar", { uid, conversaId, erro: String(erro) });
    return falhar(refMensagem, erro instanceof Error ? erro.message : "Não foi possível enviar.", modelo);
  }
});

async function falhar(refMensagem: DocumentReference, motivo: string, modelo?: ModeloEnvio | null): Promise<never> {
  await refMensagem.update({ status: "falhou" satisfies Status, erro: motivo, ...(modelo ? { envioModelo: modelo } : {}) }).catch(() => undefined);
  throw new HttpsError("failed-precondition", motivo);
}

/* ------------------------------------------------------------------ */
/* Marcar como lida                                                    */
/* ------------------------------------------------------------------ */

export const lerWhatsApp = onCall(async (req) => {
  const uid = exigirLogin(req);
  const conversaId = texto(req.data?.conversaId, 200);
  if (!conversaId || conversaId.includes("/")) throw new HttpsError("invalid-argument", "Conversa inválida.");
  const segredo = await segredoDe(uid);
  const conversa = await conversaRef(uid, conversaId).get();
  const wamid = texto(conversa.get("ultimaRecebidaWamid"), 200);
  if (!wamid) return { ok: false };
  await graph(`${segredo.phoneNumberId}/messages`, segredo.token, { messaging_product: "whatsapp", status: "read", message_id: wamid }).catch((erro: unknown) =>
    logger.info("Não marcou como lida", String(erro)),
  );
  return { ok: true };
});

/* ------------------------------------------------------------------ */
/* Modelos aprovados                                                   */
/* ------------------------------------------------------------------ */

interface ModeloMeta {
  name: string;
  language: string;
  category: string;
  status: string;
  components?: { type: string; format?: string; text?: string }[];
}

export const modelosWhatsApp = onCall(async (req) => {
  const uid = exigirLogin(req);
  const segredo = await segredoDe(uid);
  let resposta: { data?: ModeloMeta[] };
  try {
    resposta = await graph(`${segredo.wabaId}/message_templates?fields=name,language,category,status,components&limit=200`, segredo.token);
  } catch (erro) {
    throw new HttpsError("unavailable", erro instanceof Error ? erro.message : "Não consegui buscar os modelos.");
  }
  return (resposta.data ?? [])
    .filter((modelo) => modelo.status === "APPROVED")
    .filter((modelo) => {
      // Só modelos de texto (cabeçalho com imagem/vídeo ou com variável ainda não são suportados aqui)
      const cabecalho = modelo.components?.find((parte) => parte.type === "HEADER");
      return !cabecalho || (cabecalho.format === "TEXT" && !/\{\{/.test(cabecalho.text ?? ""));
    })
    .map((modelo) => {
      const corpo = modelo.components?.find((parte) => parte.type === "BODY")?.text ?? "";
      const variaveis = new Set(corpo.match(/\{\{\d+\}\}/g) ?? []).size;
      return { nome: modelo.name, idioma: modelo.language, categoria: modelo.category, corpo, variaveis };
    });
});

/* ------------------------------------------------------------------ */
/* Webhook: a Meta chama aqui                                          */
/* ------------------------------------------------------------------ */

interface MensagemRecebida {
  from: string;
  id: string;
  timestamp: string;
  type: string;
  text?: { body?: string };
  button?: { text?: string };
  interactive?: { button_reply?: { title?: string }; list_reply?: { title?: string } };
  image?: { caption?: string };
  video?: { caption?: string };
  document?: { caption?: string; filename?: string };
  reaction?: { emoji?: string };
  location?: { name?: string; address?: string };
}

interface StatusRecebido {
  id: string;
  status: "sent" | "delivered" | "read" | "failed";
  errors?: { code?: number; title?: string; message?: string; error_data?: { details?: string } }[];
}

interface Mudanca {
  field?: string;
  value?: {
    metadata?: { phone_number_id?: string };
    contacts?: { wa_id?: string; profile?: { name?: string } }[];
    messages?: MensagemRecebida[];
    statuses?: StatusRecebido[];
  };
}

/** Converte qualquer tipo de mensagem em texto para mostrar no chat. */
function textoDaMensagem(mensagem: MensagemRecebida): { texto: string; tipo: "texto" | "midia" } {
  switch (mensagem.type) {
    case "text":
      return { texto: mensagem.text?.body ?? "", tipo: "texto" };
    case "button":
      return { texto: mensagem.button?.text ?? "", tipo: "texto" };
    case "interactive":
      return { texto: mensagem.interactive?.button_reply?.title ?? mensagem.interactive?.list_reply?.title ?? "", tipo: "texto" };
    case "image":
      return { texto: `📷 Foto${mensagem.image?.caption ? `\n${mensagem.image.caption}` : ""}`, tipo: "midia" };
    case "video":
      return { texto: `🎬 Vídeo${mensagem.video?.caption ? `\n${mensagem.video.caption}` : ""}`, tipo: "midia" };
    case "audio":
      return { texto: "🎤 Áudio (ouça no celular)", tipo: "midia" };
    case "document":
      return { texto: `📄 ${mensagem.document?.filename ?? "Documento"}${mensagem.document?.caption ? `\n${mensagem.document.caption}` : ""}`, tipo: "midia" };
    case "sticker":
      return { texto: "💟 Figurinha", tipo: "midia" };
    case "location":
      return { texto: `📍 ${[mensagem.location?.name, mensagem.location?.address].filter(Boolean).join(" · ") || "Localização"}`, tipo: "midia" };
    case "reaction":
      return { texto: `Reagiu ${mensagem.reaction?.emoji ?? ""}`.trim(), tipo: "texto" };
    default:
      return { texto: "Mensagem não suportada (veja no celular)", tipo: "midia" };
  }
}

/** Acha (ou cria) a conversa de quem mandou: pelo waId, pelo telefone ou pelo cadastro de pacientes. */
async function conversaDoRemetente(uid: string, waId: string, nomePerfil: string): Promise<{ id: string; novo: Record<string, unknown> }> {
  const conversas = db.collection(`usuarios/${uid}/conversas`);
  const porWaId = await conversas.where("waId", "==", waId).limit(1).get();
  if (!porWaId.empty) return { id: porWaId.docs[0]!.id, novo: {} };

  const chave = chaveDoTelefone(waId);
  const todas = await conversas.select("telefone").get();
  const existente = todas.docs.find((documento) => chaveDoTelefone(String(documento.get("telefone") ?? "")) === chave);
  if (existente) return { id: existente.id, novo: {} };

  const pacientes = await db.collection(`usuarios/${uid}/pacientes`).select("nome", "telefone", "responsavelTelefone").get();
  const paciente = pacientes.docs.find(
    (documento) => chaveDoTelefone(String(documento.get("telefone") ?? "")) === chave || chaveDoTelefone(String(documento.get("responsavelTelefone") ?? "")) === chave,
  );
  if (paciente) return { id: paciente.id, novo: { pacienteId: paciente.id, nome: String(paciente.get("nome") ?? nomePerfil), telefone: waId } };

  return { id: `wa_${waId}`, novo: { pacienteId: null, nome: nomePerfil || `+${waId}`, telefone: waId } };
}

async function receberMensagem(uid: string, mensagem: MensagemRecebida, nomePerfil: string) {
  if (mensagem.type === "reaction" && !mensagem.reaction?.emoji) return; // reação removida
  const { id: conversaId, novo } = await conversaDoRemetente(uid, mensagem.from, nomePerfil);
  const refConversa = conversaRef(uid, conversaId);
  const enviadaEm = Timestamp.fromMillis(Number(mensagem.timestamp) * 1000 || Date.now());
  const { texto: conteudo, tipo } = textoDaMensagem(mensagem);

  // O id do documento é o da Meta: se a Meta repetir o aviso, não duplica
  try {
    await refConversa.collection("mensagens").doc(mensagem.id).create({ de: "paciente", texto: conteudo, tipo, modelo: "", status: "lida", erro: "", wamid: mensagem.id, criadaEm: enviadaEm });
  } catch {
    return;
  }

  await refConversa.set(
    {
      ...novo,
      waId: mensagem.from,
      ultimaMensagem: { texto: conteudo, de: "paciente", status: "lida" },
      ultimaMensagemId: mensagem.id,
      ultimaRecebidaWamid: mensagem.id,
      naoLidas: FieldValue.increment(1),
      janelaAte: Timestamp.fromMillis(enviadaEm.toMillis() + JANELA_MS),
      atualizadaEm: FieldValue.serverTimestamp(),
    },
    { merge: true },
  );
}

async function atualizarStatus(status: StatusRecebido) {
  const indice = await db.doc(`whatsappMensagens/${status.id}`).get();
  if (!indice.exists) return;
  const { uid, conversaId, mensagemId } = indice.data() as { uid: string; conversaId: string; mensagemId: string };
  const novo: Status = status.status === "sent" ? "enviada" : status.status === "delivered" ? "entregue" : status.status === "read" ? "lida" : "falhou";

  const refConversa = conversaRef(uid, conversaId);
  const refMensagem = refConversa.collection("mensagens").doc(mensagemId);
  await db.runTransaction(async (transacao) => {
    const [mensagem, conversa] = await Promise.all([transacao.get(refMensagem), transacao.get(refConversa)]);
    if (!mensagem.exists) return;
    // Os avisos podem chegar fora de ordem: nunca volta de "lida" para "entregue"
    const atual = String(mensagem.get("status") ?? "enviando");
    if (novo !== "falhou" && (ORDEM[novo] ?? 0) <= (ORDEM[atual] ?? 0)) return;
    const erro = novo === "falhou" ? traduzirErro(status.errors?.[0]?.code, status.errors?.[0]?.error_data?.details ?? status.errors?.[0]?.message ?? status.errors?.[0]?.title ?? "") : "";
    transacao.update(refMensagem, { status: novo, erro });
    if (conversa.get("ultimaMensagemId") === mensagemId) transacao.update(refConversa, { "ultimaMensagem.status": novo });
  });
}

function assinaturaValida(corpoBruto: Buffer, assinatura: string | undefined, segredo: string): boolean {
  if (!assinatura?.startsWith("sha256=")) return false;
  const esperado = Buffer.from(`sha256=${createHmac("sha256", segredo).update(corpoBruto).digest("hex")}`);
  const recebido = Buffer.from(assinatura);
  return esperado.length === recebido.length && timingSafeEqual(esperado, recebido);
}

export const webhookWhatsApp = onRequest({ secrets: [VERIFY_TOKEN, APP_SECRET], invoker: "public" }, async (req, res) => {
  // 1) A Meta confere o endereço (uma vez, quando você salva o webhook)
  if (req.method === "GET") {
    if (req.query["hub.mode"] === "subscribe" && req.query["hub.verify_token"] === VERIFY_TOKEN.value()) {
      res.status(200).send(String(req.query["hub.challenge"] ?? ""));
    } else {
      res.sendStatus(403);
    }
    return;
  }
  if (req.method !== "POST") {
    res.sendStatus(405);
    return;
  }

  // 2) Só aceita avisos assinados pela Meta (ninguém mais consegue forjar mensagens)
  if (!assinaturaValida(req.rawBody, req.get("x-hub-signature-256"), APP_SECRET.value())) {
    logger.warn("Webhook com assinatura inválida");
    res.sendStatus(401);
    return;
  }

  const mudancas = ((req.body?.entry ?? []) as { changes?: Mudanca[] }[]).flatMap((entrada) => entrada.changes ?? []).filter((mudanca) => mudanca.field === "messages");
  try {
    for (const { value } of mudancas) {
      const phoneNumberId = value?.metadata?.phone_number_id;
      if (!phoneNumberId) continue;
      const dono = await db.doc(`whatsappNumeros/${phoneNumberId}`).get();
      const uid = dono.get("uid") as string | undefined;
      if (!uid) continue;

      const nomes = new Map((value?.contacts ?? []).map((contato) => [contato.wa_id ?? "", contato.profile?.name ?? ""]));
      for (const mensagem of value?.messages ?? []) await receberMensagem(uid, mensagem, nomes.get(mensagem.from) ?? "");
      for (const status of value?.statuses ?? []) await atualizarStatus(status);
    }
  } catch (erro) {
    // Responde 200 mesmo assim: senão a Meta fica reenviando sem parar
    logger.error("Erro processando webhook", erro);
  }
  res.sendStatus(200);
});

/* ------------------------------------------------------------------ */
/* Enviar PDF (orçamento, receita, atestado...)                        */
/* ------------------------------------------------------------------ */

/** Até ~7 MB de PDF (o limite da chamada é 10 MB com a conversão). */
const PDF_MAXIMO = 10_000_000;

/**
 * Recebe o PDF gerado no app, sobe para a Meta e manda como documento.
 * A mensagem já existe na conversa (criada pelo app com o reloginho).
 * Igual às mensagens de texto: só dentro da janela de 24 h do paciente.
 */
export const enviarDocumentoWhatsApp = onCall({ memory: "512MiB", timeoutSeconds: 60 }, async (req) => {
  const uid = exigirLogin(req);
  const conversaId = texto(req.data?.conversaId, 200);
  const mensagemId = texto(req.data?.mensagemId, 200);
  const nomeArquivo = (texto(req.data?.nomeArquivo, 180) || "documento.pdf").replace(/[\\/:*?"<>|]/g, "");
  const legenda = texto(req.data?.legenda, 1024);
  const base64 = typeof req.data?.pdfBase64 === "string" ? req.data.pdfBase64 : "";
  if (!conversaId || !mensagemId || conversaId.includes("/") || mensagemId.includes("/")) throw new HttpsError("invalid-argument", "Mensagem inválida.");
  if (!base64 || base64.length > PDF_MAXIMO) throw new HttpsError("invalid-argument", "PDF vazio ou grande demais.");

  const segredo = await segredoDe(uid);
  const refConversa = conversaRef(uid, conversaId);
  const refMensagem = refConversa.collection("mensagens").doc(mensagemId);
  const [conversa, mensagem] = await Promise.all([refConversa.get(), refMensagem.get()]);
  if (!conversa.exists || !mensagem.exists) throw new HttpsError("not-found", "Conversa ou mensagem não encontrada.");

  const para = texto(conversa.get("waId"), 20) || texto(conversa.get("telefone"), 20);
  if (!para) return falhar(refMensagem, "Paciente sem telefone.");
  const janela = conversa.get("janelaAte") as Timestamp | undefined;
  if (!janela || janela.toMillis() < Date.now()) return falhar(refMensagem, traduzirErro(131047, ""));

  const arquivo = Buffer.from(base64, "base64");
  if (arquivo.subarray(0, 5).toString("latin1") !== "%PDF-") return falhar(refMensagem, "O arquivo não é um PDF.");

  try {
    // 1. Sobe o PDF para a Meta
    const formulario = new FormData();
    formulario.append("messaging_product", "whatsapp");
    formulario.append("type", "application/pdf");
    formulario.append("file", new Blob([arquivo], { type: "application/pdf" }), nomeArquivo);
    const subida = await fetch(`${GRAPH}/${segredo.phoneNumberId}/media`, { method: "POST", headers: { Authorization: `Bearer ${segredo.token}` }, body: formulario });
    const midia = (await subida.json().catch(() => ({}))) as { id?: string; error?: { message?: string; code?: number } };
    if (!subida.ok || !midia.id) throw new ErroMeta(traduzirErro(midia.error?.code, midia.error?.message || "Não foi possível subir o PDF."), midia.error?.code);

    // 2. Manda como documento
    const resposta = await graph<{ messages?: { id: string }[] }>(`${segredo.phoneNumberId}/messages`, segredo.token, {
      messaging_product: "whatsapp",
      to: para,
      type: "document",
      document: { id: midia.id, filename: nomeArquivo, ...(legenda ? { caption: legenda } : {}) },
    });
    const wamid = resposta.messages?.[0]?.id;
    if (!wamid) throw new ErroMeta("A Meta não confirmou o envio.");

    const lote = db.batch();
    lote.update(refMensagem, { status: "enviada" satisfies Status, wamid, erro: "" });
    lote.set(db.doc(`whatsappMensagens/${wamid}`), { uid, conversaId, mensagemId, criadoEm: FieldValue.serverTimestamp() });
    if (conversa.get("ultimaMensagemId") === mensagemId) lote.update(refConversa, { "ultimaMensagem.status": "enviada" });
    await lote.commit();
    return { wamid };
  } catch (erro) {
    logger.warn("Falha ao enviar PDF", { uid, conversaId, erro: String(erro) });
    return falhar(refMensagem, erro instanceof Error ? erro.message : "Não foi possível enviar o PDF.");
  }
});
