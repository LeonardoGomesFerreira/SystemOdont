import { useEffect, useMemo } from "react";
import { Link } from "react-router";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowRight,
  CalendarClock,
  CalendarDays,
  CircleCheck,
  Clock,
  FileText,
  Sparkles,
  TrendingDown,
  TrendingUp,
  UserPlus,
  Users,
  Wallet,
  type LucideIcon,
} from "lucide-react";
import { faturamentoDe, variacao } from "@/constants/financeiro";
import { situacaoDe } from "@/constants/orcamentos";
import { ehAdministrador } from "@/services/consultorio.service";
import { useAuthStore } from "@/stores/auth.store";
import { notificar } from "@/utils/notificar";
import { IMAGENS } from "@/constants/imagens";
import { textosBoasVindas, useBoasVindas } from "@/hooks/useBoasVindas";
import { useMomento } from "@/hooks/useMomento";
import { MenuStatus } from "@/pages/agenda/components/StatusAgendamento";
import { AvatarPaciente } from "@/pages/pacientes/components/AvatarPaciente";
import { definirStatus, valorDoAgendamento } from "@/services/agendamentos.service";
import { useAgendamentos } from "@/stores/agendamentos.store";
import { useLancamentos } from "@/stores/lancamentos.store";
import { useOrcamentos } from "@/stores/orcamentos.store";
import { useResumoPacientes } from "@/stores/pacientes.store";
import { usePerfil } from "@/stores/perfil.store";
import { useServicos } from "@/stores/servicos.store";
import { cn } from "@/utils/classes";
import { dataAmigavel, hojeIso, horaParaMinutos, inicioDaSemana, minutosAgora, minutosParaHora, somarDias } from "@/utils/datas";
import { formatarReais } from "@/utils/dinheiro";
import { plural, primeiroNome } from "@/utils/texto";
import { GraficoSemana, type DiaDaSemana } from "./components/GraficoSemana";
import { GraficoFaixaEtaria, GraficoSexo, MedidorSituacao } from "./components/GraficosPacientes";
import { RadarClinica } from "./components/RadarClinica";

const SUAVE = [0.22, 1, 0.36, 1] as const;

/*
 * Tudo vem do Firestore em tempo real: pacientes, consultas, orçamentos e
 * lançamentos. O faturamento do mês é o mesmo do Financeiro: orçamentos
 * aprovados no mês + entradas avulsas.
 */
const NOMES_SEMANA = ["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"];

const contar = new Intl.NumberFormat("pt-BR");
/** Valor inteiro em reais ("R$ 4.495"): cabe melhor no cartão. */
const dinheiro = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL", maximumFractionDigits: 0 });

/* ------------------------------------------------------------------ */
/* Ação rápida                                                         */
/* ------------------------------------------------------------------ */

interface PropriedadesAcao {
  para: string;
  rotulo: string;
  icone: LucideIcon;
  destaque?: boolean;
}

function AcaoRapida({ para, rotulo, icone: Icone, destaque = false }: PropriedadesAcao) {
  return (
    <Link
      to={para}
      className={cn(
        "group inline-flex items-center gap-2 rounded-xl px-3.5 py-2 text-sm font-semibold transition",
        destaque
          ? "bg-linear-to-r from-ouro to-ouro-escuro text-fundo shadow-lg shadow-ouro/25 hover:shadow-ouro/40 hover:brightness-110"
          : "border border-white/12 bg-white/6 text-texto backdrop-blur-sm hover:border-white/25 hover:bg-white/12",
      )}
    >
      <Icone className="size-4" />
      {rotulo}
      <ArrowRight className="size-3.5 opacity-60 transition group-hover:translate-x-0.5" />
    </Link>
  );
}

/* ------------------------------------------------------------------ */
/* Indicador                                                           */
/* ------------------------------------------------------------------ */

interface PropriedadesIndicador {
  rotulo: string;
  valor: string;
  apoio: string;
  icone: LucideIcon;
  cor: string;
  /** Mancha de luz no canto, na cor do cartão */
  brilho: string;
  atraso: number;
  carregando?: boolean;
  /** Variação em % contra o período anterior (null = sem base para comparar). */
  tendencia?: number | null;
  /** Texto depois da porcentagem: "vs mês passado". */
  rotuloTendencia?: string;
}

function CartaoIndicador({ rotulo, valor, apoio, icone: Icone, cor, brilho, atraso, carregando = false, tendencia = null, rotuloTendencia }: PropriedadesIndicador) {
  return (
    <motion.article
      initial={{ opacity: 0, y: 14 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: atraso, ease: SUAVE }}
      whileHover={{ y: -3 }}
      className="group relative overflow-hidden rounded-2xl border border-borda bg-superficie/80 p-5 backdrop-blur-sm transition-[border-color,box-shadow] hover:border-borda-forte hover:shadow-xl hover:shadow-black/30"
    >
      <div
        aria-hidden
        className={cn(
          "pointer-events-none absolute -top-8 -right-8 size-28 rounded-full opacity-15 blur-2xl transition-opacity duration-500 group-hover:opacity-30",
          brilho,
        )}
      />

      <div className="relative">
        <div className="flex items-start justify-between gap-3">
          <p className="text-xs font-semibold tracking-wide text-texto-suave uppercase">{rotulo}</p>
          <span className={cn("grid size-9 shrink-0 place-items-center rounded-xl", cor)}>
            <Icone className="size-4.5" />
          </span>
        </div>

        {carregando ? (
          <>
            <div className="mt-3 h-8 w-20 animate-pulse rounded-lg bg-white/5" />
            <div className="mt-2 h-3 w-28 animate-pulse rounded-full bg-white/5" />
          </>
        ) : (
          <>
            <p className="mt-3 text-3xl font-bold tracking-tight text-texto tabular-nums">{valor}</p>
            <p className="mt-1 text-xs text-texto-suave">{apoio}</p>
            {tendencia !== null && (
              <span
                className={cn(
                  "mt-2 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-bold tabular-nums",
                  tendencia >= 0 ? "bg-sucesso/12 text-sucesso" : "bg-perigo/12 text-perigo",
                )}
              >
                {tendencia >= 0 ? <TrendingUp className="size-3" /> : <TrendingDown className="size-3" />}
                {tendencia > 0 ? "+" : ""}
                {tendencia.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}% {rotuloTendencia}
              </span>
            )}
          </>
        )}
      </div>
    </motion.article>
  );
}

/* ------------------------------------------------------------------ */
/* Primeiros passos                                                    */
/* ------------------------------------------------------------------ */

interface Passo {
  titulo: string;
  texto: string;
  para: string;
  feito: boolean;
}

const PASSOS: Passo[] = [
  { titulo: "Conta criada", texto: "Seu acesso já está pronto e protegido.", para: "/perfil", feito: true },
  { titulo: "Cadastre seus serviços", texto: "Procedimentos e valores usados na agenda e nos orçamentos.", para: "/servicos", feito: false },
  { titulo: "Cadastre os pacientes", texto: "Dados de contato, endereço e observações.", para: "/pacientes", feito: false },
  { titulo: "Marque a primeira consulta", texto: "A agenda organiza o dia da clínica.", para: "/agenda", feito: false },
];

/** Lembra neste computador que os primeiros passos já foram feitos. */
const PASSOS_CONCLUIDOS = {
  chave: "systemodont-passos-concluidos",
  lido(): boolean {
    try {
      return localStorage.getItem(this.chave) === "1";
    } catch {
      return false;
    }
  },
  marcar() {
    try {
      localStorage.setItem(this.chave, "1");
    } catch {
      // Sem armazenamento: só volta a mostrar os passos até carregar
    }
  },
};

function LinhaPasso({ passo, indice }: { passo: Passo; indice: number }) {
  return (
    <motion.li
      initial={{ opacity: 0, x: -8 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.35, delay: 0.5 + indice * 0.07, ease: SUAVE }}
    >
      <Link
        to={passo.para}
        className="group flex items-start gap-3 rounded-2xl border border-transparent p-2.5 transition hover:border-borda hover:bg-white/4"
      >
        <span
          className={
            passo.feito
              ? "grid size-7 shrink-0 place-items-center rounded-full bg-sucesso/15 text-sucesso"
              : "grid size-7 shrink-0 place-items-center rounded-full border border-borda bg-white/4 text-xs font-bold text-texto-suave"
          }
        >
          {passo.feito ? <CircleCheck className="size-4" /> : indice + 1}
        </span>
        <span className="min-w-0 flex-1">
          <span className={passo.feito ? "block text-sm font-semibold text-texto-suave line-through" : "block text-sm font-semibold text-texto"}>
            {passo.titulo}
          </span>
          <span className="block text-xs text-texto-suave">{passo.texto}</span>
        </span>
        <ArrowRight className="mt-1 size-4 shrink-0 text-texto-suave opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
      </Link>
    </motion.li>
  );
}

/* ------------------------------------------------------------------ */
/* Tela                                                                */
/* ------------------------------------------------------------------ */

/** Dashboard: boas-vindas, números do dia, perfil dos pacientes e passos. */
export function PainelPage() {
  const { momento, data } = useMomento();
  const apelido = primeiroNome(usePerfil((estado) => estado.nome));
  const tratamento = usePerfil((estado) => estado.tratamento);
  const usuario = useAuthStore((estado) => estado.usuario);

  const resumo = useResumoPacientes();
  // Enquanto o banco responde, os cartões mostram blocos cinzentos em vez
  // de "nenhum paciente": dizer que está vazio antes de saber é pior.
  const carregando = resumo.carregando;
  const totalPacientes = resumo.total;

  const totalServicos = useServicos((estado) => estado.servicos.length);
  const agendamentos = useAgendamentos((estado) => estado.agendamentos);
  const carregandoAgenda = useAgendamentos((estado) => estado.carregando);

  /* ---------- Consultas (vêm da Agenda) ---------- */
  const consultas = useMemo(() => {
    const hoje = hojeIso();
    const mes = hoje.slice(0, 7);
    const segunda = inicioDaSemana(hoje);
    const validas = agendamentos.filter((item) => item.status !== "cancelado");
    const deHoje = validas.filter((item) => item.data === hoje);
    return {
      hoje: deHoje,
      mes: validas.filter((item) => item.data.startsWith(mes)).length,
      semana: NOMES_SEMANA.map((dia, indice) => {
        const data = somarDias(segunda, indice);
        return { dia, consultas: validas.filter((item) => item.data === data).length };
      }) satisfies DiaDaSemana[],
    };
  }, [agendamentos]);
  const consultasHoje = consultas.hoje.length;
  const consultasMes = consultas.mes;
  const confirmadasHoje = consultas.hoje.filter((item) => item.status === "confirmado" || item.status === "finalizado").length;

  // Próxima consulta (para quando hoje estiver vazio)
  const proximaConsulta = useMemo(() => {
    const hoje = hojeIso();
    return agendamentos
      .filter((item) => item.data > hoje && (item.status === "agendado" || item.status === "confirmado"))
      .sort((a, b) => a.data.localeCompare(b.data) || a.hora.localeCompare(b.hora))[0];
  }, [agendamentos]);

  /* ---------- Faturamento do mês (igual ao Financeiro) ---------- */
  const orcamentos = useOrcamentos((estado) => estado.orcamentos);
  const lancamentos = useLancamentos((estado) => estado.lancamentos);
  const carregandoOrcamentos = useOrcamentos((estado) => estado.carregando);
  const carregandoLancamentos = useLancamentos((estado) => estado.carregando);
  const carregandoDinheiro = carregandoOrcamentos || carregandoLancamentos;
  // Funcionário não vê valores do financeiro: no lugar, os orçamentos em aberto
  const administrador = ehAdministrador(useAuthStore((estado) => estado.consultorio?.papel));
  const orcamentosAbertos = useMemo(() => orcamentos.filter((item) => { const situacao = situacaoDe(item.status, item.validade); return situacao === "pendente" || situacao === "analise"; }).length, [orcamentos]);
  const faturamento = useMemo(() => {
    const hoje = hojeIso();
    const mes = hoje.slice(0, 7);
    const passado = somarDias(`${mes}-01`, -1).slice(0, 7);
    const faturados = faturamentoDe(orcamentos);
    const doMes = (prefixo: string) =>
      faturados.filter((item) => item.data.startsWith(prefixo)).reduce((soma, item) => soma + item.total, 0) +
      lancamentos.filter((item) => item.tipo === "entrada" && item.data.startsWith(prefixo)).reduce((soma, item) => soma + item.valorCentavos, 0);
    const aprovados = faturados.filter((item) => item.data.startsWith(mes)).length;
    const atual = doMes(mes);
    return { atual, aprovados, tendencia: variacao(atual, doMes(passado)) };
  }, [orcamentos, lancamentos]);

  // Os passos se marcam sozinhos quando o primeiro cadastro existe
  const passos = PASSOS.map((passo) => {
    if (passo.para === "/pacientes") return { ...passo, feito: totalPacientes > 0 };
    if (passo.para === "/servicos") return { ...passo, feito: totalServicos > 0 };
    if (passo.para === "/agenda") return { ...passo, feito: agendamentos.length > 0 };
    return passo;
  });
  const feitos = passos.filter((passo) => passo.feito).length;
  const progresso = Math.round((feitos / passos.length) * 100);
  // Depois de concluídos uma vez, os passos não voltam (nem piscam enquanto o banco carrega)
  const pronto = feitos === passos.length || PASSOS_CONCLUIDOS.lido();
  useEffect(() => {
    if (feitos === passos.length) PASSOS_CONCLUIDOS.marcar();
  }, [feitos, passos.length]);

  /* ---------- Saudação (muda conforme a visita) ---------- */
  const boasVindas = useBoasVindas({
    uid: usuario?.uid,
    contaCriadaEm: usuario?.metadata.creationTime,
    carregando: carregando || carregandoAgenda,
    totalPacientes,
    configurado: feitos === passos.length,
    configuradoAntes: PASSOS_CONCLUIDOS.lido(),
  });
  const saudacao = textosBoasVindas(boasVindas, momento, apelido, tratamento);

  return (
    <div className="space-y-6">
      {/* ---------- Boas-vindas ---------- */}
      <motion.section
        initial={{ opacity: 0, y: 16 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.5, ease: SUAVE }}
        className="relative overflow-hidden rounded-3xl border border-borda-forte bg-linear-to-br from-elevado via-superficie to-fundo p-6 sm:p-8"
      >
        <div aria-hidden className="pointer-events-none absolute inset-0">
          {/* Foto do dente dourado, desbotando para a esquerda */}
          <img
            src={IMAGENS.fundoLogin}
            alt=""
            className="absolute inset-y-0 right-0 h-full w-3/5 object-cover object-[45%_center] opacity-40 mask-l-from-10% mask-l-to-90%"
          />
          <div className="absolute -top-24 -right-16 size-72 rounded-full bg-ouro/15 blur-3xl" />
          <div className="absolute -bottom-28 -left-10 size-64 rounded-full bg-ciano/10 blur-3xl" />
          <div className="absolute inset-x-0 top-0 h-px bg-linear-to-r from-transparent via-ouro/50 to-transparent" />
        </div>

        <div className="relative max-w-2xl">
          <p className="text-sm font-medium text-ouro">
            {saudacao.mostrarMomento ? (
              <>
                {momento} · <span className="inline-block text-texto-suave first-letter:uppercase">{data}</span>
              </>
            ) : (
              <span className="inline-block first-letter:uppercase">{data}</span>
            )}
          </p>

          <h2 className="mt-1.5 text-2xl font-bold tracking-tight sm:text-3xl">
            {saudacao.titulo}{" "}
            <motion.span
              aria-hidden
              className="inline-block origin-bottom-right"
              animate={{ rotate: [0, 16, -8, 16, 0] }}
              transition={{ duration: 1.6, ease: "easeInOut", repeat: Infinity, repeatDelay: 4 }}
            >
              {saudacao.emoji}
            </motion.span>
          </h2>

          <p className="mt-2 max-w-xl text-sm leading-relaxed text-texto-suave">
            {saudacao.texto}
          </p>

          <div className="mt-5 flex flex-wrap gap-2.5">
            <AcaoRapida para="/pacientes" rotulo="Novo paciente" icone={UserPlus} destaque />
            <AcaoRapida para="/agenda" rotulo="Agendar consulta" icone={CalendarClock} />
            <AcaoRapida para="/orcamentos" rotulo="Novo orçamento" icone={FileText} />
          </div>
        </div>
      </motion.section>

      {/* ---------- Números ---------- */}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <CartaoIndicador
          rotulo="Pacientes"
          valor={totalPacientes > 0 ? contar.format(totalPacientes) : "—"}
          apoio={
            totalPacientes > 0
              ? `${plural(resumo.situacao.ativos, "ativo")} · ${plural(resumo.situacao.inativos, "inativo")}`
              : "Nenhum cadastro ainda"
          }
          icone={Users}
          cor="bg-ouro/12 text-ouro"
          brilho="bg-ouro"
          atraso={0.08}
          carregando={carregando}
        />
        <CartaoIndicador
          rotulo="Consultas hoje"
          valor={consultasHoje > 0 ? contar.format(consultasHoje) : "—"}
          apoio={consultasHoje > 0 ? confirmadasHoje === 0 ? "Nenhuma confirmada ainda" : confirmadasHoje === consultasHoje ? "Todas confirmadas" : `${contar.format(confirmadasHoje)} de ${contar.format(consultasHoje)} confirmadas` : "Agenda do dia vazia"}
          icone={CalendarDays}
          cor="bg-sucesso/12 text-sucesso"
          brilho="bg-sucesso"
          atraso={0.14}
          carregando={carregando}
        />
        <CartaoIndicador
          rotulo="Consultas no mês"
          valor={consultasMes > 0 ? contar.format(consultasMes) : "—"}
          apoio="Somando os agendamentos"
          icone={TrendingUp}
          cor="bg-ciano/12 text-ciano"
          brilho="bg-ciano"
          atraso={0.2}
          carregando={carregando}
        />
        {!administrador ? (
          <CartaoIndicador
            rotulo="Orçamentos em aberto"
            valor={orcamentosAbertos > 0 ? contar.format(orcamentosAbertos) : "—"}
            apoio={orcamentosAbertos > 0 ? "Esperando a resposta do paciente" : "Nenhum esperando resposta"}
            icone={FileText}
            cor="bg-aviso/12 text-aviso"
            brilho="bg-aviso"
            atraso={0.26}
            carregando={carregandoOrcamentos}
          />
        ) : (
        <CartaoIndicador
          rotulo="Faturamento do mês"
          valor={faturamento.atual > 0 ? dinheiro.format(faturamento.atual / 100) : "—"}
          apoio={faturamento.atual > 0 ? (faturamento.aprovados ? `${plural(faturamento.aprovados, "recebimento")} de orçamentos + avulsas` : "Entradas avulsas") : "Orçamentos fechados entram aqui"}
          tendencia={faturamento.atual > 0 ? faturamento.tendencia : null}
          rotuloTendencia="vs mês passado"
          icone={Wallet}
          cor="bg-aviso/12 text-aviso"
          brilho="bg-aviso"
          atraso={0.26}
          carregando={carregandoDinheiro}
        />
        )}
      </div>

      {/* ---------- Perfil dos pacientes ---------- */}
      <section aria-labelledby="perfil-pacientes">
        <div className="mb-3 flex items-center gap-2">
          <h2 id="perfil-pacientes" className="text-base font-semibold tracking-tight text-texto">
            Perfil dos pacientes
          </h2>
          <span className="h-px flex-1 bg-linear-to-r from-borda-forte to-transparent" />
        </div>

        <div className="grid gap-4 lg:grid-cols-3">
          <GraficoSexo dados={resumo.sexo} carregando={carregando} />
          <GraficoFaixaEtaria dados={resumo.faixas} carregando={carregando} />
          <MedidorSituacao dados={resumo.situacao} carregando={carregando} />
        </div>
      </section>

      {/* ---------- Movimento da semana ---------- */}
      <GraficoSemana dados={consultas.semana} carregando={carregandoAgenda} />

      {/* ---------- Agenda + primeiros passos ---------- */}
      <div className="grid gap-4 lg:grid-cols-3">
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.32, ease: SUAVE }}
          className="rounded-2xl border border-borda bg-superficie/80 backdrop-blur-sm lg:col-span-2"
        >
          <div className="flex items-center justify-between gap-3 border-b border-borda px-5 py-4">
            <div>
              <h3 className="text-sm font-semibold text-texto">Agenda de hoje</h3>
              <p className="text-xs text-texto-suave">{consultas.hoje.length ? `${consultas.hoje.length} ${consultas.hoje.length === 1 ? "consulta" : "consultas"} · mude o status direto por aqui` : "As consultas do dia aparecem aqui"}</p>
            </div>
            <Link
              to="/agenda"
              className="inline-flex items-center gap-1.5 rounded-xl border border-borda px-3 py-1.5 text-xs font-semibold text-texto-suave transition hover:border-ouro/40 hover:text-ouro"
            >
              Abrir agenda
              <ArrowRight className="size-3.5" />
            </Link>
          </div>

          {consultas.hoje.length === 0 ? (
            <div className="grid place-items-center gap-3 px-5 py-14 text-center">
              <span className="grid size-14 place-items-center rounded-2xl border border-borda bg-white/4 text-texto-suave">
                <Clock className="size-6" />
              </span>
              <div>
                <p className="text-sm font-semibold text-texto">Nenhuma consulta para hoje</p>
                <p className="mt-0.5 text-xs text-texto-suave">Quando você marcar uma consulta, ela aparece nesta lista.</p>
              </div>
              {proximaConsulta && (
                <Link
                  to="/calendario"
                  className="group mt-1 flex items-center gap-3 rounded-2xl border border-borda bg-white/3 py-2 pr-3 pl-2 text-left transition hover:border-ciano/40 hover:bg-ciano/6"
                >
                  <AvatarPaciente nome={proximaConsulta.pacienteNome} tamanho="p" />
                  <span className="min-w-0">
                    <span className="block text-[11px] font-semibold tracking-wide text-ciano uppercase">Próxima consulta</span>
                    <span className="block truncate text-[13px] font-semibold text-texto">
                      {dataAmigavel(proximaConsulta.data)} às {proximaConsulta.hora} · {proximaConsulta.pacienteNome}
                    </span>
                  </span>
                  <ArrowRight className="size-4 shrink-0 text-texto-apagado transition group-hover:translate-x-0.5" />
                </Link>
              )}
              <Link
                to="/agenda"
                className="mt-1 inline-flex items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-4 py-2 text-sm font-semibold text-fundo shadow-lg shadow-ouro/25 transition hover:shadow-ouro/40 hover:brightness-110"
              >
                <CalendarClock className="size-4" />
                Agendar consulta
              </Link>
            </div>
          ) : (
            <ul className="barra-fina max-h-96 divide-y divide-borda overflow-y-auto">
              {consultas.hoje.map((item, indice) => {
                const inicio = horaParaMinutos(item.hora);
                const agora = minutosAgora();
                const acontecendo = agora >= inicio && agora < inicio + item.duracaoMinutos;
                return (
                  <motion.li
                    key={item.id}
                    initial={{ opacity: 0, x: -8 }}
                    animate={{ opacity: 1, x: 0 }}
                    transition={{ duration: 0.3, delay: 0.4 + Math.min(indice, 8) * 0.05, ease: SUAVE }}
                    className={cn("flex items-center gap-3 px-5 py-3", acontecendo && "bg-ciano/6")}
                  >
                    <span className="w-14 shrink-0">
                      <span className={cn("block text-sm font-bold tabular-nums", acontecendo && "text-ciano")}>{item.hora}</span>
                      <span className="block text-[11px] text-texto-apagado tabular-nums">{minutosParaHora(inicio + item.duracaoMinutos)}</span>
                    </span>
                    <AvatarPaciente nome={item.pacienteNome} tamanho="p" />
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-semibold">
                        {item.pacienteNome}
                        {acontecendo && <span className="ml-2 rounded-full bg-ciano/15 px-2 py-px text-[10.5px] font-semibold text-ciano">agora</span>}
                      </span>
                      <span className="block truncate text-xs text-texto-apagado">{item.servicos.map((servico) => servico.nome).join(" · ")}</span>
                    </span>
                    <span className="hidden text-[13px] font-semibold text-ouro-claro tabular-nums sm:block">{formatarReais(valorDoAgendamento(item))}</span>
                    <MenuStatus
                      status={item.status}
                      aoMudar={(status) => {
                        definirStatus([item.id], status).catch((erro: unknown) => notificar.falha(erro, "Não consegui mudar o status"));
                      }}
                    />
                  </motion.li>
                );
              })}
            </ul>
          )}
        </motion.section>

        {/* Primeiros passos até tudo estar pronto; depois vira o "Fique de olho" */}
        <motion.section
          initial={{ opacity: 0, y: 14 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.38, ease: SUAVE }}
          className="overflow-hidden rounded-2xl border border-borda bg-superficie/80 p-5 backdrop-blur-sm"
        >
          <AnimatePresence mode="wait" initial={false}>
            {pronto ? (
              <motion.div key="radar" className="h-full" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.35, ease: SUAVE }}>
                <RadarClinica />
              </motion.div>
            ) : (
              <motion.div key="passos" initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -12 }} transition={{ duration: 0.35, ease: SUAVE }}>
          <div className="flex items-center gap-2.5">
            <span className="grid size-9 place-items-center rounded-xl bg-ouro/12 text-ouro">
              <Sparkles className="size-4.5" />
            </span>
            <div>
              <h3 className="text-sm font-semibold text-texto">Primeiros passos</h3>
              <p className="text-xs text-texto-suave">
                {feitos} de {passos.length} concluídos
              </p>
            </div>
          </div>

          <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-white/5">
            <motion.div
              className="h-full rounded-full bg-linear-to-r from-ouro to-ciano"
              initial={{ width: 0 }}
              animate={{ width: `${progresso}%` }}
              transition={{ duration: 0.8, delay: 0.5, ease: SUAVE }}
            />
          </div>

          <ul className="mt-3 space-y-0.5">
            {passos.map((passo, indice) => (
              <LinhaPasso key={passo.titulo} passo={passo} indice={indice} />
            ))}
          </ul>
              </motion.div>
            )}
          </AnimatePresence>
        </motion.section>
      </div>
    </div>
  );
}