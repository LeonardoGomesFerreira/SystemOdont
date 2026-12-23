import { useEffect, useMemo, useRef, useState } from "react";
import { AlertDialog } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowDownWideNarrow,
  CalendarClock,
  ClipboardList,
  ClipboardPlus,
  FileStack,
  FileText,
  PencilLine,
  Printer,
  Search,
  SearchX,
  ShieldAlert,
  Trash2,
  UserRoundX,
  X,
  type LucideIcon,
} from "lucide-react";
import { useSearchParams } from "react-router";
import { BotaoGerarPdf } from "@/components/ui/BotaoGerarPdf";
import { CaixaSelecao } from "@/components/ui/CaixaSelecao";
import { alertasDe, precisaRevisar, progressoDe, type AlertaClinico } from "@/constants/anamnese";
import { assinaturaDoPerfil } from "@/pages/orcamentos/documento";
import { AvatarPaciente } from "@/pages/pacientes/components/AvatarPaciente";
import { registrarAcesso } from "@/services/auditoria.service";
import { excluirAnamneses, restaurarAnamneses, type Anamnese } from "@/services/anamneses.service";
import type { Paciente } from "@/services/pacientes.service";
import { useAnamneses } from "@/stores/anamneses.store";
import { usePacientes } from "@/stores/pacientes.store";
import { usePerfil } from "@/stores/perfil.store";
import { apenasNumeros } from "@/utils/brasil";
import { cn } from "@/utils/classes";
import { estilo } from "@/utils/estilo";
import { tempoDesde } from "@/utils/relativo";
import { calcularIdade } from "@/utils/tempo";
import { notificar, nomesResumidos } from "@/utils/notificar";
import { plural } from "@/utils/texto";
import { ChipsAlertas } from "./components/AlertasAnamnese";
import { FormAnamnese } from "./components/FormAnamnese";
import { imprimirAnamneses, type FichaParaImprimir } from "./imprimirAnamnese";

const SUAVE = [0.22, 1, 0.36, 1] as const;
const POR_PAGINA = 40;

type Filtro = "todas" | "criticas" | "revisar" | "sem";

const NOME_FILTRO: Record<Filtro, string> = { todas: "Todas as fichas", criticas: "Com alerta crítico", revisar: "Para revisar", sem: "Sem anamnese" };
type Ordem = "recentes" | "nome" | "alertas";

const ORDENS: { valor: Ordem; rotulo: string }[] = [
  { valor: "recentes", rotulo: "Recentes" },
  { valor: "nome", rotulo: "A–Z" },
  { valor: "alertas", rotulo: "Alertas" },
];

const ordemAlfabetica = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });

function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

/** Anamnese + tudo que a lista precisa já calculado. */
interface Linha {
  anamnese: Anamnese;
  paciente: Paciente | null;
  nome: string;
  alertas: AlertaClinico[];
  criticos: number;
  respondidas: number;
  total: number;
  revisar: boolean;
}

/* ------------------------------------------------------------------ */
/* Cartão-filtro do topo                                               */
/* ------------------------------------------------------------------ */

interface PropriedadesCartao {
  rotulo: string;
  valor: number;
  apoio: string;
  icone: LucideIcon;
  cor: string;
  ativo: boolean;
  atraso: number;
  carregando: boolean;
  aoClicar: () => void;
}

function CartaoFiltro({ rotulo, valor, apoio, icone: Icone, cor, ativo, atraso, carregando, aoClicar }: PropriedadesCartao) {
  return (
    <motion.button
      type="button"
      onClick={aoClicar}
      aria-pressed={ativo}
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: atraso, ease: SUAVE }}
      whileHover={{ y: -2 }}
      whileTap={{ scale: 0.98 }}
      className={cn(
        "relative flex items-center gap-3.5 overflow-hidden rounded-2xl border p-4 text-left backdrop-blur-sm transition-colors",
        ativo ? "border-ouro/40 bg-ouro/8 shadow-[0_0_30px_-12px_rgb(245_196_81/0.6)]" : "border-borda bg-superficie/80 hover:border-borda-forte",
      )}
    >
      {ativo && <span className="absolute inset-x-4 top-0 h-px bg-linear-to-r from-transparent via-ouro to-transparent" />}
      <span className={cn("hidden size-11 shrink-0 place-items-center rounded-xl sm:grid", cor)}>
        <Icone className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-[11px] font-semibold tracking-wide text-texto-suave uppercase">{rotulo}</span>
        {carregando ? (
          <span className="mt-1 block h-6 w-12 animate-pulse rounded-md bg-white/5" />
        ) : (
          <span className="block text-xl font-bold tracking-tight tabular-nums">{valor}</span>
        )}
        <span className="block truncate text-[11.5px] text-texto-apagado">{apoio}</span>
      </span>
    </motion.button>
  );
}

/* ------------------------------------------------------------------ */
/* Tela                                                                */
/* ------------------------------------------------------------------ */

export function AnamnesePage() {
  const { carregando: carregandoFichas, anamneses, porPaciente } = useAnamneses();
  const { carregando: carregandoPacientes, pacientes } = usePacientes();
  const perfil = usePerfil();
  const carregando = carregandoFichas || carregandoPacientes;

  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todas");
  const [ordem, setOrdem] = useState<Ordem>("recentes");
  const [limite, setLimite] = useState(POR_PAGINA);
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());
  const [form, setForm] = useState<{ aberto: boolean; anamnese: Anamnese | null; pacienteId: string | null }>({ aberto: false, anamnese: null, pacienteId: null });
  const [paraExcluir, setParaExcluir] = useState<Anamnese[] | null>(null);
  const [destaque, setDestaque] = useState<string | null>(null);

  const campoBusca = useRef<HTMLInputElement>(null);
  const [parametros, setParametros] = useSearchParams();

  const pacientePorId = useMemo(() => new Map(pacientes.map((paciente) => [paciente.id, paciente])), [pacientes]);
  const assinatura = { clinica: perfil.clinica, profissional: perfil.nome, cro: perfil.cro };

  // Veio da ficha do paciente (/anamnese?paciente=ID): já abre a anamnese dele
  useEffect(() => {
    const id = parametros.get("paciente");
    if (!id || carregando) return;
    abrir(porPaciente.get(id) ?? null, id);
    setParametros({}, { replace: true });
  }, [parametros, carregando]);

  // Atalhos: "/" busca · "N" nova anamnese
  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      const alvo = evento.target as HTMLElement;
      if (alvo.closest("input, textarea, select, [contenteditable], [role=dialog], [role=alertdialog]")) return;
      if (evento.key === "/") {
        evento.preventDefault();
        campoBusca.current?.focus();
      } else if (evento.key.toLowerCase() === "n" && !evento.ctrlKey && !evento.metaKey && !evento.altKey) {
        evento.preventDefault();
        abrir(null, null);
      }
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  }, []);

  useEffect(() => {
    if (!destaque) return;
    const tempo = window.setTimeout(() => setDestaque(null), 2200);
    return () => window.clearTimeout(tempo);
  }, [destaque]);

  useEffect(() => setLimite(POR_PAGINA), [busca, filtro, ordem]);

  /* ---------- Linhas calculadas ---------- */
  const linhas = useMemo<Linha[]>(() => {
    const hoje = new Date();
    return anamneses.map((anamnese) => {
      const paciente = pacientePorId.get(anamnese.pacienteId) ?? null;
      const alertas = alertasDe(anamnese.respostas, anamnese.detalhes);
      const { respondidas, total } = progressoDe(anamnese.respostas, paciente?.sexo);
      return {
        anamnese,
        paciente,
        nome: paciente?.nome ?? anamnese.pacienteNome,
        alertas,
        criticos: alertas.filter((alerta) => alerta.nivel === "critico").length,
        respondidas,
        total,
        revisar: precisaRevisar(anamnese.atualizadaEm, hoje),
      };
    });
  }, [anamneses, pacientePorId]);

  const semAnamnese = useMemo(() => pacientes.filter((paciente) => paciente.ativo && !porPaciente.has(paciente.id)), [pacientes, porPaciente]);

  const contagem = useMemo(
    () => ({
      total: linhas.length,
      incompletas: linhas.filter((linha) => linha.respondidas < linha.total).length,
      criticas: linhas.filter((linha) => linha.criticos > 0).length,
      revisar: linhas.filter((linha) => linha.revisar).length,
      sem: semAnamnese.length,
    }),
    [linhas, semAnamnese],
  );

  /* ---------- Filtro, busca e ordem ---------- */
  const termo = semAcento(busca.trim());
  const digitos = apenasNumeros(busca);
  const combina = (nome: string, paciente: Paciente | null) =>
    !termo ||
    semAcento(nome).includes(termo) ||
    (digitos.length >= 3 && paciente !== null && apenasNumeros(`${paciente.cpf} ${paciente.telefone}`).includes(digitos));

  const filtradas = useMemo(() => {
    if (filtro === "sem") return [];
    const lista = linhas.filter((linha) => {
      if (filtro === "criticas" && linha.criticos === 0) return false;
      if (filtro === "revisar" && !linha.revisar) return false;
      // Busca também pelo nome de um alerta: "penicilina", "gestante"...
      if (termo && linha.alertas.some((alerta) => semAcento(alerta.rotulo).includes(termo))) return true;
      return combina(linha.nome, linha.paciente);
    });
    if (ordem === "nome") lista.sort((a, b) => ordemAlfabetica.compare(a.nome, b.nome));
    if (ordem === "alertas") lista.sort((a, b) => b.criticos - a.criticos || b.alertas.length - a.alertas.length);
    return lista;
  }, [linhas, filtro, ordem, termo, digitos]);

  const pacientesSemFicha = useMemo(() => (filtro === "sem" ? semAnamnese.filter((paciente) => combina(paciente.nome, paciente)) : []), [filtro, semAnamnese, termo, digitos]);

  const visiveis = filtradas.slice(0, limite);
  const selecionadas = filtradas.filter((linha) => selecionados.has(linha.anamnese.id));
  const todasMarcadas = filtradas.length > 0 && selecionadas.length === filtradas.length;
  const algumasMarcadas = selecionadas.length > 0 && !todasMarcadas;

  function alternar(id: string) {
    setSelecionados((atual) => {
      const novo = new Set(atual);
      if (novo.has(id)) novo.delete(id);
      else novo.add(id);
      return novo;
    });
  }

  /* ---------- Ações ---------- */
  function abrir(anamnese: Anamnese | null, pacienteId: string | null) {
    setForm({ aberto: true, anamnese, pacienteId });
  }

  function fichaDe(linha: Linha): FichaParaImprimir {
    return { ...linha.anamnese, paciente: linha.paciente };
  }

  function imprimir(fichas: FichaParaImprimir[]) {
    imprimirAnamneses(fichas, assinatura);
  }

  function excluir(lista: Anamnese[]) {
    if (lista.length === 0) return;
    excluirAnamneses(lista).catch((erro: unknown) => notificar.falha(erro, "Não consegui excluir"));
    setSelecionados((atual) => {
      const novo = new Set(atual);
      for (const anamnese of lista) novo.delete(anamnese.id);
      return novo;
    });
    notificar.desfazer({
      titulo: lista.length === 1 ? "Anamnese excluída" : `${plural(lista.length, "anamnese")} excluídas`,
      descricao: lista.length === 1 ? `${lista[0]!.pacienteNome} · o cadastro continua salvo` : nomesResumidos(lista.map((anamnese) => anamnese.pacienteNome)),
      aoDesfazer: () => restaurarAnamneses(lista),
      textoDesfeito: lista.length === 1 ? "Anamnese restaurada!" : "Anamneses restauradas!",
    });
  }

  const filtrando = busca.trim() !== "" || filtro !== "todas";

  /* ---------- PDF ---------- */
  const recortePdf = [NOME_FILTRO[filtro], busca.trim() && `busca "${busca.trim()}"`].filter(Boolean).join(" · ");
  const opcoesPdf = [
    {
      id: "fichas",
      rotulo: selecionadas.length > 1 ? "Fichas marcadas" : "Ficha marcada",
      descricao: selecionadas.length === 1 ? selecionadas[0]!.nome : `${plural(selecionadas.length, "ficha")} completas · uma por folha`,
      icone: ClipboardList,
      bloqueio: selecionadas.length === 0 ? "Marque as fichas na lista (caixinha)" : undefined,
      gerar: async () => (await import("@/utils/pdf/relatorios/anamnese")).pdfFichasDeAnamnese(selecionadas.map(fichaDe), assinaturaDoPerfil(perfil)),
      aoGerar: () => {
        for (const linha of selecionadas.slice(0, 30)) registrarAcesso({ acao: "imprimiu", area: "Anamnese", pacienteId: linha.anamnese.pacienteId, pacienteNome: linha.nome, chave: `pdf-anamnese:${linha.anamnese.pacienteId}` });
      },
    },
    {
      id: "resumo",
      rotulo: "Resumo das fichas",
      descricao: `${plural(filtradas.length, "ficha")} · ${recortePdf}`,
      icone: FileStack,
      bloqueio: carregando ? "Carregando as fichas..." : filtradas.length === 0 ? "Nenhuma ficha nesta lista" : undefined,
      gerar: async () => (await import("@/utils/pdf/relatorios/anamnese")).pdfResumoDeAnamneses(filtradas.map(fichaDe), recortePdf, assinaturaDoPerfil(perfil)),
      aoGerar: () => registrarAcesso({ acao: "imprimiu", area: "Resumo das anamneses", detalhe: `${plural(filtradas.length, "ficha")} · ${recortePdf}` }),
    },
    {
      id: "branco",
      rotulo: "Ficha em branco",
      descricao: "Para o paciente preencher à mão",
      icone: FileText,
      gerar: async () => (await import("@/utils/pdf/relatorios/anamnese")).pdfFichasDeAnamnese([{ paciente: null }], assinaturaDoPerfil(perfil)),
    },
  ];
  const colunas = "grid-cols-[auto_minmax(0,1fr)_auto] lg:grid-cols-[auto_minmax(0,1.1fr)_minmax(0,1fr)_9rem_7.5rem]";

  return (
    <div className="space-y-5 pb-20">
      {/* ---------- Cabeçalho ---------- */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: SUAVE }} className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Anamnese</h2>
          <p className="mt-1 text-sm text-texto-suave">Histórico de saúde dos pacientes, com os alertas que importam no atendimento.</p>
        </div>
        <div className="flex flex-wrap gap-2">
          <BotaoGerarPdf opcoes={opcoesPdf} />
          <button
            type="button"
            onClick={() => imprimir([{ paciente: null }])}
            title="Imprime o questionário vazio para o paciente preencher à mão"
            className="inline-flex h-11 items-center gap-2 rounded-xl border border-borda-forte bg-white/3 px-4 text-sm font-semibold text-texto-suave transition hover:border-ouro/40 hover:text-ouro"
          >
            <Printer className="size-4" /> Ficha em branco
          </button>
          <button
            type="button"
            onClick={() => abrir(null, null)}
            className="group inline-flex h-11 items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-4.5 text-sm font-semibold text-fundo shadow-lg shadow-ouro/25 transition hover:shadow-ouro/40 hover:brightness-110 active:scale-[0.98]"
          >
            <ClipboardPlus className="size-4.5 transition-transform group-hover:scale-110" strokeWidth={2.4} />
            Nova anamnese
            <kbd className="ml-1 hidden rounded-md bg-fundo/15 px-1.5 py-0.5 text-[10px] font-bold sm:inline">N</kbd>
          </button>
        </div>
      </motion.div>

      {/* ---------- Números (também são filtros) ---------- */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <CartaoFiltro
          rotulo="Fichas"
          valor={contagem.total}
          apoio={contagem.incompletas ? `${contagem.incompletas} incompleta${contagem.incompletas === 1 ? "" : "s"}` : "todas completas"}
          icone={ClipboardList}
          cor="bg-ouro/12 text-ouro"
          ativo={filtro === "todas"}
          atraso={0.05}
          carregando={carregando}
          aoClicar={() => setFiltro("todas")}
        />
        <CartaoFiltro
          rotulo="Alerta crítico"
          valor={contagem.criticas}
          apoio="alergias, sangramento..."
          icone={ShieldAlert}
          cor="bg-perigo/12 text-perigo"
          ativo={filtro === "criticas"}
          atraso={0.1}
          carregando={carregando}
          aoClicar={() => setFiltro(filtro === "criticas" ? "todas" : "criticas")}
        />
        <CartaoFiltro
          rotulo="Para revisar"
          valor={contagem.revisar}
          apoio="mais de 6 meses"
          icone={CalendarClock}
          cor="bg-aviso/12 text-aviso"
          ativo={filtro === "revisar"}
          atraso={0.15}
          carregando={carregando}
          aoClicar={() => setFiltro(filtro === "revisar" ? "todas" : "revisar")}
        />
        <CartaoFiltro
          rotulo="Sem anamnese"
          valor={contagem.sem}
          apoio="pacientes ativos"
          icone={UserRoundX}
          cor="bg-ciano/12 text-ciano"
          ativo={filtro === "sem"}
          atraso={0.2}
          carregando={carregando}
          aoClicar={() => setFiltro(filtro === "sem" ? "todas" : "sem")}
        />
      </div>

      {/* ---------- Busca e ordem ---------- */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.22, ease: SUAVE }} className="flex flex-wrap items-center gap-2.5">
        <div className="group relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-texto-apagado transition-colors group-focus-within:text-ciano" />
          <input
            ref={campoBusca}
            value={busca}
            onChange={(evento) => setBusca(evento.target.value)}
            onKeyDown={(evento) => evento.key === "Escape" && setBusca("")}
            placeholder={filtro === "sem" ? "Buscar paciente sem anamnese..." : "Buscar por paciente, CPF ou alerta (ex.: penicilina)..."}
            aria-label="Buscar anamnese"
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
            <kbd className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 rounded-md border border-borda bg-white/4 px-1.5 py-0.5 text-[10px] font-bold text-texto-apagado">/</kbd>
          )}
        </div>

        {filtro !== "sem" && (
          <div className="flex items-center gap-1 rounded-xl border border-borda bg-white/3 p-1" role="radiogroup" aria-label="Ordenar">
            <ArrowDownWideNarrow className="mx-1.5 size-4 text-texto-apagado" aria-hidden />
            {ORDENS.map((opcao) => (
              <button
                key={opcao.valor}
                type="button"
                role="radio"
                aria-checked={ordem === opcao.valor}
                onClick={() => setOrdem(opcao.valor)}
                className={cn("relative rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors", ordem === opcao.valor ? "text-fundo" : "text-texto-suave hover:text-texto")}
              >
                {ordem === opcao.valor && <motion.span layoutId="ordem-anamnese" transition={{ duration: 0.25, ease: SUAVE }} className="absolute inset-0 rounded-lg bg-ouro" />}
                <span className="relative">{opcao.rotulo}</span>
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
        {filtro === "sem" ? (
          /* ===== Pacientes que ainda não têm anamnese ===== */
          <>
            <div className="flex items-center gap-2 border-b border-borda bg-white/2 px-4 py-3 text-[10.5px] font-bold tracking-[0.14em] text-texto-apagado uppercase">
              <UserRoundX className="size-3.5" /> Pacientes ativos sem anamnese
            </div>
            {pacientesSemFicha.length === 0 ? (
              <div className="grid place-items-center gap-3 px-6 py-14 text-center">
                <span className="grid size-12 place-items-center rounded-2xl border border-sucesso/25 bg-sucesso/10 text-sucesso">
                  <ClipboardList className="size-5" />
                </span>
                <p className="text-sm font-semibold">{busca ? "Ninguém encontrado" : "Todos os pacientes ativos têm anamnese"}</p>
                {!busca && <p className="text-xs text-texto-suave">Excelente! Os históricos de saúde estão em dia.</p>}
              </div>
            ) : (
              <ul className="divide-y divide-borda">
                {pacientesSemFicha.slice(0, limite).map((paciente, indice) => {
                  const idade = calcularIdade(paciente.nascimento);
                  return (
                    <motion.li
                      key={paciente.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.3, delay: Math.min(indice, 12) * 0.02, ease: SUAVE }}
                      className="group flex items-center gap-3 px-4 py-3 transition-colors hover:bg-white/3"
                    >
                      <AvatarPaciente nome={paciente.nome} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold">{paciente.nome}</span>
                        <span className="block truncate text-xs text-texto-apagado">
                          {[idade !== null ? `${idade} ${idade === 1 ? "ano" : "anos"}` : null, paciente.telefone || null].filter(Boolean).join(" · ") || "—"}
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => abrir(null, paciente.id)}
                        className="inline-flex items-center gap-1.5 rounded-xl border border-ouro/30 bg-ouro/8 px-3 py-2 text-[12.5px] font-semibold text-ouro transition hover:bg-ouro/15"
                      >
                        <ClipboardPlus className="size-4" /> Preencher
                      </button>
                    </motion.li>
                  );
                })}
              </ul>
            )}
            {pacientesSemFicha.length > limite && (
              <div className="flex justify-end border-t border-borda bg-white/2 px-4 py-2.5">
                <button
                  type="button"
                  onClick={() => setLimite((atual) => atual + POR_PAGINA)}
                  className="rounded-lg border border-borda-forte px-3 py-1 text-xs font-semibold text-texto-suave transition hover:border-ouro/40 hover:text-ouro"
                >
                  Mostrar mais
                </button>
              </div>
            )}
          </>
        ) : (
          /* ===== Fichas de anamnese ===== */
          <>
            <div className={cn("grid items-center gap-4 border-b border-borda bg-white/2 px-4 py-3 text-[10.5px] font-bold tracking-[0.14em] text-texto-apagado uppercase", colunas)}>
              <CaixaSelecao
                rotulo={todasMarcadas ? "Desmarcar todas" : "Selecionar todas"}
                rotuloOculto
                checked={todasMarcadas}
                ref={(elemento) => {
                  if (elemento) elemento.indeterminate = algumasMarcadas;
                }}
                onChange={() => setSelecionados(todasMarcadas ? new Set() : new Set(filtradas.map((linha) => linha.anamnese.id)))}
                disabled={filtradas.length === 0}
              />
              <span>Paciente</span>
              <span className="hidden lg:block">Alertas</span>
              <span className="hidden lg:block">Atualizada</span>
              <span className="text-right">Ações</span>
            </div>

            {carregando ? (
              <div className="divide-y divide-borda">
                {Array.from({ length: 5 }, (_, indice) => (
                  <div key={indice} className="flex items-center gap-4 px-4 py-4">
                    <div className="size-5 animate-pulse rounded-md bg-white/5" />
                    <div className="size-10 animate-pulse rounded-xl bg-white/5" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3.5 w-1/3 animate-pulse rounded-full bg-white/5" />
                      <div className="h-3 w-1/4 animate-pulse rounded-full bg-white/5" />
                    </div>
                  </div>
                ))}
              </div>
            ) : linhas.length === 0 ? (
              <div className="grid place-items-center gap-4 px-6 py-16 text-center">
                <motion.span
                  className="grid size-16 place-items-center rounded-2xl border border-ouro/30 bg-ouro/10 text-ouro shadow-[0_0_30px_-6px_rgb(245_196_81/0.5)]"
                  animate={{ y: [0, -5, 0] }}
                  transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
                >
                  <ClipboardPlus className="size-7" />
                </motion.span>
                <div>
                  <p className="text-base font-semibold">Faça a primeira anamnese</p>
                  <p className="mx-auto mt-1 max-w-sm text-sm text-texto-suave">
                    Perguntas de Sim/Não, com alertas automáticos de alergias, remédios e doenças. Dá para responder só com o teclado.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => abrir(null, null)}
                  className="inline-flex items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-4 py-2.5 text-sm font-semibold text-fundo shadow-lg shadow-ouro/25 transition hover:brightness-110"
                >
                  <ClipboardPlus className="size-4" /> Nova anamnese
                </button>
              </div>
            ) : filtradas.length === 0 ? (
              <div className="grid place-items-center gap-3 px-6 py-14 text-center">
                <span className="grid size-12 place-items-center rounded-2xl border border-borda bg-white/4 text-texto-suave">
                  <SearchX className="size-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold">Nenhuma ficha encontrada</p>
                  <p className="mt-0.5 text-xs text-texto-suave">Tente outro nome ou alerta — ou limpe os filtros.</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setBusca("");
                    setFiltro("todas");
                  }}
                  className="rounded-xl border border-borda-forte px-3.5 py-1.5 text-xs font-semibold text-texto-suave transition hover:border-ouro/40 hover:text-ouro"
                >
                  Limpar filtros
                </button>
              </div>
            ) : (
              <ul className="divide-y divide-borda">
                <AnimatePresence initial={false}>
                  {visiveis.map((linha, indice) => {
                    const { anamnese, paciente } = linha;
                    const marcado = selecionados.has(anamnese.id);
                    const incompleta = linha.respondidas < linha.total;
                    return (
                      <motion.li
                        key={anamnese.id}
                        layout="position"
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, x: -24, transition: { duration: 0.2 } }}
                        transition={{ duration: 0.3, delay: Math.min(indice, 12) * 0.02, ease: SUAVE }}
                        className={cn(
                          "group relative grid items-center gap-4 px-4 py-3 transition-colors",
                          colunas,
                          marcado ? "bg-ouro/6" : "hover:bg-white/3",
                          destaque === anamnese.pacienteId && "animate-pulse bg-sucesso/8",
                        )}
                      >
                        {marcado && <span className="absolute inset-y-0 left-0 w-0.5 bg-ouro" />}
                        {linha.criticos > 0 && !marcado && <span className="absolute inset-y-3 left-0 w-0.5 rounded-full bg-perigo/70" />}

                        <CaixaSelecao rotulo={`Selecionar ${linha.nome}`} rotuloOculto checked={marcado} onChange={() => alternar(anamnese.id)} />

                        <button type="button" onClick={() => abrir(anamnese, anamnese.pacienteId)} className="flex min-w-0 items-center gap-3 text-left">
                          <span className="relative">
                            <AvatarPaciente nome={linha.nome} inativo={!paciente || !paciente.ativo} />
                            {linha.criticos > 0 && (
                              <span className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full border-2 border-superficie bg-perigo text-white" title={`${linha.criticos} alerta(s) crítico(s)`}>
                                <ShieldAlert className="size-2.5" />
                              </span>
                            )}
                          </span>
                          <span className="min-w-0">
                            <span className="block truncate text-sm font-semibold transition-colors group-hover:text-ouro-claro">{linha.nome}</span>
                            <span className="flex items-center gap-2 truncate text-xs text-texto-apagado">
                              {!paciente ? (
                                <span className="text-aviso">Cadastro excluído</span>
                              ) : incompleta ? (
                                <span className="inline-flex items-center gap-1.5">
                                  <span className="h-1 w-12 overflow-hidden rounded-full bg-white/8">
                                    <span className="block h-full rounded-full bg-aviso" ref={estilo({ width: `${(linha.respondidas / linha.total) * 100}%` })} />
                                  </span>
                                  {linha.respondidas}/{linha.total} respondidas
                                </span>
                              ) : (
                                <span className="text-sucesso/80">Completa</span>
                              )}
                              {anamnese.revisoes > 0 && <span>· revisada {anamnese.revisoes}×</span>}
                              <span className="lg:hidden">· {tempoDesde(anamnese.atualizadaEm)}</span>
                            </span>
                            <ChipsAlertas alertas={linha.alertas} maximo={2} className="mt-1.5 lg:hidden" />
                          </span>
                        </button>

                        <ChipsAlertas alertas={linha.alertas} className="hidden lg:flex" />

                        <span className="hidden flex-col lg:flex">
                          <span className="text-[13px] text-texto-suave">{tempoDesde(anamnese.atualizadaEm)}</span>
                          {linha.revisar ? (
                            <span className="mt-0.5 inline-flex w-fit items-center gap-1 rounded-full border border-aviso/30 bg-aviso/10 px-2 py-px text-[10.5px] font-semibold text-aviso">
                              <CalendarClock className="size-3" /> Revisar
                            </span>
                          ) : (
                            anamnese.atualizadaEm && <span className="text-[11px] text-texto-apagado">{anamnese.atualizadaEm.toLocaleDateString("pt-BR")}</span>
                          )}
                        </span>

                        <div className="flex justify-end gap-1">
                          <BotaoAcao rotulo="Imprimir" icone={Printer} aoClicar={() => imprimir([fichaDe(linha)])} />
                          <BotaoAcao rotulo={linha.revisar ? "Revisar" : "Abrir / editar"} icone={linha.revisar ? FileText : PencilLine} aoClicar={() => abrir(anamnese, anamnese.pacienteId)} />
                          <BotaoAcao rotulo="Excluir" icone={Trash2} perigo aoClicar={() => setParaExcluir([anamnese])} />
                        </div>
                      </motion.li>
                    );
                  })}
                </AnimatePresence>
              </ul>
            )}

            {!carregando && filtradas.length > 0 && (
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-borda bg-white/2 px-4 py-2.5 text-xs text-texto-apagado">
                <span>
                  {filtrando ? `${filtradas.length} de ${plural(linhas.length, "ficha")}` : plural(filtradas.length, "ficha")}
                  {visiveis.length < filtradas.length && ` · mostrando ${visiveis.length}`}
                </span>
                {visiveis.length < filtradas.length && (
                  <button
                    type="button"
                    onClick={() => setLimite((atual) => atual + POR_PAGINA)}
                    className="rounded-lg border border-borda-forte px-3 py-1 font-semibold text-texto-suave transition hover:border-ouro/40 hover:text-ouro"
                  >
                    Mostrar mais {Math.min(POR_PAGINA, filtradas.length - visiveis.length)}
                  </button>
                )}
              </div>
            )}
          </>
        )}
      </motion.section>

      {/* ---------- Barra de ações em massa ---------- */}
      <AnimatePresence>
        {selecionadas.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.96 }}
            transition={{ duration: 0.28, ease: SUAVE }}
            className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1.5 rounded-2xl border border-borda-forte bg-elevado/95 p-1.5 pl-4 shadow-2xl shadow-black/60 backdrop-blur-xl"
          >
            <span className="mr-2 text-sm font-semibold whitespace-nowrap">
              <span className="text-ouro tabular-nums">{selecionadas.length}</span> {selecionadas.length === 1 ? "selecionada" : "selecionadas"}
            </span>
            <BotaoMassa icone={Printer} rotulo="Imprimir" aoClicar={() => imprimir(selecionadas.map(fichaDe))} />
            <BotaoMassa icone={Trash2} rotulo="Excluir" perigo aoClicar={() => setParaExcluir(selecionadas.map((linha) => linha.anamnese))} />
            <button
              type="button"
              onClick={() => setSelecionados(new Set())}
              aria-label="Limpar seleção"
              title="Limpar seleção"
              className="grid size-9 place-items-center rounded-xl text-texto-apagado transition hover:bg-white/8 hover:text-texto"
            >
              <X className="size-4" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      <FormAnamnese
        aberto={form.aberto}
        anamnese={form.anamnese}
        pacienteInicial={form.pacienteId}
        pacientes={pacientes}
        porPaciente={porPaciente}
        aoFechar={() => setForm((atual) => ({ ...atual, aberto: false }))}
        aoSalvar={(pacienteId) => {
          setDestaque(pacienteId);
          if (filtro === "sem") setFiltro("todas");
        }}
        aoImprimir={(ficha) => imprimir([ficha])}
      />

      {/* ---------- Confirmação de exclusão ---------- */}
      <AlertDialog.Root open={paraExcluir !== null} onOpenChange={(aberto) => !aberto && setParaExcluir(null)}>
        <AnimatePresence>
          {paraExcluir && (
            <AlertDialog.Portal forceMount>
              <AlertDialog.Overlay asChild>
                <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-60 bg-black/60 backdrop-blur-sm" />
              </AlertDialog.Overlay>
              <AlertDialog.Content asChild>
                <motion.div
                  initial={{ opacity: 0, scale: 0.95, y: 10 }}
                  animate={{ opacity: 1, scale: 1, y: 0 }}
                  exit={{ opacity: 0, scale: 0.96 }}
                  transition={{ duration: 0.2, ease: SUAVE }}
                  className="fixed top-1/2 left-1/2 z-60 w-[min(24rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-borda-forte bg-elevado p-6 shadow-2xl shadow-black/60"
                >
                  <span className="grid size-12 place-items-center rounded-2xl border border-perigo/25 bg-perigo/10 text-perigo">
                    <Trash2 className="size-5" />
                  </span>
                  <AlertDialog.Title className="mt-4 text-lg font-semibold tracking-tight">
                    {paraExcluir.length === 1 ? `Excluir a anamnese de ${paraExcluir[0]!.pacienteNome}?` : `Excluir ${plural(paraExcluir.length, "anamnese")}?`}
                  </AlertDialog.Title>
                  <AlertDialog.Description className="mt-1 text-sm text-texto-suave">
                    O histórico de saúde some da lista. Logo depois, você ainda pode desfazer pela notificação.
                    <span className="mt-2 block text-xs text-texto-apagado">O cadastro do paciente não é apagado.</span>
                  </AlertDialog.Description>
                  <div className="mt-6 flex gap-3">
                    <AlertDialog.Cancel className="h-11 flex-1 rounded-xl border border-borda-forte bg-white/3 text-sm font-semibold transition hover:bg-white/6">Cancelar</AlertDialog.Cancel>
                    <AlertDialog.Action
                      onClick={() => excluir(paraExcluir)}
                      className="h-11 flex-1 rounded-xl bg-perigo text-sm font-semibold text-white shadow-lg shadow-perigo/25 transition hover:brightness-110"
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
/* Botões                                                              */
/* ------------------------------------------------------------------ */

function BotaoAcao({ rotulo, icone: Icone, perigo = false, aoClicar }: { rotulo: string; icone: LucideIcon; perigo?: boolean; aoClicar: () => void }) {
  return (
    <button
      type="button"
      onClick={aoClicar}
      aria-label={rotulo}
      title={rotulo}
      className={cn("grid size-8 place-items-center rounded-lg text-texto-apagado transition", perigo ? "hover:bg-perigo/12 hover:text-perigo" : "hover:bg-ouro/12 hover:text-ouro")}
    >
      <Icone className="size-4" />
    </button>
  );
}

function BotaoMassa({ rotulo, icone: Icone, perigo = false, aoClicar }: { rotulo: string; icone: LucideIcon; perigo?: boolean; aoClicar: () => void }) {
  return (
    <button
      type="button"
      onClick={aoClicar}
      className={cn("inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold transition", perigo ? "bg-perigo/12 text-perigo hover:bg-perigo/20" : "text-texto-suave hover:bg-white/8 hover:text-texto")}
    >
      <Icone className="size-4" />
      {rotulo}
    </button>
  );
}
