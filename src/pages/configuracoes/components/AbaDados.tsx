import { useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CalendarClock, Check, DatabaseBackup, Download, FileSpreadsheet, FileText, LoaderCircle, ShieldCheck, Stethoscope, Users, Wallet, type LucideIcon } from "lucide-react";
import { calcularTotais, FORMA_POR_ID, numeroDoOrcamento, SITUACOES, situacaoDe } from "@/constants/orcamentos";
import { CATEGORIA_POR_ID, faturamentoDe } from "@/constants/financeiro";
import { baixarArquivo, copiaCompleta, paraCsv } from "@/services/configuracoes.service";
import { useAgendamentos } from "@/stores/agendamentos.store";
import { useLancamentos } from "@/stores/lancamentos.store";
import { useOrcamentos } from "@/stores/orcamentos.store";
import { usePacientes } from "@/stores/pacientes.store";
import { useServicos } from "@/stores/servicos.store";
import { isoParaDataBr } from "@/utils/brasil";
import { cn } from "@/utils/classes";
import { hojeIso } from "@/utils/datas";
import { textoDosCentavos } from "@/utils/dinheiro";
import { notificar } from "@/utils/notificar";
import { CabecalhoAba, Secao } from "./Pecas";

const CHAVE_ULTIMA = "systemodont:ultima-copia";
const SUAVE = [0.22, 1, 0.36, 1] as const;

function lerUltima(): string | null {
  try {
    return localStorage.getItem(CHAVE_ULTIMA);
  } catch {
    return null;
  }
}

/** "hoje", "ontem", "há 12 dias" */
function haQuanto(iso: string): string {
  const dias = Math.floor((Date.now() - new Date(iso).getTime()) / 86_400_000);
  return dias <= 0 ? "hoje" : dias === 1 ? "ontem" : `há ${dias} dias`;
}

/** Cópia de segurança e planilhas para abrir no Excel. */
export function AbaDados() {
  const { pacientes } = usePacientes();
  const { agendamentos } = useAgendamentos();
  const { orcamentos } = useOrcamentos();
  const { lancamentos } = useLancamentos();
  const { servicos } = useServicos();
  const [ultima, setUltima] = useState(lerUltima);
  const [progresso, setProgresso] = useState<number | null>(null);

  const atrasada = !ultima || Date.now() - new Date(ultima).getTime() > 30 * 86_400_000;
  const carimbo = hojeIso();

  async function copiar() {
    setProgresso(0);
    try {
      const copia = await copiaCompleta((feitas, total) => setProgresso(Math.round((feitas / total) * 100)));
      baixarArquivo(`systemodont-copia-${carimbo}.json`, JSON.stringify({ sistema: "SystemOdont", versao: 1, ...copia }, null, 2), "application/json");
      const agora = new Date().toISOString();
      try {
        localStorage.setItem(CHAVE_ULTIMA, agora);
      } catch {
        /* sem armazenamento: só não lembra a data */
      }
      setUltima(agora);
      const total = Object.values(copia.totais).reduce((soma, valor) => soma + valor, 0);
      notificar.sucesso("Cópia baixada", { descricao: `${total.toLocaleString("pt-BR")} registros salvos no arquivo. Guarde num lugar seguro.`, icone: DatabaseBackup });
    } catch (erro) {
      notificar.falha(erro, "Não consegui gerar a cópia");
    } finally {
      window.setTimeout(() => setProgresso(null), 600);
    }
  }

  function planilhaPacientes() {
    const linhas = pacientes.map((paciente) => ({
      Nome: paciente.nome,
      CPF: paciente.cpf,
      Nascimento: paciente.nascimento ? isoParaDataBr(paciente.nascimento) : "",
      Telefone: paciente.telefone,
      "E-mail": paciente.email,
      Situação: paciente.ativo ? "Ativo" : "Inativo",
      Responsável: paciente.responsavelNome,
      Cidade: [paciente.endereco.cidade, paciente.endereco.uf].filter(Boolean).join("/"),
      Endereço: [paciente.endereco.logradouro, paciente.endereco.numero, paciente.endereco.bairro].filter(Boolean).join(", "),
      CEP: paciente.endereco.cep,
    }));
    baixar("pacientes", linhas);
  }

  function planilhaOrcamentos() {
    const linhas = orcamentos.map((orcamento) => {
      const totais = calcularTotais(orcamento.itens, orcamento.desconto, orcamento.pagamento);
      return {
        Número: numeroDoOrcamento(orcamento.id, orcamento.criadoEm),
        Data: orcamento.criadoEm?.toLocaleDateString("pt-BR") ?? "",
        Paciente: orcamento.pacienteNome,
        Procedimentos: orcamento.itens.map((item) => `${item.descricao}${item.dente ? ` (${item.dente})` : ""}`).join(" | "),
        Subtotal: textoDosCentavos(totais.subtotal),
        Desconto: textoDosCentavos(totais.desconto),
        Total: textoDosCentavos(totais.total),
        Pagamento: `${FORMA_POR_ID.get(orcamento.pagamento.forma)?.rotulo ?? ""}${orcamento.pagamento.parcelas > 1 ? ` ${orcamento.pagamento.parcelas}x` : ""}`,
        Situação: SITUACOES[situacaoDe(orcamento.status, orcamento.validade)].rotulo,
        Validade: orcamento.validade ? isoParaDataBr(orcamento.validade) : "",
      };
    });
    baixar("orcamentos", linhas);
  }

  function planilhaFinanceiro() {
    const doOrcamento = faturamentoDe(orcamentos).map((item) => ({
      Data: isoParaDataBr(item.data),
      Tipo: "Entrada",
      Descrição: `Orçamento ${numeroDoOrcamento(item.orcamento.id, item.orcamento.criadoEm)} · ${item.orcamento.pacienteNome}`,
      Categoria: "Orçamento aprovado",
      Forma: FORMA_POR_ID.get(item.orcamento.pagamento.forma)?.rotulo ?? "",
      Valor: textoDosCentavos(item.total),
      Situação: "Aprovado",
      ordem: item.data,
    }));
    const manuais = lancamentos.map((item) => ({
      Data: isoParaDataBr(item.data),
      Tipo: item.tipo === "entrada" ? "Entrada" : "Despesa",
      Descrição: item.descricao,
      Categoria: CATEGORIA_POR_ID.get(item.categoria)?.rotulo ?? item.categoria,
      Forma: FORMA_POR_ID.get(item.forma)?.rotulo ?? "",
      Valor: `${item.tipo === "saida" ? "-" : ""}${textoDosCentavos(item.valorCentavos)}`,
      Situação: item.tipo === "saida" ? (item.pago ? "Paga" : "A pagar") : "Recebida",
      ordem: item.data,
    }));
    const linhas = [...doOrcamento, ...manuais].sort((a, b) => b.ordem.localeCompare(a.ordem)).map(({ ordem: _ordem, ...resto }) => resto);
    baixar("financeiro", linhas);
  }

  function baixar(nome: string, linhas: Record<string, string>[]) {
    if (linhas.length === 0) {
      notificar.info("Nada para exportar ainda", { descricao: "Quando houver registros, a planilha sai completa." });
      return;
    }
    baixarArquivo(`systemodont-${nome}-${carimbo}.csv`, paraCsv(linhas), "text/csv;charset=utf-8");
    notificar.sucesso("Planilha baixada", { descricao: `${linhas.length} linhas · abre direto no Excel`, icone: FileSpreadsheet });
  }

  const RESUMO: { rotulo: string; valor: number; icone: LucideIcon }[] = [
    { rotulo: "Pacientes", valor: pacientes.length, icone: Users },
    { rotulo: "Agendamentos", valor: agendamentos.length, icone: CalendarClock },
    { rotulo: "Orçamentos", valor: orcamentos.length, icone: FileText },
    { rotulo: "Lançamentos", valor: lancamentos.length, icone: Wallet },
    { rotulo: "Serviços", valor: servicos.length, icone: Stethoscope },
  ];

  return (
    <div className="space-y-5">
      <CabecalhoAba titulo="Dados e cópia de segurança" texto="Seus dados ficam na nuvem, mas uma cópia no seu computador nunca é demais." />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {RESUMO.map(({ rotulo, valor, icone: Icone }, indice) => (
          <motion.div key={rotulo} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.35, delay: indice * 0.04, ease: SUAVE }} className="rounded-2xl border border-borda bg-superficie/60 p-3.5">
            <Icone className="size-4 text-texto-apagado" />
            <p className="mt-2 text-xl font-bold tabular-nums">{valor.toLocaleString("pt-BR")}</p>
            <p className="text-[12px] text-texto-suave">{rotulo}</p>
          </motion.div>
        ))}
      </div>

      <Secao
        icone={DatabaseBackup}
        titulo="Cópia completa"
        texto="Um arquivo com tudo: pacientes, agenda, prontuários, orçamentos, financeiro e conversas."
        extra={
          <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-semibold", atrasada ? "bg-aviso/12 text-aviso" : "bg-sucesso/12 text-sucesso")}>
            {ultima ? `Última: ${haQuanto(ultima)}` : "Nunca feita"}
          </span>
        }
      >
        <div className="flex flex-wrap items-center gap-4">
          <motion.button
            type="button"
            whileTap={{ scale: 0.97 }}
            onClick={() => void copiar()}
            disabled={progresso !== null}
            className="relative inline-flex h-12 items-center gap-2 overflow-hidden rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-5 text-[13.5px] font-semibold text-fundo shadow-lg shadow-ouro/20 transition hover:brightness-110 disabled:cursor-wait"
          >
            <AnimatePresence>
              {progresso !== null && (
                <motion.span
                  className="absolute inset-y-0 left-0 bg-white/25"
                  initial={{ width: 0 }}
                  animate={{ width: `${progresso}%` }}
                  exit={{ opacity: 0 }}
                  transition={{ duration: 0.3 }}
                />
              )}
            </AnimatePresence>
            <span className="relative inline-flex items-center gap-2">
              {progresso === null ? <Download className="size-4.5" /> : progresso === 100 ? <Check className="size-4.5" /> : <LoaderCircle className="size-4.5 animate-spin" />}
              {progresso === null ? "Baixar cópia (.json)" : `Preparando… ${progresso}%`}
            </span>
          </motion.button>
          <p className="flex min-w-56 flex-1 items-start gap-2 text-[12px] text-texto-apagado">
            <ShieldCheck className="mt-px size-4 shrink-0 text-sucesso" />
            {atrasada ? "Recomendado: faça uma cópia por mês e guarde num pen drive ou no Google Drive." : "Tudo certo. A próxima cópia é recomendada daqui a um mês."}
          </p>
        </div>
      </Secao>

      <Secao icone={FileSpreadsheet} titulo="Planilhas" texto="Abrem direto no Excel ou Google Planilhas, com acentos e vírgulas certinhos.">
        <div className="grid gap-3 sm:grid-cols-3">
          <BotaoPlanilha icone={Users} titulo="Pacientes" texto={`${pacientes.length} cadastros`} aoClicar={planilhaPacientes} />
          <BotaoPlanilha icone={FileText} titulo="Orçamentos" texto={`${orcamentos.length} orçamentos`} aoClicar={planilhaOrcamentos} />
          <BotaoPlanilha icone={Wallet} titulo="Financeiro" texto="Entradas e despesas" aoClicar={planilhaFinanceiro} />
        </div>
      </Secao>
    </div>
  );
}

function BotaoPlanilha({ icone: Icone, titulo, texto, aoClicar }: { icone: LucideIcon; titulo: string; texto: string; aoClicar: () => void }) {
  return (
    <motion.button type="button" whileHover={{ y: -2 }} whileTap={{ scale: 0.98 }} onClick={aoClicar} className="group flex items-center gap-3 rounded-2xl border border-borda bg-white/2 p-3.5 text-left transition hover:border-sucesso/35 hover:bg-sucesso/5">
      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-sucesso/10 text-sucesso">
        <Icone className="size-4.5" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-[13.5px] font-semibold">{titulo}</span>
        <span className="block truncate text-[12px] text-texto-apagado">{texto}</span>
      </span>
      <Download className="size-4 text-texto-apagado transition group-hover:text-sucesso" />
    </motion.button>
  );
}
