/**
 * Lista da equipe do consultório em PDF (quem tem acesso e o que pode fazer).
 */
import type { Assinatura } from "@/pages/orcamentos/documento";
import { NOME_PAPEL, type MembroEquipe, type Papel } from "@/services/consultorio.service";
import { gerarRelatorioPdf, type PdfPronto, type Tom } from "../relatorio.pdf";

const TOM_PAPEL: Record<Papel, Tom> = { dono: "ouro", adm: "normal", funcionario: "suave" };

export const PERMISSOES: [Papel, string][] = [
  ["dono", "Tudo. É o único que promove administradores e que pode excluir o consultório."],
  ["adm", "Tudo: financeiro, dados da clínica, cópia dos dados e cadastro de funcionários."],
  ["funcionario", "Dashboard, pacientes, agenda, calendário, chat, orçamentos, documentos, serviços e o próprio perfil. Não vê o financeiro."],
];

export function pdfEquipe(membros: MembroEquipe[], assinatura: Assinatura): Promise<PdfPronto> {
  const administradores = membros.filter((membro) => membro.papel !== "funcionario").length;
  const bloqueados = membros.filter((membro) => !membro.ativo).length;

  return gerarRelatorioPdf({
    titulo: "Equipe do consultório",
    subtitulo: `${membros.length} ${membros.length === 1 ? "pessoa" : "pessoas"} com acesso`,
    arquivo: "Equipe do consultório",
    assinatura,
    blocos: [
      {
        tipo: "numeros",
        itens: [
          { rotulo: "Membros", valor: String(membros.length) },
          { rotulo: "Administradores", valor: String(administradores), tom: "ouro" },
          { rotulo: "Funcionários", valor: String(membros.length - administradores) },
          { rotulo: "Bloqueados", valor: String(bloqueados), tom: bloqueados ? "perigo" : "suave" },
        ],
      },
      {
        tipo: "tabela",
        titulo: "Membros",
        colunas: [
          { titulo: "Nome", peso: 1 },
          { titulo: "E-mail", peso: 1.2 },
          { titulo: "Papel", largura: 26 },
          { titulo: "Acesso", largura: 20 },
          { titulo: "Desde", largura: 20, alinhar: "center" },
        ],
        linhas: membros.map((membro) => [
          { texto: membro.nome || "—", negrito: true },
          membro.email || "—",
          { texto: NOME_PAPEL[membro.papel], tom: TOM_PAPEL[membro.papel], negrito: membro.papel !== "funcionario" },
          membro.ativo ? { texto: "Liberado", tom: "verde" } : { texto: "Bloqueado", tom: "perigo", negrito: true },
          membro.criadoEm ? membro.criadoEm.toLocaleDateString("pt-BR") : "—",
        ]),
        vazio: "Ninguém na equipe ainda.",
      },
      {
        tipo: "tabela",
        titulo: "O que cada um pode fazer",
        colunas: [{ titulo: "Papel", largura: 30 }, { titulo: "Pode" }],
        linhas: PERMISSOES.map(([papel, texto]) => [{ texto: NOME_PAPEL[papel], negrito: true, tom: TOM_PAPEL[papel] }, texto]),
      },
    ],
  });
}
