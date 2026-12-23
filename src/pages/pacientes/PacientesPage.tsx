import { useEffect, useMemo, useRef, useState } from "react";
import { AlertDialog } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowDownWideNarrow,
  Cake,
  Eye,
  FileUser,
  Mars,
  MessageCircle,
  PencilLine,
  Search,
  SearchX,
  Trash2,
  UserCheck,
  UserPlus,
  Users,
  UserX,
  Venus,
  X,
  type LucideIcon,
} from "lucide-react";
import { BotaoGerarPdf } from "@/components/ui/BotaoGerarPdf";
import { CaixaSelecao } from "@/components/ui/CaixaSelecao";
import { assinaturaDoPerfil } from "@/pages/orcamentos/documento";
import { registrarAcesso } from "@/services/auditoria.service";
import { definirSituacao, excluirPacientes, restaurarPacientes, type Paciente } from "@/services/pacientes.service";
import { usePacientes } from "@/stores/pacientes.store";
import { usePerfil } from "@/stores/perfil.store";
import { apenasNumeros } from "@/utils/brasil";
import { cn } from "@/utils/classes";
import { abrirLink, linkWhatsApp } from "@/utils/links";
import { calcularIdade, fazAniversarioEsteMes, fazAniversarioHoje } from "@/utils/tempo";
import { notificar, nomesResumidos } from "@/utils/notificar";
import { plural } from "@/utils/texto";
import { AvatarPaciente } from "./components/AvatarPaciente";
import { FichaPaciente } from "./components/FichaPaciente";
import { SeloLgpd } from "./components/SeloLgpd";
import { FormPaciente } from "./components/FormPaciente";

const SUAVE = [0.22, 1, 0.36, 1] as const;
const POR_PAGINA = 40;

type Filtro = "todos" | "ativos" | "inativos" | "aniversariantes";
type Ordem = "nome" | "recentes" | "idade";

const NOME_FILTRO: Record<Filtro, string> = { todos: "Todos os pacientes", ativos: "Pacientes ativos", inativos: "Pacientes inativos", aniversariantes: "Aniversariantes do mês" };

const ORDENS: { valor: Ordem; rotulo: string }[] = [
  { valor: "nome", rotulo: "A–Z" },
  { valor: "recentes", rotulo: "Recentes" },
  { valor: "idade", rotulo: "Idade" },
];

/** Busca sem acento e sem maiúscula: "joao" acha "João". */
function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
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

export function PacientesPage() {
  const { carregando, pacientes } = usePacientes();

  const [busca, setBusca] = useState("");
  const [filtro, setFiltro] = useState<Filtro>("todos");
  const [ordem, setOrdem] = useState<Ordem>("nome");
  const [limite, setLimite] = useState(POR_PAGINA);
  const [selecionados, setSelecionados] = useState<Set<string>>(new Set());

  const [formAberto, setFormAberto] = useState(false);
  const [emEdicao, setEmEdicao] = useState<Paciente | null>(null);
  const [fichaId, setFichaId] = useState<string | null>(null);
  const [paraExcluir, setParaExcluir] = useState<Paciente[] | null>(null);
  const [destaque, setDestaque] = useState<string | null>(null);

  const campoBusca = useRef<HTMLInputElement>(null);

  // A ficha sempre mostra a versão mais nova do paciente
  const ficha = fichaId ? (pacientes.find((paciente) => paciente.id === fichaId) ?? null) : null;

  // Atalhos: "/" busca · "N" novo paciente
  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      const alvo = evento.target as HTMLElement;
      if (alvo.closest("input, textarea, select, [contenteditable], [role=dialog], [role=alertdialog]")) return;
      if (evento.key === "/") {
        evento.preventDefault();
        campoBusca.current?.focus();
      } else if (evento.key.toLowerCase() === "n" && !evento.ctrlKey && !evento.metaKey && !evento.altKey) {
        evento.preventDefault();
        abrirNovo();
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

  // Voltou para a primeira "página" quando muda a busca ou o filtro
  useEffect(() => setLimite(POR_PAGINA), [busca, filtro, ordem]);

  /* ---------- Números ---------- */
  const contagem = useMemo(() => {
    let ativos = 0;
    let aniversariantes = 0;
    let novosNoMes = 0;
    const hoje = new Date();
    for (const paciente of pacientes) {
      if (paciente.ativo) ativos += 1;
      if (fazAniversarioEsteMes(paciente.nascimento, hoje)) aniversariantes += 1;
      if (paciente.criadoEm && paciente.criadoEm.getMonth() === hoje.getMonth() && paciente.criadoEm.getFullYear() === hoje.getFullYear()) {
        novosNoMes += 1;
      }
    }
    return { total: pacientes.length, ativos, inativos: pacientes.length - ativos, aniversariantes, novosNoMes };
  }, [pacientes]);

  /* ---------- Lista filtrada ---------- */
  const filtrados = useMemo(() => {
    const termo = semAcento(busca.trim());
    const digitos = apenasNumeros(busca);
    const hoje = new Date();

    const lista = pacientes.filter((paciente) => {
      if (filtro === "ativos" && !paciente.ativo) return false;
      if (filtro === "inativos" && paciente.ativo) return false;
      if (filtro === "aniversariantes" && !fazAniversarioEsteMes(paciente.nascimento, hoje)) return false;
      if (!termo) return true;
      if (semAcento(`${paciente.nome} ${paciente.email} ${paciente.responsavelNome}`).includes(termo)) return true;
      // Busca por CPF ou telefone, com ou sem pontuação
      return digitos.length >= 3 && apenasNumeros(`${paciente.cpf} ${paciente.telefone}`).includes(digitos);
    });

    if (ordem === "recentes") lista.sort((a, b) => (b.criadoEm?.getTime() ?? Infinity) - (a.criadoEm?.getTime() ?? Infinity));
    if (ordem === "idade") lista.sort((a, b) => (calcularIdade(a.nascimento) ?? 999) - (calcularIdade(b.nascimento) ?? 999));
    if (filtro === "aniversariantes") lista.sort((a, b) => Number(a.nascimento.slice(8, 10)) - Number(b.nascimento.slice(8, 10)));
    return lista;
  }, [pacientes, busca, filtro, ordem]);

  const visiveis = filtrados.slice(0, limite);
  const selecionadosVisiveis = filtrados.filter((paciente) => selecionados.has(paciente.id));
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

  /* ---------- Ações ---------- */
  function abrirNovo() {
    setEmEdicao(null);
    setFormAberto(true);
  }

  function abrirEdicao(paciente: Paciente) {
    setFichaId(null);
    setEmEdicao(paciente);
    setFormAberto(true);
  }

  function mudarSituacao(lista: Paciente[], ativo: boolean) {
    if (lista.length === 0) return;
    definirSituacao(
      lista.map((paciente) => paciente.id),
      ativo,
    ).catch((erro: unknown) => notificar.falha(erro, "Não consegui mudar a situação"));
    const anteriores = lista.filter((paciente) => paciente.ativo !== ativo);
    notificar.desfazer({
      titulo: lista.length === 1 ? `Paciente ${ativo ? "ativado" : "inativado"}` : `${plural(lista.length, "paciente")} ${ativo ? "ativados" : "inativados"}`,
      descricao: lista.length === 1 ? lista[0]!.nome : nomesResumidos(lista.map((paciente) => paciente.nome)),
      icone: ativo ? UserCheck : UserX,
      tom: ativo ? "sucesso" : "aviso",
      duracao: 5000,
      aoDesfazer: () => definirSituacao(
        anteriores.map((paciente) => paciente.id),
        !ativo,
      ),
      textoDesfeito: "Situação anterior de volta!",
    });
  }

  /** Exclui na hora e oferece "Desfazer". */
  function excluir(lista: Paciente[]) {
    if (lista.length === 0) return;
    excluirPacientes(lista).catch((erro: unknown) => notificar.falha(erro, "Não consegui excluir"));
    setSelecionados((atual) => {
      const novo = new Set(atual);
      for (const paciente of lista) novo.delete(paciente.id);
      return novo;
    });
    if (fichaId && lista.some((paciente) => paciente.id === fichaId)) setFichaId(null);
    notificar.desfazer({
      titulo: lista.length === 1 ? "Paciente excluído" : `${plural(lista.length, "paciente")} excluídos`,
      descricao: lista.length === 1 ? lista[0]!.nome : nomesResumidos(lista.map((paciente) => paciente.nome)),
      aoDesfazer: () => restaurarPacientes(lista),
      textoDesfeito: lista.length === 1 ? "Paciente restaurado!" : "Pacientes restaurados!",
    });
  }

  function abrirWhatsApp(paciente: Paciente) {
    abrirLink(linkWhatsApp(paciente.telefone, `Olá, ${paciente.nome.split(" ")[0]}! Tudo bem?`)).catch(() =>
      notificar.erro("Não consegui abrir o WhatsApp", { descricao: "Confira se o WhatsApp está instalado ou se o número está certo." }),
    );
  }

  const filtrando = busca.trim() !== "" || filtro !== "todos";

  /* ---------- PDF ---------- */
  const perfil = usePerfil();
  const paraPdf = selecionadosVisiveis.length > 0 ? selecionadosVisiveis : filtrados;
  const recortePdf =
    selecionadosVisiveis.length > 0
      ? `${plural(selecionadosVisiveis.length, "paciente")} ${selecionadosVisiveis.length === 1 ? "marcado" : "marcados"}`
      : [NOME_FILTRO[filtro], busca.trim() && `busca "${busca.trim()}"`].filter(Boolean).join(" · ");
  const fichaAberta = fichaId ? pacientes.find((paciente) => paciente.id === fichaId) : undefined;
  const fichasPdf = selecionadosVisiveis.length > 0 ? selecionadosVisiveis : fichaAberta ? [fichaAberta] : [];

  return (
    <div className="space-y-5 pb-20">
      {/* ---------- Cabeçalho ---------- */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, ease: SUAVE }}
        className="flex flex-wrap items-end justify-between gap-4"
      >
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Cadastro de pacientes</h2>
          <p className="mt-1 text-sm text-texto-suave">Fichas, contatos e endereços de quem é atendido na clínica.</p>
        </div>
        <div className="flex flex-wrap gap-2">
        <BotaoGerarPdf
          opcoes={[
            {
              id: "lista",
              rotulo: "Lista de pacientes",
              descricao: `${plural(paraPdf.length, "paciente")} · ${recortePdf}`,
              icone: Users,
              bloqueio: carregando ? "Carregando os pacientes..." : paraPdf.length === 0 ? "Nenhum paciente nesta lista" : undefined,
              gerar: async () => (await import("@/utils/pdf/relatorios/pacientes")).pdfListaDePacientes(paraPdf, assinaturaDoPerfil(perfil), recortePdf),
              aoGerar: () => registrarAcesso({ acao: "imprimiu", area: "Lista de pacientes", detalhe: `${plural(paraPdf.length, "paciente")} · ${recortePdf}` }),
            },
            {
              id: "fichas",
              rotulo: fichasPdf.length > 1 ? "Fichas completas" : "Ficha completa",
              descricao: fichasPdf.length === 1 ? fichasPdf[0]!.nome : `${plural(fichasPdf.length, "ficha")} · uma por folha`,
              icone: FileUser,
              bloqueio: fichasPdf.length === 0 ? "Marque os pacientes na lista ou abra uma ficha" : undefined,
              gerar: async () => (await import("@/utils/pdf/relatorios/pacientes")).pdfFichasDePacientes(fichasPdf, assinaturaDoPerfil(perfil)),
              aoGerar: () => {
                for (const paciente of fichasPdf.slice(0, 30)) registrarAcesso({ acao: "imprimiu", area: "Ficha do paciente", pacienteId: paciente.id, pacienteNome: paciente.nome, chave: `pdf-ficha:${paciente.id}` });
              },
            },
          ]}
        />
        <button
          type="button"
          onClick={abrirNovo}
          className="group inline-flex h-11 items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-4.5 text-sm font-semibold text-fundo shadow-lg shadow-ouro/25 transition hover:shadow-ouro/40 hover:brightness-110 active:scale-[0.98]"
        >
          <UserPlus className="size-4.5 transition-transform group-hover:scale-110" strokeWidth={2.4} />
          Novo paciente
          <kbd className="ml-1 hidden rounded-md bg-fundo/15 px-1.5 py-0.5 text-[10px] font-bold sm:inline">N</kbd>
        </button>
        </div>
      </motion.div>

      {/* ---------- Números (também são filtros) ---------- */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <CartaoFiltro
          rotulo="Pacientes"
          valor={contagem.total}
          apoio={contagem.novosNoMes ? `+${contagem.novosNoMes} este mês` : "todos os cadastros"}
          icone={Users}
          cor="bg-ouro/12 text-ouro"
          ativo={filtro === "todos"}
          atraso={0.05}
          carregando={carregando}
          aoClicar={() => setFiltro("todos")}
        />
        <CartaoFiltro
          rotulo="Ativos"
          valor={contagem.ativos}
          apoio="em tratamento"
          icone={UserCheck}
          cor="bg-sucesso/12 text-sucesso"
          ativo={filtro === "ativos"}
          atraso={0.1}
          carregando={carregando}
          aoClicar={() => setFiltro(filtro === "ativos" ? "todos" : "ativos")}
        />
        <CartaoFiltro
          rotulo="Inativos"
          valor={contagem.inativos}
          apoio="pararam de vir"
          icone={UserX}
          cor="bg-perigo/12 text-perigo"
          ativo={filtro === "inativos"}
          atraso={0.15}
          carregando={carregando}
          aoClicar={() => setFiltro(filtro === "inativos" ? "todos" : "inativos")}
        />
        <CartaoFiltro
          rotulo="Aniversariantes"
          valor={contagem.aniversariantes}
          apoio={new Date().toLocaleDateString("pt-BR", { month: "long" })}
          icone={Cake}
          cor="bg-ciano/12 text-ciano"
          ativo={filtro === "aniversariantes"}
          atraso={0.2}
          carregando={carregando}
          aoClicar={() => setFiltro(filtro === "aniversariantes" ? "todos" : "aniversariantes")}
        />
      </div>

      {/* ---------- Busca e ordem ---------- */}
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.22, ease: SUAVE }}
        className="flex flex-wrap items-center gap-2.5"
      >
        <div className="group relative min-w-56 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-3.5 size-4 -translate-y-1/2 text-texto-apagado transition-colors group-focus-within:text-ciano" />
          <input
            ref={campoBusca}
            value={busca}
            onChange={(evento) => setBusca(evento.target.value)}
            onKeyDown={(evento) => evento.key === "Escape" && setBusca("")}
            placeholder="Buscar por nome, CPF, telefone ou e-mail..."
            aria-label="Buscar paciente"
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
                <motion.span layoutId="ordem-pacientes" transition={{ duration: 0.25, ease: SUAVE }} className="absolute inset-0 rounded-lg bg-ouro" />
              )}
              <span className="relative">{opcao.rotulo}</span>
            </button>
          ))}
        </div>
      </motion.div>

      {/* ---------- Lista ---------- */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4, delay: 0.28, ease: SUAVE }}
        className="overflow-hidden rounded-2xl border border-borda bg-superficie/80 backdrop-blur-sm"
      >
        <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 border-b border-borda bg-white/2 px-4 py-3 text-[10.5px] font-bold tracking-[0.14em] text-texto-apagado uppercase lg:grid-cols-[auto_minmax(0,1fr)_9.5rem_10rem_6rem_7.5rem]">
          <CaixaSelecao
            rotulo={todosMarcados ? "Desmarcar todos" : "Selecionar todos"}
            rotuloOculto
            checked={todosMarcados}
            ref={(elemento) => {
              if (elemento) elemento.indeterminate = algunsMarcados;
            }}
            onChange={() => setSelecionados(todosMarcados ? new Set() : new Set(filtrados.map((paciente) => paciente.id)))}
            disabled={filtrados.length === 0}
          />
          <span>Paciente</span>
          <span className="hidden lg:block">CPF</span>
          <span className="hidden lg:block">Telefone</span>
          <span className="hidden lg:block">Situação</span>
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
        ) : pacientes.length === 0 ? (
          <div className="grid place-items-center gap-4 px-6 py-16 text-center">
            <motion.span
              className="grid size-16 place-items-center rounded-2xl border border-ouro/30 bg-ouro/10 text-ouro shadow-[0_0_30px_-6px_rgb(245_196_81/0.5)]"
              animate={{ y: [0, -5, 0] }}
              transition={{ duration: 3.2, repeat: Infinity, ease: "easeInOut" }}
            >
              <UserPlus className="size-7" />
            </motion.span>
            <div>
              <p className="text-base font-semibold">Cadastre o primeiro paciente</p>
              <p className="mx-auto mt-1 max-w-sm text-sm text-texto-suave">
                São 4 passos rápidos. Digitando o CEP, o endereço aparece sozinho.
              </p>
            </div>
            <button
              type="button"
              onClick={abrirNovo}
              className="inline-flex items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-4 py-2.5 text-sm font-semibold text-fundo shadow-lg shadow-ouro/25 transition hover:brightness-110"
            >
              <UserPlus className="size-4" /> Cadastrar paciente
            </button>
          </div>
        ) : filtrados.length === 0 ? (
          <div className="grid place-items-center gap-3 px-6 py-14 text-center">
            <span className="grid size-12 place-items-center rounded-2xl border border-borda bg-white/4 text-texto-suave">
              <SearchX className="size-5" />
            </span>
            <div>
              <p className="text-sm font-semibold">Ninguém encontrado</p>
              <p className="mt-0.5 text-xs text-texto-suave">Tente outro nome, CPF ou telefone — ou limpe os filtros.</p>
            </div>
            <button
              type="button"
              onClick={() => {
                setBusca("");
                setFiltro("todos");
              }}
              className="rounded-xl border border-borda-forte px-3.5 py-1.5 text-xs font-semibold text-texto-suave transition hover:border-ouro/40 hover:text-ouro"
            >
              Limpar filtros
            </button>
          </div>
        ) : (
          <ul className="divide-y divide-borda">
            <AnimatePresence initial={false}>
              {visiveis.map((paciente, indice) => {
                const marcado = selecionados.has(paciente.id);
                const idade = calcularIdade(paciente.nascimento);
                const aniversario = fazAniversarioHoje(paciente.nascimento);
                const SexoIcone = paciente.sexo === "feminino" ? Venus : paciente.sexo === "masculino" ? Mars : Users;
                return (
                  <motion.li
                    key={paciente.id}
                    layout="position"
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: -24, transition: { duration: 0.2 } }}
                    transition={{ duration: 0.3, delay: Math.min(indice, 12) * 0.02, ease: SUAVE }}
                    className={cn(
                      "group relative grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-4 px-4 py-3 transition-colors lg:grid-cols-[auto_minmax(0,1fr)_9.5rem_10rem_6rem_7.5rem]",
                      marcado ? "bg-ouro/6" : "hover:bg-white/3",
                      destaque === paciente.id && "animate-pulse bg-sucesso/8",
                    )}
                  >
                    {marcado && <span className="absolute inset-y-0 left-0 w-0.5 bg-ouro" />}

                    <CaixaSelecao rotulo={`Selecionar ${paciente.nome}`} rotuloOculto checked={marcado} onChange={() => alternar(paciente.id)} />

                    {/* Nome: abre a ficha */}
                    <button type="button" onClick={() => setFichaId(paciente.id)} className="flex min-w-0 items-center gap-3 text-left">
                      <span className="relative">
                        <AvatarPaciente nome={paciente.nome} inativo={!paciente.ativo} />
                        {aniversario && (
                          <span className="absolute -top-1.5 -right-1.5 grid size-5 place-items-center rounded-full bg-ouro text-fundo shadow" title="Aniversário hoje!">
                            <Cake className="size-3" />
                          </span>
                        )}
                      </span>
                      <span className="min-w-0">
                        <span className="flex min-w-0 items-center gap-1.5">
                          <span className={cn("truncate text-sm font-semibold transition-colors group-hover:text-ouro-claro", !paciente.ativo && "text-texto-suave")}>
                            {paciente.nome}
                          </span>
                          <SeloLgpd pacienteId={paciente.id} />
                        </span>
                        <span className="flex items-center gap-1.5 truncate text-xs text-texto-apagado">
                          <SexoIcone className="size-3 shrink-0" />
                          {idade !== null ? `${idade} ${idade === 1 ? "ano" : "anos"}` : "Idade não informada"}
                          <span className="lg:hidden">· {paciente.telefone || "sem telefone"}</span>
                        </span>
                      </span>
                    </button>

                    <span className="hidden truncate font-mono text-[12.5px] text-texto-suave lg:block">{paciente.cpf || "—"}</span>

                    <span className="hidden items-center gap-1.5 lg:flex">
                      <span className="truncate text-[13px] text-texto-suave">{paciente.telefone || "—"}</span>
                      {paciente.telefone && (
                        <button
                          type="button"
                          onClick={() => abrirWhatsApp(paciente)}
                          title="Conversar no WhatsApp"
                          aria-label={`WhatsApp de ${paciente.nome}`}
                          className="grid size-7 shrink-0 place-items-center rounded-lg text-sucesso/70 opacity-0 transition group-hover:opacity-100 hover:bg-sucesso/12 hover:text-sucesso focus-visible:opacity-100"
                        >
                          <MessageCircle className="size-4" />
                        </button>
                      )}
                    </span>

                    {/* Situação: clique para trocar */}
                    <span className="hidden lg:block">
                      <button
                        type="button"
                        onClick={() => mudarSituacao([paciente], !paciente.ativo)}
                        title={paciente.ativo ? "Clique para marcar como inativo" : "Clique para marcar como ativo"}
                        className={cn(
                          "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11.5px] font-semibold transition hover:brightness-125",
                          paciente.ativo ? "border-sucesso/30 bg-sucesso/10 text-sucesso" : "border-perigo/30 bg-perigo/10 text-perigo",
                        )}
                      >
                        <span className={cn("size-1.5 rounded-full", paciente.ativo ? "bg-sucesso" : "bg-perigo")} />
                        {paciente.ativo ? "Ativo" : "Inativo"}
                      </button>
                    </span>

                    <div className="flex justify-end gap-1">
                      <BotaoAcao rotulo="Ver ficha" icone={Eye} aoClicar={() => setFichaId(paciente.id)} />
                      <BotaoAcao rotulo="Editar" icone={PencilLine} aoClicar={() => abrirEdicao(paciente)} />
                      <BotaoAcao rotulo="Excluir" icone={Trash2} perigo aoClicar={() => setParaExcluir([paciente])} />
                    </div>
                  </motion.li>
                );
              })}
            </AnimatePresence>
          </ul>
        )}

        {/* Rodapé + "mostrar mais" */}
        {!carregando && filtrados.length > 0 && (
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-borda bg-white/2 px-4 py-2.5 text-xs text-texto-apagado">
            <span>
              {filtrando ? `${filtrados.length} de ${plural(pacientes.length, "paciente")}` : plural(filtrados.length, "paciente")}
              {visiveis.length < filtrados.length && ` · mostrando ${visiveis.length}`}
            </span>
            {visiveis.length < filtrados.length && (
              <button
                type="button"
                onClick={() => setLimite((atual) => atual + POR_PAGINA)}
                className="rounded-lg border border-borda-forte px-3 py-1 font-semibold text-texto-suave transition hover:border-ouro/40 hover:text-ouro"
              >
                Mostrar mais {Math.min(POR_PAGINA, filtrados.length - visiveis.length)}
              </button>
            )}
          </div>
        )}
      </motion.section>

      {/* ---------- Barra de ações em massa (aparece ao selecionar) ---------- */}
      <AnimatePresence>
        {selecionadosVisiveis.length > 0 && (
          <motion.div
            initial={{ opacity: 0, y: 40, scale: 0.96 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 40, scale: 0.96 }}
            transition={{ duration: 0.28, ease: SUAVE }}
            className="fixed bottom-6 left-1/2 z-40 flex -translate-x-1/2 items-center gap-1.5 rounded-2xl border border-borda-forte bg-elevado/95 p-1.5 pl-4 shadow-2xl shadow-black/60 backdrop-blur-xl"
          >
            <span className="mr-2 text-sm font-semibold whitespace-nowrap">
              <span className="text-ouro tabular-nums">{selecionadosVisiveis.length}</span>{" "}
              {selecionadosVisiveis.length === 1 ? "selecionado" : "selecionados"}
            </span>
            <BotaoMassa icone={UserCheck} rotulo="Ativar" aoClicar={() => mudarSituacao(selecionadosVisiveis, true)} />
            <BotaoMassa icone={UserX} rotulo="Inativar" aoClicar={() => mudarSituacao(selecionadosVisiveis, false)} />
            <BotaoMassa icone={Trash2} rotulo="Excluir" perigo aoClicar={() => setParaExcluir(selecionadosVisiveis)} />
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

      <FormPaciente
        aberto={formAberto}
        paciente={emEdicao}
        todos={pacientes}
        aoFechar={() => setFormAberto(false)}
        aoSalvar={setDestaque}
      />

      <FichaPaciente
        paciente={ficha}
        aoFechar={() => setFichaId(null)}
        aoEditar={abrirEdicao}
        aoAlternarSituacao={(paciente) => mudarSituacao([paciente], !paciente.ativo)}
        aoExcluir={(paciente) => setParaExcluir([paciente])}
      />

      {/* ---------- Confirmação de exclusão ---------- */}
      <AlertDialog.Root open={paraExcluir !== null} onOpenChange={(aberto) => !aberto && setParaExcluir(null)}>
        <AnimatePresence>
          {paraExcluir && (
            <AlertDialog.Portal forceMount>
              <AlertDialog.Overlay asChild>
                <motion.div
                  initial={{ opacity: 0 }}
                  animate={{ opacity: 1 }}
                  exit={{ opacity: 0 }}
                  className="fixed inset-0 z-60 bg-black/60 backdrop-blur-sm"
                />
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
                    {paraExcluir.length === 1 ? `Excluir ${paraExcluir[0]!.nome}?` : `Excluir ${plural(paraExcluir.length, "paciente")}?`}
                  </AlertDialog.Title>
                  <AlertDialog.Description className="mt-1 text-sm text-texto-suave">
                    A ficha some da lista. Logo depois, você ainda pode desfazer pela notificação.
                    <span className="mt-2 block text-xs text-texto-apagado">
                      Dica: se o paciente só parou de vir, prefira marcar como inativo.
                    </span>
                  </AlertDialog.Description>
                  <div className="mt-6 flex gap-3">
                    <AlertDialog.Cancel className="h-11 flex-1 rounded-xl border border-borda-forte bg-white/3 text-sm font-semibold transition hover:bg-white/6">
                      Cancelar
                    </AlertDialog.Cancel>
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
      className={cn(
        "grid size-8 place-items-center rounded-lg text-texto-apagado transition",
        perigo ? "hover:bg-perigo/12 hover:text-perigo" : "hover:bg-ouro/12 hover:text-ouro",
      )}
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
      className={cn(
        "inline-flex h-9 items-center gap-1.5 rounded-xl px-3 text-[13px] font-semibold transition",
        perigo ? "bg-perigo/12 text-perigo hover:bg-perigo/20" : "text-texto-suave hover:bg-white/8 hover:text-texto",
      )}
    >
      <Icone className="size-4" />
      {rotulo}
    </button>
  );
}
