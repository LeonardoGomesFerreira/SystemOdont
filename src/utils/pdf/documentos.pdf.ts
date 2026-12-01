/**
 * Receituário, atestado e declaração de comparecimento em PDF.
 */
import { numeroPorExtenso, VIAS, type DadosAtestado, type DadosDeclaracao, type DadosReceita, type ItemReceita } from "@/constants/documentos";
import type { Assinatura } from "@/pages/orcamentos/documento";
import { isoParaDataBr } from "@/utils/brasil";
import { calcularIdade } from "@/utils/tempo";
import { A4, alturaLinha, CORES, Folha, nomeDeArquivo, UTIL } from "./folha";

/** Dados do paciente que aparecem nos documentos. */
export interface PacienteDocumento {
  nome: string;
  cpf: string;
  /** "AAAA-MM-DD" ou "" */
  nascimento: string;
  sexo: "feminino" | "masculino" | "outro";
  telefone: string;
  endereco: string;
}

/** Concordância: "a Sra. Ana ... inscrita" / "o Sr. João ... inscrito". */
function generoDe(sexo: PacienteDocumento["sexo"]) {
  if (sexo === "feminino") return { tratamento: "a Sra.", o: "a", inscrito: "inscrita", afastado: "afastada", acompanhado: "acompanhada", portador: "portadora" };
  if (sexo === "masculino") return { tratamento: "o Sr.", o: "o", inscrito: "inscrito", afastado: "afastado", acompanhado: "acompanhado", portador: "portador" };
  return { tratamento: "o(a) Sr(a).", o: "o(a)", inscrito: "inscrito(a)", afastado: "afastado(a)", acompanhado: "acompanhado(a)", portador: "portador(a)" };
}

const comCpf = (cpf: string, inscrito: string) => (cpf.trim() ? `, ${inscrito} no CPF sob o nº ${cpf.trim()}` : "");
const periodo = (inicio: string, fim: string) => (inicio && fim ? `, das ${inicio} às ${fim}` : inicio ? `, a partir das ${inicio}` : "");

function camposPaciente(paciente: PacienteDocumento, comEndereco: boolean): [string, string][] {
  const idade = calcularIdade(paciente.nascimento);
  return [
    ["Paciente", paciente.nome],
    ["Nascimento", paciente.nascimento ? `${isoParaDataBr(paciente.nascimento)}${idade !== null ? ` (${idade} ${idade === 1 ? "ano" : "anos"})` : ""}` : ""],
    ["CPF", paciente.cpf],
    ["Telefone", paciente.telefone],
    ...(comEndereco ? ([["Endereço", paciente.endereco]] as [string, string][]) : []),
  ];
}

/* ------------------------------------------------------------------ */
/* Receituário                                                         */
/* ------------------------------------------------------------------ */

function escreverItens(folha: Folha, itens: ItemReceita[]) {
  const { doc } = folha;
  let numero = 1;
  for (const via of VIAS) {
    const doGrupo = itens.filter((item) => item.via === via.id && item.nome.trim());
    if (doGrupo.length === 0) continue;

    folha.garantir(18);
    folha.fonte(9, "bold", CORES.ouro);
    doc.setCharSpace(0.6);
    folha.texto(via.rotulo.toUpperCase(), A4.margem, folha.y);
    doc.setCharSpace(0);
    folha.y += 7;

    for (const item of doGrupo) {
      folha.fonte(11.5, "bold");
      const prefixo = `${numero}.`;
      const recuo = 7;
      const quantidade = item.quantidade.trim();
      folha.fonte(10.5, "normal", CORES.suave);
      const larguraQuantidade = quantidade ? doc.getTextWidth(quantidade) + 2 : 0;
      folha.fonte(11.5, "bold");
      const linhasNome = folha.quebrar(item.nome, UTIL - recuo - larguraQuantidade - 12);
      folha.fonte(10.2, "normal", CORES.suave);
      const linhasPosologia = item.posologia.trim() ? folha.quebrar(item.posologia, UTIL - recuo) : [];
      folha.garantir(linhasNome.length * 5.4 + linhasPosologia.length * alturaLinha(10.2, 1.45) + 6);

      // Nome (negrito) ........ quantidade
      folha.fonte(11.5, "bold");
      folha.texto(prefixo, A4.margem, folha.y);
      linhasNome.forEach((linha, indice) => folha.texto(linha, A4.margem + recuo, folha.y + indice * 5.4));
      const yUltima = folha.y + (linhasNome.length - 1) * 5.4;
      if (quantidade) {
        const fimNome = A4.margem + recuo + doc.getTextWidth(linhasNome.at(-1) ?? "") + 2;
        const inicioQuantidade = A4.largura - A4.margem - larguraQuantidade;
        if (inicioQuantidade - fimNome > 4) {
          doc.setDrawColor(...CORES.apagado);
          doc.setLineWidth(0.25);
          doc.setLineDashPattern([0.4, 1.2], 0);
          doc.line(fimNome, yUltima + 3.3, inicioQuantidade, yUltima + 3.3);
          doc.setLineDashPattern([], 0);
        }
        folha.fonte(10.5, "normal", CORES.suave);
        folha.texto(quantidade, A4.largura - A4.margem, yUltima + 0.4, { align: "right" });
      }
      folha.y = yUltima + 6;

      // Como tomar
      if (linhasPosologia.length) {
        folha.fonte(10.2, "normal", CORES.suave);
        linhasPosologia.forEach((linha) => {
          folha.texto(linha, A4.margem + recuo, folha.y);
          folha.y += alturaLinha(10.2, 1.45);
        });
      }
      folha.y += 4.5;
      numero += 1;
    }
    folha.y += 2;
  }
}

function caixasControleEspecial(folha: Folha) {
  const { doc } = folha;
  const altura = 36;
  const y = A4.altura - 22 - altura;
  const largura = (UTIL - 6) / 2;
  const caixas: [string, string[]][] = [
    ["Identificação do comprador", ["Nome:", "Identidade:                    Órgão emissor:", "Endereço:", "Cidade:                              UF:", "Telefone:"]],
    ["Identificação do fornecedor", ["", "", "Assinatura do farmacêutico", "", "Data: ____/____/________"]],
  ];
  caixas.forEach(([titulo, linhas], indice) => {
    const x = A4.margem + indice * (largura + 6);
    doc.setDrawColor(...CORES.linha);
    doc.setLineWidth(0.3);
    doc.roundedRect(x, y, largura, altura, 2, 2, "S");
    folha.fonte(7.2, "bold", CORES.suave);
    folha.texto(titulo.toUpperCase(), x + 3, y + 2.5);
    linhas.forEach((linha, posicao) => {
      const yLinha = y + 9 + posicao * 5.6;
      if (indice === 1 && posicao === 2) {
        doc.setDrawColor(...CORES.apagado);
        doc.line(x + 8, yLinha - 1, x + largura - 8, yLinha - 1);
        folha.fonte(7.4, "normal", CORES.apagado);
        folha.texto(linha, x + largura / 2, yLinha, { align: "center" });
        return;
      }
      folha.fonte(7.6, "normal", CORES.suave);
      folha.texto(linha, x + 3, yLinha);
      if (indice === 0) {
        doc.setDrawColor(...CORES.linha);
        doc.line(x + 3, yLinha + 3.6, x + largura - 3, yLinha + 3.6);
      }
    });
  });
}

export async function gerarPdfReceita(paciente: PacienteDocumento, dados: DadosReceita, assinatura: Assinatura): Promise<{ pdf: Blob; nome: string }> {
  const vias = dados.controleEspecial ? ["1ª via - Farmácia", "2ª via - Paciente"] : [""];
  const titulo = dados.controleEspecial ? "Receituário de controle especial" : "Receituário";
  const folha = await Folha.criar(assinatura, { titulo, subtitulo: vias[0] || undefined, nomeDocumento: `Receita - ${paciente.nome}` });

  vias.forEach((via, indice) => {
    if (indice > 0) folha.novaFolha({ subtitulo: via });
    folha.caixaDados(camposPaciente(paciente, dados.controleEspecial || Boolean(paciente.endereco)));
    folha.y += 2;
    escreverItens(folha, dados.itens);

    if (dados.orientacoes.trim()) {
      folha.secao("Orientações");
      folha.paragrafo(dados.orientacoes, { tamanho: 9.8, alinhar: "left", folga: 1.5, cor: CORES.suave });
      folha.y += 2;
    }

    if (dados.controleEspecial) {
      // Data e assinatura acima das caixas da farmácia
      const limite = A4.altura - 22 - 36 - 34;
      if (folha.y > limite) folha.novaFolha({ subtitulo: via });
      folha.y = Math.max(folha.y, limite);
      folha.localEData(dados.data, "center");
      folha.assinaturaProfissional({ noFim: false });
      caixasControleEspecial(folha);
    } else {
      // Data + assinatura sempre no pé da folha
      const limite = A4.altura - 22 - 34;
      if (folha.y + 4 > limite) folha.garantir(60);
      folha.y = Math.max(folha.y + 4, limite);
      folha.localEData(dados.data, "center");
      folha.assinaturaProfissional({ noFim: false });
    }
  });

  return { pdf: folha.finalizar(), nome: nomeDeArquivo("Receita", paciente.nome, dados.data) };
}

/* ------------------------------------------------------------------ */
/* Atestado                                                            */
/* ------------------------------------------------------------------ */

export function textoAtestado(paciente: PacienteDocumento, dados: DadosAtestado): string {
  const g = generoDe(paciente.sexo);
  const nome = paciente.nome.trim() || "________________________";
  const base = `Atesto, para os devidos fins, que ${g.tratamento} ${nome}${comCpf(paciente.cpf, g.inscrito)}, esteve sob meus cuidados profissionais no dia ${isoParaDataBr(dados.data)}${periodo(dados.horaInicio, dados.horaFim)}, em atendimento odontológico`;
  if (dados.dias <= 0) return `${base}, devendo permanecer ${g.afastado} de suas atividades durante o período do atendimento.`;
  const dias = `${dados.dias} (${numeroPorExtenso(dados.dias)}) ${dados.dias === 1 ? "dia" : "dias"}`;
  return `${base}, necessitando permanecer ${g.afastado} de suas atividades por ${dias}, a partir desta data.`;
}

export async function gerarPdfAtestado(paciente: PacienteDocumento, dados: DadosAtestado, assinatura: Assinatura): Promise<{ pdf: Blob; nome: string }> {
  const folha = await Folha.criar(assinatura, { titulo: "Atestado odontológico", nomeDocumento: `Atestado - ${paciente.nome}` });
  folha.y += 10;
  folha.paragrafo(textoAtestado(paciente, dados), { tamanho: 12.5, folga: 1.9 });
  if (dados.mostrarCid && dados.cid.trim()) {
    folha.y += 4;
    folha.paragrafo(`CID: ${dados.cid.trim().toUpperCase()}`, { tamanho: 11.5, estilo: "bold", alinhar: "left" });
    folha.paragrafo("Diagnóstico informado com a autorização do(a) paciente.", { tamanho: 8.6, cor: CORES.apagado, alinhar: "left", estilo: "italic" });
  }
  if (dados.observacao.trim()) {
    folha.y += 4;
    folha.paragrafo(dados.observacao, { tamanho: 10.5, cor: CORES.suave, alinhar: "left" });
  }
  folha.y += 12;
  folha.localEData(dados.data, "right");
  folha.assinaturaProfissional({ noFim: true });
  return { pdf: folha.finalizar(), nome: nomeDeArquivo("Atestado", paciente.nome, dados.data) };
}

/* ------------------------------------------------------------------ */
/* Declaração de comparecimento                                        */
/* ------------------------------------------------------------------ */

export function textoDeclaracao(paciente: PacienteDocumento, dados: DadosDeclaracao): string {
  const g = generoDe(paciente.sexo);
  const nome = paciente.nome.trim() || "________________________";
  const quando = `no dia ${isoParaDataBr(dados.data)}${periodo(dados.horaInicio, dados.horaFim)}`;
  if (dados.paraAcompanhante) {
    const acompanhante = dados.acompanhanteNome.trim() || "________________________";
    const documento = dados.acompanhanteDocumento.trim() ? `, ${dados.acompanhanteDocumento.trim()}` : "";
    return `Declaro, para os devidos fins, que ${acompanhante}${documento}, esteve presente nesta clínica ${quando}, acompanhando ${g.o} paciente ${nome} em atendimento odontológico.`;
  }
  return `Declaro, para os devidos fins, que ${g.tratamento} ${nome}${comCpf(paciente.cpf, g.inscrito)}, compareceu a esta clínica ${quando}, para atendimento odontológico.`;
}

export async function gerarPdfDeclaracao(paciente: PacienteDocumento, dados: DadosDeclaracao, assinatura: Assinatura): Promise<{ pdf: Blob; nome: string }> {
  const folha = await Folha.criar(assinatura, { titulo: "Declaração de comparecimento", nomeDocumento: `Declaração - ${paciente.nome}` });
  folha.y += 10;
  folha.paragrafo(textoDeclaracao(paciente, dados), { tamanho: 12.5, folga: 1.9 });
  if (dados.observacao.trim()) {
    folha.y += 4;
    folha.paragrafo(dados.observacao, { tamanho: 10.5, cor: CORES.suave, alinhar: "left" });
  }
  folha.y += 12;
  folha.localEData(dados.data, "right");
  folha.assinaturaProfissional({ noFim: true });
  return { pdf: folha.finalizar(), nome: nomeDeArquivo("Declaração", paciente.nome, dados.data) };
}
