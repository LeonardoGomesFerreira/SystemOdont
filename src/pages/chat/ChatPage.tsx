import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { BadgeCheck, ExternalLink, MessageCircleMore, MessagesSquare, Plug, Trash2 } from "lucide-react";
import { useNavigate, useSearchParams } from "react-router";
import { useMensagens } from "@/hooks/useMensagens";
import type { Paciente } from "@/services/pacientes.service";
import {
  abrirConversa,
  avisarLeitura,
  enviarMensagem,
  excluirConversas,
  idDaConversa,
  marcarComoLida,
  reenviarMensagem,
  restaurarConversas,
  type Conversa,
  type Mensagem,
} from "@/services/whatsapp.service";
import { useAgendamentos } from "@/stores/agendamentos.store";
import { useConversas } from "@/stores/conversas.store";
import { usePacientes } from "@/stores/pacientes.store";
import { usePerfil } from "@/stores/perfil.store";
import { cn } from "@/utils/classes";
import { deIso, hojeIso } from "@/utils/datas";
import { abrirLink, linkWhatsApp } from "@/utils/links";
import { nomesResumidos, notificar } from "@/utils/notificar";
import { primeiroNome } from "@/utils/texto";
import type { ContextoResposta } from "./respostas";
import { ConectarWhatsApp } from "./components/ConectarWhatsApp";
import { EnviarModelo } from "./components/EnviarModelo";
import { JanelaConversa } from "./components/JanelaConversa";
import { ListaConversas } from "./components/ListaConversas";
import { NovaConversa } from "./components/NovaConversa";
import { PainelContato } from "./components/PainelContato";

const SUAVE = [0.22, 1, 0.36, 1] as const;
const CHAVE_PAINEL = "systemodont:chat-painel";

function lerPreferenciaPainel(): boolean {
  try {
    return localStorage.getItem(CHAVE_PAINEL) !== "0";
  } catch {
    return true;
  }
}

/**
 * Chat com os pacientes pelo WhatsApp.
 * Conectado ao WhatsApp Business: envia e recebe aqui dentro.
 * Sem conexão (modo simples): guarda o histórico e abre o WhatsApp do computador.
 */
export function ChatPage() {
  const navegar = useNavigate();
  const [parametros, setParametros] = useSearchParams();
  const { carregando, conversas, integracao } = useConversas();
  const { pacientes } = usePacientes();
  const { agendamentos } = useAgendamentos();
  const clinica = usePerfil((estado) => estado.clinica);

  const [selecionadaId, setSelecionadaId] = useState<string | null>(null);
  const [painelAberto, setPainelAberto] = useState(lerPreferenciaPainel);
  const [novaAberta, setNovaAberta] = useState(false);
  const [conectarAberto, setConectarAberto] = useState(false);
  const [modeloAberto, setModeloAberto] = useState(false);
  /** Texto pronto vindo de outra tela (ex.: orçamento) para a conversa aberta. */
  const [rascunho, setRascunho] = useState<{ conversaId: string; texto: string } | null>(null);

  const conversa = conversas.find((item) => item.id === selecionadaId) ?? null;
  const { carregando: carregandoMensagens, mensagens } = useMensagens(selecionadaId);
  const paciente = useMemo(() => (conversa?.pacienteId ? (pacientes.find((item) => item.id === conversa.pacienteId) ?? null) : null), [conversa?.pacienteId, pacientes]);

  /* ---------- Consultas do paciente aberto ---------- */
  const { proxima, totalConsultas } = useMemo(() => {
    if (!paciente) return { proxima: null, totalConsultas: 0 };
    const hoje = hojeIso();
    const dele = agendamentos.filter((agendamento) => agendamento.pacienteId === paciente.id);
    const futuras = dele
      .filter((agendamento) => agendamento.data >= hoje && (agendamento.status === "agendado" || agendamento.status === "confirmado"))
      .sort((a, b) => a.data.localeCompare(b.data) || a.hora.localeCompare(b.hora));
    return { proxima: futuras[0] ?? null, totalConsultas: dele.filter((agendamento) => agendamento.status === "finalizado").length };
  }, [agendamentos, paciente]);

  const contexto: ContextoResposta = useMemo(
    () => ({
      primeiroNome: primeiroNome(conversa?.nome ?? "") || "tudo bem",
      data: proxima ? deIso(proxima.data).toLocaleDateString("pt-BR", { weekday: "short", day: "numeric", month: "short" }).replaceAll(".", "") : "",
      hora: proxima?.hora ?? "",
      procedimento: proxima?.servicos.map((servico) => servico.nome).join(", ") || "Consulta",
      clinica,
      temConsulta: proxima !== null,
    }),
    [conversa?.nome, proxima, clinica],
  );

  /* ---------- ?paciente=ID (vindo da ficha, da agenda...) ---------- */
  const tratado = useRef<string | null>(null);
  useEffect(() => {
    const conversaId = parametros.get("conversa");
    if (conversaId) {
      setSelecionadaId(conversaId);
      setParametros((atual) => {
        atual.delete("conversa");
        return atual;
      }, { replace: true });
      return;
    }
    const pacienteId = parametros.get("paciente");
    if (!pacienteId || carregando || tratado.current === pacienteId) return;
    const alvo = pacientes.find((item) => item.id === pacienteId);
    if (!alvo) return;
    tratado.current = pacienteId;
    const texto = parametros.get("texto");
    if (texto) setRascunho({ conversaId: idDaConversa(alvo), texto });
    void iniciarCom(alvo);
    setParametros((atual) => {
      atual.delete("paciente");
      atual.delete("texto");
      return atual;
    }, { replace: true });
  }, [parametros, carregando, pacientes]);

  /* ---------- Ao abrir uma conversa: zera as não lidas ---------- */
  useEffect(() => {
    if (!conversa || conversa.naoLidas === 0) return;
    marcarComoLida(conversa.id).catch(() => undefined);
    if (integracao.conectado) void avisarLeitura(conversa.id);
  }, [conversa?.id, conversa?.naoLidas, integracao.conectado]);

  // Esc fecha a conversa (no celular volta para a lista)
  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      if (evento.key !== "Escape" || evento.defaultPrevented || novaAberta || conectarAberto || modeloAberto) return;
      if (document.activeElement instanceof HTMLTextAreaElement && document.activeElement.value) return;
      setSelecionadaId(null);
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, [novaAberta, conectarAberto, modeloAberto]);

  /* ---------- Ações ---------- */
  async function iniciarCom(alvo: Paciente) {
    setNovaAberta(false);
    if (!alvo.telefone.replace(/\D/g, "")) {
      notificar.aviso("Paciente sem telefone", { descricao: "Cadastre o celular dele para poder conversar." });
      return;
    }
    const id = idDaConversa(alvo);
    setSelecionadaId(id);
    if (!conversas.some((item) => item.id === id)) {
      await abrirConversa(alvo).catch((erro: unknown) => notificar.falha(erro, "Não consegui abrir a conversa"));
    }
  }

  async function enviar(texto: string) {
    if (!conversa) return;
    setRascunho(null);
    await enviarMensagem({ conversa, texto, conectado: integracao.conectado });
  }

  function enviarComModelo(modelo: { nome: string; idioma: string; parametros: string[] }, texto: string) {
    if (!conversa) return;
    enviarMensagem({ conversa, texto, modelo, conectado: true }).catch((erro: unknown) => notificar.falha(erro, "Não consegui enviar o modelo"));
  }

  function reenviar(mensagem: Mensagem) {
    if (!conversa) return;
    reenviarMensagem(conversa, mensagem).catch((erro: unknown) => notificar.falha(erro, "Ainda não foi"));
  }

  async function excluir(lista: Conversa[]) {
    if (lista.length === 0) return;
    if (lista.some((item) => item.id === selecionadaId)) setSelecionadaId(null);
    try {
      const backup = await excluirConversas(lista);
      notificar.desfazer({
        titulo: lista.length === 1 ? "Conversa excluída" : `${lista.length} conversas excluídas`,
        descricao: lista.length === 1 ? lista[0]!.nome : nomesResumidos(lista.map((item) => item.nome)),
        icone: Trash2,
        aoDesfazer: () => restaurarConversas(backup),
        textoDesfeito: lista.length === 1 ? "Conversa de volta, com todas as mensagens" : "Conversas de volta, com todas as mensagens",
      });
    } catch (erro) {
      notificar.falha(erro, "Não consegui excluir");
    }
  }

  function alternarPainel() {
    setPainelAberto((atual) => {
      try {
        localStorage.setItem(CHAVE_PAINEL, atual ? "0" : "1");
      } catch {
        /* sem armazenamento: só não lembra */
      }
      return !atual;
    });
  }

  const comConversa = useMemo(() => new Set(conversas.map((item) => item.pacienteId).filter((id): id is string => id !== null)), [conversas]);

  return (
    <div className="flex h-[calc(100dvh-6.5rem)] min-h-128 flex-col gap-4 sm:h-[calc(100dvh-8.5rem)]">
      {/* ---------- Cabeçalho ---------- */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: SUAVE }} className="flex flex-wrap items-end justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-2xl font-bold tracking-tight">Chat</h2>
          <p className="mt-1 text-sm text-texto-suave">Converse com seus pacientes pelo WhatsApp sem sair do sistema.</p>
        </div>
        <button
          type="button"
          onClick={() => setConectarAberto(true)}
          className={cn(
            "inline-flex h-10 items-center gap-2 rounded-xl border px-3.5 text-[13px] font-semibold transition",
            integracao.conectado ? "border-sucesso/30 bg-sucesso/8 text-sucesso hover:bg-sucesso/12" : "border-borda-forte bg-white/3 text-texto-suave hover:text-texto",
          )}
        >
          {integracao.conectado ? (
            <>
              <span className="relative flex size-2">
                <span className="absolute inline-flex size-full animate-ping rounded-full bg-sucesso opacity-60" />
                <span className="relative inline-flex size-2 rounded-full bg-sucesso" />
              </span>
              <BadgeCheck className="size-4" /> {integracao.numero || "Conectado"}
            </>
          ) : (
            <>
              <Plug className="size-4" /> Conectar WhatsApp Business
            </>
          )}
        </button>
      </motion.div>

      {/* ---------- Aviso do modo simples ---------- */}
      <AnimatePresence initial={false}>
        {!integracao.conectado && !carregando && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-ciano/25 bg-ciano/6 px-4 py-3">
              <ExternalLink className="size-4.5 shrink-0 text-ciano" />
              <p className="min-w-0 flex-1 text-[12.5px] text-texto-suave">
                <b className="text-texto">Modo simples:</b> as mensagens ficam guardadas aqui e abrem no WhatsApp do computador para você enviar. Conecte o WhatsApp Business para enviar e receber direto nesta tela.
              </p>
              <button type="button" onClick={() => setConectarAberto(true)} className="text-[12.5px] font-semibold text-ciano hover:underline">
                Como conectar
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ---------- As três colunas ---------- */}
      <motion.div
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.45, delay: 0.05, ease: SUAVE }}
        className="flex min-h-0 flex-1 overflow-hidden rounded-3xl border border-borda bg-superficie/60 shadow-xl shadow-black/20"
      >
        <div className={cn("h-full w-full min-w-0 border-borda lg:w-88 lg:shrink-0 lg:border-r", conversa ? "hidden lg:block" : "block")}>
          <ListaConversas conversas={conversas} carregando={carregando} selecionadaId={selecionadaId} aoAbrir={(item) => setSelecionadaId(item.id)} aoNova={() => setNovaAberta(true)} aoExcluir={(lista) => void excluir(lista)} />
        </div>

        <div className={cn("h-full min-w-0 flex-1", conversa ? "block" : "hidden lg:block")}>
          {conversa ? (
            <JanelaConversa
              conversa={conversa}
              mensagens={mensagens}
              carregando={carregandoMensagens}
              integracao={integracao}
              contexto={contexto}
              painelAberto={painelAberto}
              aoAlternarPainel={alternarPainel}
              aoVoltar={() => setSelecionadaId(null)}
              aoEnviar={enviar}
              aoReenviar={reenviar}
              aoUsarModelo={() => setModeloAberto(true)}
              aoAbrirProntuario={conversa.pacienteId ? () => navegar(`/prontuario?paciente=${conversa.pacienteId}`) : null}
              aoAbrirNoWhatsApp={() => void abrirLink(linkWhatsApp(conversa.telefone))}
              rascunho={rascunho?.conversaId === conversa.id ? rascunho.texto : ""}
            />
          ) : (
            <NadaAberto aoNova={() => setNovaAberta(true)} conectado={integracao.conectado} />
          )}
        </div>

        <AnimatePresence initial={false}>
          {conversa && painelAberto && (
            <div className="hidden h-full xl:block">
              <PainelContato conversa={conversa} paciente={paciente} proxima={proxima} totalConsultas={totalConsultas} aoFechar={alternarPainel} />
            </div>
          )}
        </AnimatePresence>
      </motion.div>

      <NovaConversa aberto={novaAberta} pacientes={pacientes} comConversa={comConversa} aoFechar={() => setNovaAberta(false)} aoEscolher={(alvo) => void iniciarCom(alvo)} />
      <ConectarWhatsApp aberto={conectarAberto} integracao={integracao} aoFechar={() => setConectarAberto(false)} />
      <EnviarModelo aberto={modeloAberto} contexto={contexto} aoFechar={() => setModeloAberto(false)} aoEnviar={enviarComModelo} />
    </div>
  );
}

function NadaAberto({ aoNova, conectado }: { aoNova: () => void; conectado: boolean }) {
  return (
    <div className="grid h-full place-items-center bg-[radial-gradient(circle_at_1px_1px,rgb(255_255_255/0.035)_1px,transparent_0)] bg-size-[22px_22px] p-6 text-center">
      <div className="max-w-sm">
        <div className="relative mx-auto size-24">
          <motion.span
            className="absolute inset-0 rounded-4xl border border-sucesso/25 bg-sucesso/8"
            animate={{ rotate: [0, 6, 0, -6, 0] }}
            transition={{ duration: 8, repeat: Infinity, ease: "easeInOut" }}
          />
          <motion.span className="absolute inset-0 grid place-items-center text-sucesso" animate={{ y: [0, -4, 0] }} transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }}>
            <MessagesSquare className="size-10" />
          </motion.span>
        </div>
        <p className="mt-5 text-[16px] font-semibold">Escolha uma conversa</p>
        <p className="mt-1 text-[13px] text-texto-suave">
          {conectado ? "As mensagens dos pacientes chegam aqui na hora, com ✓✓ de entregue e lida." : "Mande lembretes, confirmações e recados com mensagens prontas, em um clique."}
        </p>
        <button
          type="button"
          onClick={aoNova}
          className="mt-5 inline-flex h-11 items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-5 text-[13.5px] font-semibold text-fundo shadow-lg shadow-ouro/20 transition hover:brightness-110"
        >
          <MessageCircleMore className="size-4" /> Nova conversa
        </button>
      </div>
    </div>
  );
}
