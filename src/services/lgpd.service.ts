/**
 * Direitos do paciente na LGPD (art. 18):
 *   - exportarDadosDoPaciente → acesso e portabilidade: um .zip com tudo dele
 *   - atenderPedidoDeExclusao → apaga contato e conversas e revoga as
 *     autorizações; o PRONTUÁRIO continua guardado, porque a lei obriga.
 */
import { collection, doc, getDocs, serverTimestamp } from "firebase/firestore";
import { registrarAcesso } from "@/services/auditoria.service";
import { marcarRestrito, type Consentimento } from "@/services/consentimentos.service";
import { minhaColecao } from "@/services/firebase/dados";
import { deleteDoc, updateDoc } from "@/services/firebase/gravacao";
import type { Paciente } from "@/services/pacientes.service";
import { useAgendamentos } from "@/stores/agendamentos.store";
import { useAnamneses } from "@/stores/anamneses.store";
import { useConsentimentos } from "@/stores/consentimentos.store";
import { useConversas } from "@/stores/conversas.store";
import { useDocumentos } from "@/stores/documentos.store";
import { useEvolucoes } from "@/stores/evolucoes.store";
import { useOdontogramas } from "@/stores/odontogramas.store";
import { useOrcamentos } from "@/stores/orcamentos.store";
import { criarZip, type ArquivoZip } from "@/utils/zip";

const DOIS = (numero: number) => String(numero).padStart(2, "0");
const dataHora = (data: Date) => `${DOIS(data.getDate())}/${DOIS(data.getMonth() + 1)}/${data.getFullYear()} ${DOIS(data.getHours())}:${DOIS(data.getMinutes())}`;
const dia = (iso: string) => (/^\d{4}-\d{2}-\d{2}$/.test(iso) ? `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}` : iso);

/** JSON legível: datas viram "dd/mm/aaaa hh:mm". */
function paraJson(valor: unknown): unknown {
  if (valor instanceof Date) return dataHora(valor);
  if (valor instanceof Map) return Object.fromEntries([...valor.entries()].map(([chave, item]) => [chave, paraJson(item)]));
  if (Array.isArray(valor)) return valor.map(paraJson);
  if (valor && typeof valor === "object") return Object.fromEntries(Object.entries(valor).map(([chave, item]) => [chave, paraJson(item)]));
  return valor;
}

function csv(linhas: string[][]): string {
  const celula = (texto: string) => `"${String(texto ?? "").replace(/"/g, '""')}"`;
  return `﻿${linhas.map((linha) => linha.map(celula).join(";")).join("\r\n")}`;
}

const nomeSeguro = (texto: string) =>
  texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-zA-Z0-9]+/g, "-")
    .replace(/^-|-$/g, "")
    .toLowerCase()
    .slice(0, 40) || "paciente";

/** Tudo o que o sistema tem sobre o paciente (lido das telas, já em tempo real). */
export async function juntarDadosDoPaciente(paciente: Paciente) {
  const conversas = useConversas.getState().conversas.filter((conversa) => conversa.pacienteId === paciente.id);
  const mensagens: { conversa: string; de: string; texto: string; em: string }[] = [];
  for (const conversa of conversas) {
    try {
      const foto = await getDocs(collection(minhaColecao("conversas"), conversa.id, "mensagens"));
      for (const item of foto.docs) {
        const dados = item.data();
        const em = dados.criadaEm?.toDate ? dataHora(dados.criadaEm.toDate()) : "";
        mensagens.push({ conversa: conversa.nome, de: dados.de === "paciente" ? "Paciente" : "Clínica", texto: String(dados.texto ?? ""), em });
      }
    } catch {
      /* sem acesso às mensagens: segue com o resto */
    }
  }
  return {
    cadastro: paciente,
    termoLgpd: useConsentimentos.getState().porPaciente.get(paciente.id) ?? null,
    anamnese: useAnamneses.getState().porPaciente.get(paciente.id) ?? null,
    odontograma: useOdontogramas.getState().porPaciente.get(paciente.id) ?? null,
    evolucoes: useEvolucoes.getState().evolucoes.filter((item) => item.pacienteId === paciente.id),
    agendamentos: useAgendamentos.getState().agendamentos.filter((item) => item.pacienteId === paciente.id),
    orcamentos: useOrcamentos.getState().orcamentos.filter((item) => item.pacienteId === paciente.id),
    documentos: useDocumentos.getState().documentos.filter((item) => item.pacienteId === paciente.id),
    conversas,
    mensagens,
  };
}

/** .zip com os dados do paciente (para entregar a ele). */
export async function exportarDadosDoPaciente(paciente: Paciente, clinica: string, termoPdf?: { pdf: Blob; nome: string } | null): Promise<{ arquivo: Blob; nome: string }> {
  const dados = await juntarDadosDoPaciente(paciente);
  const agora = new Date();

  const historico: string[][] = [["Data e hora", "Tipo", "Descrição", "Situação"]];
  for (const item of dados.agendamentos) historico.push([`${dia(item.data)} ${item.hora ?? ""}`.trim(), "Consulta", (item.servicos ?? []).map((servico) => servico.nome).join(", "), String(item.status ?? "")]);
  for (const item of dados.evolucoes) historico.push([dia(item.data), "Evolução do tratamento", [(item.procedimentos ?? []).join(", "), item.descricao].filter(Boolean).join(" · "), ""]);
  for (const item of dados.orcamentos) historico.push([item.criadoEm ? dataHora(item.criadoEm) : "", "Orçamento", (item.itens ?? []).map((linha) => linha.descricao).join(", "), String(item.status ?? "")]);
  for (const item of dados.documentos) historico.push([item.criadoEm ? dataHora(item.criadoEm) : "", item.tipo === "atestado" ? "Atestado" : item.tipo === "declaracao" ? "Declaração" : "Receita", item.resumo ?? "", ""]);
  for (const item of dados.mensagens) historico.push([item.em, `Mensagem (${item.de})`, item.texto, ""]);

  const { cadastro } = dados;
  const endereco = [cadastro.endereco.logradouro, cadastro.endereco.numero, cadastro.endereco.complemento, cadastro.endereco.bairro, cadastro.endereco.cidade, cadastro.endereco.uf, cadastro.endereco.cep].filter(Boolean).join(", ");
  const leiaMe = [
    `DADOS PESSOAIS DE ${cadastro.nome.toUpperCase()}`,
    `Fornecidos por ${clinica || "a clínica"} em ${dataHora(agora)}, conforme a LGPD (Lei 13.709/2018, art. 18).`,
    "",
    "CADASTRO",
    `  Nome: ${cadastro.nome}`,
    `  CPF: ${cadastro.cpf || "-"}    RG: ${cadastro.rg || "-"}`,
    `  Nascimento: ${cadastro.nascimento ? dia(cadastro.nascimento) : "-"}`,
    `  Telefone: ${cadastro.telefone || "-"}    E-mail: ${cadastro.email || "-"}`,
    `  Endereço: ${endereco || "-"}`,
    cadastro.responsavelNome ? `  Responsável: ${cadastro.responsavelNome} ${cadastro.responsavelTelefone}` : "",
    "",
    "O QUE TEM NESTE ARQUIVO",
    "  historico.csv            Consultas, evoluções, orçamentos, receitas, atestados e mensagens (abre no Excel).",
    "  dados-completos.json     Todos os dados, em formato aberto (portabilidade).",
    termoPdf ? "  termo-lgpd.pdf           O termo de consentimento assinado." : "",
    "",
    "QUANTIDADES",
    `  Consultas: ${dados.agendamentos.length} · Evoluções: ${dados.evolucoes.length} · Orçamentos: ${dados.orcamentos.length} · Receitas/atestados: ${dados.documentos.length} · Mensagens: ${dados.mensagens.length}`,
    `  Anamnese: ${dados.anamnese ? "sim" : "não"} · Odontograma: ${dados.odontograma ? "sim" : "não"} · Termo LGPD: ${dados.termoLgpd?.aceitoEm ? `assinado em ${dataHora(dados.termoLgpd.aceitoEm)}` : "não assinado"}`,
    "",
    "Estes são dados pessoais e de saúde. Guarde com cuidado.",
  ]
    .filter((linha) => linha !== "")
    .join("\r\n");

  // A assinatura (imagem) não vai no JSON: fica no PDF do termo
  const termo = dados.termoLgpd ? { ...dados.termoLgpd, assinatura: dados.termoLgpd.assinatura ? "(ver termo-lgpd.pdf)" : null } : null;
  const arquivos: ArquivoZip[] = [
    { nome: "LEIA-ME.txt", conteudo: leiaMe },
    { nome: "historico.csv", conteudo: csv(historico) },
    { nome: "dados-completos.json", conteudo: JSON.stringify(paraJson({ ...dados, termoLgpd: termo, geradoEm: agora, clinica }), null, 2) },
  ];
  if (termoPdf) arquivos.push({ nome: "termo-lgpd.pdf", conteudo: new Uint8Array(await termoPdf.pdf.arrayBuffer()) });

  const arquivo = await criarZip(arquivos, agora);
  registrarAcesso({ acao: "exportou", area: "Dados do paciente (LGPD)", pacienteId: paciente.id, pacienteNome: paciente.nome, detalhe: "Cópia de todos os dados entregue ao paciente" });
  return { arquivo, nome: `dados-${nomeSeguro(cadastro.nome)}-${agora.getFullYear()}-${DOIS(agora.getMonth() + 1)}-${DOIS(agora.getDate())}.zip` };
}

export interface ResultadoExclusao {
  conversasApagadas: number;
}

/**
 * Pedido de exclusão: apaga o que NÃO precisa ser guardado por lei.
 *   - telefone, e-mail, endereço e contato do responsável
 *   - conversas do chat e mensagens
 *   - autorizações (lembretes, imagens)
 *   - marca o paciente como inativo
 * O prontuário (cadastro básico, anamnese, odontograma, evoluções, documentos
 * e orçamentos) fica guardado pelo prazo legal.
 */
export async function atenderPedidoDeExclusao(paciente: Paciente, consentimento: Consentimento | undefined): Promise<ResultadoExclusao> {
  await updateDoc(doc(minhaColecao("pacientes"), paciente.id), {
    telefone: "",
    email: "",
    responsavelTelefone: "",
    endereco: { cep: "", logradouro: "", numero: "", complemento: "", bairro: "", cidade: "", uf: "" },
    ativo: false,
    atualizadoEm: serverTimestamp(),
  });

  let conversasApagadas = 0;
  for (const conversa of useConversas.getState().conversas.filter((item) => item.pacienteId === paciente.id)) {
    const pasta = collection(minhaColecao("conversas"), conversa.id, "mensagens");
    const mensagens = await getDocs(pasta);
    for (const mensagem of mensagens.docs) await deleteDoc(mensagem.ref);
    await deleteDoc(doc(minhaColecao("conversas"), conversa.id));
    conversasApagadas += 1;
  }

  await marcarRestrito(paciente.id, consentimento, `Contato e endereço apagados · ${conversasApagadas} conversa(s) do chat apagada(s) · prontuário mantido por obrigação legal`);
  registrarAcesso({ acao: "restringiu", area: "Dados do paciente (LGPD)", pacienteId: paciente.id, pacienteNome: paciente.nome, detalhe: "Pedido de exclusão atendido" });
  return { conversasApagadas };
}
