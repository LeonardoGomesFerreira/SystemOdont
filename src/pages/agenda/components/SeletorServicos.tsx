import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Popover } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import { Check, ChevronDown, CircleAlert, Clock, Plus, Search, Stethoscope, X } from "lucide-react";
import { Link } from "react-router";
import type { Servico } from "@/services/servicos.service";
import { cn } from "@/utils/classes";
import { formatarReais } from "@/utils/dinheiro";
import { formatarDuracao } from "@/utils/tempo";

const SUAVE = [0.22, 1, 0.36, 1] as const;

function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

interface SeletorServicosProps {
  servicos: Servico[];
  /** Ids escolhidos. */
  valor: string[];
  aoMudar: (ids: string[]) => void;
  erro?: string;
}

/**
 * Caixa de seleção de procedimentos (dá para escolher vários).
 * Clique ou digite para buscar; ↑ ↓ para andar, Enter para marcar/desmarcar,
 * Backspace com a busca vazia tira o último escolhido.
 */
export function SeletorServicos({ servicos, valor, aoMudar, erro }: SeletorServicosProps) {
  const id = useId();
  const campo = useRef<HTMLInputElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  const ancora = useRef<HTMLDivElement>(null);
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const [destacado, setDestacado] = useState(0);

  const escolhidos = useMemo(() => valor.map((idServico) => servicos.find((servico) => servico.id === idServico)).filter((servico): servico is Servico => Boolean(servico)), [valor, servicos]);

  const filtrados = useMemo(() => {
    const termo = semAcento(busca.trim());
    const lista = termo ? servicos.filter((servico) => semAcento(`${servico.nome} ${servico.categoria}`).includes(termo)) : servicos;
    return [...lista].sort((a, b) => (a.categoria || "").localeCompare(b.categoria || "") || a.nome.localeCompare(b.nome));
  }, [servicos, busca]);

  // Agrupa por categoria só quando há mais de uma
  const comCategorias = new Set(filtrados.map((servico) => servico.categoria || "")).size > 1;

  const total = escolhidos.reduce((soma, servico) => soma + servico.valorCentavos, 0);
  const duracao = escolhidos.reduce((soma, servico) => soma + (servico.duracaoMinutos ?? 0), 0);

  function alternar(idServico: string) {
    aoMudar(valor.includes(idServico) ? valor.filter((atual) => atual !== idServico) : [...valor, idServico]);
  }

  function rolarAte(indice: number) {
    requestAnimationFrame(() => lista.current?.querySelector(`[data-indice="${indice}"]`)?.scrollIntoView({ block: "nearest" }));
  }

  function aoTeclar(evento: KeyboardEvent<HTMLInputElement>) {
    if (evento.key === "ArrowDown") {
      evento.preventDefault();
      if (!aberto) return setAberto(true);
      const novo = Math.min(destacado + 1, filtrados.length - 1);
      setDestacado(novo);
      rolarAte(novo);
    } else if (evento.key === "ArrowUp") {
      evento.preventDefault();
      const novo = Math.max(destacado - 1, 0);
      setDestacado(novo);
      rolarAte(novo);
    } else if (evento.key === "Enter") {
      evento.preventDefault();
      if (!aberto) return setAberto(true);
      const servico = filtrados[destacado];
      if (servico) alternar(servico.id);
    } else if (evento.key === "Backspace" && !busca && valor.length) {
      aoMudar(valor.slice(0, -1));
    } else if (evento.key === "Escape" && aberto) {
      evento.stopPropagation();
      setAberto(false);
      setBusca("");
    } else if (evento.key === "Tab") {
      setAberto(false);
      setBusca("");
    }
  }

  /* ---------- Sem serviços cadastrados ---------- */
  if (servicos.length === 0) {
    return (
      <div>
        <p className="mb-1.5 text-[13px] font-medium text-texto-suave">Procedimentos</p>
        <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-borda-forte px-4 py-3">
          <p className="text-sm text-texto-suave">Nenhum serviço cadastrado ainda.</p>
          <Link to="/servicos" className="text-xs font-semibold text-ouro hover:underline">
            Cadastrar serviços
          </Link>
        </div>
      </div>
    );
  }

  let categoriaAnterior: string | null = null;

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <label htmlFor={id} className="text-[13px] font-medium text-texto-suave">
          Procedimentos
        </label>
        {escolhidos.length > 0 && (
          <span className="text-[11.5px] text-texto-apagado tabular-nums">
            {escolhidos.length} {escolhidos.length === 1 ? "escolhido" : "escolhidos"}
          </span>
        )}
      </div>

      <Popover.Root
        open={aberto}
        onOpenChange={(valorAberto) => {
          setAberto(valorAberto);
          // Ao fechar, a busca some (as etiquetas já mostram o que foi escolhido)
          if (!valorAberto) setBusca("");
        }}
      >
        <Popover.Anchor asChild>
          <div
            ref={ancora}
            onClick={() => {
              campo.current?.focus();
              setAberto(true);
            }}
            className={cn(
              "group flex min-h-[clamp(2.6rem,5.6dvh,3rem)] cursor-text flex-wrap items-center gap-1.5 rounded-xl border bg-white/3 py-1.5 pr-1.5 pl-3 transition-all duration-200 focus-within:bg-white/5 focus-within:ring-4",
              erro ? "border-perigo/70 focus-within:ring-perigo/15" : aberto ? "border-ciano/70 ring-4 ring-ciano/12" : "border-borda-forte focus-within:border-ciano/70 focus-within:ring-ciano/12",
            )}
          >
            <Stethoscope className={cn("size-4.5 shrink-0", erro ? "text-perigo" : aberto ? "text-ciano" : "text-texto-apagado group-focus-within:text-ciano")} aria-hidden />

            {/* Escolhidos viram etiquetas */}
            <AnimatePresence initial={false}>
              {escolhidos.map((servico) => (
                <motion.span
                  key={servico.id}
                  layout
                  initial={{ opacity: 0, scale: 0.85 }}
                  animate={{ opacity: 1, scale: 1 }}
                  exit={{ opacity: 0, scale: 0.85 }}
                  transition={{ duration: 0.16, ease: SUAVE }}
                  className="inline-flex max-w-full items-center gap-1 rounded-lg border border-ouro/35 bg-ouro/10 py-0.5 pr-0.5 pl-2 text-[12.5px] font-semibold text-ouro-claro"
                >
                  <span className="truncate">{servico.nome}</span>
                  <button
                    type="button"
                    aria-label={`Tirar ${servico.nome}`}
                    onClick={(evento) => {
                      evento.stopPropagation();
                      alternar(servico.id);
                    }}
                    className="grid size-5 shrink-0 place-items-center rounded-md text-ouro/80 transition hover:bg-ouro/20 hover:text-ouro-claro"
                  >
                    <X className="size-3" strokeWidth={3} />
                  </button>
                </motion.span>
              ))}
            </AnimatePresence>

            <input
              ref={campo}
              id={id}
              value={busca}
              role="combobox"
              aria-expanded={aberto}
              aria-controls={`${id}-lista`}
              aria-invalid={Boolean(erro)}
              autoComplete="off"
              placeholder={escolhidos.length ? "Adicionar outro..." : "Escolha os procedimentos..."}
              onChange={(evento) => {
                setBusca(evento.target.value);
                setDestacado(0);
                setAberto(true);
              }}
              onFocus={() => setAberto(true)}
              onKeyDown={aoTeclar}
              className="h-8 min-w-28 flex-1 bg-transparent px-1 text-[14.5px] text-texto outline-none placeholder:text-texto-apagado"
            />

            <span className={cn("ml-auto grid size-8 shrink-0 place-items-center rounded-lg transition", aberto ? "text-ciano" : "text-texto-apagado")}>
              <motion.span animate={{ rotate: aberto ? 180 : 0 }} transition={{ duration: 0.25, ease: SUAVE }} className="block">
                <ChevronDown className="size-4" />
              </motion.span>
            </span>
          </div>
        </Popover.Anchor>

        <Popover.Portal>
          <Popover.Content
            align="start"
            sideOffset={6}
            collisionPadding={12}
            onOpenAutoFocus={(evento) => evento.preventDefault()}
            onCloseAutoFocus={(evento) => evento.preventDefault()}
            onInteractOutside={(evento) => {
              // Clicar na própria caixa (etiquetas, busca) não fecha a lista
              if (evento.target instanceof Node && ancora.current?.contains(evento.target)) evento.preventDefault();
            }}
            className="z-60 w-(--radix-popover-trigger-width) min-w-72 outline-none"
          >
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.14 }}
              className="overflow-hidden rounded-2xl border border-borda-forte bg-elevado/95 shadow-2xl shadow-black/60 backdrop-blur-xl"
            >
              {filtrados.length === 0 ? (
                <div className="flex flex-col items-center gap-2 px-4 py-6 text-center">
                  <Search className="size-5 text-texto-apagado" />
                  <p className="text-sm text-texto-suave">Nenhum procedimento com "{busca}".</p>
                  <Link
                    to="/servicos"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-borda-forte px-3 py-1.5 text-xs font-semibold text-texto-suave transition hover:border-ouro/40 hover:text-ouro"
                  >
                    <Plus className="size-3.5" /> Cadastrar novo serviço
                  </Link>
                </div>
              ) : (
                <ul ref={lista} id={`${id}-lista`} role="listbox" aria-multiselectable className="barra-fina max-h-72 overflow-y-auto p-1.5">
                  {filtrados.map((servico, indice) => {
                    const marcado = valor.includes(servico.id);
                    const categoria = servico.categoria || "Sem categoria";
                    const novaCategoria = comCategorias && categoria !== categoriaAnterior;
                    categoriaAnterior = categoria;
                    return (
                      <li key={servico.id} role="option" aria-selected={marcado}>
                        {novaCategoria && <p className="px-2.5 pt-2 pb-1 text-[10px] font-bold tracking-widest text-texto-apagado uppercase first:pt-1">{categoria}</p>}
                        <button
                          type="button"
                          data-indice={indice}
                          onMouseEnter={() => setDestacado(indice)}
                          onMouseDown={(evento) => evento.preventDefault()}
                          onClick={() => alternar(servico.id)}
                          className={cn(
                            "flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition",
                            indice === destacado ? "bg-white/6" : "",
                            marcado && "bg-ouro/8",
                          )}
                        >
                          <span className={cn("grid size-5 shrink-0 place-items-center rounded-md border transition", marcado ? "border-ouro bg-ouro text-fundo" : "border-borda-forte")}>
                            <AnimatePresence initial={false}>
                              {marcado && (
                                <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} transition={{ duration: 0.14 }}>
                                  <Check className="size-3.5" strokeWidth={3.5} />
                                </motion.span>
                              )}
                            </AnimatePresence>
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className={cn("block truncate text-[13.5px] font-semibold", marcado && "text-ouro-claro")}>{servico.nome}</span>
                            {servico.duracaoMinutos ? (
                              <span className="flex items-center gap-1 text-[11.5px] text-texto-apagado">
                                <Clock className="size-3" /> {formatarDuracao(servico.duracaoMinutos)}
                              </span>
                            ) : null}
                          </span>
                          <span className={cn("shrink-0 text-[13px] font-bold tabular-nums", marcado ? "text-ouro-claro" : "text-texto-suave")}>{formatarReais(servico.valorCentavos)}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {/* Resumo + fechar */}
              <div className="flex items-center gap-3 border-t border-borda bg-black/15 px-3.5 py-2.5">
                <p className="min-w-0 flex-1 truncate text-[12px] text-texto-suave">
                  {escolhidos.length ? (
                    <>
                      <b className="text-ouro-claro tabular-nums">{formatarReais(total)}</b>
                      {duracao > 0 && <span className="text-texto-apagado"> · {formatarDuracao(duracao)}</span>}
                    </>
                  ) : (
                    <span className="text-texto-apagado">Pode escolher mais de um</span>
                  )}
                </p>
                <span className="hidden text-[10.5px] text-texto-apagado sm:inline">
                  <kbd className="rounded border border-borda bg-white/4 px-1 font-bold">Enter</kbd> marca
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setAberto(false);
                    setBusca("");
                  }}
                  className="rounded-lg bg-ouro/15 px-3 py-1 text-[12px] font-semibold text-ouro-claro transition hover:bg-ouro/25"
                >
                  Pronto
                </button>
              </div>
            </motion.div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>

      <AnimatePresence initial={false}>
        {erro && (
          <motion.p
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-perigo"
            role="alert"
          >
            <CircleAlert className="size-3.5" /> {erro}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}