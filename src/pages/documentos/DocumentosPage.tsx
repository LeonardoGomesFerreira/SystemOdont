import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { AnimatePresence, motion } from "motion/react";
import { Download, FilePlus2, FileText, History, LoaderCircle, Printer, Send, TriangleAlert } from "lucide-react";
import { BotaoGerarPdf } from "@/components/ui/BotaoGerarPdf";
import { TIPO_POR_ID, TIPOS_DOCUMENTO, type DadosReceita, type TipoDocumento } from "@/constants/documentos";
import { SeletorPaciente } from "@/pages/agenda/components/SeletorPaciente";
import { assinaturaDoPerfil } from "@/pages/orcamentos/documento";
import { atualizarDocumento, excluirDocumentos, marcarEnviado, registrarDocumento, restaurarDocumentos, type DadosDocumento, type DocumentoEmitido } from "@/services/documentos.service";
import { baixarPdf, imprimirPdf } from "@/services/envioPdf.service";
import { useAgendamentos } from "@/stores/agendamentos.store";
import { useAnamneses } from "@/stores/anamneses.store";
import { useDocumentos } from "@/stores/documentos.store";
import { usePacientes } from "@/stores/pacientes.store";
import { usePerfil } from "@/stores/perfil.store";
import { cn } from "@/utils/classes";
import { enviarPdfComAviso } from "@/utils/enviarPdfComAviso";
import { nomesResumidos, notificar } from "@/utils/notificar";
import { primeiroNome } from "@/utils/texto";
import { FormAtestado, FormDeclaracao } from "./components/FormAtestado";
import { FormReceita } from "./components/FormReceita";
import { HistoricoDocumentos } from "./components/HistoricoDocumentos";
import { PreviaPdf } from "./components/PreviaPdf";
import { alertasDaAnamnese, consultaDoDia, dadosIniciais, gerarPdf, pacienteParaDocumento, resumoDe } from "./documentos";

const SUAVE = [0.22, 1, 0.36, 1] as const;
type Acao = "baixar" | "imprimir" | "enviar";

const ARTIGO: Record<TipoDocumento, { rotulo: string; feminino: boolean }> = {
  receita: { rotulo: "Receita", feminino: true },
  atestado: { rotulo: "Atestado", feminino: false },
  declaracao: { rotulo: "Declaração", feminino: true },
};

function legendaDe(tipo: TipoDocumento, nome: string, clinica: string): string {
  const ola = `Olá, ${primeiroNome(nome) || nome}!`;
  const de = clinica ? ` da ${clinica}` : "";
  if (tipo === "receita") return `${ola} Segue a sua receita${de}. Qualquer dúvida sobre como tomar os medicamentos, é só chamar por aqui.`;
  if (tipo === "atestado") return `${ola} Segue o seu atestado${de}.`;
  return `${ola} Segue a sua declaração de comparecimento${de}.`;
}

/**
 * Documentos clínicos: receituário, atestado e declaração de comparecimento.
 * Prévia do PDF ao vivo; baixar, imprimir ou mandar no WhatsApp;
 * tudo fica no histórico para abrir, editar e reenviar depois.
 */
export function DocumentosPage() {
  const navegar = useNavigate();
  const [parametros, setParametros] = useSearchParams();
  const perfil = usePerfil();
  const assinatura = assinaturaDoPerfil(perfil);
  const pacientes = usePacientes((estado) => estado.pacientes);
  const agendamentos = useAgendamentos((estado) => estado.agendamentos);
  const anamneses = useAnamneses((estado) => estado.porPaciente);
  const documentos = useDocumentos((estado) => estado.documentos);
  const carregandoDocumentos = useDocumentos((estado) => estado.carregando);

  const [tipo, setTipo] = useState<TipoDocumento>(() => {
    const pedido = parametros.get("tipo");
    return pedido === "atestado" || pedido === "declaracao" ? pedido : "receita";
  });
  const [pacienteId, setPacienteId] = useState(() => parametros.get("paciente") ?? "");
  const [conteudos, setConteudos] = useState<Record<TipoDocumento, DadosDocumento>>(() => ({
    receita: dadosIniciais("receita"),
    atestado: dadosIniciais("atestado"),
    declaracao: dadosIniciais("declaracao"),
  }));
  /** Documento do histórico que está no formulário (emitir de novo atualiza ele). */
  const [abertoId, setAbertoId] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState<Acao | null>(null);
  const topo = useRef<HTMLDivElement>(null);

  // O endereço (?paciente=...&tipo=...) só serve para abrir; depois limpamos
  useEffect(() => {
    if (parametros.has("paciente") || parametros.has("tipo")) setParametros({}, { replace: true });
  }, [parametros, setParametros]);

  const paciente = pacientes.find((item) => item.id === pacienteId) ?? null;
  const pacienteDoc = useMemo(() => pacienteParaDocumento(paciente), [paciente]);
  const atual = conteudos[tipo];
  const alertas = useMemo(() => alertasDaAnamnese(paciente ? anamneses.get(paciente.id) : undefined), [anamneses, paciente]);
  const consulta = paciente ? consultaDoDia(agendamentos, paciente.id, atual.dados.data) : null;
  const ultimaReceita = useMemo(
    () => (documentos.find((documento) => documento.tipo === "receita" && documento.pacienteId === pacienteId && documento.id !== abertoId)?.dados as DadosReceita | undefined) ?? null,
    [documentos, pacienteId, abertoId],
  );

  // Atestado/declaração: já vem com o horário da consulta do dia, se tiver
  useEffect(() => {
    if (!consulta || tipo === "receita") return;
    const { dados } = conteudos[tipo];
    if ("horaInicio" in dados && !dados.horaInicio && !dados.horaFim) mudar({ horaInicio: consulta.inicio, horaFim: consulta.fim });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [consulta?.inicio, consulta?.fim, tipo, pacienteId]);

  function mudar(parcial: Record<string, unknown>) {
    setConteudos((anteriores) => {
      const doTipo = anteriores[tipo];
      return { ...anteriores, [tipo]: { ...doTipo, dados: { ...doTipo.dados, ...parcial } } as DadosDocumento };
    });
  }

  function trocarPaciente(id: string) {
    setPacienteId(id);
    setAbertoId(null);
  }

  function trocarTipo(novo: TipoDocumento) {
    setTipo(novo);
    setAbertoId(null);
  }

  /* ---------- Emitir (baixar / imprimir / enviar) ---------- */
  const faltando =
    !paciente ? "Escolha o paciente" : atual.tipo === "receita" && atual.dados.itens.filter((item) => item.nome.trim()).length === 0 ? "Adicione pelo menos um medicamento" : "";

  async function emitir(acao: Acao, documento: DadosDocumento = atual, registroId: string | null = abertoId, dono = paciente) {
    if (!dono) return notificar.aviso("Escolha o paciente", { descricao: "O documento sai com o nome e os dados do paciente." });
    if (documento.tipo === "receita" && !documento.dados.itens.some((item) => item.nome.trim())) return notificar.aviso("Adicione pelo menos um medicamento");
    setOcupado(acao);
    try {
      const doc = pacienteParaDocumento(dono);
      const { pdf, nome } = await gerarPdf(documento, doc, assinatura);
      const registro = { ...documento, pacienteId: dono.id, pacienteNome: dono.nome, data: documento.dados.data, resumo: resumoDe(documento) } as Parameters<typeof registrarDocumento>[0];
      let id = registroId;
      if (id) void atualizarDocumento(id, registro);
      else {
        id = registrarDocumento(registro).id;
        if (documento === atual) setAbertoId(id);
      }

      if (acao === "baixar") {
        baixarPdf(pdf, nome); // baixarPdf já avisa "PDF salvo em Downloads"
      } else if (acao === "imprimir") {
        imprimirPdf(pdf);
      } else {
        const ok = await enviarPdfComAviso(
          { paciente: { id: dono.id, nome: dono.nome, telefone: dono.telefone }, pdf, nomeArquivo: nome, legenda: legendaDe(documento.tipo, dono.nome, assinatura.clinica) },
          { ...ARTIGO[documento.tipo], aoVerConversa: () => navegar(`/chat?paciente=${encodeURIComponent(dono.id)}`) },
        );
        if (ok) void marcarEnviado(id);
      }
    } catch (erro) {
      notificar.falha(erro, "Não consegui gerar o PDF");
    } finally {
      setOcupado(null);
    }
  }

  // Atalhos: Ctrl+P imprime, Ctrl+Enter envia
  const emitirRef = useRef(emitir);
  emitirRef.current = emitir;
  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      if (!(evento.ctrlKey || evento.metaKey)) return;
      if (evento.key.toLowerCase() === "p") {
        evento.preventDefault();
        void emitirRef.current("imprimir");
      } else if (evento.key === "Enter") {
        evento.preventDefault();
        void emitirRef.current("enviar");
      }
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, []);

  /* ---------- Histórico ---------- */
  function abrirDoHistorico(documento: DocumentoEmitido) {
    setTipo(documento.tipo);
    setPacienteId(documento.pacienteId);
    setConteudos((anteriores) => ({ ...anteriores, [documento.tipo]: { tipo: documento.tipo, dados: documento.dados } as DadosDocumento }));
    setAbertoId(documento.id);
    topo.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    notificar.info(`${TIPO_POR_ID.get(documento.tipo)!.curto} ${ARTIGO[documento.tipo].feminino ? "aberta" : "aberto"} para editar`, { descricao: documento.pacienteNome, duracao: 3000 });
  }

  function doHistorico(acao: Acao, documento: DocumentoEmitido) {
    const dono = pacientes.find((item) => item.id === documento.pacienteId);
    if (!dono) return notificar.aviso("Paciente não encontrado", { descricao: "O cadastro deste paciente foi excluído." });
    void emitir(acao, { tipo: documento.tipo, dados: documento.dados } as DadosDocumento, documento.id, dono);
  }

  function excluir(lista: DocumentoEmitido[]) {
    void excluirDocumentos(lista);
    if (abertoId && lista.some((documento) => documento.id === abertoId)) setAbertoId(null);
    notificar.desfazer({
      titulo: lista.length === 1 ? "Documento excluído" : `${lista.length} documentos excluídos`,
      descricao: lista.length === 1 ? `${TIPO_POR_ID.get(lista[0]!.tipo)!.curto} · ${lista[0]!.pacienteNome}` : nomesResumidos([...new Set(lista.map((documento) => documento.pacienteNome))]),
      aoDesfazer: () => restaurarDocumentos(lista),
      textoDesfeito: lista.length === 1 ? "Documento de volta" : "Documentos de volta",
    });
  }

  /* ---------- Prévia ---------- */
  const chavePrevia = JSON.stringify([atual, pacienteDoc, assinatura]);

  return (
    <div ref={topo} className="scroll-mt-6 space-y-5 pb-24">
      {/* ---------- Cabeçalho ---------- */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: SUAVE }} className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Documentos</h2>
          <p className="mt-1 text-sm text-texto-suave">Receitas, atestados e declarações em PDF, com os dados da clínica e do paciente — prontos para imprimir ou mandar no WhatsApp.</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
        <AnimatePresence>
          {abertoId && (
            <motion.button
              type="button"
              initial={{ opacity: 0, scale: 0.9 }}
              animate={{ opacity: 1, scale: 1 }}
              exit={{ opacity: 0, scale: 0.9 }}
              onClick={() => {
                setAbertoId(null);
                setConteudos((anteriores) => ({ ...anteriores, [tipo]: dadosIniciais(tipo) }));
              }}
              className="inline-flex h-10 items-center gap-2 rounded-xl border border-borda-forte px-3.5 text-[13px] font-semibold text-texto-suave transition hover:border-ouro/40 hover:text-ouro"
            >
              <FilePlus2 className="size-4" /> Começar um novo
            </motion.button>
          )}
        </AnimatePresence>
        <BotaoGerarPdf
          tamanho="p"
          opcoes={[
            {
              id: "atual",
              rotulo: `${TIPO_POR_ID.get(tipo)!.rotulo} na tela`,
              descricao: paciente ? `${paciente.nome} · fica salvo no histórico` : undefined,
              icone: FileText,
              bloqueio: faltando || undefined,
              acao: (modo) => emitir(modo),
            },
            {
              id: "historico",
              rotulo: "Histórico de documentos",
              descricao: `${documentos.length} ${documentos.length === 1 ? "documento emitido" : "documentos emitidos"}`,
              icone: History,
              bloqueio: carregandoDocumentos ? "Carregando o histórico..." : documentos.length === 0 ? "Nenhum documento emitido ainda" : undefined,
              gerar: async () => (await import("@/utils/pdf/relatorios/documentos")).pdfHistoricoDeDocumentos(documentos, assinatura),
            },
          ]}
        />
        </div>
      </motion.div>

      {/* ---------- Tipo ---------- */}
      <div className="grid gap-2.5 sm:grid-cols-3" role="tablist" aria-label="Tipo de documento">
        {TIPOS_DOCUMENTO.map((opcao, indice) => {
          const ativo = tipo === opcao.id;
          return (
            <motion.button
              key={opcao.id}
              type="button"
              role="tab"
              aria-selected={ativo}
              onClick={() => trocarTipo(opcao.id)}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: indice * 0.05, ease: SUAVE }}
              className={cn("relative flex items-center gap-3 rounded-2xl border p-3.5 text-left transition", ativo ? "border-ouro/50" : "border-borda bg-superficie/50 hover:border-borda-forte")}
            >
              {ativo && <motion.span layoutId="tipo-documento" className="absolute inset-0 rounded-2xl bg-ouro/8 shadow-lg shadow-ouro/10" transition={{ type: "spring", stiffness: 420, damping: 34 }} />}
              <span className={cn("relative grid size-10 shrink-0 place-items-center rounded-xl transition", ativo ? "bg-ouro text-fundo" : "bg-white/5 text-texto-suave")}>
                <opcao.icone className="size-5" />
              </span>
              <span className="relative min-w-0">
                <span className={cn("block text-[14px] font-semibold", ativo ? "text-ouro-claro" : "text-texto")}>{opcao.rotulo}</span>
                <span className="block truncate text-[12px] text-texto-apagado">{opcao.descricao}</span>
              </span>
            </motion.button>
          );
        })}
      </div>

      {/* ---------- Formulário + prévia ---------- */}
      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,25rem)] xl:grid-cols-[minmax(0,1fr)_minmax(0,28rem)]">
        <section className="min-w-0 space-y-5 rounded-3xl border border-borda bg-superficie/60 p-4 sm:p-5">
          <SeletorPaciente pacientes={pacientes} valor={pacienteId} aoEscolher={(escolhido) => trocarPaciente(escolhido?.id ?? "")} />

          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={tipo} initial={{ opacity: 0, x: 12 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -12 }} transition={{ duration: 0.22, ease: SUAVE }}>
              {atual.tipo === "receita" && <FormReceita dados={atual.dados} aoMudar={mudar} alertas={alertas} ultima={ultimaReceita} />}
              {atual.tipo === "atestado" && <FormAtestado dados={atual.dados} aoMudar={mudar} consulta={consulta} />}
              {atual.tipo === "declaracao" && <FormDeclaracao dados={atual.dados} aoMudar={mudar} consulta={consulta} responsavel={paciente?.responsavelNome ?? ""} />}
            </motion.div>
          </AnimatePresence>
        </section>

        <aside className="min-w-0 lg:sticky lg:top-4 lg:self-start">
          <div className="space-y-3 rounded-3xl border border-borda bg-superficie/60 p-3.5">
            <div className="flex items-center justify-between px-1">
              <p className="text-[13px] font-semibold text-texto">Prévia do PDF</p>
              {abertoId && <span className="rounded-full bg-ouro/12 px-2 py-0.5 text-[11px] font-semibold text-ouro-claro">Editando um já emitido</span>}
            </div>
            <PreviaPdf chave={chavePrevia} gerar={async () => (await gerarPdf(atual, pacienteDoc, assinatura)).pdf} />

            <AnimatePresence initial={false}>
              {faltando && (
                <motion.p initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="flex items-center gap-1.5 px-1 text-[12px] font-medium text-aviso">
                  <TriangleAlert className="size-3.5" /> {faltando} para emitir.
                </motion.p>
              )}
            </AnimatePresence>

            <div className="grid grid-cols-2 gap-2">
              <BotaoAcao rotulo="Baixar PDF" icone={Download} carregando={ocupado === "baixar"} desativado={Boolean(faltando) || ocupado !== null} aoClicar={() => void emitir("baixar")} />
              <BotaoAcao rotulo="Imprimir" atalho="Ctrl P" icone={Printer} carregando={ocupado === "imprimir"} desativado={Boolean(faltando) || ocupado !== null} aoClicar={() => void emitir("imprimir")} />
            </div>
            <motion.button
              type="button"
              whileTap={{ scale: 0.98 }}
              disabled={Boolean(faltando) || ocupado !== null || !paciente?.telefone}
              onClick={() => void emitir("enviar")}
              title={paciente && !paciente.telefone ? "Paciente sem telefone no cadastro" : "Mandar o PDF pelo WhatsApp"}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-linear-to-r from-sucesso to-sucesso/80 text-[14px] font-semibold text-white shadow-lg shadow-sucesso/20 transition hover:brightness-110 disabled:opacity-45 disabled:shadow-none"
            >
              {ocupado === "enviar" ? <LoaderCircle className="size-4.5 animate-spin" /> : <Send className="size-4.5" />}
              {paciente && !paciente.telefone ? "Paciente sem telefone" : "Enviar no WhatsApp"}
              <kbd className="ml-1 hidden rounded-md bg-black/15 px-1.5 py-0.5 text-[10px] font-bold sm:inline">Ctrl Enter</kbd>
            </motion.button>
          </div>
        </aside>
      </div>

      {/* ---------- Histórico ---------- */}
      <HistoricoDocumentos
        documentos={documentos}
        carregando={carregandoDocumentos}
        paciente={paciente ? { id: paciente.id, nome: paciente.nome } : null}
        abertoId={abertoId}
        aoAbrir={abrirDoHistorico}
        aoBaixar={(documento) => doHistorico("baixar", documento)}
        aoEnviar={(documento) => doHistorico("enviar", documento)}
        aoExcluir={excluir}
      />
    </div>
  );
}

function BotaoAcao({ rotulo, icone: Icone, atalho, carregando, desativado, aoClicar }: { rotulo: string; icone: typeof Download; atalho?: string; carregando: boolean; desativado: boolean; aoClicar: () => void }) {
  return (
    <motion.button
      type="button"
      whileTap={{ scale: 0.97 }}
      disabled={desativado}
      onClick={aoClicar}
      className="inline-flex h-11 items-center justify-center gap-2 rounded-xl border border-borda-forte bg-white/3 text-[13px] font-semibold text-texto transition hover:border-ouro/40 hover:bg-ouro/8 hover:text-ouro-claro disabled:opacity-45"
    >
      {carregando ? <LoaderCircle className="size-4 animate-spin" /> : <Icone className="size-4" />} {rotulo}
      {atalho && <kbd className="hidden rounded border border-borda px-1 text-[10px] font-bold text-texto-apagado xl:inline">{atalho}</kbd>}
    </motion.button>
  );
}
