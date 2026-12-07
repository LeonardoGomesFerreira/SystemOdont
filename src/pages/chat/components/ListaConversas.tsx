import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Check, CheckCheck, CircleAlert, Clock, ExternalLink, ListChecks, MessageSquarePlus, Search, SearchX, Trash2, X } from "lucide-react";
import { CaixaSelecao } from "@/components/ui/CaixaSelecao";
import { AvatarPaciente } from "@/pages/pacientes/components/AvatarPaciente";
import type { Conversa, StatusMensagem } from "@/services/whatsapp.service";
import { cn } from "@/utils/classes";

const SUAVE = [0.22, 1, 0.36, 1] as const;

const semAcento = (texto: string) => texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** "14:32" hoje · "Ontem" · "seg" nesta semana · "02/11" antes disso */
export function horaCurta(data: Date | null): string {
  if (!data) return "";
  const agora = new Date();
  const inicioHoje = new Date(agora.getFullYear(), agora.getMonth(), agora.getDate()).getTime();
  const dias = Math.floor((inicioHoje - new Date(data.getFullYear(), data.getMonth(), data.getDate()).getTime()) / 86_400_000);
  if (dias <= 0) return data.toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit" });
  if (dias === 1) return "Ontem";
  if (dias < 7) return data.toLocaleDateString("pt-BR", { weekday: "short" }).replace(".", "");
  return data.toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit" });
}

/** ✓, ✓✓, ✓✓ azul... (o mesmo do WhatsApp) */
export function IconeStatus({ status, className }: { status: StatusMensagem; className?: string }) {
  if (status === "enviando") return <Clock className={cn("size-3.5 text-texto-apagado", className)} aria-label="Enviando" />;
  if (status === "enviada") return <Check className={cn("size-3.5 text-texto-apagado", className)} aria-label="Enviada" />;
  if (status === "entregue") return <CheckCheck className={cn("size-3.5 text-texto-apagado", className)} aria-label="Entregue" />;
  if (status === "lida") return <CheckCheck className={cn("size-3.5 text-ciano", className)} aria-label="Lida" />;
  if (status === "falhou") return <CircleAlert className={cn("size-3.5 text-perigo", className)} aria-label="Falhou" />;
  return <ExternalLink className={cn("size-3 text-texto-apagado", className)} aria-label="Aberta no WhatsApp" />;
}

interface ListaConversasProps {
  conversas: Conversa[];
  carregando: boolean;
  selecionadaId: string | null;
  aoAbrir: (conversa: Conversa) => void;
  aoNova: () => void;
  aoExcluir: (lista: Conversa[]) => void;
}

/** Coluna da esquerda: as conversas, como no WhatsApp. */
export function ListaConversas({ conversas, carregando, selecionadaId, aoAbrir, aoNova, aoExcluir }: ListaConversasProps) {
  const [busca, setBusca] = useState("");
  const [soNaoLidas, setSoNaoLidas] = useState(false);
  const [modoSelecao, setModoSelecao] = useState(false);
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());

  const filtradas = useMemo(() => {
    const termo = semAcento(busca.trim());
    const digitos = busca.replace(/\D/g, "");
    return conversas.filter((conversa) => {
      if (soNaoLidas && conversa.naoLidas === 0) return false;
      if (!termo) return true;
      return semAcento(`${conversa.nome} ${conversa.ultimaMensagem?.texto ?? ""}`).includes(termo) || (digitos.length >= 3 && conversa.telefone.includes(digitos));
    });
  }, [conversas, busca, soNaoLidas]);

  const totalNaoLidas = conversas.filter((conversa) => conversa.naoLidas > 0).length;
  const selecionadas = filtradas.filter((conversa) => marcadas.has(conversa.id));
  const todas = filtradas.length > 0 && selecionadas.length === filtradas.length;

  function alternar(id: string) {
    setMarcadas((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }

  function sairDaSelecao() {
    setModoSelecao(false);
    setMarcadas(new Set());
  }

  return (
    <div className="flex h-full min-h-0 flex-col">
      {/* Topo */}
      <div className="space-y-3 border-b border-borda p-3">
        <div className="flex items-center gap-2">
          <p className="flex-1 pl-1 text-[15px] font-semibold">Conversas</p>
          <button
            type="button"
            onClick={() => (modoSelecao ? sairDaSelecao() : setModoSelecao(true))}
            aria-pressed={modoSelecao}
            title={modoSelecao ? "Sair da seleção" : "Selecionar conversas"}
            className={cn("grid size-9 place-items-center rounded-xl border transition", modoSelecao ? "border-ouro/40 bg-ouro/10 text-ouro" : "border-borda bg-white/3 text-texto-suave hover:text-texto")}
          >
            {modoSelecao ? <X className="size-4" /> : <ListChecks className="size-4" />}
          </button>
          <button
            type="button"
            onClick={aoNova}
            title="Nova conversa (N)"
            className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-3 text-[12.5px] font-semibold text-fundo shadow-lg shadow-ouro/20 transition hover:brightness-110"
          >
            <MessageSquarePlus className="size-4" /> Nova
          </button>
        </div>
        <div className="group relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-texto-apagado transition-colors group-focus-within:text-ciano" />
          <input
            id="busca-conversas"
            value={busca}
            onChange={(evento) => setBusca(evento.target.value)}
            onKeyDown={(evento) => evento.key === "Escape" && setBusca("")}
            placeholder="Buscar conversa..."
            className="h-10 w-full rounded-xl border border-borda-forte bg-white/3 pr-3 pl-9 text-[13px] text-texto transition outline-none placeholder:text-texto-apagado focus:border-ciano/60 focus:ring-4 focus:ring-ciano/10"
          />
        </div>
        <div className="flex gap-1.5">
          {[
            { valor: false, rotulo: "Todas", total: conversas.length },
            { valor: true, rotulo: "Não lidas", total: totalNaoLidas },
          ].map((opcao) => (
            <button
              key={opcao.rotulo}
              type="button"
              onClick={() => setSoNaoLidas(opcao.valor)}
              className={cn(
                "inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-[12px] font-semibold transition",
                soNaoLidas === opcao.valor ? "border-sucesso/35 bg-sucesso/12 text-sucesso" : "border-borda text-texto-suave hover:text-texto",
              )}
            >
              {opcao.rotulo}
              {opcao.total > 0 && <span className="tabular-nums opacity-70">{opcao.total}</span>}
            </button>
          ))}
        </div>
      </div>

      {modoSelecao && filtradas.length > 0 && (
        <div className="flex items-center gap-2.5 border-b border-borda bg-white/2 px-4 py-2">
          <CaixaSelecao
            rotulo={todas ? "Desmarcar todas" : "Selecionar todas"}
            rotuloOculto
            checked={todas}
            ref={(elemento) => {
              if (elemento) elemento.indeterminate = selecionadas.length > 0 && !todas;
            }}
            onChange={() => setMarcadas(todas ? new Set() : new Set(filtradas.map((conversa) => conversa.id)))}
          />
          <span className="text-[11px] font-bold tracking-[0.14em] text-texto-apagado uppercase">{selecionadas.length} selecionadas</span>
        </div>
      )}

      {/* Lista */}
      <div className="barra-fina min-h-0 flex-1 overflow-y-auto">
        {carregando ? (
          <div className="space-y-1 p-2">
            {Array.from({ length: 6 }, (_, indice) => (
              <div key={indice} className="flex items-center gap-3 rounded-xl px-2 py-2.5">
                <div className="size-10 animate-pulse rounded-xl bg-white/5" />
                <div className="flex-1 space-y-2">
                  <div className="h-3 w-1/2 animate-pulse rounded-full bg-white/5" />
                  <div className="h-2.5 w-3/4 animate-pulse rounded-full bg-white/5" />
                </div>
              </div>
            ))}
          </div>
        ) : filtradas.length === 0 ? (
          <div className="grid place-items-center gap-2 px-6 py-12 text-center">
            <span className="grid size-12 place-items-center rounded-2xl border border-borda bg-white/3 text-texto-apagado">
              {busca || soNaoLidas ? <SearchX className="size-5" /> : <MessageSquarePlus className="size-5" />}
            </span>
            <p className="text-sm font-semibold">{busca ? "Nada encontrado" : soNaoLidas ? "Tudo lido por aqui" : "Nenhuma conversa ainda"}</p>
            {!busca && !soNaoLidas && <p className="text-[12px] text-texto-suave">Clique em “Nova” e escolha um paciente.</p>}
          </div>
        ) : (
          <ul className="p-1.5">
            <AnimatePresence initial={false}>
              {filtradas.map((conversa) => {
                const ativa = conversa.id === selecionadaId;
                const marcada = marcadas.has(conversa.id);
                const ultima = conversa.ultimaMensagem;
                return (
                  <motion.li
                    key={conversa.id}
                    layout="position"
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: -16, transition: { duration: 0.15 } }}
                    transition={{ duration: 0.25, ease: SUAVE }}
                    className="flex items-center gap-2"
                  >
                    {modoSelecao && <CaixaSelecao rotulo={`Selecionar ${conversa.nome}`} rotuloOculto checked={marcada} onChange={() => alternar(conversa.id)} className="pl-2" />}
                    <button
                      type="button"
                      onClick={() => (modoSelecao ? alternar(conversa.id) : aoAbrir(conversa))}
                      className={cn(
                        "relative flex min-w-0 flex-1 items-center gap-3 rounded-xl px-2.5 py-2.5 text-left transition-colors",
                        ativa && !modoSelecao ? "bg-white/7" : marcada ? "bg-ouro/8" : "hover:bg-white/4",
                      )}
                    >
                      {ativa && !modoSelecao && <motion.span layoutId="conversa-ativa" className="absolute inset-y-2 left-0 w-0.75 rounded-full bg-sucesso" />}
                      <AvatarPaciente nome={conversa.nome} />
                      <span className="min-w-0 flex-1">
                        <span className="flex items-baseline gap-2">
                          <span className={cn("flex-1 truncate text-[13.5px]", conversa.naoLidas ? "font-bold text-texto" : "font-semibold")}>{conversa.nome}</span>
                          <span className={cn("shrink-0 text-[11px] tabular-nums", conversa.naoLidas ? "font-semibold text-sucesso" : "text-texto-apagado")}>{horaCurta(conversa.atualizadaEm)}</span>
                        </span>
                        <span className="mt-0.5 flex items-center gap-1.5">
                          {ultima?.de === "clinica" && <IconeStatus status={ultima.status} className="shrink-0" />}
                          <span className={cn("flex-1 truncate text-[12.5px]", conversa.naoLidas ? "text-texto" : "text-texto-apagado")}>
                            {ultima ? ultima.texto.replace(/\s+/g, " ") : "Sem mensagens ainda"}
                          </span>
                          {conversa.naoLidas > 0 && (
                            <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="grid h-5 min-w-5 shrink-0 place-items-center rounded-full bg-sucesso px-1.5 text-[10.5px] font-bold text-fundo tabular-nums">
                              {conversa.naoLidas}
                            </motion.span>
                          )}
                        </span>
                      </span>
                    </button>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}
      </div>

      {/* Ações em massa */}
      <AnimatePresence>
        {selecionadas.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 12 }}
            transition={{ duration: 0.22, ease: SUAVE }}
            className="flex items-center gap-2 border-t border-borda-forte bg-elevado px-3 py-2.5"
          >
            <span className="mr-auto pl-1 text-[13px] font-semibold">
              <span className="text-ouro tabular-nums">{selecionadas.length}</span> {selecionadas.length === 1 ? "conversa" : "conversas"}
            </span>
            <button
              type="button"
              onClick={() => {
                aoExcluir(selecionadas);
                sairDaSelecao();
              }}
              className="inline-flex h-9 items-center gap-1.5 rounded-xl bg-perigo/12 px-3 text-[12.5px] font-semibold text-perigo transition hover:bg-perigo/20"
            >
              <Trash2 className="size-4" /> Excluir
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
