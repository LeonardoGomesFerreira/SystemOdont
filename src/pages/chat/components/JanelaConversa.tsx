import { Fragment, useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ArrowDown, ArrowLeft, ExternalLink, HeartPulse, LayoutTemplate, LockKeyhole, PanelRight, RotateCw, SendHorizontal, Sparkles, Zap } from "lucide-react";
import { AvatarPaciente } from "@/pages/pacientes/components/AvatarPaciente";
import type { Conversa, IntegracaoWhatsApp, Mensagem } from "@/services/whatsapp.service";
import { cn } from "@/utils/classes";
import { estilo } from "@/utils/estilo";
import { mascaraTelefone } from "@/utils/brasil";
import { notificar } from "@/utils/notificar";
import { RESPOSTAS, type ContextoResposta, type RespostaRapida } from "../respostas";
import { IconeStatus } from "./ListaConversas";

const SUAVE = [0.22, 1, 0.36, 1] as const;

/** *negrito*, _itálico_ e ~riscado~ como no WhatsApp. */
function Formatado({ texto }: { texto: string }) {
  const partes = texto.split(/(\*[^*\n]+\*|_[^_\n]+_|~[^~\n]+~)/g);
  return (
    <>
      {partes.map((parte, indice) => {
        if (/^\*[^*]+\*$/.test(parte)) return <b key={indice}>{parte.slice(1, -1)}</b>;
        if (/^_[^_]+_$/.test(parte)) return <i key={indice}>{parte.slice(1, -1)}</i>;
        if (/^~[^~]+~$/.test(parte)) return <s key={indice}>{parte.slice(1, -1)}</s>;
        return <Fragment key={indice}>{parte}</Fragment>;
      })}
    </>
  );
}

/** "Hoje", "Ontem", "segunda-feira, 2 de novembro" */
function rotuloDoDia(data: Date): string {
  const hoje = new Date();
  const inicio = (valor: Date) => new Date(valor.getFullYear(), valor.getMonth(), valor.getDate()).getTime();
  const dias = Math.round((inicio(hoje) - inicio(data)) / 86_400_000);
  if (dias === 0) return "Hoje";
  if (dias === 1) return "Ontem";
  return data.toLocaleDateString("pt-BR", { weekday: "long", day: "numeric", month: "long", ...(data.getFullYear() !== hoje.getFullYear() ? { year: "numeric" } : {}) });
}

interface JanelaConversaProps {
  conversa: Conversa;
  mensagens: Mensagem[];
  carregando: boolean;
  integracao: IntegracaoWhatsApp;
  contexto: ContextoResposta;
  painelAberto: boolean;
  aoAlternarPainel: () => void;
  aoVoltar: () => void;
  aoEnviar: (texto: string) => Promise<void>;
  aoReenviar: (mensagem: Mensagem) => void;
  aoUsarModelo: () => void;
  aoAbrirProntuario: (() => void) | null;
  aoAbrirNoWhatsApp: () => void;
  /** Texto que já aparece no campo (vindo de outra tela). */
  rascunho?: string;
}

/** A conversa aberta: cabeçalho, balões e o campo para escrever. */
export function JanelaConversa(props: JanelaConversaProps) {
  const { conversa, mensagens, carregando, integracao, contexto, painelAberto, aoAlternarPainel, aoVoltar, aoEnviar, aoReenviar, aoUsarModelo, aoAbrirProntuario, aoAbrirNoWhatsApp, rascunho = "" } = props;
  const rolagem = useRef<HTMLDivElement>(null);
  const [noFim, setNoFim] = useState(true);
  const [novas, setNovas] = useState(0);
  const quantidadeAnterior = useRef(0);

  const janelaAberta = conversa.janelaAte !== null && conversa.janelaAte.getTime() > Date.now();
  const bloqueado = integracao.conectado && !janelaAberta;
  const horasRestantes = janelaAberta ? Math.max(1, Math.round((conversa.janelaAte!.getTime() - Date.now()) / 3_600_000)) : 0;

  // Rola até o fim ao abrir e quando chega/sai mensagem (se a pessoa já estava lá embaixo)
  useLayoutEffect(() => {
    const area = rolagem.current;
    if (!area) return;
    const chegaram = mensagens.length - quantidadeAnterior.current;
    const ultimaMinha = mensagens.at(-1)?.de === "clinica";
    if (quantidadeAnterior.current === 0 || noFim || ultimaMinha) {
      area.scrollTo({ top: area.scrollHeight, behavior: quantidadeAnterior.current === 0 ? "auto" : "smooth" });
      setNovas(0);
    } else if (chegaram > 0) setNovas((atual) => atual + chegaram);
    quantidadeAnterior.current = mensagens.length;
  }, [mensagens]);

  useEffect(() => {
    quantidadeAnterior.current = 0;
    setNovas(0);
    setNoFim(true);
  }, [conversa.id]);

  function aoRolar() {
    const area = rolagem.current;
    if (!area) return;
    const pertoDoFim = area.scrollHeight - area.scrollTop - area.clientHeight < 120;
    setNoFim(pertoDoFim);
    if (pertoDoFim) setNovas(0);
  }

  const telefone = conversa.telefone.startsWith("55") ? mascaraTelefone(conversa.telefone.slice(2)) : conversa.telefone;

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* ---------- Cabeçalho ---------- */}
      <div className="flex items-center gap-3 border-b border-borda bg-elevado/60 px-3 py-2.5 backdrop-blur-xl sm:px-4">
        <button type="button" onClick={aoVoltar} aria-label="Voltar para as conversas" className="grid size-9 place-items-center rounded-xl text-texto-suave transition hover:bg-white/8 lg:hidden">
          <ArrowLeft className="size-4.5" />
        </button>
        <AvatarPaciente nome={conversa.nome} />
        <div className="min-w-0 flex-1">
          <p className="truncate text-[14.5px] font-semibold">{conversa.nome}</p>
          <p className="flex items-center gap-1.5 truncate text-[12px] text-texto-apagado">
            {telefone || "Sem telefone"}
            {integracao.conectado && (
              <>
                <span>·</span>
                <span className={janelaAberta ? "text-sucesso" : "text-aviso"}>
                  <span className="sm:hidden">{janelaAberta ? `${horasRestantes} h livres` : "janela fechada"}</span>
                  <span className="hidden sm:inline">{janelaAberta ? `pode responder por mais ${horasRestantes} h` : "fora da janela de 24 h"}</span>
                </span>
              </>
            )}
          </p>
        </div>
        {aoAbrirProntuario && (
          <BotaoTopo rotulo="Abrir prontuário" aoClicar={aoAbrirProntuario}>
            <HeartPulse className="size-4" />
          </BotaoTopo>
        )}
        <BotaoTopo rotulo="Abrir no WhatsApp do computador" aoClicar={aoAbrirNoWhatsApp}>
          <ExternalLink className="size-4" />
        </BotaoTopo>
        <BotaoTopo rotulo={painelAberto ? "Esconder detalhes" : "Ver detalhes do paciente"} aoClicar={aoAlternarPainel} ativo={painelAberto} className="hidden xl:grid">
          <PanelRight className="size-4" />
        </BotaoTopo>
      </div>

      {/* ---------- Mensagens ---------- */}
      <div className="relative min-h-0 flex-1">
        <div
          ref={rolagem}
          onScroll={aoRolar}
          className="barra-fina h-full overflow-y-auto bg-[radial-gradient(circle_at_1px_1px,rgb(255_255_255/0.035)_1px,transparent_0)] bg-size-[22px_22px] px-3 py-4 sm:px-6"
        >
          {carregando ? (
            <div className="space-y-3">
              {[60, 40, 70, 30].map((largura, indice) => (
                <div key={indice} className={cn("h-12 animate-pulse rounded-2xl bg-white/5", indice % 2 ? "ml-auto" : "")} ref={estilo({ width: `${largura}%` })} />
              ))}
            </div>
          ) : mensagens.length === 0 ? (
            <Vazio nome={contexto.primeiroNome} contexto={contexto} bloqueado={bloqueado} aoEscolher={(texto) => void aoEnviar(texto)} />
          ) : (
            <div className="mx-auto max-w-3xl space-y-1">
              {mensagens.map((mensagem, indice) => {
                const anterior = mensagens[indice - 1];
                const novoDia = !anterior || anterior.criadaEm.toDateString() !== mensagem.criadaEm.toDateString();
                const continua = !novoDia && anterior?.de === mensagem.de && mensagem.criadaEm.getTime() - anterior.criadaEm.getTime() < 5 * 60_000;
                return (
                  <Fragment key={mensagem.id}>
                    {novoDia && (
                      <div className="sticky top-0 z-10 flex justify-center py-2">
                        <span className="rounded-lg border border-borda bg-elevado/90 px-3 py-1 text-[11.5px] font-semibold text-texto-suave shadow-lg shadow-black/20 backdrop-blur-xl first-letter:uppercase">
                          {rotuloDoDia(mensagem.criadaEm)}
                        </span>
                      </div>
                    )}
                    <Bolha mensagem={mensagem} continua={continua} conectado={integracao.conectado} aoReenviar={() => aoReenviar(mensagem)} />
                  </Fragment>
                );
              })}
            </div>
          )}
        </div>

        <AnimatePresence>
          {!noFim && (
            <motion.button
              type="button"
              initial={{ opacity: 0, scale: 0.8, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.8, y: 8 }}
              onClick={() => rolagem.current?.scrollTo({ top: rolagem.current.scrollHeight, behavior: "smooth" })}
              className="absolute right-5 bottom-4 inline-flex items-center gap-1.5 rounded-full border border-borda-forte bg-elevado px-3 py-2 text-[12px] font-semibold shadow-xl shadow-black/40"
            >
              <ArrowDown className="size-4" />
              {novas > 0 && <span className="rounded-full bg-sucesso px-1.5 text-[10.5px] font-bold text-fundo">{novas}</span>}
            </motion.button>
          )}
        </AnimatePresence>
      </div>

      {/* ---------- Escrever ---------- */}
      <Compositor key={`${conversa.id}-${rascunho.length}`} rascunho={rascunho} contexto={contexto} bloqueado={bloqueado} conectado={integracao.conectado} aoEnviar={aoEnviar} aoUsarModelo={aoUsarModelo} />
    </div>
  );
}

/* ------------------------------------------------------------------ */

function Bolha({ mensagem, continua, conectado, aoReenviar }: { mensagem: Mensagem; continua: boolean; conectado: boolean; aoReenviar: () => void }) {
  const minha = mensagem.de === "clinica";
  return (
    <motion.div
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      transition={{ duration: 0.2, ease: SUAVE }}
      className={cn("flex", minha ? "justify-end" : "justify-start", !continua && "pt-1.5")}
    >
      <div
        className={cn(
          "relative max-w-[min(34rem,85%)] rounded-2xl px-3 pt-2 pb-1.5 text-[13.5px] leading-relaxed shadow-md shadow-black/20",
          minha ? "bg-(--cor-bolha) text-texto" : "border border-borda bg-elevado text-texto",
          !continua && (minha ? "rounded-tr-md" : "rounded-tl-md"),
          mensagem.status === "falhou" && "ring-1 ring-perigo/60",
        )}
      >
        {mensagem.tipo === "modelo" && (
          <p className="mb-1 inline-flex items-center gap-1 rounded-md bg-black/20 px-1.5 py-px text-[10.5px] font-semibold text-sucesso">
            <LayoutTemplate className="size-3" /> Modelo {mensagem.modelo}
          </p>
        )}
        <p className="wrap-break-word whitespace-pre-wrap">
          <Formatado texto={mensagem.texto} />
        </p>
        <p className="mt-0.5 flex items-center justify-end gap-1 text-[10.5px] text-texto-apagado">
          {mensagem.status === "manual" && minha && <span>aberta no WhatsApp ·</span>}
          {mensagem.criadaEm.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" })}
          {minha && <IconeStatus status={mensagem.status} />}
        </p>
        {mensagem.status === "falhou" && (
          <div className="mt-1.5 flex items-center gap-2 border-t border-perigo/20 pt-1.5 text-[11.5px] text-perigo">
            <span className="min-w-0 flex-1 truncate" title={mensagem.erro}>
              Não enviada{mensagem.erro ? `: ${mensagem.erro}` : ""}
            </span>
            {conectado && (
              <button type="button" onClick={aoReenviar} className="inline-flex shrink-0 items-center gap-1 rounded-md px-1.5 py-0.5 font-semibold hover:bg-perigo/15">
                <RotateCw className="size-3" /> Tentar de novo
              </button>
            )}
          </div>
        )}
      </div>
    </motion.div>
  );
}

function Vazio({ nome, contexto, bloqueado, aoEscolher }: { nome: string; contexto: ContextoResposta; bloqueado: boolean; aoEscolher: (texto: string) => void }) {
  const sugestoes = RESPOSTAS.filter((resposta) => !resposta.precisaConsulta || contexto.temConsulta).slice(0, 4);
  return (
    <div className="grid h-full place-items-center px-4 text-center">
      <div className="max-w-md">
        <motion.span
          className="mx-auto grid size-16 place-items-center rounded-2xl border border-sucesso/30 bg-sucesso/10 text-sucesso"
          animate={{ y: [0, -5, 0] }}
          transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
        >
          <Sparkles className="size-7" />
        </motion.span>
        <p className="mt-4 text-[15px] font-semibold">Diga olá para {nome}</p>
        <p className="mt-1 text-[12.5px] text-texto-suave">{bloqueado ? "Para começar a conversa pelo WhatsApp Business, envie um modelo aprovado." : "Comece com uma das mensagens prontas ou escreva a sua."}</p>
        {!bloqueado && (
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            {sugestoes.map((resposta) => {
              const Icone = resposta.icone;
              return (
                <button
                  key={resposta.id}
                  type="button"
                  onClick={() => aoEscolher(resposta.montar(contexto))}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-borda bg-white/3 px-3 py-2 text-[12.5px] font-semibold text-texto-suave transition hover:border-sucesso/40 hover:text-texto"
                >
                  <Icone className={cn("size-4", resposta.cor)} /> {resposta.titulo}
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Campo de mensagem com "/" para respostas rápidas                   */
/* ------------------------------------------------------------------ */

function Compositor({ rascunho, contexto, bloqueado, conectado, aoEnviar, aoUsarModelo }: { rascunho: string; contexto: ContextoResposta; bloqueado: boolean; conectado: boolean; aoEnviar: (texto: string) => Promise<void>; aoUsarModelo: () => void }) {
  const [texto, setTexto] = useState(rascunho);
  const [menuAberto, setMenuAberto] = useState(false);
  const [destacada, setDestacada] = useState(0);
  const [enviando, setEnviando] = useState(false);
  const campo = useRef<HTMLTextAreaElement>(null);
  // Celular: placeholder curto (senão quebra em 3 linhas)
  const [estreito] = useState(() => typeof window !== "undefined" && window.matchMedia("(max-width: 640px)").matches);

  const termo = texto.startsWith("/") ? texto.slice(1).toLowerCase() : "";
  const opcoes = useMemo(
    () => RESPOSTAS.filter((resposta) => (!resposta.precisaConsulta || contexto.temConsulta) && (!termo || resposta.atalho.includes(termo) || resposta.titulo.toLowerCase().includes(termo))),
    [termo, contexto.temConsulta],
  );
  const mostrarMenu = menuAberto || (texto.startsWith("/") && !texto.includes("\n") && opcoes.length > 0);

  // O campo cresce com o texto (até 6 linhas)
  useLayoutEffect(() => {
    const elemento = campo.current;
    if (!elemento) return;
    elemento.style.height = "auto";
    elemento.style.height = `${Math.min(elemento.scrollHeight, 168)}px`;
  }, [texto]);

  useEffect(() => setDestacada(0), [termo, menuAberto]);

  // Chegou com texto pronto: já deixa o cursor no fim para revisar e enviar
  useEffect(() => {
    if (!rascunho || !campo.current) return;
    campo.current.focus();
    campo.current.setSelectionRange(rascunho.length, rascunho.length);
  }, [rascunho]);

  function escolher(resposta: RespostaRapida) {
    setTexto(resposta.montar(contexto));
    setMenuAberto(false);
    window.setTimeout(() => campo.current?.focus(), 30);
  }

  async function enviar() {
    const limpo = texto.trim();
    if (!limpo || bloqueado || enviando) return;
    setEnviando(true);
    setTexto("");
    try {
      await aoEnviar(limpo);
    } catch {
      notificar.erro("A mensagem não foi enviada", { descricao: "Ela ficou marcada em vermelho na conversa: dá para tentar de novo." });
    } finally {
      setEnviando(false);
      campo.current?.focus();
    }
  }

  function aoTeclar(evento: KeyboardEvent<HTMLTextAreaElement>) {
    if (mostrarMenu && opcoes.length > 0) {
      if (evento.key === "ArrowDown" || evento.key === "ArrowUp") {
        evento.preventDefault();
        setDestacada((atual) => (atual + (evento.key === "ArrowDown" ? 1 : -1) + opcoes.length) % opcoes.length);
        return;
      }
      if (evento.key === "Enter" || evento.key === "Tab") {
        evento.preventDefault();
        escolher(opcoes[destacada]!);
        return;
      }
      if (evento.key === "Escape") {
        setMenuAberto(false);
        if (texto.startsWith("/")) setTexto("");
        return;
      }
    }
    if (evento.key === "Enter" && !evento.shiftKey) {
      evento.preventDefault();
      void enviar();
    }
  }

  if (bloqueado) {
    return (
      <div className="flex flex-wrap items-center gap-3 border-t border-borda bg-aviso/5 px-4 py-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-aviso/12 text-aviso">
          <LockKeyhole className="size-4.5" />
        </span>
        <p className="min-w-0 flex-1 text-[12.5px] text-texto-suave">
          <b className="text-texto">Passaram 24 h da última mensagem do paciente.</b> Pelas regras do WhatsApp, agora só dá para mandar um <b>modelo aprovado</b>. Quando ele responder, a conversa libera de novo.
        </p>
        <button type="button" onClick={aoUsarModelo} className="inline-flex h-10 items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-4 text-[13px] font-semibold text-fundo shadow-lg shadow-ouro/20 transition hover:brightness-110">
          <LayoutTemplate className="size-4" /> Enviar modelo
        </button>
      </div>
    );
  }

  return (
    <div className="relative border-t border-borda bg-elevado/50 px-3 py-3 backdrop-blur-xl">
      {/* Menu de respostas rápidas */}
      <AnimatePresence>
        {mostrarMenu && opcoes.length > 0 && (
          <motion.ul
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 8 }}
            transition={{ duration: 0.15 }}
            role="listbox"
            className="absolute right-3 bottom-full left-3 z-30 mb-2 max-h-72 overflow-y-auto rounded-2xl border border-borda-forte bg-elevado p-1.5 shadow-2xl shadow-black/50 backdrop-blur-xl"
          >
            <li className="px-2.5 pt-1 pb-1.5 text-[10.5px] font-bold tracking-[0.14em] text-texto-apagado uppercase">Respostas rápidas</li>
            {opcoes.map((resposta, indice) => {
              const Icone = resposta.icone;
              return (
                <li key={resposta.id} role="option" aria-selected={indice === destacada}>
                  <button
                    type="button"
                    onMouseEnter={() => setDestacada(indice)}
                    onClick={() => escolher(resposta)}
                    className={cn("flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors", indice === destacada ? "bg-white/8" : "hover:bg-white/4")}
                  >
                    <Icone className={cn("mt-0.5 size-4 shrink-0", resposta.cor)} />
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-2 text-[13px] font-semibold">
                        {resposta.titulo}
                        <span className="font-mono text-[11px] font-normal text-texto-apagado">/{resposta.atalho}</span>
                      </span>
                      <span className="block truncate text-[12px] text-texto-apagado">{resposta.montar(contexto).replace(/\s+/g, " ")}</span>
                    </span>
                  </button>
                </li>
              );
            })}
          </motion.ul>
        )}
      </AnimatePresence>

      <div className="mx-auto flex max-w-3xl items-end gap-2">
        <button
          type="button"
          onClick={() => setMenuAberto((atual) => !atual)}
          title="Respostas rápidas (digite /)"
          aria-label="Respostas rápidas"
          className={cn("grid size-11 shrink-0 place-items-center rounded-xl border transition", mostrarMenu ? "border-ouro/40 bg-ouro/10 text-ouro" : "border-borda bg-white/3 text-texto-suave hover:text-texto")}
        >
          <Zap className="size-4.5" />
        </button>
        {conectado && (
          <button type="button" onClick={aoUsarModelo} title="Enviar modelo aprovado" aria-label="Enviar modelo aprovado" className="grid size-11 shrink-0 place-items-center rounded-xl border border-borda bg-white/3 text-texto-suave transition hover:text-texto">
            <LayoutTemplate className="size-4.5" />
          </button>
        )}
        <textarea
          ref={campo}
          value={texto}
          onChange={(evento) => setTexto(evento.target.value)}
          onKeyDown={aoTeclar}
          rows={1}
          maxLength={4096}
          placeholder={estreito ? "Mensagem" : "Mensagem  ·  digite / para respostas rápidas"}
          aria-label="Mensagem"
          className="barra-fina min-h-11 flex-1 resize-none rounded-xl border border-borda-forte bg-white/4 px-3.5 py-2.75 text-[14px] leading-snug text-texto transition outline-none placeholder:text-texto-apagado focus:border-sucesso/50 focus:ring-4 focus:ring-sucesso/10"
        />
        <motion.button
          type="button"
          onClick={() => void enviar()}
          disabled={!texto.trim() || enviando}
          whileTap={{ scale: 0.92 }}
          title={conectado ? "Enviar (Enter)" : "Abrir no WhatsApp (Enter)"}
          aria-label="Enviar"
          className="grid size-11 shrink-0 place-items-center rounded-xl bg-sucesso text-fundo shadow-lg shadow-sucesso/25 transition hover:brightness-110 disabled:opacity-40 disabled:shadow-none"
        >
          {conectado ? <SendHorizontal className="size-4.5" /> : <ExternalLink className="size-4.5" />}
        </motion.button>
      </div>
    </div>
  );
}

function BotaoTopo({ rotulo, aoClicar, ativo = false, className, children }: { rotulo: string; aoClicar: () => void; ativo?: boolean; className?: string; children: ReactNode }) {
  return (
    <button
      type="button"
      onClick={aoClicar}
      aria-label={rotulo}
      title={rotulo}
      className={cn("grid size-9 shrink-0 place-items-center rounded-xl border transition", ativo ? "border-ouro/40 bg-ouro/10 text-ouro" : "border-borda bg-white/3 text-texto-suave hover:text-texto", className)}
    >
      {children}
    </button>
  );
}
