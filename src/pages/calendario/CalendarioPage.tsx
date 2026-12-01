import { useEffect, useMemo, useState, type ReactNode } from "react";
import { AlertDialog } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import { CalendarCheck2, CalendarClock, CalendarRange, CalendarX2, ChevronLeft, ChevronRight, CircleDollarSign, Search, Trash2, X, type LucideIcon } from "lucide-react";
import { useNavigate } from "react-router";
import { ORDEM_STATUS, STATUS } from "@/pages/agenda/components/StatusAgendamento";
import { atualizarAgendamento, definirStatus, excluirAgendamentos, restaurarAgendamentos, valorDoAgendamento, type Agendamento, type StatusAgendamento } from "@/services/agendamentos.service";
import type { Paciente } from "@/services/pacientes.service";
import { useAgendamentos } from "@/stores/agendamentos.store";
import { usePacientes } from "@/stores/pacientes.store";
import { apenasNumeros, isoParaDataBr } from "@/utils/brasil";
import { cn } from "@/utils/classes";
import { dataPorExtenso, deIso, hojeIso, somarDias } from "@/utils/datas";
import { formatarReais } from "@/utils/dinheiro";
import { abrirLink, linkWhatsApp } from "@/utils/links";
import { nomesResumidos, notificar } from "@/utils/notificar";
import { plural } from "@/utils/texto";
import { agruparPorDia, diasDaSemana, domingoDa, MESES } from "./calendario";
import { GradeMes } from "./components/GradeMes";
import { GradeSemana } from "./components/GradeSemana";
import { PainelDia } from "./components/PainelDia";

const SUAVE = [0.22, 1, 0.36, 1] as const;

type Visao = "mes" | "semana";

const semAcento = (texto: string) => texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

export function CalendarioPage() {
  const { carregando, agendamentos } = useAgendamentos();
  const pacientes = usePacientes((estado) => estado.pacientes);
  const navegar = useNavigate();
  const hoje = hojeIso();

  const [visao, setVisao] = useState<Visao>("mes");
  const [selecionado, setSelecionado] = useState(hoje);
  const [sentido, setSentido] = useState(0);
  const [busca, setBusca] = useState("");
  const [ocultos, setOcultos] = useState<Set<StatusAgendamento>>(new Set(["cancelado"]));
  const [paraExcluir, setParaExcluir] = useState<Agendamento[] | null>(null);
  const [destaque, setDestaque] = useState<string | null>(null);

  const data = deIso(selecionado);
  const ano = data.getFullYear();
  const mes = data.getMonth();
  const domingo = domingoDa(selecionado);

  useEffect(() => {
    if (!destaque) return;
    const tempo = window.setTimeout(() => setDestaque(null), 2200);
    return () => window.clearTimeout(tempo);
  }, [destaque]);

  /* ---------- Filtro ---------- */
  const filtrados = useMemo(() => {
    const termo = semAcento(busca.trim());
    const digitos = apenasNumeros(busca);
    return agendamentos.filter((agendamento) => {
      if (ocultos.has(agendamento.status)) return false;
      if (!termo) return true;
      if (semAcento(`${agendamento.pacienteNome} ${agendamento.servicos.map((servico) => servico.nome).join(" ")}`).includes(termo)) return true;
      return digitos.length >= 3 && apenasNumeros(agendamento.pacienteTelefone).includes(digitos);
    });
  }, [agendamentos, ocultos, busca]);

  const porDia = useMemo(() => agruparPorDia(filtrados), [filtrados]);

  // Aniversários: "MM-DD" → pacientes ativos
  const aniversarios = useMemo(() => {
    const mapa = new Map<string, Paciente[]>();
    for (const paciente of pacientes) {
      if (!paciente.ativo || paciente.nascimento.length !== 10) continue;
      const chave = paciente.nascimento.slice(5);
      mapa.set(chave, [...(mapa.get(chave) ?? []), paciente]);
    }
    return mapa;
  }, [pacientes]);

  /* ---------- Números do período ---------- */
  const numeros = useMemo(() => {
    const dentro = visao === "mes" ? (agendamento: Agendamento) => agendamento.data.startsWith(selecionado.slice(0, 7)) : (agendamento: Agendamento) => diasDaSemana(domingo).includes(agendamento.data);
    const lista = agendamentos.filter(dentro);
    const validos = lista.filter((agendamento) => agendamento.status !== "cancelado");
    return {
      consultas: validos.length,
      confirmadas: validos.filter((agendamento) => agendamento.status === "confirmado" || agendamento.status === "finalizado").length,
      faltas: validos.filter((agendamento) => agendamento.status === "faltou").length,
      previsto: validos.filter((agendamento) => agendamento.status !== "faltou").reduce((soma, agendamento) => soma + valorDoAgendamento(agendamento), 0),
    };
  }, [agendamentos, visao, selecionado, domingo]);

  /* ---------- Navegação ---------- */
  function irPara(novo: string) {
    setSentido(novo > selecionado ? 1 : novo < selecionado ? -1 : 0);
    setSelecionado(novo);
  }

  function andarPeriodo(passo: -1 | 1) {
    if (visao === "semana") return irPara(somarDias(selecionado, passo * 7));
    const alvo = new Date(ano, mes + passo, 1);
    const ultimoDia = new Date(alvo.getFullYear(), alvo.getMonth() + 1, 0).getDate();
    irPara(`${alvo.getFullYear()}-${String(alvo.getMonth() + 1).padStart(2, "0")}-${String(Math.min(data.getDate(), ultimoDia)).padStart(2, "0")}`);
  }

  // Teclado: ← → período · ↑ ↓ dia · T hoje · M mês · S semana · / buscar
  useEffect(() => {
    function aoTeclar(evento: KeyboardEvent) {
      const alvo = evento.target as HTMLElement;
      if (alvo.closest("input, textarea, select, [contenteditable], [role=dialog], [role=alertdialog], [role=menu]")) return;
      if (evento.ctrlKey || evento.metaKey || evento.altKey) return;
      const tecla = evento.key.toLowerCase();
      if (evento.key === "ArrowLeft" || evento.key === "ArrowRight") {
        evento.preventDefault();
        andarPeriodo(evento.key === "ArrowLeft" ? -1 : 1);
      } else if (evento.key === "ArrowUp" || evento.key === "ArrowDown") {
        evento.preventDefault();
        irPara(somarDias(selecionado, evento.key === "ArrowUp" ? -1 : 1));
      } else if (tecla === "t") irPara(hoje);
      else if (tecla === "m") setVisao("mes");
      else if (tecla === "s") setVisao("semana");
      else if (evento.key === "/") {
        evento.preventDefault();
        document.getElementById("busca-calendario")?.focus();
      }
    }
    window.addEventListener("keydown", aoTeclar);
    return () => window.removeEventListener("keydown", aoTeclar);
  });

  /* ---------- Ações ---------- */
  function abrirNaAgenda(dia: string, extra: Record<string, string> = {}) {
    navegar(`/agenda?${new URLSearchParams({ data: dia, ...extra }).toString()}`);
  }

  function mover(agendamento: Agendamento, novaData: string) {
    const antes = { data: agendamento.data, remarcacoes: agendamento.remarcacoes };
    atualizarAgendamento(agendamento.id, { data: novaData, remarcacoes: agendamento.remarcacoes + 1 }).catch((erro: unknown) => notificar.falha(erro, "Não consegui remarcar"));
    setDestaque(agendamento.id);
    notificar.desfazer({
      titulo: `Remarcada para ${isoParaDataBr(novaData).slice(0, 5)}`,
      descricao: `${agendamento.pacienteNome} · ${agendamento.hora} (antes: ${isoParaDataBr(antes.data).slice(0, 5)})`,
      icone: CalendarClock,
      tom: "ouro",
      aoDesfazer: () => atualizarAgendamento(agendamento.id, antes),
      textoDesfeito: `De volta para ${isoParaDataBr(antes.data).slice(0, 5)}`,
    });
    if (novaData !== selecionado) setSelecionado(novaData);
  }

  function mudarStatus(lista: Agendamento[], status: StatusAgendamento) {
    if (lista.length === 0) return;
    const anteriores = lista.map((item) => ({ id: item.id, status: item.status }));
    definirStatus(
      lista.map((item) => item.id),
      status,
    ).catch((erro: unknown) => notificar.falha(erro, "Não consegui mudar o status"));
    notificar.desfazer({
      titulo: lista.length === 1 ? `Consulta: ${STATUS[status].rotulo.toLowerCase()}` : `${plural(lista.length, "consulta")}: ${STATUS[status].rotulo.toLowerCase()}`,
      descricao: lista.length === 1 ? `${lista[0]!.pacienteNome} · ${lista[0]!.hora}` : nomesResumidos(lista.map((item) => item.pacienteNome)),
      icone: STATUS[status].icone,
      tom: status === "faltou" ? "perigo" : status === "finalizado" ? "sucesso" : status === "cancelado" ? "aviso" : "ouro",
      duracao: 5000,
      aoDesfazer: () => Promise.all(anteriores.map((anterior) => definirStatus([anterior.id], anterior.status))),
      textoDesfeito: "Status anterior de volta!",
    });
  }

  function excluir(lista: Agendamento[]) {
    excluirAgendamentos(lista).catch((erro: unknown) => notificar.falha(erro, "Não consegui excluir"));
    notificar.desfazer({
      titulo: lista.length === 1 ? "Consulta excluída" : `${plural(lista.length, "consulta")} excluídas`,
      descricao: lista.length === 1 ? `${lista[0]!.pacienteNome} · ${lista[0]!.hora}` : nomesResumidos(lista.map((item) => item.pacienteNome)),
      aoDesfazer: () => restaurarAgendamentos(lista),
      textoDesfeito: lista.length === 1 ? "Consulta restaurada!" : "Consultas restauradas!",
    });
  }

  function whatsApp(agendamento: Agendamento) {
    const primeiro = agendamento.pacienteNome.split(" ")[0];
    const quando = agendamento.data === hoje ? "hoje" : agendamento.data === somarDias(hoje, 1) ? "amanhã" : `no dia ${isoParaDataBr(agendamento.data)}`;
    abrirLink(linkWhatsApp(agendamento.pacienteTelefone, `Olá, ${primeiro}! Tudo bem? Passando para confirmar sua consulta ${quando} às ${agendamento.hora}. Podemos confirmar?`)).catch(() =>
      notificar.erro("Não consegui abrir o WhatsApp", { descricao: "Confira se o WhatsApp está instalado ou se o número está certo." }),
    );
  }

  function parabens(paciente: Paciente) {
    abrirLink(linkWhatsApp(paciente.telefone, `Feliz aniversário, ${paciente.nome.split(" ")[0]}! 🎉 Toda a equipe deseja um dia lindo e muitos sorrisos!`)).catch(() =>
      notificar.erro("Não consegui abrir o WhatsApp"),
    );
  }

  function alternarStatus(status: StatusAgendamento) {
    setOcultos((atual) => {
      const novo = new Set(atual);
      if (novo.has(status)) novo.delete(status);
      else novo.add(status);
      return novo;
    });
  }

  const titulo =
    visao === "mes"
      ? `${MESES[mes]} ${ano}`
      : (() => {
          const dias = diasDaSemana(domingo);
          const inicio = deIso(dias[0]!);
          const fim = deIso(dias[6]!);
          return inicio.getMonth() === fim.getMonth()
            ? `${inicio.getDate()} a ${fim.getDate()} de ${MESES[fim.getMonth()]!.toLowerCase()}`
            : `${inicio.getDate()} ${MESES[inicio.getMonth()]!.slice(0, 3).toLowerCase()} – ${fim.getDate()} ${MESES[fim.getMonth()]!.slice(0, 3).toLowerCase()}`;
        })();
  const chavePeriodo = visao === "mes" ? `${ano}-${mes}` : domingo;
  const doDiaSelecionado = porDia.get(selecionado) ?? [];

  return (
    <div className="space-y-5 pb-16">
      {/* ---------- Cabeçalho ---------- */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: SUAVE }} className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Calendário</h2>
          <p className="mt-1 text-sm text-texto-suave">A visão do mês: consultas, feriados e aniversários. Arraste uma consulta para outro dia para remarcar.</p>
        </div>
      </motion.div>

      {/* ---------- Números ---------- */}
      <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
        <Numero indice={0} icone={CalendarRange} cor="bg-ouro/12 text-ouro" rotulo={visao === "mes" ? "Consultas no mês" : "Consultas na semana"} valor={String(numeros.consultas)} carregando={carregando} />
        <Numero
          indice={1}
          icone={CalendarCheck2}
          cor="bg-sucesso/12 text-sucesso"
          rotulo="Confirmadas"
          valor={numeros.consultas ? `${Math.round((numeros.confirmadas / numeros.consultas) * 100)}%` : "—"}
          apoio={`${numeros.confirmadas} de ${numeros.consultas}`}
          carregando={carregando}
        />
        <Numero indice={2} icone={CalendarX2} cor="bg-perigo/12 text-perigo" rotulo="Faltas" valor={String(numeros.faltas)} carregando={carregando} />
        <Numero indice={3} icone={CircleDollarSign} cor="bg-ciano/12 text-ciano" rotulo="Previsto" valor={formatarReais(numeros.previsto)} carregando={carregando} />
      </div>

      {/* ---------- Barra ---------- */}
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, delay: 0.15, ease: SUAVE }} className="flex flex-wrap items-center gap-2.5">
        <div className="flex items-center gap-1.5">
          <BotaoQuadrado rotulo={visao === "mes" ? "Mês anterior (←)" : "Semana anterior (←)"} aoClicar={() => andarPeriodo(-1)}>
            <ChevronLeft className="size-4.5" />
          </BotaoQuadrado>
          <BotaoQuadrado rotulo={visao === "mes" ? "Próximo mês (→)" : "Próxima semana (→)"} aoClicar={() => andarPeriodo(1)}>
            <ChevronRight className="size-4.5" />
          </BotaoQuadrado>
          <button
            type="button"
            onClick={() => irPara(hoje)}
            title="Tecla T"
            className="h-10 rounded-xl border border-borda-forte bg-white/3 px-3.5 text-[13px] font-semibold text-texto-suave transition hover:border-ouro/40 hover:text-ouro"
          >
            Hoje
          </button>
        </div>

        <AnimatePresence mode="wait" initial={false}>
          <motion.h3
            key={titulo}
            initial={{ opacity: 0, x: sentido * 16 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: sentido * -16 }}
            transition={{ duration: 0.2 }}
            className="min-w-44 text-xl font-bold tracking-tight first-letter:uppercase"
          >
            {titulo}
          </motion.h3>
        </AnimatePresence>

        <div className="ml-auto flex flex-wrap items-center gap-2.5">
          <div className="group relative w-64 max-w-full">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-texto-apagado transition-colors group-focus-within:text-ciano" />
            <input
              id="busca-calendario"
              value={busca}
              onChange={(evento) => setBusca(evento.target.value)}
              onKeyDown={(evento) => evento.key === "Escape" && setBusca("")}
              placeholder="Filtrar paciente ou serviço..."
              className="h-10 w-full rounded-xl border border-borda-forte bg-white/3 pr-9 pl-9 text-[13px] text-texto transition outline-none placeholder:text-texto-apagado focus:border-ciano/60 focus:ring-4 focus:ring-ciano/10"
            />
            {busca && (
              <button type="button" aria-label="Limpar" onClick={() => setBusca("")} className="absolute top-1/2 right-2 grid size-6 -translate-y-1/2 place-items-center rounded-md text-texto-apagado hover:bg-white/8 hover:text-texto">
                <X className="size-3.5" />
              </button>
            )}
          </div>
          <div className="flex items-center gap-1 rounded-xl border border-borda bg-white/3 p-1" role="radiogroup" aria-label="Visão">
            {(
              [
                { valor: "mes", rotulo: "Mês", tecla: "M" },
                { valor: "semana", rotulo: "Semana", tecla: "S" },
              ] as const
            ).map((opcao) => (
              <button
                key={opcao.valor}
                type="button"
                role="radio"
                aria-checked={visao === opcao.valor}
                onClick={() => setVisao(opcao.valor)}
                title={`Tecla ${opcao.tecla}`}
                className={cn("relative rounded-lg px-3.5 py-1.5 text-[13px] font-semibold transition-colors", visao === opcao.valor ? "text-fundo" : "text-texto-suave hover:text-texto")}
              >
                {visao === opcao.valor && <motion.span layoutId="visao-calendario" transition={{ duration: 0.25, ease: SUAVE }} className="absolute inset-0 rounded-lg bg-ouro" />}
                <span className="relative">{opcao.rotulo}</span>
              </button>
            ))}
          </div>
        </div>
      </motion.div>

      {/* Filtro por status (legenda clicável) */}
      <div className="flex flex-wrap items-center gap-1.5">
        {ORDEM_STATUS.map((status) => {
          const visivel = !ocultos.has(status);
          return (
            <button
              key={status}
              type="button"
              onClick={() => alternarStatus(status)}
              aria-pressed={visivel}
              title={visivel ? "Clique para esconder" : "Clique para mostrar"}
              className={cn("inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[12px] font-semibold transition", visivel ? STATUS[status].pilula : "border-borda text-texto-apagado line-through opacity-60 hover:opacity-100")}
            >
              <span className={cn("size-2 rounded-full", visivel ? STATUS[status].ponto : "bg-texto-apagado")} />
              {STATUS[status].rotulo}
            </button>
          );
        })}
        <span className="ml-auto hidden text-[11.5px] text-texto-apagado lg:inline">← → período · ↑ ↓ dia · T hoje · 2 cliques no dia abrem a agenda</span>
      </div>

      {/* ---------- Calendário + dia ---------- */}
      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_23rem]">
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.4, delay: 0.2, ease: SUAVE }}
          className="min-w-0 overflow-hidden rounded-2xl border border-borda bg-superficie/80 backdrop-blur-sm"
        >
          {carregando ? (
            <div className="h-130 animate-pulse bg-white/2" />
          ) : (
            <div className="overflow-x-auto">
              <AnimatePresence mode="wait" initial={false}>
                <motion.div
                  key={`${visao}-${chavePeriodo}`}
                  initial={{ opacity: 0, x: sentido * 30 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: sentido * -30 }}
                  transition={{ duration: 0.22, ease: SUAVE }}
                  className="min-w-180"
                >
                  {visao === "mes" ? (
                    <GradeMes
                      ano={ano}
                      mes={mes}
                      hoje={hoje}
                      selecionado={selecionado}
                      porDia={porDia}
                      aniversarios={aniversarios}
                      destaque={destaque}
                      aoSelecionar={irPara}
                      aoAbrirDia={(dia) => abrirNaAgenda(dia)}
                      aoMover={mover}
                    />
                  ) : (
                    <GradeSemana
                      domingo={domingo}
                      hoje={hoje}
                      selecionado={selecionado}
                      porDia={porDia}
                      aniversarios={aniversarios}
                      destaque={destaque}
                      aoSelecionar={irPara}
                      aoAgendar={(dia) => abrirNaAgenda(dia, { novo: "1" })}
                      aoMover={mover}
                    />
                  )}
                </motion.div>
              </AnimatePresence>
            </div>
          )}
        </motion.section>

        <motion.aside
          initial={{ opacity: 0, x: 12 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.4, delay: 0.25, ease: SUAVE }}
          className="flex max-h-[calc(100dvh-8rem)] min-h-112 min-w-0 flex-col overflow-hidden rounded-2xl border border-borda bg-superficie/80 backdrop-blur-sm xl:sticky xl:top-4"
          aria-label={`Dia ${dataPorExtenso(selecionado)}`}
        >
          <PainelDia
            data={selecionado}
            hoje={hoje}
            agendamentos={doDiaSelecionado}
            aniversariantes={aniversarios.get(selecionado.slice(5)) ?? []}
            aoNavegar={(passo) => irPara(somarDias(selecionado, passo))}
            aoAbrirNaAgenda={(agendamento) => abrirNaAgenda(agendamento?.data ?? selecionado, agendamento ? { consulta: agendamento.id } : {})}
            aoAgendar={() => abrirNaAgenda(selecionado, { novo: "1" })}
            aoMudarStatus={mudarStatus}
            aoExcluir={(lista) => setParaExcluir(lista)}
            aoWhatsApp={whatsApp}
            aoParabens={parabens}
          />
        </motion.aside>
      </div>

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
                    {paraExcluir.length === 1 ? `Excluir a consulta de ${paraExcluir[0]!.pacienteNome.split(" ")[0]}?` : `Excluir ${plural(paraExcluir.length, "consulta")}?`}
                  </AlertDialog.Title>
                  <AlertDialog.Description className="mt-1 text-sm text-texto-suave">
                    Some da agenda e do calendário. Logo depois, você ainda pode desfazer pela notificação.
                    <span className="mt-2 block text-xs text-texto-apagado">Dica: se o paciente desistiu, prefira marcar como cancelada.</span>
                  </AlertDialog.Description>
                  <div className="mt-6 flex gap-3">
                    <AlertDialog.Cancel className="h-11 flex-1 rounded-xl border border-borda-forte bg-white/3 text-sm font-semibold transition hover:bg-white/6">Cancelar</AlertDialog.Cancel>
                    <AlertDialog.Action onClick={() => excluir(paraExcluir)} className="h-11 flex-1 rounded-xl bg-perigo text-sm font-semibold text-white shadow-lg shadow-perigo/25 transition hover:brightness-110">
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

function Numero({ indice, icone: Icone, cor, rotulo, valor, apoio, carregando }: { indice: number; icone: LucideIcon; cor: string; rotulo: string; valor: string; apoio?: string; carregando: boolean }) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay: 0.05 + indice * 0.05, ease: SUAVE }}
      className="flex items-center gap-3.5 rounded-2xl border border-borda bg-superficie/80 p-4 backdrop-blur-sm"
    >
      <span className={cn("hidden size-11 shrink-0 place-items-center rounded-xl sm:grid", cor)}>
        <Icone className="size-5" />
      </span>
      <span className="min-w-0">
        <span className="block text-[11px] font-semibold tracking-wide text-texto-suave uppercase">{rotulo}</span>
        {carregando ? <span className="mt-1 block h-6 w-12 animate-pulse rounded-md bg-white/5" /> : <span className="block truncate text-xl font-bold tracking-tight tabular-nums">{valor}</span>}
        {apoio && <span className="block truncate text-[11.5px] text-texto-apagado">{apoio}</span>}
      </span>
    </motion.div>
  );
}

function BotaoQuadrado({ rotulo, aoClicar, children }: { rotulo: string; aoClicar: () => void; children: ReactNode }) {
  return (
    <button type="button" onClick={aoClicar} aria-label={rotulo} title={rotulo} className="grid size-10 place-items-center rounded-xl border border-borda-forte bg-white/3 text-texto-suave transition hover:border-ouro/40 hover:text-ouro">
      {children}
    </button>
  );
}
