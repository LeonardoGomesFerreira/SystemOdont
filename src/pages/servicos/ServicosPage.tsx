import { useEffect, useMemo, useRef, useState } from "react";
import { AlertDialog } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowDownWideNarrow,
  Banknote,
  Clock,
  Copy,
  Crown,
  Layers,
  PencilLine,
  Plus,
  Search,
  SearchX,
  Stethoscope,
  Trash2,
  X,
  type LucideIcon,
} from "lucide-react";
import { notificar, nomesResumidos } from "@/utils/notificar";
import { CaixaSelecao } from "@/components/ui/CaixaSelecao";
import { excluirServicos, restaurarServicos, type Servico } from "@/services/servicos.service";
import { useServicos } from "@/stores/servicos.store";
import { NOME_GRUPO } from "@/constants/odontograma";
import { cn } from "@/utils/classes";
import { formatarReais } from "@/utils/dinheiro";
import { formatarDuracao } from "@/utils/tempo";
import { plural } from "@/utils/texto";
import { FormServico } from "./components/FormServico";

const SUAVE = [0.22, 1, 0.36, 1] as const;

type Ordem = "nome" | "maior" | "menor";

const ORDENS: { valor: Ordem; rotulo: string }[] = [
  { valor: "nome", rotulo: "A–Z" },
  { valor: "maior", rotulo: "Maior valor" },
  { valor: "menor", rotulo: "Menor valor" },
];

/** Cores das categorias: a mesma categoria sempre ganha a mesma cor. */
const CORES_CATEGORIA = [
  "border-ciano/25 bg-ciano/10 text-ciano",
  "border-ouro/25 bg-ouro/10 text-ouro",
  "border-grafico-3/25 bg-grafico-3/10 text-grafico-3",
  "border-sucesso/25 bg-sucesso/10 text-sucesso",
  "border-info/25 bg-info/10 text-info",
  "border-aviso/25 bg-aviso/10 text-aviso",
  "border-perigo/25 bg-perigo/10 text-perigo",
];

function corDaCategoria(categoria: string): string {
  let soma = 0;
  for (const letra of categoria.toLowerCase()) soma = (soma * 31 + letra.charCodeAt(0)) >>> 0;
  return CORES_CATEGORIA[soma % CORES_CATEGORIA.length] ?? CORES_CATEGORIA[0]!;
}

/** Busca sem ligar para acentos e maiúsculas: "extracao" acha "Extração". */
function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/* ------------------------------------------------------------------ */
/* Cartão de número                                                    */
/* ------------------------------------------------------------------ */

interface PropriedadesNumero {
  rotulo: string;
  valor: string;
  apoio: string;
  icone: LucideIcon;
  cor: string;
  atraso: number;
  carregando: boolean;
}

function CartaoNumero({ rotulo, valor, apoio, icone: Icone, cor, atraso, carregando }: PropriedadesNumero) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: atraso, ease: SUAVE }}
      className="flex items-center gap-3.5 rounded-2xl border border-borda bg-superficie/80 p-4 backdrop-blur-sm"
    >
      <span className={cn("grid size-11 shrink-0 place-items-center rounded-xl", cor)}>
        <Icone className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-[11px] font-semibold tracking-wide text-texto-suave uppercase">{rotulo}</p>
        {carregando ? (
          <div className="mt-1 h-6 w-20 animate-pulse rounded-md bg-white/5" />
        ) : (
          <p className="truncate text-xl font-bold tracking-tight tabular-nums">{valor}</p>
        )}
        <p className="truncate text-[11.5px] text-texto-apagado">{apoio}</p>
      </div>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ */
/* Tela                                                                */
/* ------------------------------------------------------------------ */

export function ServicosPage() {
  const { carregando, servicos } = useServicos();

  const [busca, setBusca] = useState("");
  const [categoriaFiltro, setCategoriaFiltro] = useState<string | null>(null);
  const [ordem, setOrdem] = useState<Ordem>("nome");
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());

  const [formAberto, setFormAberto] = useState(false);
  const [emEdicao, setEmEdicao] = useState<Servico | null>(null);
  const [duplicando, setDuplicando] = useState(false);
  const [confirmandoLote, setConfirmandoLote] = useState(false);
  const [destaque, setDestaque] = useState<string | null>(null);

  const campoBusca = useRef<HTMLInputElement>(null);

  // Atalhos: "/" foca a busca · "N" abre novo serviço
  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      const alvo = evento.target as HTMLElement;
      if (alvo.closest("input, textarea, [contenteditable], [role=dialog]")) return;
      if (evento.key === "/") {
        evento.preventDefault();
        campoBusca.current?.focus();
      } else if (evento.key.toLowerCase() === "n" && !evento.ctrlKey && !evento.metaKey) {
        evento.preventDefault();
        abrirNovo();
      }
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, []);

  // A linha recém-salva brilha por um instante
  useEffect(() => {
    if (!destaque) return;
    const tempo = window.setTimeout(() => setDestaque(null), 2200);
    return () => window.clearTimeout(tempo);
  }, [destaque]);

  /* ---------- Números do topo ---------- */
  const categorias = useMemo(() => {
    const contagem = new Map<string, number>();
    for (const servico of servicos) {
      if (servico.categoria) contagem.set(servico.categoria, (contagem.get(servico.categoria) ?? 0) + 1);
    }
    return [...contagem.entries()].sort((a, b) => b[1] - a[1]);
  }, [servicos]);

  const ticketMedio = servicos.length
    ? Math.round(servicos.reduce((soma, servico) => soma + servico.valorCentavos, 0) / servicos.length)
    : 0;
  const maisCaro = servicos.reduce<Servico | null>(
    (maior, servico) => (!maior || servico.valorCentavos > maior.valorCentavos ? servico : maior),
    null,
  );

  /* ---------- Lista filtrada ---------- */
  const filtrados = useMemo(() => {
    const termo = semAcento(busca.trim());
    const lista = servicos.filter((servico) => {
      if (categoriaFiltro && servico.categoria !== categoriaFiltro) return false;
      if (!termo) return true;
      return semAcento(`${servico.nome} ${servico.categoria} ${servico.descricao}`).includes(termo);
    });
    if (ordem === "maior") lista.sort((a, b) => b.valorCentavos - a.valorCentavos);
    if (ordem === "menor") lista.sort((a, b) => a.valorCentavos - b.valorCentavos);
    return lista;
  }, [servicos, busca, categoriaFiltro, ordem]);

  // Seleção só vale para o que está aparecendo
  const selecionadosVisiveis = filtrados.filter((servico) => selecionados.has(servico.id));
  const todosMarcados = filtrados.length > 0 && selecionadosVisiveis.length === filtrados.length;
  const algunsMarcados = selecionadosVisiveis.length > 0 && !todosMarcados;

  function alternar(id: string) {
    setSelecionados((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }

  function alternarTodos() {
    setSelecionados(todosMarcados ? new Set() : new Set(filtrados.map((servico) => servico.id)));
  }

  /* ---------- Ações ---------- */
  function abrirNovo() {
    setEmEdicao(null);
    setDuplicando(false);
    setFormAberto(true);
  }

  function abrirEdicao(servico: Servico) {
    setEmEdicao(servico);
    setDuplicando(false);
    setFormAberto(true);
  }

  function abrirDuplicar(servico: Servico) {
    setEmEdicao(servico);
    setDuplicando(true);
    setFormAberto(true);
  }

  /** Exclui na hora e oferece "Desfazer" por alguns segundos. */
  function excluir(lista: Servico[]) {
    if (lista.length === 0) return;
    excluirServicos(lista).catch((erro: unknown) => notificar.falha(erro, "Não consegui excluir"));
    setSelecionados((atual) => {
      const novo = new Set(atual);
      for (const servico of lista) novo.delete(servico.id);
      return novo;
    });
    notificar.desfazer({
      titulo: lista.length === 1 ? "Serviço excluído" : `${plural(lista.length, "serviço")} excluídos`,
      descricao: lista.length === 1 ? lista[0]!.nome : nomesResumidos(lista.map((servico) => servico.nome)),
      aoDesfazer: () => restaurarServicos(lista),
      textoDesfeito: lista.length === 1 ? "Serviço restaurado!" : "Serviços restaurados!",
    });
  }

  const filtrando = busca.trim() !== "" || categoriaFiltro !== null;

  return (
    <div className="space-y-5">
      {/* ---------- Cabeçalho ---------- */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: SUAVE }}
        className="flex flex-wrap items-end justify-between gap-4"
      >
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Serviços e procedimentos</h2>
          <p className="mt-1 text-sm text-texto-suave">
            Os valores daqui são usados na agenda e nos orçamentos da clínica.
          </p>
        </div>
        <button
          type="button"
          onClick={abrirNovo}
          className="group inline-flex h-11 items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-4.5 text-sm font-semibold text-fundo shadow-lg shadow-ouro/25 transition hover:shadow-ouro/40 hover:brightness-110 active:scale-[0.98]"
        >
          <Plus className="size-4.5 transition-transform group-hover:rotate-90" strokeWidth={2.5} />
          Novo serviço
          <kbd className="ml-1 hidden rounded-md bg-fundo/15 px-1.5 py-0.5 text-[10px] font-bold sm:inline">N</kbd>
        </button>
      </motion.div>

      {/* ---------- Números ---------- */}
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <CartaoNumero
          rotulo="Serviços"
          valor={String(servicos.length)}
          apoio={servicos.length ? "cadastrados na clínica" : "nenhum ainda"}
          icone={Stethoscope}
          cor="bg-ouro/12 text-ouro"
          atraso={0.05}
          carregando={carregando}
        />
        <CartaoNumero
          rotulo="Ticket médio"
          valor={servicos.length ? formatarReais(ticketMedio) : "—"}
          apoio="média dos valores"
          icone={Banknote}
          cor="bg-sucesso/12 text-sucesso"
          atraso={0.1}
          carregando={carregando}
        />
        <CartaoNumero
          rotulo="Mais valioso"
          valor={maisCaro ? formatarReais(maisCaro.valorCentavos) : "—"}
          apoio={maisCaro?.nome ?? "—"}
          icone={Crown}
          cor="bg-aviso/12 text-aviso"
          atraso={0.15}
          carregando={carregando}
        />
        <CartaoNumero
          rotulo="Categorias"
          valor={String(categorias.length)}
          apoio={categorias[0] ? `mais usada: ${categorias[0][0]}` : "organize por tipo"}
          icone={Layers}
          cor="bg-ciano/12 text-ciano"
          atraso={0.2}
          carregando={carregando}
        />
      </div>

      {/* ---------- Busca, ordem e filtros ---------- */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.22, ease: SUAVE }}
        className="space-y-3"
      >
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="group relative min-w-56 flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-texto-apagado transition-colors group-focus-within:text-ciano" />
            <input
              ref={campoBusca}
              value={busca}
              onChange={(evento) => setBusca(evento.target.value)}
              onKeyDown={(evento) => evento.key === "Escape" && setBusca("")}
              placeholder="Buscar por nome, categoria ou descrição..."
              aria-label="Buscar serviço"
              className="h-11 w-full rounded-xl border border-borda-forte bg-white/3 pr-16 pl-10 text-sm text-texto transition outline-none placeholder:text-texto-apagado focus:border-ciano/60 focus:bg-white/5 focus:ring-4 focus:ring-ciano/10"
            />
            {busca ? (
              <button
                type="button"
                aria-label="Limpar busca"
                onClick={() => setBusca("")}
                className="absolute top-1/2 right-2.5 grid size-7 -translate-y-1/2 place-items-center rounded-lg text-texto-apagado transition hover:bg-white/8 hover:text-texto"
              >
                <X className="size-4" />
              </button>
            ) : (
              <kbd className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded-md border border-borda bg-white/4 px-1.5 py-0.5 text-[10px] font-bold text-texto-apagado">
                /
              </kbd>
            )}
          </div>

          <div className="flex items-center gap-1 rounded-xl border border-borda bg-white/3 p-1" role="radiogroup" aria-label="Ordenar">
            <ArrowDownWideNarrow className="mx-1.5 size-4 text-texto-apagado" aria-hidden />
            {ORDENS.map((opcao) => (
              <button
                key={opcao.valor}
                type="button"
                role="radio"
                aria-checked={ordem === opcao.valor}
                onClick={() => setOrdem(opcao.valor)}
                className={cn(
                  "relative rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                  ordem === opcao.valor ? "text-fundo" : "text-texto-suave hover:text-texto",
                )}
              >
                {ordem === opcao.valor && (
                  <motion.span
                    layoutId="ordem-servicos"
                    transition={{ duration: 0.25, ease: SUAVE }}
                    className="absolute inset-0 rounded-lg bg-ouro"
                  />
                )}
                <span className="relative">{opcao.rotulo}</span>
              </button>
            ))}
          </div>

          <AnimatePresence>
            {selecionadosVisiveis.length > 0 && (
              <motion.button
                type="button"
                initial={{ opacity: 0, scale: 0.9, x: 8 }}
                animate={{ opacity: 1, scale: 1, x: 0 }}
                exit={{ opacity: 0, scale: 0.9, x: 8 }}
                onClick={() => setConfirmandoLote(true)}
                className="inline-flex h-11 items-center gap-2 rounded-xl border border-perigo/30 bg-perigo/10 px-4 text-sm font-semibold text-perigo transition hover:bg-perigo/15"
              >
                <Trash2 className="size-4" />
                Excluir {selecionadosVisiveis.length}
              </motion.button>
            )}
          </AnimatePresence>
        </div>

        {/* Filtro por categoria */}
        {categorias.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              onClick={() => setCategoriaFiltro(null)}
              className={cn(
                "rounded-full border px-3 py-1 text-xs font-semibold transition",
                categoriaFiltro === null
                  ? "border-ouro/50 bg-ouro/15 text-ouro-claro"
                  : "border-borda bg-white/3 text-texto-suave hover:text-texto",
              )}
            >
              Todas <span className="opacity-60">{servicos.length}</span>
            </button>
            {categorias.map(([categoria, quantidade]) => (
              <button
                key={categoria}
                type="button"
                onClick={() => setCategoriaFiltro(categoriaFiltro === categoria ? null : categoria)}
                className={cn(
                  "rounded-full border px-3 py-1 text-xs font-semibold transition",
                  categoriaFiltro === categoria
                    ? "border-ouro/50 bg-ouro/15 text-ouro-claro"
                    : "border-borda bg-white/3 text-texto-suave hover:text-texto",
                )}
              >
                {categoria} <span className="opacity-60">{quantidade}</span>
              </button>
            ))}
          </div>
        )}
      </motion.div>

      {/* ---------- Lista ---------- */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.28, ease: SUAVE }}
        className="overflow-hidden rounded-2xl border border-borda bg-superficie/80 backdrop-blur-sm"
      >
        {/* Cabeçalho da tabela */}
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 border-b border-borda bg-white/2 px-4 py-3 text-[10.5px] font-bold tracking-[0.14em] text-texto-apagado uppercase md:grid-cols-[auto_minmax(0,1fr)_10rem_6rem_8rem_6.5rem]">
          <CaixaSelecao
            rotulo={todosMarcados ? "Desmarcar todos" : "Selecionar todos"}
            rotuloOculto
            checked={todosMarcados}
            ref={(elemento) => {
              if (elemento) elemento.indeterminate = algunsMarcados;
            }}
            onChange={alternarTodos}
            disabled={filtrados.length === 0}
          />
          <span>Procedimento</span>
          <span className="hidden md:block">Categoria</span>
          <span className="hidden md:block">Duração</span>
          <span className="text-right">Valor</span>
          <span className="hidden text-right md:block">Ações</span>
        </div>

        {carregando ? (
          <div className="divide-y divide-borda">
            {Array.from({ length: 4 }, (_, indice) => (
              <div key={indice} className="flex items-center gap-4 px-4 py-4">
                <div className="size-5 animate-pulse rounded-md bg-white/5" />
                <div className="size-10 animate-pulse rounded-xl bg-white/5" />
                <div className="flex-1 space-y-2">
                  <div className="h-3.5 w-1/3 animate-pulse rounded-full bg-white/5" />
                  <div className="h-3 w-1/2 animate-pulse rounded-full bg-white/5" />
                </div>
                <div className="h-4 w-20 animate-pulse rounded-full bg-white/5" />
              </div>
            ))}
          </div>
        ) : servicos.length === 0 ? (
          /* Nenhum serviço ainda */
          <div className="grid place-items-center gap-4 px-6 py-16 text-center">
            <motion.span
              className="grid size-16 place-items-center rounded-2xl border border-ouro/30 bg-ouro/10 text-ouro shadow-[0_0_30px_-6px_rgb(245_196_81/0.5)]"
              animate={{ y: [0, -5, 0] }}
              transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
            >
              <Stethoscope className="size-7" />
            </motion.span>
            <div>
              <p className="text-base font-semibold">Cadastre o primeiro serviço</p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-texto-suave">
                Limpeza, restauração, clareamento... Com os valores aqui, a agenda e os orçamentos já saem prontos.
              </p>
            </div>
            <button
              type="button"
              onClick={abrirNovo}
              className="inline-flex items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-4 py-2.5 text-sm font-semibold text-fundo shadow-lg shadow-ouro/25 transition hover:brightness-110"
            >
              <Plus className="size-4" strokeWidth={2.5} />
              Cadastrar serviço
            </button>
          </div>
        ) : filtrados.length === 0 ? (
          /* Busca sem resultado */
          <div className="grid place-items-center gap-3 px-6 py-14 text-center">
            <span className="grid size-12 place-items-center rounded-2xl border border-borda bg-white/4 text-texto-suave">
              <SearchX className="size-5" />
            </span>
            <div>
              <p className="text-sm font-semibold">Nada encontrado</p>
              <p className="mt-0.5 text-xs text-texto-suave">Tente outra palavra ou limpe os filtros.</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setBusca("");
                setCategoriaFiltro(null);
              }}
              className="rounded-xl border border-borda-forte px-3.5 py-1.5 text-xs font-semibold text-texto-suave transition hover:border-ouro/40 hover:text-ouro"
            >
              Limpar filtros
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-borda">
            <AnimatePresence initial={false}>
              {filtrados.map((servico, indice) => {
                const marcado = selecionados.has(servico.id);
                return (
                  <motion.li
                    key={servico.id}
                    layout="position"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: -24, transition: { duration: 0.2 } }}
                    transition={{ duration: 0.3, delay: Math.min(indice, 12) * 0.025, ease: SUAVE }}
                    className={cn(
                      "group relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 px-4 py-3 transition-colors md:grid-cols-[auto_minmax(0,1fr)_10rem_6rem_8rem_6.5rem]",
                      marcado ? "bg-ouro/6" : "hover:bg-white/3",
                      destaque === servico.id && "animate-pulse bg-sucesso/8",
                    )}
                  >
                    {marcado && <span className="absolute inset-y-0 left-0 w-0.5 bg-ouro" />}

                    <CaixaSelecao rotulo={`Selecionar ${servico.nome}`} rotuloOculto checked={marcado} onChange={() => alternar(servico.id)} />

                    {/* Nome + descrição (clique para editar) */}
                    <button type="button" onClick={() => abrirEdicao(servico)} className="flex min-w-0 items-center gap-3 text-left">
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-borda bg-white/4 text-ouro transition group-hover:border-ouro/30 group-hover:bg-ouro/10">
                        <Stethoscope className="size-4.5" />
                      </span>
                      <span className="min-w-0">
                        <span className="flex items-center gap-2">
                          <span className="truncate text-sm font-semibold">{servico.nome}</span>
                          {servico.dentes !== "todos" && (
                            <span className="shrink-0 rounded-full border border-ciano/30 bg-ciano/10 px-2 py-px text-[10.5px] font-semibold text-ciano" title={NOME_GRUPO[servico.dentes].dentes}>
                              {NOME_GRUPO[servico.dentes].plural}
                            </span>
                          )}
                        </span>
                        <span className="block truncate text-xs text-texto-apagado">
                          {servico.descricao ||
                            [servico.categoria, formatarDuracao(servico.duracaoMinutos)].filter(Boolean).join(" · ") ||
                            "Sem descrição"}
                        </span>
                      </span>
                    </button>

                    <span className="hidden md:block">
                      {servico.categoria ? (
                        <span
                          className={cn(
                            "inline-block max-w-full truncate rounded-full border px-2.5 py-0.5 text-[11.5px] font-semibold",
                            corDaCategoria(servico.categoria),
                          )}
                        >
                          {servico.categoria}
                        </span>
                      ) : (
                        <span className="text-xs text-texto-apagado">—</span>
                      )}
                    </span>

                    <span className="hidden items-center gap-1.5 text-xs text-texto-suave md:flex">
                      {servico.duracaoMinutos ? (
                        <>
                          <Clock className="size-3.5 text-texto-apagado" />
                          {formatarDuracao(servico.duracaoMinutos)}
                        </>
                      ) : (
                        <span className="text-texto-apagado">—</span>
                      )}
                    </span>

                    <span className="text-right text-[15px] font-bold text-ouro-claro tabular-nums">
                      {formatarReais(servico.valorCentavos)}
                    </span>

                    {/* Ações: aparecem ao passar o mouse (ou com o Tab do teclado) */}
                    <div className="col-span-3 flex justify-end gap-1 md:col-span-1 md:opacity-0 md:transition-opacity md:group-focus-within:opacity-100 md:group-hover:opacity-100">
                      <BotaoAcao rotulo="Editar" icone={PencilLine} aoClicar={() => abrirEdicao(servico)} />
                      <BotaoAcao rotulo="Duplicar" icone={Copy} aoClicar={() => abrirDuplicar(servico)} />
                      <BotaoAcao rotulo="Excluir" icone={Trash2} perigo aoClicar={() => excluir([servico])} />
                    </div>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}

        {/* Rodapé */}
        {!carregando && filtrados.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-borda bg-white/2 px-4 py-2.5 text-xs text-texto-apagado">
            <span>
              {filtrando ? `${filtrados.length} de ${plural(servicos.length, "serviço")}` : plural(filtrados.length, "serviço")}
            </span>
            <span>
              Ticket médio{filtrando ? " (filtrados)" : ""}:{" "}
              <strong className="font-semibold text-texto-suave">
                {formatarReais(Math.round(filtrados.reduce((soma, servico) => soma + servico.valorCentavos, 0) / filtrados.length))}
              </strong>
            </span>
          </div>
        )}
      </motion.section>

      <FormServico
        aberto={formAberto}
        servico={emEdicao}
        duplicando={duplicando}
        categoriasEmUso={categorias.map(([categoria]) => categoria)}
        aoFechar={() => setFormAberto(false)}
        aoSalvar={setDestaque}
      />

      {/* Confirmação para excluir vários */}
      <AlertDialog.Root open={confirmandoLote} onOpenChange={setConfirmandoLote}>
        <AnimatePresence>
          {confirmandoLote && (
            <AlertDialog.Portal forceMount>
              <AlertDialog.Overlay asChild>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
                />
              </AlertDialog.Overlay>
              <AlertDialog.Content asChild>
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.2, ease: SUAVE }}
                  className="fixed top-1/2 left-1/2 z-50 w-[min(24rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-borda-forte bg-elevado p-6 shadow-2xl shadow-black/60"
                >
                  <span className="grid size-12 place-items-center rounded-2xl border border-perigo/25 bg-perigo/10 text-perigo">
                    <Trash2 className="size-5" />
                  </span>
                  <AlertDialog.Title className="mt-4 text-lg font-semibold tracking-tight">
                    Excluir {plural(selecionadosVisiveis.length, "serviço")}?
                  </AlertDialog.Title>
                  <AlertDialog.Description className="mt-1 text-sm text-texto-suave">
                    Você ainda vai poder desfazer logo depois, pela notificação.
                  </AlertDialog.Description>
                  <div className="mt-6 flex gap-3">
                    <AlertDialog.Cancel className="h-11 flex-1 rounded-xl border border-borda-forte bg-white/3 font-semibold transition hover:bg-white/6">
                      Cancelar
                    </AlertDialog.Cancel>
                    <AlertDialog.Action
                      onClick={() => excluir(selecionadosVisiveis)}
                      className="h-11 flex-1 rounded-xl bg-perigo font-semibold text-white shadow-lg shadow-perigo/25 transition hover:brightness-110"
                    >
                      Excluir
                    </AlertDialog.Action>
                  </div>
                </motion.div>
              </AlertDialog.Content>
            </AlertDialog.Portal>
          )}
        </AnimatePresence>
      </AlertDialog.Root>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Botão de ação da linha                                              */
/* ------------------------------------------------------------------ */

interface PropriedadesBotaoAcao {
  rotulo: string;
  icone: LucideIcon;
  perigo?: boolean;
  aoClicar: () => void;
}

function BotaoAcao({ rotulo, icone: Icone, perigo = false, aoClicar }: PropriedadesBotaoAcao) {
  return (
    <button
      type="button"
      onClick={aoClicar}
      aria-label={rotulo}
      title={rotulo}
      className={cn(
        "grid size-8 place-items-center rounded-lg text-texto-apagado transition",
        perigo ? "hover:bg-perigo/12 hover:text-perigo" : "hover:bg-ouro/12 hover:text-ouro",
      )}
    >
      <Icone className="size-4" />
    </button>
  );
}
