import { useEffect, useRef, useState, type DragEvent } from "react";
import { onSnapshot } from "firebase/firestore";
import { AnimatePresence, motion } from "motion/react";
import {
  ArchiveRestore,
  CalendarClock,
  Check,
  DatabaseBackup,
  Download,
  FileArchive,
  FileSpreadsheet,
  FileText,
  History,
  LoaderCircle,
  ShieldCheck,
  Stethoscope,
  Upload,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { calcularTotais, FORMA_POR_ID, numeroDoOrcamento, SITUACOES, situacaoDe } from "@/constants/orcamentos";
import { CATEGORIA_POR_ID, faturamentoDe } from "@/constants/financeiro";
import { fazerBackup, lerConfigBackup, salvarFrequencia, type ConfigBackup, type FrequenciaBackup, type ProgressoBackup } from "@/services/backup.service";
import { baixarArquivo, paraCsv } from "@/services/configuracoes.service";
import { meuConsultorio } from "@/services/firebase/dados";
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
import { RestaurarBackup } from "./RestaurarBackup";

const SUAVE = [0.22, 1, 0.36, 1] as const;

/** "hoje", "ontem", "há 12 dias" */
function haQuanto(data: Date): string {
  const dias = Math.floor((Date.now() - data.getTime()) / 86_400_000);
  return dias <= 0 ? "hoje" : dias === 1 ? "ontem" : `há ${dias} dias`;
}

const DOIS = (numero: number) => String(numero).padStart(2, "0");
const diaMes = (data: Date) => `${DOIS(data.getDate())}/${DOIS(data.getMonth() + 1)}`;

const FREQUENCIAS: { dias: FrequenciaBackup; rotulo: string }[] = [
  { dias: 0, rotulo: "Desligado" },
  { dias: 15, rotulo: "A cada 15 dias" },
  { dias: 30, rotulo: "A cada 30 dias" },
];

/** Configuração do backup em tempo real (fica na clínica). */
function useConfigBackup(): ConfigBackup | null {
  const [config, setConfig] = useState<ConfigBackup | null>(null);
  useEffect(() => onSnapshot(meuConsultorio(), (foto) => setConfig(lerConfigBackup(foto.data())), () => setConfig(lerConfigBackup(undefined))), []);
  return config;
}

/** Cópia de segurança e planilhas para abrir no Excel. */
export function AbaDados() {
  const { pacientes } = usePacientes();
  const { agendamentos } = useAgendamentos();
  const { orcamentos } = useOrcamentos();
  const { lancamentos } = useLancamentos();
  const { servicos } = useServicos();
  const config = useConfigBackup();
  const [progresso, setProgresso] = useState<ProgressoBackup | null>(null);
  const [salvandoFrequencia, setSalvandoFrequencia] = useState<FrequenciaBackup | null>(null);
  const [arquivoRestaurar, setArquivoRestaurar] = useState<File | null>(null);
  const [arrastando, setArrastando] = useState(false);
  const seletor = useRef<HTMLInputElement>(null);

  const ultima = config?.ultimoEm ?? null;
  const frequencia = config?.frequenciaDias ?? 30;
  const atrasada = !ultima || Date.now() - ultima.getTime() > (frequencia || 30) * 86_400_000;
  const proximo = ultima && frequencia ? new Date(ultima.getTime() + frequencia * 86_400_000) : null;
  const carimbo = hojeIso();
  const porcentagem = progresso ? Math.round((progresso.feitas / progresso.total) * 100) : 0;

  async function copiar() {
    setProgresso({ feitas: 0, total: 1, rotulo: "Começando" });
    try {
      const backup = await fazerBackup(setProgresso);
      const total = Object.values(backup.totais).reduce((soma, valor) => soma + valor, 0);
      notificar.sucesso("Backup baixado", {
        descricao: `${total.toLocaleString("pt-BR")} registros salvos no .zip${backup.origem === "computador" ? " (sem internet: com os dados deste computador)" : ""}. Guarde num lugar seguro.`,
        icone: DatabaseBackup,
      });
    } catch (erro) {
      notificar.falha(erro, "Não consegui gerar o backup");
    } finally {
      window.setTimeout(() => setProgresso(null), 600);
    }
  }

  async function mudarFrequencia(dias: FrequenciaBackup) {
    if (dias === frequencia) return;
    setSalvandoFrequencia(dias);
    try {
      await salvarFrequencia(dias);
      notificar.sucesso(dias ? `Backup automático a cada ${dias} dias` : "Backup automático desligado", {
        icone: History,
        descricao: dias ? "Quando estiver na hora, o sistema baixa o .zip sozinho num computador de administrador." : "Lembre de fazer o backup manual de vez em quando.",
      });
    } catch (erro) {
      notificar.falha(erro, "Não consegui salvar");
    } finally {
      setSalvandoFrequencia(null);
    }
  }

  function escolherArquivo(arquivo: File | undefined | null) {
    if (!arquivo) return;
    setArquivoRestaurar(arquivo);
  }

  function soltar(evento: DragEvent) {
    evento.preventDefault();
    setArrastando(false);
    escolherArquivo(evento.dataTransfer.files[0]);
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
      <CabecalhoAba titulo="Dados e cópia de segurança" texto="Seus dados ficam na nuvem, mas um backup no seu computador nunca é demais." />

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
        titulo="Backup do consultório"
        texto="Um .zip com tudo: clínica, equipe, pacientes, agenda, prontuários, orçamentos, financeiro e conversas."
        extra={
          <span className={cn("shrink-0 rounded-full px-2.5 py-1 text-[11.5px] font-semibold", !config ? "bg-white/6 text-texto-apagado" : atrasada ? "bg-aviso/12 text-aviso" : "bg-sucesso/12 text-sucesso")}>
            {!config ? "..." : ultima ? `Último: ${haQuanto(ultima)}` : "Nunca feito"}
          </span>
        }
      >
        <div className="space-y-5">
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex items-start gap-3 rounded-2xl border border-borda bg-white/2 p-3.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-ouro/10 text-ouro">
                <FileArchive className="size-4.5" />
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-semibold">Backup completo</span>
                <span className="block text-[12px] leading-snug text-texto-apagado">Tudo do consultório, para restaurar aqui mesmo se algo der errado.</span>
              </span>
            </div>
            <div className="flex items-start gap-3 rounded-2xl border border-borda bg-white/2 p-3.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-sucesso/10 text-sucesso">
                <Users className="size-4.5" />
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-semibold">Pacientes em planilha</span>
                <span className="block text-[12px] leading-snug text-texto-apagado">Cadastro completo e o histórico de cada um, com data e hora. Abre no Excel.</span>
              </span>
            </div>
          </div>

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
                  <motion.span className="absolute inset-y-0 left-0 bg-white/25" initial={{ width: 0 }} animate={{ width: `${porcentagem}%` }} exit={{ opacity: 0 }} transition={{ duration: 0.3 }} />
                )}
              </AnimatePresence>
              <span className="relative inline-flex items-center gap-2">
                {progresso === null ? <Download className="size-4.5" /> : porcentagem === 100 ? <Check className="size-4.5" /> : <LoaderCircle className="size-4.5 animate-spin" />}
                {progresso === null ? "Fazer backup agora (.zip)" : `${progresso.rotulo}… ${porcentagem}%`}
              </span>
            </motion.button>
            <p className="flex min-w-56 flex-1 items-start gap-2 text-[12px] text-texto-apagado">
              <ShieldCheck className="mt-px size-4 shrink-0 text-sucesso" />
              {ultima && config?.ultimoPor
                ? `Último feito ${haQuanto(ultima)} por ${config.ultimoPor}${config.ultimoAutomatico ? " (automático)" : ""}. Guarde os arquivos num pen drive ou no Google Drive.`
                : "Os dados são lidos do servidor na hora: o arquivo sai sempre com a versão mais atual. Guarde num pen drive ou no Google Drive."}
            </p>
          </div>

          <div className="border-t border-borda pt-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="flex items-center gap-2 text-[13px] font-semibold">
                  <History className="size-4 text-ciano" /> Backup automático
                </p>
                <p className="mt-0.5 text-[12px] text-texto-apagado">
                  {frequencia === 0
                    ? "Desligado. Só quando você clicar no botão acima."
                    : proximo
                      ? `Próximo por volta de ${diaMes(proximo)}. O .zip vai para a pasta Downloads de quem abrir o sistema.`
                      : "Assim que um administrador abrir o sistema, o .zip vai para a pasta Downloads."}
                </p>
              </div>
              <div role="radiogroup" aria-label="Frequência do backup automático" className="flex rounded-xl border border-borda bg-white/3 p-1">
                {FREQUENCIAS.map(({ dias, rotulo }) => {
                  const ativa = frequencia === dias;
                  return (
                    <button
                      key={dias}
                      type="button"
                      role="radio"
                      aria-checked={ativa}
                      disabled={!config || salvandoFrequencia !== null}
                      onClick={() => void mudarFrequencia(dias)}
                      className={cn("relative h-9 rounded-lg px-3 text-[12.5px] font-semibold transition disabled:cursor-wait", ativa ? "text-fundo" : "text-texto-suave hover:text-texto")}
                    >
                      {ativa && <motion.span layoutId="frequencia-backup" className="absolute inset-0 rounded-lg bg-linear-to-r from-ciano to-ciano/80" transition={{ duration: 0.25, ease: SUAVE }} />}
                      <span className="relative inline-flex items-center gap-1.5">
                        {salvandoFrequencia === dias && <LoaderCircle className="size-3.5 animate-spin" />}
                        {rotulo}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      </Secao>

      <Secao icone={ArchiveRestore} titulo="Restaurar backup" texto="Deu algum problema? Escolha um backup e os dados voltam para o consultório.">
        <button
          type="button"
          onClick={() => seletor.current?.click()}
          onDragOver={(evento) => {
            evento.preventDefault();
            setArrastando(true);
          }}
          onDragLeave={() => setArrastando(false)}
          onDrop={soltar}
          className={cn(
            "flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed px-4 py-7 text-center transition",
            arrastando ? "border-ciano/70 bg-ciano/8" : "border-borda-forte bg-white/2 hover:border-ciano/45 hover:bg-ciano/5",
          )}
        >
          <span className="grid size-11 place-items-center rounded-2xl bg-ciano/10 text-ciano">
            <Upload className="size-5" />
          </span>
          <span className="text-[13.5px] font-semibold">{arrastando ? "Solte o arquivo aqui" : "Escolher arquivo de backup"}</span>
          <span className="text-[12px] text-texto-apagado">Arraste ou clique · aceita o .zip do backup e a cópia .json antiga</span>
        </button>
        <input
          ref={seletor}
          type="file"
          accept=".zip,.json,application/zip,application/json"
          className="hidden"
          onChange={(evento) => {
            escolherArquivo(evento.target.files?.[0]);
            evento.target.value = "";
          }}
        />
        <p className="mt-3 text-[12px] text-texto-apagado">Antes de gravar, o sistema mostra o que tem no arquivo e pergunta como restaurar. Nada muda até você confirmar.</p>
      </Secao>

      <Secao icone={FileSpreadsheet} titulo="Planilhas" texto="Abrem direto no Excel ou Google Planilhas, com acentos e vírgulas certinhos.">
        <div className="grid gap-3 sm:grid-cols-3">
          <BotaoPlanilha icone={Users} titulo="Pacientes" texto={`${pacientes.length} cadastros`} aoClicar={planilhaPacientes} />
          <BotaoPlanilha icone={FileText} titulo="Orçamentos" texto={`${orcamentos.length} orçamentos`} aoClicar={planilhaOrcamentos} />
          <BotaoPlanilha icone={Wallet} titulo="Financeiro" texto="Entradas e despesas" aoClicar={planilhaFinanceiro} />
        </div>
      </Secao>

      <RestaurarBackup arquivo={arquivoRestaurar} aoFechar={() => setArquivoRestaurar(null)} />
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
