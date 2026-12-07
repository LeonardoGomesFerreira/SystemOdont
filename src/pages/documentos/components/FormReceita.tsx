import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Popover } from "radix-ui";
import { AnimatePresence, motion, Reorder, useDragControls } from "motion/react";
import { GripVertical, History, Pill, Plus, Search, ShieldAlert, Sparkles, TriangleAlert, X } from "lucide-react";
import { CampoData } from "@/components/ui/CampoData";
import { CampoTexto } from "@/components/ui/CampoTexto";
import { MEDICAMENTOS, MODELOS_RECEITA, TEXTO_ALERTA, VIAS, type ChaveAlerta, type DadosReceita, type ItemReceita, type Medicamento } from "@/constants/documentos";
import { cn } from "@/utils/classes";
import { itemDoCatalogo } from "../documentos";

const SUAVE = [0.22, 1, 0.36, 1] as const;

const semAcento = (texto: string) => texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** Avisos da anamnese que valem para este medicamento. */
export function cuidadosDe(nome: string, alertas: Set<ChaveAlerta>): ChaveAlerta[] {
  const medicamento = MEDICAMENTOS.find((item) => item.nome === nome);
  return (medicamento?.cuidados ?? []).filter((chave) => alertas.has(chave));
}

/* ------------------------------------------------------------------ */
/* Busca de medicamento                                                */
/* ------------------------------------------------------------------ */

function BuscaMedicamento({ alertas, jaNaReceita, aoAdicionar }: { alertas: Set<ChaveAlerta>; jaNaReceita: Set<string>; aoAdicionar: (nome: string) => void }) {
  const id = useId();
  const ancora = useRef<HTMLDivElement>(null);
  const lista = useRef<HTMLUListElement>(null);
  const [aberto, setAberto] = useState(false);
  const [busca, setBusca] = useState("");
  const [destacado, setDestacado] = useState(0);

  const opcoes = useMemo(() => {
    const termo = semAcento(busca.trim());
    const achados: (Medicamento | { nome: string; novo: true })[] = termo ? MEDICAMENTOS.filter((item) => semAcento(`${item.nome} ${item.grupo}`).includes(termo)) : MEDICAMENTOS;
    const exato = MEDICAMENTOS.some((item) => semAcento(item.nome) === termo);
    return busca.trim() && !exato ? [...achados, { nome: busca.trim(), novo: true as const }] : achados;
  }, [busca]);

  function adicionar(nome: string) {
    aoAdicionar(nome);
    setBusca("");
    setDestacado(0);
  }

  function aoTeclar(evento: KeyboardEvent<HTMLInputElement>) {
    if (evento.key === "ArrowDown" || evento.key === "ArrowUp") {
      evento.preventDefault();
      setAberto(true);
      const novo = Math.max(0, Math.min(opcoes.length - 1, destacado + (evento.key === "ArrowDown" ? 1 : -1)));
      setDestacado(novo);
      requestAnimationFrame(() => lista.current?.querySelector(`[data-indice="${novo}"]`)?.scrollIntoView({ block: "nearest" }));
    } else if (evento.key === "Enter") {
      evento.preventDefault();
      const opcao = opcoes[destacado];
      if (opcao) adicionar(opcao.nome);
    } else if (evento.key === "Escape" && aberto) {
      evento.stopPropagation();
      setAberto(false);
    }
  }

  let grupoAnterior = "";

  return (
    <Popover.Root open={aberto} onOpenChange={setAberto}>
      <Popover.Anchor asChild>
        <div
          ref={ancora}
          className={cn(
            "group flex h-12 items-center gap-2.5 rounded-xl border bg-white/3 px-3.5 transition focus-within:bg-white/5 focus-within:ring-4",
            aberto ? "border-ciano/70 ring-4 ring-ciano/12" : "border-dashed border-borda-forte focus-within:border-ciano/70 focus-within:ring-ciano/12",
          )}
        >
          <Search className={cn("size-4.5 shrink-0", aberto ? "text-ciano" : "text-texto-apagado")} />
          <input
            id={id}
            value={busca}
            role="combobox"
            aria-expanded={aberto}
            aria-label="Adicionar medicamento"
            autoComplete="off"
            placeholder="Adicionar medicamento... (ex.: amoxicilina, dipirona)"
            onChange={(evento) => {
              setBusca(evento.target.value);
              setDestacado(0);
              setAberto(true);
            }}
            onFocus={() => setAberto(true)}
            onKeyDown={aoTeclar}
            className="h-full w-0 min-w-0 flex-1 bg-transparent text-[14.5px] text-texto outline-none placeholder:text-texto-apagado"
          />
          <kbd className="hidden rounded border border-borda bg-white/4 px-1.5 text-[10.5px] font-bold text-texto-apagado sm:inline">Enter</kbd>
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
            if (evento.target instanceof Node && ancora.current?.contains(evento.target)) evento.preventDefault();
          }}
          className="z-60 w-(--radix-popover-trigger-width) min-w-80 outline-none"
        >
          <motion.ul
            ref={lista}
            initial={{ opacity: 0, y: -4 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.14 }}
            role="listbox"
            className="barra-fina max-h-[min(22rem,var(--radix-popover-content-available-height))] overflow-y-auto rounded-2xl border border-borda-forte bg-elevado/95 p-1.5 shadow-2xl shadow-black/60 backdrop-blur-xl"
          >
            {opcoes.map((opcao, indice) => {
              const novo = "novo" in opcao;
              const grupo = novo ? "" : opcao.grupo;
              const titulo = grupo !== grupoAnterior ? grupo : "";
              grupoAnterior = grupo;
              const avisos = novo ? [] : (opcao.cuidados ?? []).filter((chave) => alertas.has(chave));
              const repetido = jaNaReceita.has(opcao.nome);
              return (
                <li key={`${opcao.nome}-${indice}`} role="option" aria-selected={indice === destacado}>
                  {titulo && <p className="px-2.5 pt-2 pb-1 text-[10px] font-bold tracking-widest text-texto-apagado uppercase">{titulo}</p>}
                  <button
                    type="button"
                    data-indice={indice}
                    onMouseEnter={() => setDestacado(indice)}
                    onMouseDown={(evento) => evento.preventDefault()}
                    onClick={() => adicionar(opcao.nome)}
                    className={cn("flex w-full items-start gap-2.5 rounded-xl px-2.5 py-2 text-left transition", indice === destacado && "bg-white/6")}
                  >
                    <span className={cn("mt-0.5 grid size-7 shrink-0 place-items-center rounded-lg", novo ? "bg-ouro/12 text-ouro" : avisos.length ? "bg-perigo/12 text-perigo" : "bg-ciano/10 text-ciano")}>
                      {novo ? <Plus className="size-3.5" /> : avisos.length ? <TriangleAlert className="size-3.5" /> : <Pill className="size-3.5" />}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-[13.5px] font-semibold text-texto">
                        {novo ? `Adicionar "${opcao.nome}"` : opcao.nome}
                        {repetido && <span className="ml-1.5 text-[11px] font-medium text-texto-apagado">(já está na receita)</span>}
                      </span>
                      <span className={cn("block text-[11.5px]", avisos.length ? "font-semibold text-perigo" : "text-texto-apagado")}>
                        {novo ? "Medicamento digitado: preencha quantidade e como tomar" : avisos.length ? avisos.map((chave) => TEXTO_ALERTA[chave]).join(" · ") : `${opcao.quantidade} · ${opcao.posologia}`}
                      </span>
                    </span>
                  </button>
                </li>
              );
            })}
          </motion.ul>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

/* ------------------------------------------------------------------ */
/* Um medicamento da receita                                           */
/* ------------------------------------------------------------------ */

function CartaoItem({ item, numero, avisos, aoMudar, aoRemover }: { item: ItemReceita; numero: number; avisos: ChaveAlerta[]; aoMudar: (parcial: Partial<ItemReceita>) => void; aoRemover: () => void }) {
  const arrastar = useDragControls();
  return (
    <Reorder.Item
      value={item}
      dragListener={false}
      dragControls={arrastar}
      initial={{ opacity: 0, y: 8, scale: 0.98 }}
      animate={{ opacity: 1, y: 0, scale: 1 }}
      exit={{ opacity: 0, x: -20, transition: { duration: 0.18 } }}
      transition={{ duration: 0.25, ease: SUAVE }}
      className={cn("relative rounded-2xl border bg-superficie p-3 shadow-sm", avisos.length ? "border-perigo/40" : "border-borda")}
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          aria-label="Arrastar para mudar a ordem"
          onPointerDown={(evento) => arrastar.start(evento)}
          className="mt-1 grid size-7 shrink-0 cursor-grab touch-none place-items-center rounded-lg text-texto-apagado transition hover:bg-white/6 hover:text-texto active:cursor-grabbing"
        >
          <GripVertical className="size-4" />
        </button>
        <span className="mt-1 grid size-7 shrink-0 place-items-center rounded-lg bg-ouro/12 text-[12px] font-bold text-ouro-claro tabular-nums">{numero}</span>
        <div className="min-w-0 flex-1 space-y-2">
          <div className="flex flex-wrap gap-2">
            <input
              value={item.nome}
              onChange={(evento) => aoMudar({ nome: evento.target.value })}
              aria-label="Medicamento"
              placeholder="Medicamento e concentração"
              className="h-9 min-w-44 flex-[2] rounded-lg border border-transparent bg-white/4 px-2.5 text-[14px] font-semibold text-texto outline-none transition hover:border-borda focus:border-ciano/60 focus:ring-2 focus:ring-ciano/15"
            />
            <input
              value={item.quantidade}
              onChange={(evento) => aoMudar({ quantidade: evento.target.value })}
              aria-label="Quantidade"
              placeholder="Quantidade"
              className="h-9 w-32 min-w-0 flex-1 rounded-lg border border-transparent bg-white/4 px-2.5 text-[13.5px] text-texto outline-none transition hover:border-borda focus:border-ciano/60 focus:ring-2 focus:ring-ciano/15"
            />
          </div>
          <textarea
            value={item.posologia}
            onChange={(evento) => aoMudar({ posologia: evento.target.value })}
            aria-label="Como tomar"
            placeholder="Como tomar (ex.: 1 comprimido de 8 em 8 horas, por 5 dias)"
            rows={2}
            className="field-sizing-content block min-h-14 w-full resize-none rounded-lg border border-transparent bg-white/4 px-2.5 py-2 text-[13px] leading-relaxed text-texto-suave outline-none transition hover:border-borda focus:border-ciano/60 focus:text-texto focus:ring-2 focus:ring-ciano/15"
          />
          <div className="flex flex-wrap items-center gap-1.5">
            {VIAS.map((via) => (
              <button
                key={via.id}
                type="button"
                onClick={() => aoMudar({ via: via.id })}
                className={cn(
                  "rounded-full border px-2.5 py-0.5 text-[11.5px] font-semibold transition",
                  item.via === via.id ? "border-ciano/50 bg-ciano/12 text-ciano" : "border-borda text-texto-apagado hover:border-borda-forte hover:text-texto-suave",
                )}
              >
                {via.rotulo}
              </button>
            ))}
          </div>
          {avisos.length > 0 && (
            <p className="flex items-start gap-1.5 rounded-lg bg-perigo/8 px-2.5 py-1.5 text-[12px] font-semibold text-perigo">
              <TriangleAlert className="mt-0.5 size-3.5 shrink-0" />
              {avisos.map((chave) => TEXTO_ALERTA[chave]).join(" · ")}. Confira antes de emitir.
            </p>
          )}
        </div>
        <button type="button" onClick={aoRemover} aria-label={`Tirar ${item.nome || "medicamento"}`} className="grid size-8 shrink-0 place-items-center rounded-lg text-texto-apagado transition hover:bg-perigo/10 hover:text-perigo">
          <X className="size-4" />
        </button>
      </div>
    </Reorder.Item>
  );
}

/* ------------------------------------------------------------------ */
/* Formulário                                                          */
/* ------------------------------------------------------------------ */

interface FormReceitaProps {
  dados: DadosReceita;
  aoMudar: (parcial: Partial<DadosReceita>) => void;
  alertas: Set<ChaveAlerta>;
  /** Última receita do paciente (para "Repetir"). */
  ultima: DadosReceita | null;
}

export function FormReceita({ dados, aoMudar, alertas, ultima }: FormReceitaProps) {
  const nomes = new Set(dados.itens.map((item) => item.nome));
  const temControlado = dados.itens.some((item) => MEDICAMENTOS.find((medicamento) => medicamento.nome === item.nome)?.controle);

  function adicionar(nome: string) {
    const item = itemDoCatalogo(nome);
    const controlado = MEDICAMENTOS.find((medicamento) => medicamento.nome === nome)?.controle;
    aoMudar({ itens: [...dados.itens, item], ...(controlado ? { controleEspecial: true } : {}) });
  }

  function aplicarModelo(id: string) {
    const modelo = MODELOS_RECEITA.find((item) => item.id === id);
    if (!modelo) return;
    const novos = modelo.itens.filter((nome) => !nomes.has(nome)).map(itemDoCatalogo);
    aoMudar({ itens: [...dados.itens, ...novos], orientacoes: dados.orientacoes.trim() ? dados.orientacoes : modelo.orientacoes });
  }

  return (
    <div className="space-y-5">
      {/* Avisos da anamnese */}
      <AnimatePresence initial={false}>
        {alertas.size > 0 && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <div className="flex items-start gap-3 rounded-2xl border border-perigo/30 bg-perigo/8 p-3.5">
              <ShieldAlert className="mt-0.5 size-5 shrink-0 text-perigo" />
              <div>
                <p className="text-[13px] font-semibold text-perigo">Atenção na anamnese deste paciente</p>
                <p className="mt-0.5 text-[12.5px] text-texto-suave">{[...alertas].map((chave) => TEXTO_ALERTA[chave]).join(" · ")}.</p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Modelos prontos */}
      <div>
        <p className="mb-2 flex items-center gap-1.5 text-[13px] font-medium text-texto-suave">
          <Sparkles className="size-3.5 text-ouro" /> Modelos rápidos
        </p>
        <div className="flex flex-wrap gap-2">
          {ultima && (
            <button
              type="button"
              onClick={() => aoMudar({ itens: ultima.itens.map((item) => ({ ...item, id: Math.random().toString(36).slice(2, 10) })), orientacoes: ultima.orientacoes, controleEspecial: ultima.controleEspecial })}
              className="inline-flex items-center gap-1.5 rounded-xl border border-ciano/35 bg-ciano/8 px-3 py-1.5 text-[12.5px] font-semibold text-ciano transition hover:bg-ciano/15"
            >
              <History className="size-3.5" /> Repetir a última receita
            </button>
          )}
          {MODELOS_RECEITA.map((modelo) => (
            <button
              key={modelo.id}
              type="button"
              title={modelo.descricao}
              onClick={() => aplicarModelo(modelo.id)}
              className="rounded-xl border border-borda bg-white/3 px-3 py-1.5 text-[12.5px] font-semibold text-texto-suave transition hover:border-ouro/40 hover:bg-ouro/8 hover:text-ouro-claro"
            >
              {modelo.nome}
            </button>
          ))}
        </div>
      </div>

      {/* Medicamentos */}
      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <p className="text-[13px] font-medium text-texto-suave">Medicamentos</p>
          {dados.itens.length > 1 && <p className="text-[11.5px] text-texto-apagado">Arraste pelo ⋮⋮ para mudar a ordem</p>}
        </div>
        <Reorder.Group axis="y" values={dados.itens} onReorder={(itens) => aoMudar({ itens })} className="space-y-2.5">
          <AnimatePresence initial={false}>
            {dados.itens.map((item, indice) => (
              <CartaoItem
                key={item.id}
                item={item}
                numero={indice + 1}
                avisos={cuidadosDe(item.nome, alertas)}
                aoMudar={(parcial) => aoMudar({ itens: dados.itens.map((atual) => (atual.id === item.id ? { ...atual, ...parcial } : atual)) })}
                aoRemover={() => aoMudar({ itens: dados.itens.filter((atual) => atual.id !== item.id) })}
              />
            ))}
          </AnimatePresence>
        </Reorder.Group>
        <BuscaMedicamento alertas={alertas} jaNaReceita={nomes} aoAdicionar={adicionar} />
      </div>

      <CampoTexto
        rotulo="Orientações ao paciente"
        opcional
        rows={3}
        value={dados.orientacoes}
        onChange={(evento) => aoMudar({ orientacoes: evento.target.value })}
        placeholder="Ex.: Aplicar gelo no rosto nas primeiras 24 horas..."
      />

      <div className="grid gap-4 sm:grid-cols-2">
        <CampoData rotulo="Data da receita" valor={dados.data} formato="iso" atalhos={[]} aoMudar={(data) => data && aoMudar({ data })} />
        <div className="flex flex-col gap-1.5">
          <span className="text-[13px] font-medium text-texto-suave">Tipo de receita</span>
          <button
            type="button"
            role="switch"
            aria-checked={dados.controleEspecial}
            onClick={() => aoMudar({ controleEspecial: !dados.controleEspecial })}
            className={cn(
              "flex h-[clamp(2.6rem,5.6dvh,3rem)] items-center gap-3 rounded-xl border px-3.5 text-left transition",
              dados.controleEspecial ? "border-ouro/45 bg-ouro/8" : "border-borda-forte bg-white/3 hover:border-borda-forte hover:bg-white/5",
            )}
          >
            <span className={cn("relative h-5 w-9 shrink-0 rounded-full transition", dados.controleEspecial ? "bg-ouro" : "bg-white/12")}>
              <motion.span layout transition={{ type: "spring", stiffness: 500, damping: 32 }} className={cn("absolute top-0.5 size-4 rounded-full bg-white shadow", dados.controleEspecial ? "right-0.5" : "left-0.5")} />
            </span>
            <span className="min-w-0">
              <span className="block text-[13.5px] font-semibold text-texto">Controle especial (2 vias)</span>
              <span className={cn("block truncate text-[11.5px]", temControlado && !dados.controleEspecial ? "font-semibold text-aviso" : "text-texto-apagado")}>
                {temControlado && !dados.controleEspecial ? "Tem medicamento controlado na receita" : "Farmácia + paciente"}
              </span>
            </span>
          </button>
        </div>
      </div>
    </div>
  );
}
