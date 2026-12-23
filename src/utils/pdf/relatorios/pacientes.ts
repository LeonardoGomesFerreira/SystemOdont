/**
 * PDFs da tela Cadastro de pacientes:
 *   - lista (o que está na tela: busca, filtro ou os marcados)
 *   - fichas completas (uma folha por paciente)
 */
import type { Assinatura } from "@/pages/orcamentos/documento";
import type { Paciente } from "@/services/pacientes.service";
import { isoParaDataBr } from "@/utils/brasil";
import { calcularIdade, fazAniversarioEsteMes } from "@/utils/tempo";
import { gerarRelatorioPdf, type Bloco, type PdfPronto } from "../relatorio.pdf";

const SEXO = { feminino: "Feminino", masculino: "Masculino", outro: "" } as const;

const cidadeDe = (paciente: Paciente) => [paciente.endereco.cidade, paciente.endereco.uf].filter(Boolean).join("/");

function enderecoCompleto(paciente: Paciente): string {
  const { logradouro, numero, complemento, bairro, cep } = paciente.endereco;
  const rua = [logradouro, numero].filter(Boolean).join(", ");
  return [rua, complemento, bairro, cidadeDe(paciente), cep && `CEP ${cep}`].filter(Boolean).join(" · ");
}

function nascimentoComIdade(paciente: Paciente): string {
  if (!paciente.nascimento) return "";
  const idade = calcularIdade(paciente.nascimento);
  return `${isoParaDataBr(paciente.nascimento)}${idade !== null ? ` (${idade} ${idade === 1 ? "ano" : "anos"})` : ""}`;
}

export function pdfListaDePacientes(pacientes: Paciente[], assinatura: Assinatura, recorte: string): Promise<PdfPronto> {
  const hoje = new Date();
  const ativos = pacientes.filter((paciente) => paciente.ativo).length;
  const aniversariantes = pacientes.filter((paciente) => fazAniversarioEsteMes(paciente.nascimento, hoje)).length;

  return gerarRelatorioPdf({
    titulo: "Lista de pacientes",
    subtitulo: recorte,
    arquivo: "Lista de pacientes",
    assinatura,
    blocos: [
      {
        tipo: "numeros",
        itens: [
          { rotulo: "Pacientes", valor: String(pacientes.length) },
          { rotulo: "Ativos", valor: String(ativos), tom: "verde" },
          { rotulo: "Inativos", valor: String(pacientes.length - ativos), tom: "suave" },
          { rotulo: "Aniversariantes do mês", valor: String(aniversariantes), tom: "ouro" },
        ],
      },
      {
        tipo: "tabela",
        colunas: [
          { titulo: "#", largura: 9 },
          { titulo: "Paciente", peso: 1.6 },
          { titulo: "CPF", largura: 27 },
          { titulo: "Telefone", largura: 28 },
          { titulo: "Idade", largura: 12, alinhar: "center" },
          { titulo: "Cidade", peso: 0.9 },
          { titulo: "Situação", largura: 19 },
        ],
        linhas: pacientes.map((paciente, indice) => {
          const idade = calcularIdade(paciente.nascimento);
          return [
            { texto: String(indice + 1), tom: "suave" },
            { texto: paciente.nome, negrito: true },
            paciente.cpf || "—",
            paciente.telefone || "—",
            idade === null ? "—" : String(idade),
            cidadeDe(paciente) || "—",
            paciente.ativo ? { texto: "Ativo", tom: "verde" } : { texto: "Inativo", tom: "suave" },
          ];
        }),
        vazio: "Nenhum paciente nesta lista.",
      },
    ],
  });
}

export function pdfFichasDePacientes(pacientes: Paciente[], assinatura: Assinatura): Promise<PdfPronto> {
  const blocos: Bloco[] = [];
  pacientes.forEach((paciente, indice) => {
    if (indice > 0) blocos.push({ tipo: "quebra", titulo: "Ficha do paciente", subtitulo: paciente.nome });
    blocos.push(
      {
        tipo: "dados",
        titulo: "Dados pessoais",
        campos: [
          ["Nome", paciente.nome],
          ["Situação", paciente.ativo ? "Ativo" : "Inativo"],
          ["Nascimento", nascimentoComIdade(paciente)],
          ["Sexo", SEXO[paciente.sexo]],
          ["CPF", paciente.cpf],
          ["RG", paciente.rg],
          ["Cadastrado em", paciente.criadoEm ? paciente.criadoEm.toLocaleDateString("pt-BR") : ""],
        ],
      },
      { tipo: "dados", titulo: "Contato", campos: [["Telefone", paciente.telefone], ["E-mail", paciente.email]] },
      { tipo: "dados", titulo: "Responsável", campos: [["Nome", paciente.responsavelNome], ["Telefone", paciente.responsavelTelefone]] },
      { tipo: "texto", titulo: "Endereço", texto: enderecoCompleto(paciente) },
      { tipo: "texto", titulo: "Observações", texto: paciente.observacoes },
    );
  });

  return gerarRelatorioPdf({
    titulo: "Ficha do paciente",
    subtitulo: pacientes.length === 1 ? pacientes[0]!.nome : `${pacientes.length} pacientes`,
    arquivo: pacientes.length === 1 ? `Ficha - ${pacientes[0]!.nome}` : "Fichas de pacientes",
    assinatura,
    blocos,
  });
}
