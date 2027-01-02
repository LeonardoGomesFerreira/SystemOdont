import { useMemo } from "react";
import { Link } from "react-router";
import { AnimatePresence, motion } from "motion/react";
import { ArrowRight, BellRing, Cake, CalendarCheck, FileClock, MessageCircle, PartyPopper, Receipt, Send, type LucideIcon } from "lucide-react";
import { emNegociacao, situacaoDe } from "@/constants/orcamentos";
import { useAgendamentos } from "@/stores/agendamentos.store";
import { useConversas } from "@/stores/conversas.store";
import { useLancamentos } from "@/stores/lancamentos.store";
import { useOrcamentos } from "@/stores/orcamentos.store";
import { usePacientes } from "@/stores/pacientes.store";
import { usePerfil } from "@/stores/perfil.store";
import { cn } from "@/utils/classes";
import { dataAmigavel, hojeIso, somarDias } from "@/utils/datas";
import { formatarReais } from "@/utils/dinheiro";
import { plural, primeiroNome } from "@/utils/texto";

const SUAVE = [0.22, 1, 0.36, 1] as const;

/** Até 3 nomes: "Ana, Carlos e Maria" / "Ana, Carlos e mais 2". */
function juntarNomes(nomes: string[]): string {
  const curtos = nomes.map((nome) => primeiroNome(nome) || nome);
  if (curtos.length <= 1) return curtos[0] ?? "";
  if (curtos.length <= 3) return `${curtos.slice(0, -1).join(", ")} e ${curtos.at(-1)}`;
  return `${curtos.slice(0, 2).join(", ")} e mais ${curtos.length - 2}`;
}

interface Alerta {
  id: string;
  icone: LucideIcon;
  /** Classes do quadradinho do ícone. */
  cor: string;
  titulo: string;
  detalhe: string;
  quantidade: number;
  para: string;
  urgente?: boolean;
}

interface Aniversariante {
  id: string;
  nome: string;
  telefone: string;
  /** "AAAA-MM-DD" do aniversário deste ano. */
  dia: string;
}

/**
 * "Fique de olho": entra no lugar dos Primeiros passos quando eles terminam.
 * Junta o que pede atenção na clínica — aniversários, mensagens, consultas a
 * confirmar, orçamentos vencendo e contas a pagar — tudo em tempo real.
 */
export function RadarClinica() {
  const pacientes = usePacientes((estado) => estado.pacientes);
  const agendamentos = useAgendamentos((estado) => estado.agendamentos);
  const naoLidas = useConversas((estado) => estado.naoLidas);
  const orcamentos = useOrcamentos((estado) => estado.orcamentos);
  const lancamentos = useLancamentos((estado) => estado.lancamentos);
  const clinica = usePerfil((estado) => estado.clinica);

  const hoje = hojeIso();

  /* ---------- Aniversários nos próximos 7 dias ---------- */
  const aniversariantes = useMemo<Aniversariante[]>(() => {
    const proximos = new Map(Array.from({ length: 7 }, (_, indice) => {
      const dia = somarDias(hoje, indice);
      return [dia.slice(5), dia] as const;
    }));
    return pacientes
      .filter((paciente) => paciente.ativo && /^\d{4}-\d{2}-\d{2}$/.test(paciente.nascimento))
      .flatMap((paciente) => {
        const dia = proximos.get(paciente.nascimento.slice(5));
        return dia ? [{ id: paciente.id, nome: paciente.nome, telefone: paciente.telefone, dia }] : [];
      })
      .sort((a, b) => a.dia.localeCompare(b.dia) || a.nome.localeCompare(b.nome));
  }, [pacientes, hoje]);
  const deHoje = aniversariantes.filter((item) => item.dia === hoje);
  const daSemana = aniversariantes.filter((item) => item.dia !== hoje);

  /* ---------- Demais pendências ---------- */
  const alertas = useMemo<Alerta[]>(() => {
    const lista: Alerta[] = [];
    const amanha = somarDias(hoje, 1);
    const daqui7 = somarDias(hoje, 7);

    const vencidas = lancamentos.filter((item) => item.tipo === "saida" && !item.pago && item.data < hoje);
    if (vencidas.length) {
      lista.push({
        id: "contas-vencidas",
        icone: Receipt,
        cor: "bg-perigo/12 text-perigo",
        titulo: `${plural(vencidas.length, "conta")} ${vencidas.length === 1 ? "vencida" : "vencidas"}`,
        detalhe: `${formatarReais(vencidas.reduce((soma, item) => soma + item.valorCentavos, 0))} em atraso`,
        quantidade: vencidas.length,
        para: "/financeiro",
        urgente: true,
      });
    }

    if (naoLidas > 0) {
      lista.push({
        id: "mensagens",
        icone: MessageCircle,
        cor: "bg-sucesso/12 text-sucesso",
        titulo: naoLidas === 1 ? "1 mensagem sem resposta" : `${naoLidas} mensagens sem resposta`,
        detalhe: "Pacientes esperando no WhatsApp",
        quantidade: naoLidas,
        para: "/chat",
      });
    }

    const aConfirmar = agendamentos.filter((item) => item.data === amanha && item.status === "agendado");
    if (aConfirmar.length) {
      lista.push({
        id: "confirmar",
        icone: CalendarCheck,
        cor: "bg-ciano/12 text-ciano",
        titulo: `${plural(aConfirmar.length, "consulta")} de amanhã sem confirmar`,
        detalhe: juntarNomes(aConfirmar.map((item) => item.pacienteNome)),
        quantidade: aConfirmar.length,
        para: "/calendario",
      });
    }

    const vencendo = orcamentos.filter((item) => emNegociacao(item.status) && situacaoDe(item.status, item.validade, hoje) !== "vencido" && item.validade && item.validade <= daqui7);
    if (vencendo.length) {
      lista.push({
        id: "orcamentos",
        icone: FileClock,
        cor: "bg-aviso/12 text-aviso",
        titulo: `${plural(vencendo.length, "orçamento")} ${vencendo.length === 1 ? "vence" : "vencem"} em até 7 dias`,
        detalhe: `Vale um lembrete: ${juntarNomes(vencendo.map((item) => item.pacienteNome))}`,
        quantidade: vencendo.length,
        para: "/orcamentos",
      });
    }

    const aVencer = lancamentos.filter((item) => item.tipo === "saida" && !item.pago && item.data >= hoje && item.data <= daqui7);
    if (aVencer.length) {
      const proxima = [...aVencer].sort((a, b) => a.data.localeCompare(b.data))[0]!;
      lista.push({
        id: "contas-semana",
        icone: Receipt,
        cor: "bg-ouro/12 text-ouro",
        titulo: `${plural(aVencer.length, "conta")} para pagar esta semana`,
        detalhe: `${formatarReais(aVencer.reduce((soma, item) => soma + item.valorCentavos, 0))} · a próxima ${dataAmigavel(proxima.data).toLowerCase()}`,
        quantidade: aVencer.length,
        para: "/financeiro",
      });
    }
    return lista;
  }, [agendamentos, hoje, lancamentos, naoLidas, orcamentos]);

  const total = alertas.length + (aniversariantes.length ? 1 : 0);
  const assinatura = clinica?.trim() ? ` Um abraço da equipe ${clinica.trim()}!` : "";

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-2.5">
        <span className="relative grid size-9 shrink-0 place-items-center rounded-xl bg-ouro/12 text-ouro">
          <BellRing className="size-4.5" />
          {alertas.some((alerta) => alerta.urgente) && (
            <span className="absolute -top-0.5 -right-0.5 flex size-2.5">
              <span className="absolute inline-flex size-full animate-ping rounded-full bg-perigo opacity-60" />
              <span className="relative inline-flex size-2.5 rounded-full bg-perigo" />
            </span>
          )}
        </span>
        <div className="min-w-0 flex-1">
          <h3 className="text-sm font-semibold text-texto">Fique de olho</h3>
          <p className="text-xs text-texto-suave">{total ? "O que pede atenção na clínica" : "Nada pendente agora"}</p>
        </div>
        {total > 0 && <span className="rounded-full bg-white/6 px-2 py-0.5 text-[11px] font-bold text-texto-suave tabular-nums">{total}</span>}
      </div>

      <AnimatePresence mode="popLayout" initial={false}>
        {total === 0 ? (
          <motion.div
            key="tudo-em-dia"
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0, scale: 0.96 }}
            transition={{ duration: 0.3, ease: SUAVE }}
            className="grid flex-1 place-items-center gap-3 px-2 py-8 text-center"
          >
            <motion.span
              animate={{ rotate: [0, -10, 10, 0] }}
              transition={{ duration: 1.4, repeat: Infinity, repeatDelay: 3.5, ease: "easeInOut" }}
              className="grid size-14 place-items-center rounded-2xl bg-sucesso/12 text-sucesso"
            >
              <PartyPopper className="size-6" />
            </motion.span>
            <div>
              <p className="text-sm font-semibold text-texto">Tudo em dia!</p>
              <p className="mt-0.5 text-xs text-texto-suave">Sem contas atrasadas, mensagens esperando ou consultas a confirmar. Aproveite o dia.</p>
            </div>
          </motion.div>
        ) : (
          <motion.ul key="lista" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="mt-3 space-y-1">
            {/* Aniversários: hoje com atalho para parabenizar no WhatsApp */}
            {aniversariantes.length > 0 && (
              <motion.li layout initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3, ease: SUAVE }} className="rounded-2xl border border-ouro/20 bg-ouro/6 p-2.5">
                <div className="flex items-start gap-3">
                  <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-ouro/15 text-ouro">
                    <Cake className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block text-[13px] font-semibold text-texto">
                      {deHoje.length ? (deHoje.length === 1 ? "Aniversário hoje 🎉" : `${deHoje.length} aniversários hoje 🎉`) : "Aniversários na semana"}
                    </span>
                    <span className="block truncate text-xs text-texto-suave">
                      {deHoje.length
                        ? juntarNomes(deHoje.map((item) => item.nome))
                        : daSemana
                            .slice(0, 3)
                            .map((item) => `${primeiroNome(item.nome) || item.nome} (${dataAmigavel(item.dia).toLowerCase()})`)
                            .join(" · ")}
                    </span>
                  </span>
                </div>
                {deHoje.length > 0 && (
                  <div className="mt-2 flex flex-wrap gap-1.5 pl-11">
                    {deHoje.slice(0, 3).map((pessoa) => (
                      <Link
                        key={pessoa.id}
                        to={`/chat?paciente=${encodeURIComponent(pessoa.id)}&texto=${encodeURIComponent(`Feliz aniversário, ${primeiroNome(pessoa.nome) || pessoa.nome}! 🎉 Desejamos um ano cheio de saúde e muitos sorrisos.${assinatura}`)}`}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-ouro/30 bg-superficie/70 px-2.5 py-1 text-[11.5px] font-semibold text-ouro-claro transition hover:border-ouro/60 hover:bg-ouro/10"
                      >
                        <Send className="size-3" /> Parabenizar {primeiroNome(pessoa.nome) || pessoa.nome}
                      </Link>
                    ))}
                    {daSemana.length > 0 && <span className="self-center text-[11px] text-texto-apagado">+ {plural(daSemana.length, "aniversário")} na semana</span>}
                  </div>
                )}
              </motion.li>
            )}

            {alertas.map((alerta, indice) => (
              <motion.li key={alerta.id} layout initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} transition={{ duration: 0.3, delay: 0.05 * indice, ease: SUAVE }}>
                <Link
                  to={alerta.para}
                  className={cn(
                    "group flex items-center gap-3 rounded-2xl border p-2.5 transition",
                    alerta.urgente ? "border-perigo/25 bg-perigo/6 hover:border-perigo/45" : "border-transparent hover:border-borda hover:bg-white/4",
                  )}
                >
                  <span className={cn("grid size-8 shrink-0 place-items-center rounded-xl", alerta.cor)}>
                    <alerta.icone className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cn("block truncate text-[13px] font-semibold", alerta.urgente ? "text-perigo" : "text-texto")}>{alerta.titulo}</span>
                    <span className="block truncate text-xs text-texto-suave">{alerta.detalhe}</span>
                  </span>
                  <ArrowRight className="size-4 shrink-0 text-texto-apagado transition group-hover:translate-x-0.5 group-hover:text-texto" />
                </Link>
              </motion.li>
            ))}
          </motion.ul>
        )}
      </AnimatePresence>
    </div>
  );
}