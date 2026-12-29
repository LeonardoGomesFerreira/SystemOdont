import { useEffect, useRef, useState, useSyncExternalStore, type ComponentProps, type MouseEvent, type ReactNode } from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate, useNavigation } from "react-router";
import { preCarregar } from "@/rotas/paginas";
import { Dialog, DropdownMenu, HoverCard, Popover, Tooltip } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import { notificar } from "@/utils/notificar";
import { useConversas } from "@/stores/conversas.store";
import { BotaoTema } from "@/components/ui/BotaoTema";
import {
  CalendarClock,
  CalendarDays,
  ChevronDown,
  ChevronRight,
  ClipboardList,
  FilePenLine,
  FileText,
  HeartPulse,
  LayoutDashboard,
  LogOut,
  Menu,
  MessageCircle,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Stethoscope,
  TrendingUp,
  UserPlus,
  UserRound,
  Users,
  X,
  type LucideIcon,
} from "lucide-react";
import { IMAGENS } from "@/constants/imagens";
import { useMenuCompacto } from "@/hooks/useMenuCompacto";
import { BackupAutomatico } from "@/components/layout/BackupAutomatico";
import { AceiteTermos } from "@/components/layout/AceiteTermos";
import { iniciarRegistroDeAcessos } from "@/services/auditoria.service";
import { AvisoAtualizacao, BotaoAtualizacao, CentroAtualizacao } from "@/components/layout/Atualizacao";
import { Assistente, BotaoAjuda } from "@/components/guia/Assistente";
import { sair } from "@/services/auth.service";
import { ehAdministrador, NOME_PAPEL } from "@/services/consultorio.service";
import { useAuthStore } from "@/stores/auth.store";
import { usePerfil } from "@/stores/perfil.store";
import { cn } from "@/utils/classes";
import { ehWeb } from "@/utils/plataforma";
import { obterIniciais } from "@/utils/texto";
import { IndicadorSincronizacao } from "./IndicadorSincronizacao";

const SUAVE = [0.22, 1, 0.36, 1] as const;
const LARGURA_ABERTA = 272;

/* ------------------------------------------------------------------ */
/* Densidade do menu                                                   */
/* ------------------------------------------------------------------ */

/**
 * Três tamanhos, pela altura da janela:
 * - normal: tela alta, com folga
 * - compacto: janela baixa (useMenuCompacto)
 * - apertado: SÓ NA WEB, abaixo de 700px — o navegador (abas + endereço +
 *   barra de tarefas) chega aqui num notebook comum. Mesma cara, menos folga:
 *   a lista fechada cabe inteira e a rolagem só aparece quando Pacientes abre.
 *   (Funcionário, que tem menos itens, fica no compacto: um pouco maior.)
 * - confortavel: SÓ NO DESKTOP, para o funcionário em janela baixa — igual ao
 *   compacto, com os itens do menu um pouco mais altos (ele tem menos itens).
 */
type Densidade = "normal" | "compacto" | "confortavel" | "apertado";

interface MedidasDensidade {
  /** Faixa da marca e barra de cima (as duas linhas se encontram) */
  faixa: string;
  /** Botão de recolher: metade dele acima da linha da faixa */
  botaoRecolher: string;
  logoAberto: string;
  logoFechado: string;
  tituloMarca: string;
  rotuloMenu: string;
  nav: string;
  lista: string;
  item: string;
  icone: string;
  iconeFechado: string;
  svg: string;
  rodape: string;
  cartao: string;
  avatar: string;
  conteudo: string;
  larguraFechada: number;
}

const DENSIDADES: Record<Densidade, MedidasDensidade> = {
  normal: {
    faixa: "h-20",
    botaoRecolher: "top-16",
    logoAberto: "size-15",
    logoFechado: "size-17",
    tituloMarca: "text-base",
    rotuloMenu: "pt-5",
    nav: "py-5",
    lista: "space-y-1",
    item: "py-2",
    icone: "size-9",
    iconeFechado: "size-10",
    svg: "size-4.5",
    rodape: "space-y-1 pt-3 pb-3.5",
    cartao: "py-2.5",
    avatar: "size-9",
    conteudo: "p-4 sm:p-6",
    larguraFechada: 84,
  },
  compacto: {
    faixa: "h-16",
    botaoRecolher: "top-12",
    logoAberto: "size-12",
    logoFechado: "size-14",
    tituloMarca: "text-[15px]",
    rotuloMenu: "pt-3",
    nav: "py-3",
    lista: "space-y-0.5",
    item: "py-1.5",
    icone: "size-8",
    iconeFechado: "size-10",
    svg: "size-4",
    rodape: "space-y-0.5 pt-2.5 pb-3",
    cartao: "py-2",
    avatar: "size-8",
    conteudo: "p-4 sm:p-5",
    larguraFechada: 82,
  },
  confortavel: {
    faixa: "h-16",
    botaoRecolher: "top-12",
    logoAberto: "size-12",
    logoFechado: "size-14",
    tituloMarca: "text-[15px]",
    rotuloMenu: "pt-3",
    nav: "py-3",
    lista: "space-y-1",
    item: "py-2",
    icone: "size-8",
    iconeFechado: "size-10",
    svg: "size-4",
    rodape: "space-y-0.5 pt-2.5 pb-3",
    cartao: "py-2",
    avatar: "size-8",
    conteudo: "p-4 sm:p-5",
    larguraFechada: 82,
  },
  apertado: {
    faixa: "h-14",
    botaoRecolher: "top-10",
    logoAberto: "size-10",
    logoFechado: "size-12",
    tituloMarca: "text-[15px]",
    rotuloMenu: "pt-2.5",
    nav: "py-2",
    // Itens um pouco mais altos quando a janela permite (acima de 620px de altura)
    lista: "space-y-0 [@media(min-height:620px)]:space-y-px",
    item: "py-1 [@media(min-height:620px)]:py-[5px]",
    icone: "size-8",
    iconeFechado: "size-9",
    svg: "size-4",
    rodape: "space-y-0.5 pt-2 pb-2.5",
    cartao: "py-1.5",
    avatar: "size-7",
    conteudo: "p-4",
    larguraFechada: 78,
  },
};

// Abaixo desta altura o menu passa para o tamanho "apertado"
const CONSULTA_APERTADO = window.matchMedia("(max-height: 700px)");
// Funcionário (menu menor) só volta ao "apertado" abaixo desta altura
const CONSULTA_MUITO_BAIXA = window.matchMedia("(max-height: 604px)");
// Desktop: abaixo desta altura o funcionário volta ao "compacto" (o "confortavel" não caberia)
const CONSULTA_BAIXA_DESKTOP = window.matchMedia("(max-height: 660px)");

function assinarAltura(aoMudar: () => void) {
  CONSULTA_APERTADO.addEventListener("change", aoMudar);
  CONSULTA_MUITO_BAIXA.addEventListener("change", aoMudar);
  CONSULTA_BAIXA_DESKTOP.addEventListener("change", aoMudar);
  return () => {
    CONSULTA_BAIXA_DESKTOP.removeEventListener("change", aoMudar);
    CONSULTA_APERTADO.removeEventListener("change", aoMudar);
    CONSULTA_MUITO_BAIXA.removeEventListener("change", aoMudar);
  };
}

/**
 * Normal, compacto ou apertado, conforme a altura da janela.
 * O "apertado" é só da versão web (navegador com abas e barra de endereço);
 * no app desktop o menu continua como sempre foi.
 */
function useDensidade(): Densidade {
  const compacto = useMenuCompacto();
  const apertado = useSyncExternalStore(assinarAltura, () => CONSULTA_APERTADO.matches);
  const muitoBaixa = useSyncExternalStore(assinarAltura, () => CONSULTA_MUITO_BAIXA.matches);
  const baixaDesktop = useSyncExternalStore(assinarAltura, () => CONSULTA_BAIXA_DESKTOP.matches);
  // Funcionário tem menos itens no menu (sem Financeiro): na web sobra
  // espaço, então ele fica no tamanho "compacto" (um pouco maior) em vez do
  // "apertado" — a não ser que a janela seja baixa demais até para isso
  const administrador = ehAdministrador(useAuthStore((estado) => estado.consultorio?.papel));
  if (apertado && ehWeb()) return administrador || muitoBaixa ? "apertado" : "compacto";
  // Desktop: o funcionário ganha itens um pouco mais altos no menu
  if (compacto && !ehWeb() && !administrador && !baixaDesktop) return "confortavel";
  return compacto ? "compacto" : "normal";
}

/* ------------------------------------------------------------------ */
/* Menu                                                                */
/* ------------------------------------------------------------------ */

export interface ItemMenu {
  rota: string;
  rotulo: string;
  icone: LucideIcon;
  /** Linha de apoio, usada na dica do menu recolhido */
  detalhe: string;
  /** Só aparece para o dono e os administradores */
  soAdministrador?: boolean;
}

export const MENU_PACIENTES: ItemMenu[] = [
  { rota: "/pacientes", rotulo: "Cadastro", icone: UserPlus, detalhe: "Fichas e dados de contato" },
  { rota: "/agenda", rotulo: "Agendamento", icone: CalendarClock, detalhe: "Marcar e remarcar consultas" },
  { rota: "/anamnese", rotulo: "Anamnese", icone: ClipboardList, detalhe: "Histórico de saúde" },
  { rota: "/prontuario", rotulo: "Prontuário", icone: HeartPulse, detalhe: "Odontograma e evolução" },
];

export const MENU_GERAL: ItemMenu[] = [
  { rota: "/calendario", rotulo: "Calendário", icone: CalendarDays, detalhe: "Visão do mês e da semana" },
  { rota: "/chat", rotulo: "Chat", icone: MessageCircle, detalhe: "Conversas com pacientes" },
  { rota: "/orcamentos", rotulo: "Orçamentos", icone: FileText, detalhe: "Propostas e aprovações" },
  { rota: "/documentos", rotulo: "Documentos", icone: FilePenLine, detalhe: "Receitas, atestados e declarações" },
  { rota: "/financeiro", rotulo: "Financeiro", icone: TrendingUp, detalhe: "Entradas por período", soAdministrador: true },
  { rota: "/servicos", rotulo: "Serviços", icone: Stethoscope, detalhe: "Procedimentos e valores" },
  { rota: "/configuracoes", rotulo: "Configurações", icone: Settings, detalhe: "Conta e preferências" },
];

const PAINEL: ItemMenu = { rota: "/", rotulo: "Dashboard", icone: LayoutDashboard, detalhe: "Resumo da clínica" };

// Título que aparece na barra de cima
const TITULOS: Record<string, string> = {
  "/": "Dashboard",
  "/pacientes": "Cadastro de pacientes",
  "/agenda": "Agendamento",
  "/anamnese": "Ficha de anamnese",
  "/prontuario": "Prontuário",
  "/calendario": "Calendário",
  "/chat": "Chat",
  "/orcamentos": "Orçamentos",
  "/documentos": "Documentos",
  "/financeiro": "Financeiro",
  "/servicos": "Serviços",
  "/configuracoes": "Configurações",
  "/perfil": "Meu perfil",
};

/* ------------------------------------------------------------------ */
/* Ajudantes                                                           */
/* ------------------------------------------------------------------ */

// Telas estreitas usam menu em gaveta, não a barra fixa
const CONSULTA_ESTREITO = window.matchMedia("(max-width: 1023px)");

function assinarLargura(aoMudar: () => void) {
  CONSULTA_ESTREITO.addEventListener("change", aoMudar);
  return () => CONSULTA_ESTREITO.removeEventListener("change", aoMudar);
}

/** Bolinha com a foto da conta (Google/Facebook) ou as iniciais. */
function Avatar({ nome, foto, tamanho }: { nome: string; foto: string | null; tamanho: string }) {
  const [falhou, setFalhou] = useState(false);
  if (foto && !falhou) {
    return (
      <img
        src={foto}
        alt=""
        referrerPolicy="no-referrer"
        onError={() => setFalhou(true)}
        className={cn("shrink-0 rounded-xl object-cover ring-1 ring-ouro/40", tamanho)}
      />
    );
  }
  return (
    <span
      className={cn(
        "grid shrink-0 place-items-center rounded-xl bg-linear-to-br from-ouro to-ouro-escuro text-xs font-bold text-fundo",
        tamanho,
      )}
    >
      {obterIniciais(nome)}
    </span>
  );
}

/* ------------------------------------------------------------------ */
/* Dica do menu recolhido                                              */
/* ------------------------------------------------------------------ */

interface PropriedadesDica {
  titulo: string;
  detalhe?: string;
  ativa: boolean;
  children: ReactNode;
}

/**
 * Balãozinho que aparece ao lado do ícone quando o menu está recolhido.
 * Ele é desenhado fora da barra (portal), então nunca fica cortado.
 */
function DicaLateral({ titulo, detalhe, ativa, children }: PropriedadesDica) {
  if (!ativa) return children;

  return (
    <Tooltip.Root delayDuration={80}>
      <Tooltip.Trigger asChild>{children}</Tooltip.Trigger>
      <Tooltip.Portal>
        <Tooltip.Content asChild side="right" sideOffset={14} align="center">
          <motion.div
            initial={{ opacity: 0, x: -6, scale: 0.96 }}
            animate={{ opacity: 1, x: 0, scale: 1 }}
            transition={{ duration: 0.14, ease: SUAVE }}
            className="pointer-events-none z-50 rounded-xl border border-borda-forte bg-elevado px-3 py-2 shadow-xl shadow-black/40"
          >
            <p className="text-sm font-semibold whitespace-nowrap text-texto">{titulo}</p>
            {detalhe && <p className="mt-0.5 text-xs whitespace-nowrap text-texto-suave">{detalhe}</p>}
            <Tooltip.Arrow width={12} height={6} className="fill-elevado" />
          </motion.div>
        </Tooltip.Content>
      </Tooltip.Portal>
    </Tooltip.Root>
  );
}

/* ------------------------------------------------------------------ */
/* Item do menu                                                        */
/* ------------------------------------------------------------------ */

interface PropriedadesItem {
  item: ItemMenu;
  recolhido: boolean;
  /** Tamanho do menu (muda com a altura da janela) */
  densidade: Densidade;
  /** Itens de dentro de um grupo ficam menores e recuados */
  filho?: boolean;
}

function ItemLateral({ item, recolhido, densidade, filho = false }: PropriedadesItem) {
  const { rota, rotulo, icone: Icone, detalhe } = item;
  const medidas = DENSIDADES[densidade];
  // Bolinha de mensagens não lidas no "Chat"
  const naoLidas = useConversas((estado) => (rota === "/chat" ? estado.naoLidas : 0));

  return (
    <DicaLateral titulo={rotulo} detalhe={detalhe} ativa={recolhido}>
      <NavLink
        to={rota}
        end
        aria-label={recolhido ? rotulo : undefined}
        className="block rounded-2xl"
        onPointerEnter={() => preCarregar(rota)}
        onFocus={() => preCarregar(rota)}
      >
        {({ isActive }) => (
          <span
            className={cn(
              "group relative flex items-center gap-3 rounded-2xl font-medium transition",
              recolhido ? "justify-center px-0" : "px-3",
              medidas.item,
              filho ? "text-[13px]" : "text-sm",
              isActive
                ? "bg-linear-to-r from-ouro/14 to-ouro/4 text-ouro-claro"
                : "text-texto-suave hover:bg-white/4 hover:text-texto",
            )}
          >
            {isActive && !recolhido && (
              <motion.span
                layoutId="marcador-menu"
                transition={{ duration: 0.3, ease: SUAVE }}
                className="absolute top-1/2 left-0 h-6 w-1 -translate-y-1/2 rounded-r-full bg-ouro shadow-[0_0_12px_rgb(245_196_81/0.7)]"
              />
            )}
            <span
              className={cn(
                "grid shrink-0 place-items-center rounded-xl border transition",
                recolhido ? medidas.iconeFechado : filho ? "size-7" : medidas.icone,
                isActive
                  ? "border-ouro/30 bg-ouro/12 text-ouro shadow-[0_0_18px_-4px_rgb(245_196_81/0.5)]"
                  : "border-borda bg-white/3 text-texto-suave group-hover:border-borda-forte group-hover:text-texto",
              )}
            >
              <Icone className={filho ? "size-3.5" : recolhido ? "size-4.5" : medidas.svg} />
            </span>
            {!recolhido && <span className="flex-1 truncate">{rotulo}</span>}
            <AnimatePresence>
              {naoLidas > 0 && (
                <motion.span
                  key="nao-lidas"
                  initial={{ scale: 0 }}
                  animate={{ scale: 1 }}
                  exit={{ scale: 0 }}
                  transition={{ type: "spring", stiffness: 500, damping: 26 }}
                  aria-label={`${naoLidas} mensagens não lidas`}
                  className={cn(
                    "grid h-5 min-w-5 place-items-center rounded-full bg-sucesso px-1.5 text-[10.5px] font-bold text-fundo tabular-nums shadow-[0_0_12px_-2px_rgb(74_222_128/0.6)]",
                    recolhido && "absolute top-0.5 right-1.5 h-4.5 min-w-4.5 px-1 text-[9.5px]",
                  )}
                >
                  {naoLidas > 99 ? "99+" : naoLidas}
                </motion.span>
              )}
            </AnimatePresence>
            {!recolhido && isActive && naoLidas === 0 && <ChevronRight className="size-3.5 shrink-0 text-ouro/60" />}
          </span>
        )}
      </NavLink>
    </DicaLateral>
  );
}

/* ------------------------------------------------------------------ */
/* Grupo "Pacientes"                                                   */
/* ------------------------------------------------------------------ */

const CAIXA_FLUTUANTE =
  "z-50 w-64 overflow-hidden rounded-2xl border border-borda-forte bg-elevado/95 p-1.5 shadow-2xl shadow-black/50 backdrop-blur-xl";

const SURGIR = {
  initial: { opacity: 0, x: -6, scale: 0.97 },
  animate: { opacity: 1, x: 0, scale: 1 },
  transition: { duration: 0.16, ease: SUAVE },
};

/** As quatro telas de paciente, como aparecem no painel que abre ao lado. */
function ItensPacientes() {
  return (
    <>
      <p className="px-2.5 py-2 text-[10px] font-bold tracking-widest text-texto-apagado uppercase">Pacientes</p>
      {MENU_PACIENTES.map(({ rota, rotulo, icone: Icone, detalhe }) => (
        <NavLink key={rota} to={rota} end className="block rounded-xl" onPointerEnter={() => preCarregar(rota)} onFocus={() => preCarregar(rota)}>
          {({ isActive }) => (
            <span
              className={cn(
                "flex items-center gap-3 rounded-xl px-2.5 py-2 transition",
                isActive ? "bg-ouro/12 text-ouro-claro" : "text-texto hover:bg-white/5",
              )}
            >
              <span
                className={cn(
                  "grid size-8 shrink-0 place-items-center rounded-xl border transition",
                  isActive ? "border-ouro/30 bg-ouro/12 text-ouro" : "border-borda bg-white/3 text-texto-suave",
                )}
              >
                <Icone className="size-4" />
              </span>
              <span className="min-w-0">
                <span className="block text-[13px] font-semibold">{rotulo}</span>
                <span className="block truncate text-[11px] text-texto-suave">{detalhe}</span>
              </span>
            </span>
          )}
        </NavLink>
      ))}
    </>
  );
}

/** Barra recolhida: o painel de pacientes abre ao passar o mouse. */
function PacientesPorHover({ children }: { children: ReactNode }) {
  return (
    <HoverCard.Root openDelay={80} closeDelay={120}>
      <HoverCard.Trigger asChild>{children}</HoverCard.Trigger>
      <HoverCard.Portal>
        <HoverCard.Content asChild side="right" sideOffset={14} align="start">
          <motion.div {...SURGIR} className={CAIXA_FLUTUANTE}>
            <ItensPacientes />
          </motion.div>
        </HoverCard.Content>
      </HoverCard.Portal>
    </HoverCard.Root>
  );
}

interface PropriedadesPainelClique {
  aberto: boolean;
  aoMudar: (valor: boolean) => void;
  children: ReactNode;
}

/**
 * Barra aberta em janela baixa: o painel de pacientes abre no clique, ao lado
 * do menu. Assim a lista continua do mesmo tamanho e nunca precisa de rolagem.
 */
function PacientesPorClique({ aberto, aoMudar, children }: PropriedadesPainelClique) {
  return (
    <Popover.Root open={aberto} onOpenChange={aoMudar}>
      <Popover.Trigger asChild>{children}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content asChild side="right" sideOffset={14} align="start">
          <motion.div
            {...SURGIR}
            onClick={(evento) => {
              // Escolheu uma tela: fecha o painel e deixa a navegação seguir
              if (evento.target instanceof Element && evento.target.closest("a")) aoMudar(false);
            }}
            className={CAIXA_FLUTUANTE}
          >
            <ItensPacientes />
          </motion.div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

interface PropriedadesBotaoGrupo extends ComponentProps<"button"> {
  recolhido: boolean;
  densidade: Densidade;
  temAtivo: boolean;
  aberto: boolean;
}

/**
 * O botão do grupo. Ele repassa o que vier de fora (`...propriedades`) para o
 * <button>: é assim que o menu flutuante consegue abrir no passar do mouse.
 */
function BotaoGrupo({ recolhido, densidade, temAtivo, aberto, ...propriedades }: PropriedadesBotaoGrupo) {
  const medidas = DENSIDADES[densidade];
  return (
    <button
      {...propriedades}
      type="button"
      aria-label={recolhido ? "Pacientes" : undefined}
      aria-expanded={!recolhido && aberto}
      className={cn(
        "group relative flex w-full items-center gap-3 rounded-2xl text-sm font-medium transition",
        recolhido ? "justify-center px-0" : "px-3",
        medidas.item,
        temAtivo ? "bg-linear-to-r from-ouro/14 to-ouro/4 text-ouro-claro" : "text-texto-suave hover:bg-white/4 hover:text-texto",
      )}
    >
      <span
        className={cn(
          "grid shrink-0 place-items-center rounded-xl border transition",
          recolhido ? medidas.iconeFechado : medidas.icone,
          temAtivo
            ? "border-ouro/30 bg-ouro/12 text-ouro"
            : "border-borda bg-white/3 text-texto-suave group-hover:border-borda-forte group-hover:text-texto",
        )}
      >
        <Users className={recolhido ? "size-4.5" : medidas.svg} />
      </span>
      {!recolhido && (
        <>
          <span className="flex-1 truncate text-left">Pacientes</span>
          <motion.span
            animate={{ rotate: aberto ? 180 : 0 }}
            transition={{ duration: 0.2, ease: SUAVE }}
            className="shrink-0 text-texto-suave"
          >
            <ChevronDown className="size-4" />
          </motion.span>
        </>
      )}
    </button>
  );
}

interface PropriedadesGrupo {
  recolhido: boolean;
  densidade: Densidade;
  /** Abre num painel ao lado em vez de empurrar a lista para baixo */
  flutuante: boolean;
  temAtivo: boolean;
  aberto: boolean;
  aoAlternar: () => void;
  aoDefinirAberto: (valor: boolean) => void;
}

function GrupoPacientes({ recolhido, densidade, flutuante, temAtivo, aberto, aoAlternar, aoDefinirAberto }: PropriedadesGrupo) {
  // No painel flutuante quem manda no abrir/fechar é o próprio painel
  const botao = (
    <BotaoGrupo
      recolhido={recolhido}
      densidade={densidade}
      temAtivo={temAtivo}
      aberto={aberto}
      onClick={recolhido || flutuante ? undefined : aoAlternar}
    />
  );

  if (recolhido) return <PacientesPorHover>{botao}</PacientesPorHover>;

  if (flutuante) {
    return (
      <PacientesPorClique aberto={aberto} aoMudar={aoDefinirAberto}>
        {botao}
      </PacientesPorClique>
    );
  }

  return (
    <div>
      {botao}
      <AnimatePresence initial={false}>
        {aberto && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.25, ease: SUAVE }}
            className="overflow-hidden"
          >
            <div className="mt-1 ml-5 flex flex-col gap-0.5 border-l border-borda pl-3">
              {MENU_PACIENTES.map((item) => (
                <ItemLateral key={item.rota} item={item} recolhido={false} densidade={densidade} filho />
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Menu da conta                                                       */
/* ------------------------------------------------------------------ */

interface PropriedadesConta {
  nome: string;
  email: string;
  foto: string | null;
  aoPedirSaida: () => void;
}

const ITEM_CONTA =
  "flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm text-texto transition outline-none hover:bg-white/5 data-highlighted:bg-white/5";

function MenuConta({ nome, email, foto, aoPedirSaida }: PropriedadesConta) {
  return (
    <DropdownMenu.Root>
      <DropdownMenu.Trigger data-guia="conta" className="flex items-center gap-2.5 rounded-2xl border border-borda bg-white/3 py-1.5 pr-3 pl-1.5 text-left transition hover:border-borda-forte hover:bg-white/5 focus-visible:ring-2 focus-visible:ring-ouro/40 focus-visible:outline-none">
        <Avatar nome={nome} foto={foto} tamanho="size-8" />
        <span className="hidden min-w-0 sm:block">
          <span className="block max-w-32 truncate text-[13px] font-semibold text-texto">{nome}</span>
          <span className="block max-w-32 truncate text-[11px] text-texto-suave">{email}</span>
        </span>
        <ChevronDown className="size-4 shrink-0 text-texto-suave" />
      </DropdownMenu.Trigger>

      <DropdownMenu.Portal>
        <DropdownMenu.Content
          align="end"
          sideOffset={8}
          className="z-50 w-60 overflow-hidden rounded-2xl border border-borda-forte bg-elevado/95 p-1.5 shadow-2xl shadow-black/50 backdrop-blur-xl"
        >
          <div className="flex items-center gap-2.5 px-2.5 py-2">
            <Avatar nome={nome} foto={foto} tamanho="size-9" />
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-texto">{nome}</p>
              <p className="truncate text-xs text-texto-suave">{email}</p>
            </div>
          </div>
          <div className="my-1 h-px bg-borda" />
          <DropdownMenu.Item asChild>
            <Link to="/perfil" className={ITEM_CONTA}>
              <UserRound className="size-4 text-texto-suave" />
              Meu perfil
            </Link>
          </DropdownMenu.Item>
          <DropdownMenu.Item asChild>
            <Link to="/configuracoes" className={ITEM_CONTA}>
              <Settings className="size-4 text-texto-suave" />
              Configurações
            </Link>
          </DropdownMenu.Item>
          <div className="my-1 h-px bg-borda" />
          <DropdownMenu.Item
            onSelect={aoPedirSaida}
            className="flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-sm text-perigo transition outline-none hover:bg-perigo/10 data-highlighted:bg-perigo/10"
          >
            <LogOut className="size-4" />
            Sair do sistema
          </DropdownMenu.Item>
        </DropdownMenu.Content>
      </DropdownMenu.Portal>
    </DropdownMenu.Root>
  );
}

/* ------------------------------------------------------------------ */
/* Conteúdo do menu lateral                                            */
/* ------------------------------------------------------------------ */

/**
 * Decide se vale desenhar a barra de rolagem do menu.
 * Uma sobra de 1 ou 2 pixels de arredondamento já faria o navegador desenhar
 * uma barra num menu que cabe inteiro. Abaixo do limiar é só folga; acima,
 * é item de verdade escondido — e aí a barra tem que aparecer.
 */
const LIMIAR_DA_BARRA = 12;

function useBarraDoMenu() {
  const caixa = useRef<HTMLElement>(null);
  const conteudo = useRef<HTMLDivElement>(null);
  const [precisa, setPrecisa] = useState(false);

  useEffect(() => {
    const alvoCaixa = caixa.current;
    const alvoConteudo = conteudo.current;
    if (!alvoCaixa || !alvoConteudo) return;

    const medir = () => setPrecisa(alvoCaixa.scrollHeight - alvoCaixa.clientHeight > LIMIAR_DA_BARRA);
    const observador = new ResizeObserver(medir);
    observador.observe(alvoCaixa);
    observador.observe(alvoConteudo);
    return () => observador.disconnect();
  }, []);

  return { caixa, conteudo, precisa };
}

interface PropriedadesBarra {
  recolhido: boolean;
  densidade: Densidade;
  flutuante: boolean;
  grupoAberto: boolean;
  pacientesAtivo: boolean;
  nome: string;
  papel: string;
  foto: string | null;
  nomeDaClinica: string;
  aoAlternarGrupo: () => void;
  aoDefinirGrupo: (valor: boolean) => void;
  aoPedirSaida: () => void;
}

function BarraLateral({
  recolhido,
  densidade,
  flutuante,
  grupoAberto,
  pacientesAtivo,
  nome,
  papel,
  foto,
  nomeDaClinica,
  aoAlternarGrupo,
  aoDefinirGrupo,
  aoPedirSaida,
}: PropriedadesBarra) {
  const { caixa, conteudo, precisa } = useBarraDoMenu();
  const medidas = DENSIDADES[densidade];
  // Funcionário não vê os itens de administrador (ex.: Financeiro)
  const administrador = ehAdministrador(useAuthStore((estado) => estado.consultorio?.papel));
  const itensGerais = MENU_GERAL.filter((item) => administrador || !item.soAdministrador);

  return (
    <Tooltip.Provider delayDuration={80} skipDelayDuration={200}>
      <div className="flex h-full flex-col">
        {/* Marca */}
        {/* Mesma altura da barra de cima: as duas linhas se encontram certinho */}
        <div
          className={cn(
            "flex shrink-0 items-center gap-3 border-b border-borda px-4",
            medidas.faixa,
            recolhido && "justify-center px-0",
          )}
        >
          <img
            src={IMAGENS.logo}
            alt=""
            className={cn(
              "shrink-0 object-contain drop-shadow-[0_0_14px_rgb(245_196_81/0.45)]",
              // A logo acompanha a altura da faixa, com folga em cima e embaixo.
              // Com o menu fechado ela cresce mais um pouco, porque é só ela ali.
              recolhido ? medidas.logoFechado : medidas.logoAberto,
            )}
          />
          {!recolhido && (
            <div className="min-w-0">
              <p className={cn("truncate font-bold tracking-tight text-texto", medidas.tituloMarca)}>
                {nomeDaClinica === "SystemOdont" ? (
                  <>
                    System<span className="bg-linear-to-r from-ouro to-ciano bg-clip-text text-transparent">Odont</span>
                  </>
                ) : (
                  nomeDaClinica
                )}
              </p>
              <p className="truncate text-[10.5px] font-medium tracking-[0.14em] text-texto-apagado uppercase">
                Gestão odontológica
              </p>
            </div>
          )}
        </div>

        {/* Título "MENU": fica fixo no topo, fora da parte centralizada */}
        {!recolhido && (
          <p
            className={cn(
              "shrink-0 px-7 text-[10px] font-bold tracking-[0.18em] text-texto-apagado uppercase",
              medidas.rotuloMenu,
            )}
          >
            Menu
          </p>
        )}

        {/* Navegação */}
        <nav
          ref={caixa}
          data-guia="menu"
          className={cn(
            // justify-center-safe: centraliza na altura e, se a lista não couber,
            // começa do topo (nada fica cortado)
            "flex flex-1 flex-col justify-center-safe overflow-x-hidden overflow-y-auto",
            !precisa && "sem-barra",
            medidas.nav,
            recolhido ? "px-3" : "px-4",
          )}
        >
          <div ref={conteudo} className={cn("w-full", medidas.lista)}>
            <ItemLateral item={PAINEL} recolhido={recolhido} densidade={densidade} />

            <GrupoPacientes
              recolhido={recolhido}
              densidade={densidade}
              flutuante={flutuante}
              temAtivo={pacientesAtivo}
              aberto={grupoAberto}
              aoAlternar={aoAlternarGrupo}
              aoDefinirAberto={aoDefinirGrupo}
            />

            {itensGerais.map((item) => (
              <ItemLateral key={item.rota} item={item} recolhido={recolhido} densidade={densidade} />
            ))}
          </div>
        </nav>

        {/* Rodapé: fica sempre embaixo, com a conta e a saída */}
        <div
          className={cn(
            "shrink-0 px-4",
            medidas.rodape,
            recolhido ? "px-3" : "border-t border-borda",
          )}
        >
          {!recolhido && (
            <div
              className={cn(
                "flex items-center gap-3 rounded-2xl border border-borda bg-white/3 px-3",
                medidas.cartao,
              )}
            >
              <Avatar nome={nome} foto={foto} tamanho={medidas.avatar} />
              <div className="min-w-0 flex-1">
                <p className="truncate text-[13px] font-semibold text-texto">{nome}</p>
                <p className="truncate text-[11px] text-texto-suave">{papel}</p>
              </div>
            </div>
          )}

          <DicaLateral titulo="Sair do sistema" ativa={recolhido}>
            <button
              type="button"
              onClick={aoPedirSaida}
              aria-label={recolhido ? "Sair" : undefined}
              className={cn(
                "group flex w-full items-center gap-3 rounded-2xl text-sm font-medium text-texto-suave transition hover:bg-perigo/8 hover:text-perigo",
                medidas.item,
                recolhido ? "justify-center px-0" : "px-3",
              )}
            >
              <span
                className={cn(
                  "grid shrink-0 place-items-center rounded-xl border border-borda bg-white/3 text-texto-suave transition group-hover:border-perigo/30 group-hover:bg-perigo/10 group-hover:text-perigo",
                  recolhido ? medidas.iconeFechado : medidas.icone,
                )}
              >
                <LogOut className={recolhido ? "size-4.5" : medidas.svg} />
              </span>
              {!recolhido && <span className="truncate">Sair</span>}
            </button>
          </DicaLateral>
        </div>
      </div>
    </Tooltip.Provider>
  );
}

/* ------------------------------------------------------------------ */
/* Confirmação de saída                                                */
/* ------------------------------------------------------------------ */

interface PropriedadesSaida {
  aberto: boolean;
  saindo: boolean;
  aoFechar: () => void;
  aoConfirmar: () => void;
}

function DialogoSaida({ aberto, saindo, aoFechar, aoConfirmar }: PropriedadesSaida) {
  return (
    <Dialog.Root open={aberto} onOpenChange={(valor) => !valor && aoFechar()}>
      <AnimatePresence>
        {aberto && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild>
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.2 }}
                className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm"
              />
            </Dialog.Overlay>
            <Dialog.Content asChild>
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={{ duration: 0.22, ease: SUAVE }}
                className="fixed top-1/2 left-1/2 z-50 w-[min(24rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-borda-forte bg-elevado p-6 shadow-2xl shadow-black/60"
              >
                <div className="grid size-12 place-items-center rounded-2xl border border-perigo/25 bg-perigo/10 text-perigo">
                  <LogOut className="size-5.5" />
                </div>
                <Dialog.Title className="mt-4 text-lg font-semibold tracking-tight text-texto">Sair do sistema?</Dialog.Title>
                <Dialog.Description className="mt-1 text-sm text-texto-suave">
                  Você vai precisar entrar de novo neste computador.
                </Dialog.Description>
                <div className="mt-6 flex gap-3">
                  <button
                    type="button"
                    onClick={aoFechar}
                    disabled={saindo}
                    className="h-11 flex-1 rounded-xl border border-borda-forte bg-white/3 font-semibold text-texto transition hover:bg-white/6 disabled:opacity-60"
                  >
                    Ficar
                  </button>
                  <button
                    type="button"
                    onClick={aoConfirmar}
                    disabled={saindo}
                    className="h-11 flex-1 rounded-xl bg-perigo font-semibold text-white shadow-lg shadow-perigo/25 transition hover:brightness-110 disabled:opacity-70"
                  >
                    {saindo ? "Saindo…" : "Sair agora"}
                  </button>
                </div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

/* ------------------------------------------------------------------ */
/* Layout                                                              */
/* ------------------------------------------------------------------ */

/** Chegou mensagem de paciente e você está em outra tela: avisa com "Responder". */
function AvisoDeMensagens({ rotaAtual }: { rotaAtual: string }) {
  const navegar = useNavigate();
  const conversas = useConversas((estado) => estado.conversas);
  const carregando = useConversas((estado) => estado.carregando);
  const vistas = useRef<Map<string, number> | null>(null);

  useEffect(() => {
    if (carregando) return;
    const anteriores = vistas.current;
    vistas.current = new Map(conversas.map((conversa) => [conversa.id, conversa.naoLidas]));
    // Primeira leitura: só guarda (não avisa das antigas)
    if (!anteriores || rotaAtual === "/chat") return;
    for (const conversa of conversas) {
      if (conversa.naoLidas > (anteriores.get(conversa.id) ?? 0) && conversa.ultimaMensagem?.de === "paciente") {
        notificar.info(`Mensagem de ${conversa.nome}`, {
          descricao: conversa.ultimaMensagem.texto.slice(0, 120),
          icone: MessageCircle,
          id: `mensagem-${conversa.id}`,
          acao: { rotulo: "Responder", aoClicar: () => navegar(`/chat?conversa=${conversa.id}`) },
        });
      }
    }
  }, [conversas, carregando, rotaAtual, navegar]);

  return null;
}

/** Casca do sistema: menu lateral, barra de cima e a tela da vez. */
/** Barrinha fina embaixo do topo enquanto uma tela está sendo aberta. */
function BarraAbrindoTela() {
  const abrindo = useNavigation().state === "loading";
  return (
    <AnimatePresence>
      {abrindo && (
        <motion.span
          key="abrindo"
          aria-hidden
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0, transition: { duration: 0.25 } }}
          transition={{ delay: 0.12 }}
          className="pointer-events-none absolute inset-x-0 -bottom-px z-10 h-0.5 overflow-hidden"
        >
          <motion.span
            className="absolute inset-y-0 w-1/3 rounded-full bg-linear-to-r from-transparent via-ouro to-transparent"
            initial={{ left: "-33%" }}
            animate={{ left: "100%" }}
            transition={{ duration: 0.9, repeat: Infinity, ease: "easeInOut" }}
          />
        </motion.span>
      )}
    </AnimatePresence>
  );
}

export function LayoutSistema() {
  const localizacao = useLocation();
  const areaPrincipal = useRef<HTMLElement>(null);

  // LGPD: registra sozinho quem altera dados de pacientes
  useEffect(() => iniciarRegistroDeAcessos(), []);

  // Trocou de tela: volta para o topo (senão abre no meio, onde a outra tela estava)
  useEffect(() => {
    areaPrincipal.current?.scrollTo({ top: 0 });
  }, [localizacao.pathname]);
  const estreito = useSyncExternalStore(assinarLargura, () => CONSULTA_ESTREITO.matches);
  const densidade = useDensidade();
  const medidas = DENSIDADES[densidade];

  const [recolhido, setRecolhido] = useState(false);
  const [gaveta, setGaveta] = useState(false);
  const [confirmandoSaida, setConfirmandoSaida] = useState(false);
  const [saindo, setSaindo] = useState(false);

  const pacientesAtivo = MENU_PACIENTES.some((item) => item.rota === localizacao.pathname);
  const [grupoAberto, setGrupoAberto] = useState(pacientesAtivo);

  const barraRecolhida = recolhido && !estreito;
  const nomeCompleto = usePerfil((estado) => estado.nome) || "Usuário";
  const especialidade = usePerfil((estado) => estado.especialidade);
  const papel = useAuthStore((estado) => estado.consultorio?.papel ?? "dono");
  const email = usePerfil((estado) => estado.email);
  const foto = usePerfil((estado) => estado.foto);
  // O nome que aparece é o da clínica; enquanto não houver, "SystemOdont"
  const nomeDaClinica = usePerfil((estado) => estado.clinica) || "SystemOdont";
  const titulo = TITULOS[localizacao.pathname] ?? nomeDaClinica;

  /** Na barra recolhida, o grupo abre a barra inteira em vez de expandir. */
  function abrirPacientes() {
    if (barraRecolhida) {
      setRecolhido(false);
      setGrupoAberto(true);
      return;
    }
    setGrupoAberto((atual) => !atual);
  }

  // No celular, tocar num link fecha a gaveta
  function aoClicarNaGaveta(evento: MouseEvent<HTMLDivElement>) {
    if (evento.target instanceof Element && evento.target.closest("a")) setGaveta(false);
  }

  async function confirmarSaida() {
    setSaindo(true);
    try {
      await sair();
      notificar.sucesso("Você saiu do sistema", { descricao: "Até logo! Seus dados ficam salvos na nuvem.", icone: LogOut });
    } catch (erro) {
      notificar.falha(erro, "Não consegui sair do sistema");
      setSaindo(false);
      setConfirmandoSaida(false);
    }
  }

  const propriedadesBarra = {
    densidade,
    grupoAberto,
    pacientesAtivo,
    nome: nomeCompleto,
    // Dono/dentista: a especialidade. Equipe: o papel (Administrador, Funcionário).
    papel: (papel === "dono" && especialidade) || NOME_PAPEL[papel],
    foto,
    nomeDaClinica,
    aoAlternarGrupo: abrirPacientes,
    aoDefinirGrupo: setGrupoAberto,
  };

  return (
    <div className="relative flex h-dvh overflow-hidden bg-fundo text-texto">
      {/* Luzes de fundo bem sutis, na cor da marca */}
      <div aria-hidden className="pointer-events-none absolute inset-0 overflow-hidden">
        {/* Só aparece no tema claro: brilho verde-água de consultório (src/estilos/tema.css) */}
        <div className="tema-aura absolute inset-0" />
        <div className="absolute -top-40 right-[8%] size-136 rounded-full bg-ciano/5 blur-3xl" />
        <div className="absolute -bottom-48 left-[30%] size-136 rounded-full bg-ouro/5 blur-3xl" />
      </div>

      {/* Menu fixo (a partir de 1024px) */}
      {!estreito && (
        <motion.aside
          animate={{ width: barraRecolhida ? medidas.larguraFechada : LARGURA_ABERTA }}
          transition={{ duration: 0.28, ease: SUAVE }}
          className="relative z-30 shrink-0 border-r border-borda bg-linear-to-b from-superficie to-fundo"
        >
          <div className="h-full overflow-hidden">
            <BarraLateral
              {...propriedadesBarra}
              recolhido={barraRecolhida}
              // Aberto: Pacientes abre como submenu na própria barra.
              // O painel flutuante ao lado só existe com o menu recolhido.
              flutuante={false}
              aoPedirSaida={() => setConfirmandoSaida(true)}
            />
          </div>

          {/* Fica no cruzamento da borda do menu com a linha da barra de cima */}
          <motion.button
            type="button"
            onClick={() => setRecolhido((atual) => !atual)}
            whileHover={{ scale: 1.12 }}
            whileTap={{ scale: 0.86 }}
            transition={{ duration: 0.18, ease: SUAVE }}
            aria-label={barraRecolhida ? "Expandir menu" : "Recolher menu"}
            title={barraRecolhida ? "Expandir menu" : "Recolher menu"}
            className={cn(
              "absolute -right-4 z-40 grid size-8 place-items-center rounded-full border border-borda-forte bg-elevado text-texto-suave shadow-lg shadow-black/40 transition-colors hover:border-ouro/50 hover:text-ouro focus-visible:ring-2 focus-visible:ring-ouro/40 focus-visible:outline-none",
              // Metade do botão (16px) acima da linha: top = altura da faixa − 16px
              medidas.botaoRecolher,
            )}
          >
            <AnimatePresence mode="wait" initial={false}>
              <motion.span
                key={barraRecolhida ? "abrir" : "fechar"}
                initial={{ opacity: 0, rotate: -80, scale: 0.4 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                exit={{ opacity: 0, rotate: 80, scale: 0.4 }}
                transition={{ duration: 0.18, ease: SUAVE }}
                className="block"
              >
                {barraRecolhida ? <PanelLeftOpen className="size-4" /> : <PanelLeftClose className="size-4" />}
              </motion.span>
            </AnimatePresence>
          </motion.button>
        </motion.aside>
      )}

      {/* Menu em gaveta (celular e tablet) */}
      <AnimatePresence>
        {estreito && gaveta && (
          <>
            <motion.button
              type="button"
              aria-label="Fechar menu"
              onClick={() => setGaveta(false)}
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              className="fixed inset-0 z-40 bg-black/60 backdrop-blur-sm"
            />
            <motion.div
              initial={{ x: -LARGURA_ABERTA }}
              animate={{ x: 0 }}
              exit={{ x: -LARGURA_ABERTA }}
              transition={{ duration: 0.28, ease: SUAVE }}
              onClick={aoClicarNaGaveta}
              className="fixed inset-y-0 left-0 z-50 w-68 border-r border-borda bg-superficie"
            >
              <BarraLateral
                {...propriedadesBarra}
                recolhido={false}
                flutuante={false}
                aoPedirSaida={() => {
                  setGaveta(false);
                  setConfirmandoSaida(true);
                }}
              />
              <button
                type="button"
                onClick={() => setGaveta(false)}
                aria-label="Fechar menu"
                className="absolute top-5 right-4 grid size-8 place-items-center rounded-xl border border-borda bg-white/3 text-texto-suave transition hover:text-texto"
              >
                <X className="size-4" />
              </button>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Área de trabalho */}
      <div className="relative flex min-w-0 flex-1 flex-col">
        <header
          className={cn(
            "relative flex shrink-0 items-center gap-3 border-b border-borda bg-fundo/70 px-4 backdrop-blur-xl sm:px-6",
            medidas.faixa,
          )}
        >
          {/* Abrindo uma tela que ainda não foi baixada: barrinha correndo embaixo do topo */}
          <BarraAbrindoTela />
          {estreito && (
            <button
              type="button"
              onClick={() => setGaveta(true)}
              aria-label="Abrir menu"
              className="grid size-9 shrink-0 place-items-center rounded-xl border border-borda bg-white/3 text-texto-suave transition hover:text-texto"
            >
              <Menu className="size-4.5" />
            </button>
          )}

          <div className="min-w-0 flex-1">
            <AnimatePresence mode="wait" initial={false}>
              <motion.h1
                key={titulo}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.2, ease: SUAVE }}
                className="truncate text-lg font-semibold tracking-tight text-texto"
              >
                {titulo}
              </motion.h1>
            </AnimatePresence>
          </div>

          {/* Atualização do app (desktop): logo girando no meio + botão */}
          <CentroAtualizacao />
          <BotaoAtualizacao />

          {/* Ajuda: guia da tela atual (F1) */}
          <BotaoAjuda />

          {/* Internet + o que falta enviar para a nuvem */}
          <div data-guia="sincronizacao" className="flex shrink-0">
            <IndicadorSincronizacao />
          </div>

          <BotaoTema />

          <MenuConta nome={nomeCompleto} email={email} foto={foto} aoPedirSaida={() => setConfirmandoSaida(true)} />
        </header>

        <main ref={areaPrincipal} className="flex-1 overflow-y-auto">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={localizacao.pathname}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: SUAVE }}
              className={cn("mx-auto w-full max-w-7xl", medidas.conteudo)}
            >
              <Outlet />
            </motion.div>
          </AnimatePresence>
        </main>
        <AvisoDeMensagens rotaAtual={localizacao.pathname} />
        <BackupAutomatico />
        <AvisoAtualizacao />
        <AceiteTermos />
        <Assistente />
      </div>

      <DialogoSaida
        aberto={confirmandoSaida}
        saindo={saindo}
        aoFechar={() => !saindo && setConfirmandoSaida(false)}
        aoConfirmar={() => void confirmarSaida()}
      />
    </div>
  );
}