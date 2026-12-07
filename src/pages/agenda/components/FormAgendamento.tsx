import { useEffect, useMemo, useState, type ChangeEvent, type FormEvent } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Dialog } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import {
  CalendarCheck,
  CalendarPlus,
  Check,
  CircleAlert,
  Clock,
  Repeat,
  Sparkles,
  Stethoscope,
  X,
} from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { notificar } from "@/utils/notificar";
import { Botao } from "@/components/ui/Botao";
import { Campo } from "@/components/ui/Campo";
import { CampoData } from "@/components/ui/CampoData";
import { CampoDuracao } from "@/components/ui/CampoDuracao";
import { CampoTexto } from "@/components/ui/CampoTexto";
import { agendamentoSchema, type DadosFormAgendamento } from "@/schemas/agendamento.schema";
import {
  atualizarAgendamento,
  criarAgendamento,
  type Agendamento,
  type DadosAgendamento,
  type ServicoAgendado,
} from "@/services/agendamentos.service";
import type { Paciente } from "@/services/pacientes.service";
import type { Servico } from "@/services/servicos.service";
import { dataBrParaIso, isoParaDataBr } from "@/utils/brasil";
import { cn } from "@/utils/classes";
import { dataPorExtenso, hojeIso, horaParaMinutos, mascaraHora, minutosAgora, minutosParaHora, somarDias } from "@/utils/datas";
import { formatarReais } from "@/utils/dinheiro";
import { formatarDuracao } from "@/utils/tempo";
import { SeletorPaciente } from "./SeletorPaciente";
import { SeletorServicos } from "./SeletorServicos";
import { ORDEM_STATUS, STATUS } from "./StatusAgendamento";

const SUAVE = [0.22, 1, 0.36, 1] as const;

/** Horário de atendimento usado nas sugestões de horário livre. */
export const EXPEDIENTE = { inicio: 8 * 60, fim: 18 * 60, intervalo: 30 };

/** Duas consultas se sobrepõem? */
function sobrepoe(inicioA: number, duracaoA: number, inicioB: number, duracaoB: number): boolean {
  return inicioA < inicioB + duracaoB && inicioB < inicioA + duracaoA;
}

export type ModoFormAgendamento = "novo" | "editar" | "remarcar";

interface FormAgendamentoProps {
  aberto: boolean;
  modo: ModoFormAgendamento;
  agendamento: Agendamento | null;
  /** Ao abrir "novo" a partir de um horário vazio da agenda. */
  sugestao?: { data: string; hora?: string } | null;
  pacientes: Paciente[];
  servicos: Servico[];
  agendamentos: Agendamento[];
  aoFechar: () => void;
  aoSalvar: (id: string, data: string) => void;
}

export function FormAgendamento({
  aberto,
  modo,
  agendamento,
  sugestao,
  pacientes,
  servicos,
  agendamentos,
  aoFechar,
  aoSalvar,
}: FormAgendamentoProps) {
  const [duracaoManual, setDuracaoManual] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    setError,
    trigger,
    formState: { errors, isSubmitting },
  } = useForm<DadosFormAgendamento>({
    resolver: zodResolver(agendamentoSchema),
    mode: "onTouched",
    defaultValues: {
      pacienteId: "",
      servicoIds: [],
      data: "",
      hora: "",
      duracao: "30",
      status: "agendado",
      observacoes: "",
    },
  });

  useEffect(() => {
    if (!aberto) return;
    if (agendamento) {
      setDuracaoManual(true);
      reset({
        pacienteId: agendamento.pacienteId,
        servicoIds: agendamento.servicos.map((servico) => servico.id).filter(Boolean),
        data: isoParaDataBr(agendamento.data),
        hora: agendamento.hora,
        duracao: String(agendamento.duracaoMinutos),
        status: modo === "remarcar" ? "agendado" : agendamento.status,
        observacoes: agendamento.observacoes,
      });
    } else {
      setDuracaoManual(false);
      reset({
        pacienteId: "",
        servicoIds: [],
        data: isoParaDataBr(sugestao?.data ?? hojeIso()),
        hora: sugestao?.hora ?? "",
        duracao: "30",
        status: "agendado",
        observacoes: "",
      });
    }
  }, [aberto, agendamento, modo, sugestao, reset]);

  const valores = useWatch({ control });
  const servicoIds = valores.servicoIds ?? [];
  const dataIso = dataBrParaIso(valores.data ?? "");
  const duracao = Number(valores.duracao) || 30;

  const escolhidos = servicos.filter((servico) => servicoIds.includes(servico.id));
  // Serviços antigos que já não existem mais (ex.: foram excluídos) continuam na consulta
  const antigos = (agendamento?.servicos ?? []).filter((servico) => !servico.id || !servicos.some((atual) => atual.id === servico.id));
  const total = escolhidos.reduce((soma, servico) => soma + servico.valorCentavos, 0) + antigos.reduce((soma, servico) => soma + servico.valorCentavos, 0);
  const duracaoSomada = escolhidos.reduce((soma, servico) => soma + (servico.duracaoMinutos ?? 0), 0);

  // A duração acompanha os serviços, até a pessoa mudar à mão
  useEffect(() => {
    if (!duracaoManual && duracaoSomada > 0) setValue("duracao", String(duracaoSomada));
  }, [duracaoSomada, duracaoManual, setValue]);

  /* ---------- Horários do dia escolhido ---------- */
  const doDia = useMemo(
    () =>
      agendamentos.filter((item) => item.data === dataIso && item.id !== agendamento?.id && item.status !== "cancelado" && item.status !== "faltou"),
    [agendamentos, dataIso, agendamento?.id],
  );

  const horariosLivres = useMemo(() => {
    if (!dataIso) return [];
    const agora = dataIso === hojeIso() ? minutosAgora() : -1;
    const livres: string[] = [];
    for (let inicio = EXPEDIENTE.inicio; inicio + duracao <= EXPEDIENTE.fim; inicio += EXPEDIENTE.intervalo) {
      if (inicio <= agora) continue;
      const ocupado = doDia.some((item) => sobrepoe(inicio, duracao, horaParaMinutos(item.hora), item.duracaoMinutos));
      if (!ocupado) livres.push(minutosParaHora(inicio));
    }
    return livres;
  }, [dataIso, doDia, duracao]);

  const conflitos = useMemo(() => {
    if (!valores.hora || valores.hora.length !== 5) return [];
    const inicio = horaParaMinutos(valores.hora);
    return doDia.filter((item) => sobrepoe(inicio, duracao, horaParaMinutos(item.hora), item.duracaoMinutos));
  }, [doDia, valores.hora, duracao]);

  const noPassado = dataIso !== null && (dataIso < hojeIso() || (dataIso === hojeIso() && valores.hora?.length === 5 && horaParaMinutos(valores.hora) < minutosAgora()));
  const foraDoExpediente =
    valores.hora?.length === 5 && (horaParaMinutos(valores.hora) < EXPEDIENTE.inicio || horaParaMinutos(valores.hora) + duracao > EXPEDIENTE.fim);

  /* ---------- Quantas consultas cada dia tem (bolinhas no calendário) ---------- */
  const consultasPorDia = useMemo(() => {
    const contagem: Record<string, number> = {};
    for (const item of agendamentos) {
      if (item.id === agendamento?.id || item.status === "cancelado" || item.status === "faltou") continue;
      contagem[item.data] = (contagem[item.data] ?? 0) + 1;
    }
    return contagem;
  }, [agendamentos, agendamento?.id]);

  function comMascara(campo: "hora", mascara: (valor: string) => string) {
    const registro = register(campo);
    return {
      ...registro,
      onChange(evento: ChangeEvent<HTMLInputElement>) {
        evento.target.value = mascara(evento.target.value);
        return registro.onChange(evento);
      },
    };
  }

  /* ---------- Salvar ---------- */
  function salvar(dados: DadosFormAgendamento) {
    if (escolhidos.length + antigos.length === 0) {
      setError("servicoIds", { message: "Escolha pelo menos um procedimento." });
      notificar.aviso("Escolha pelo menos um procedimento", { descricao: "Clique em Procedimentos e marque um ou mais." });
      return;
    }
    const paciente = pacientes.find((item) => item.id === dados.pacienteId);
    const servicosAgendados: ServicoAgendado[] = [
      ...antigos,
      ...escolhidos.map((servico) => ({
        id: servico.id,
        nome: servico.nome,
        valorCentavos: servico.valorCentavos,
        duracaoMinutos: servico.duracaoMinutos,
      })),
    ];
    const data = dataBrParaIso(dados.data) ?? hojeIso();
    const mudouHorario = agendamento !== null && (agendamento.data !== data || agendamento.hora !== dados.hora);

    const paraSalvar: DadosAgendamento = {
      pacienteId: dados.pacienteId,
      pacienteNome: paciente?.nome ?? agendamento?.pacienteNome ?? "Paciente",
      pacienteTelefone: paciente?.telefone ?? agendamento?.pacienteTelefone ?? "",
      servicos: servicosAgendados,
      data,
      hora: dados.hora,
      duracaoMinutos: Number(dados.duracao),
      status: dados.status,
      observacoes: dados.observacoes.trim(),
      remarcacoes: (agendamento?.remarcacoes ?? 0) + (mudouHorario ? 1 : 0),
    };

    const quando = `${dataPorExtenso(data)} às ${dados.hora}`;
    try {
      if (agendamento) {
        atualizarAgendamento(agendamento.id, paraSalvar).catch((erro: unknown) => notificar.falha(erro, "Não consegui salvar o agendamento"));
        notificar.sucesso(modo === "remarcar" ? "Consulta remarcada" : "Agendamento atualizado", { descricao: `${paraSalvar.pacienteNome} · ${quando}`, icone: CalendarCheck });
        aoSalvar(agendamento.id, data);
      } else {
        const { id, gravacao } = criarAgendamento(paraSalvar);
        gravacao.catch((erro: unknown) => notificar.falha(erro, "Não consegui salvar o agendamento"));
        notificar.sucesso("Consulta agendada", { descricao: `${paraSalvar.pacienteNome} · ${quando}`, icone: CalendarCheck });
        aoSalvar(id, data);
      }
      aoFechar();
    } catch (erro) {
      notificar.falha(erro, "Não consegui salvar o agendamento");
    }
  }

  function aoEnviar(evento: FormEvent) {
    evento.preventDefault();
    void handleSubmit(salvar, () => notificar.aviso("Faltou preencher alguns campos", { descricao: "Confira os campos marcados em vermelho." }))();
  }

  const titulo = modo === "remarcar" ? "Remarcar consulta" : modo === "editar" ? "Editar agendamento" : "Novo agendamento";
  const IconeTitulo = modo === "remarcar" ? Repeat : CalendarPlus;
  const atalhosData = [
    { rotulo: "Hoje", data: hojeIso() },
    { rotulo: "Amanhã", data: somarDias(hojeIso(), 1) },
    { rotulo: "+7 dias", data: somarDias(dataIso ?? hojeIso(), 7) },
  ];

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
                className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm"
              />
            </Dialog.Overlay>
            <Dialog.Content asChild aria-describedby={undefined}>
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 14 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97, y: 8 }}
                transition={{ duration: 0.24, ease: SUAVE }}
                className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[min(46rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-clip rounded-3xl border border-borda-forte bg-elevado shadow-2xl shadow-black/60"
              >
                <div aria-hidden className="pointer-events-none absolute -top-24 -right-16 size-64 rounded-full bg-ouro/10 blur-3xl" />

                {/* Cabeçalho */}
                <div className="relative flex items-center gap-3 border-b border-borda px-6 py-4">
                  <span
                    className={cn(
                      "grid size-10 place-items-center rounded-2xl border",
                      modo === "remarcar" ? "border-aviso/30 bg-aviso/12 text-aviso" : "border-ouro/30 bg-ouro/12 text-ouro",
                    )}
                  >
                    <IconeTitulo className="size-5" />
                  </span>
                  <div className="min-w-0 flex-1">
                    <Dialog.Title className="text-lg font-semibold tracking-tight">{titulo}</Dialog.Title>
                    <p className="truncate text-xs text-texto-suave">
                      {modo === "remarcar" ? "Escolha a nova data e o novo horário." : "Paciente, procedimentos, dia e hora."}
                    </p>
                  </div>
                  <Dialog.Close
                    aria-label="Fechar"
                    className="grid size-9 place-items-center rounded-xl border border-borda bg-white/3 text-texto-suave transition hover:bg-white/8 hover:text-texto"
                  >
                    <X className="size-4" />
                  </Dialog.Close>
                </div>

                <form onSubmit={aoEnviar} noValidate className="relative flex min-h-0 flex-1 flex-col">
                  <div className="barra-fina min-h-0 flex-1 space-y-5 overflow-y-auto px-6 py-5">
                    {/* 1. Paciente */}
                    <SeletorPaciente
                      pacientes={pacientes}
                      valor={valores.pacienteId ?? ""}
                      travado={modo === "remarcar"}
                      erro={errors.pacienteId?.message}
                      aoEscolher={(paciente) => setValue("pacienteId", paciente?.id ?? "", { shouldValidate: Boolean(paciente), shouldDirty: true })}
                    />

                    {/* 2. Procedimentos (escondido na remarcação para ir direto ao ponto) */}
                    {modo !== "remarcar" && (
                      <section>
                        <SeletorServicos
                          servicos={servicos}
                          valor={servicoIds}
                          erro={errors.servicoIds?.message}
                          aoMudar={(ids) => setValue("servicoIds", ids, { shouldValidate: true, shouldDirty: true })}
                        />
                        {antigos.length > 0 && (
                          <p className="mt-1.5 text-[11.5px] text-texto-apagado">
                            Também na consulta: {antigos.map((servico) => servico.nome).join(", ")}
                          </p>
                        )}
                      </section>
                    )}

                    {/* 3. Quando */}
                    <section className="grid grid-cols-1 gap-x-4 gap-y-3 sm:grid-cols-2">
                      <div className="min-w-0">
                        <CampoData
                          rotulo="Data"
                          valor={valores.data ?? ""}
                          autoFocus={modo === "remarcar"}
                          erro={errors.data?.message}
                          marcados={consultasPorDia}
                          aoMudar={(texto) => setValue("data", texto, { shouldDirty: true, shouldValidate: texto.length === 10 || Boolean(errors.data) })}
                          aoSair={() => void trigger("data")}
                        />
                        <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                          {atalhosData.map((atalho) => (
                            <button
                              key={atalho.rotulo}
                              type="button"
                              onClick={() => setValue("data", isoParaDataBr(atalho.data), { shouldValidate: true })}
                              className={cn(
                                "rounded-full border px-2.5 py-0.5 text-[11.5px] font-semibold transition",
                                dataIso === atalho.data && atalho.rotulo !== "+7 dias"
                                  ? "border-ouro/50 bg-ouro/12 text-ouro-claro"
                                  : "border-borda text-texto-suave hover:border-borda-forte hover:text-texto",
                              )}
                            >
                              {atalho.rotulo}
                            </button>
                          ))}
                          {dataIso && <span className="text-[11.5px] text-texto-apagado first-letter:uppercase">{dataPorExtenso(dataIso)}</span>}
                        </div>
                      </div>

                      <Campo
                        rotulo="Horário"
                        icone={Clock}
                        placeholder="Ex.: 14:30"
                        inputMode="numeric"
                        autoComplete="off"
                        erro={errors.hora?.message}
                        {...comMascara("hora", mascaraHora)}
                      />

                      {/* Horários livres do dia */}
                      {dataIso && (
                        <div className="sm:col-span-2">
                          <p className="mb-1.5 flex items-center gap-1.5 text-[12px] font-medium text-texto-suave">
                            <Sparkles className="size-3.5 text-ciano" />
                            Horários livres{duracao ? ` para ${formatarDuracao(duracao)}` : ""}
                            <span className="text-texto-apagado">· {doDia.length} {doDia.length === 1 ? "consulta" : "consultas"} neste dia</span>
                          </p>
                          {horariosLivres.length === 0 ? (
                            <p className="rounded-xl border border-dashed border-borda px-3 py-2 text-xs text-texto-apagado">
                              Nenhum horário livre entre {minutosParaHora(EXPEDIENTE.inicio)} e {minutosParaHora(EXPEDIENTE.fim)} — digite um horário à mão.
                            </p>
                          ) : (
                            <div className="flex flex-wrap gap-1.5">
                              {horariosLivres.map((hora) => (
                                <button
                                  key={hora}
                                  type="button"
                                  onClick={() => setValue("hora", hora, { shouldValidate: true })}
                                  className={cn(
                                    "rounded-lg border px-2.5 py-1 text-xs font-semibold tabular-nums transition",
                                    valores.hora === hora
                                      ? "border-ciano/60 bg-ciano/15 text-ciano shadow-[0_0_14px_-4px_rgb(34_211_238/0.6)]"
                                      : "border-borda bg-white/3 text-texto-suave hover:border-ciano/40 hover:text-ciano",
                                  )}
                                >
                                  {hora}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Avisos (não impedem de salvar) */}
                      <AnimatePresence>
                        {(conflitos.length > 0 || noPassado || foraDoExpediente) && (
                          <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: "auto" }}
                            exit={{ opacity: 0, height: 0 }}
                            className="space-y-1.5 overflow-hidden sm:col-span-2"
                          >
                            {conflitos.map((item) => (
                              <p key={item.id} className="flex items-center gap-2 rounded-xl border border-aviso/30 bg-aviso/8 px-3 py-2 text-[12.5px] text-aviso">
                                <CircleAlert className="size-4 shrink-0" />
                                Choca com {item.pacienteNome.split(" ")[0]} às {item.hora} ({formatarDuracao(item.duracaoMinutos)}).
                              </p>
                            ))}
                            {noPassado && (
                              <p className="flex items-center gap-2 rounded-xl border border-borda-forte bg-white/3 px-3 py-2 text-[12.5px] text-texto-suave">
                                <CircleAlert className="size-4 shrink-0" /> Esse horário já passou — tudo bem se for um registro de algo que já aconteceu.
                              </p>
                            )}
                            {foraDoExpediente && !noPassado && (
                              <p className="flex items-center gap-2 rounded-xl border border-borda-forte bg-white/3 px-3 py-2 text-[12.5px] text-texto-suave">
                                <CircleAlert className="size-4 shrink-0" /> Fora do horário de atendimento ({minutosParaHora(EXPEDIENTE.inicio)}–{minutosParaHora(EXPEDIENTE.fim)}).
                              </p>
                            )}
                          </motion.div>
                        )}
                      </AnimatePresence>

                      <div className="sm:col-span-2">
                        <CampoDuracao
                          rotulo="Duração da consulta"
                          valor={duracao}
                          erro={errors.duracao?.message}
                          aoMudar={(minutos) => {
                            setDuracaoManual(true);
                            setValue("duracao", minutos ? String(minutos) : "", { shouldValidate: true });
                          }}
                        />
                      </div>
                    </section>

                    {/* 4. Status (não aparece em agendamento novo: começa como "Agendado") */}
                    {modo === "editar" && (
                      <fieldset>
                        <legend className="mb-1.5 text-[13px] font-medium text-texto-suave">Status</legend>
                        <div className="grid grid-cols-2 gap-1.5 sm:grid-cols-5">
                          {ORDEM_STATUS.map((opcao) => {
                            const config = STATUS[opcao];
                            const Icone = config.icone;
                            const ativo = valores.status === opcao;
                            return (
                              <button
                                key={opcao}
                                type="button"
                                aria-pressed={ativo}
                                onClick={() => setValue("status", opcao, { shouldDirty: true })}
                                className={cn(
                                  "flex items-center justify-center gap-1.5 rounded-xl border px-2 py-2 text-xs font-semibold transition",
                                  ativo ? config.pilula : "border-borda bg-white/2 text-texto-apagado hover:text-texto",
                                )}
                              >
                                <Icone className="size-3.5" /> {config.rotulo}
                              </button>
                            );
                          })}
                        </div>
                      </fieldset>
                    )}

                    <CampoTexto
                      rotulo="Observações"
                      opcional
                      rows={2}
                      limite={500}
                      tamanho={(valores.observacoes ?? "").length}
                      maxLength={500}
                      placeholder="Ex.: trazer exames, paciente ansioso, preferir manhã..."
                      erro={errors.observacoes?.message}
                      {...register("observacoes")}
                    />
                  </div>

                  {/* Rodapé com o resumo */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-borda bg-black/15 px-6 py-4">
                    <div className="flex min-w-0 items-center gap-3">
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ouro/12 text-ouro">
                        <Stethoscope className="size-4.5" />
                      </span>
                      <div className="min-w-0">
                        <p className="text-lg leading-tight font-bold text-ouro-claro tabular-nums">{formatarReais(total)}</p>
                        <p className="truncate text-[11.5px] text-texto-apagado">
                          {escolhidos.length + antigos.length} {escolhidos.length + antigos.length === 1 ? "procedimento" : "procedimentos"} ·{" "}
                          {formatarDuracao(duracao)}
                          {valores.hora?.length === 5 && ` · ${valores.hora}–${minutosParaHora(horaParaMinutos(valores.hora) + duracao)}`}
                        </p>
                      </div>
                    </div>
                    <div className="flex gap-2.5">
                      <Botao type="button" variante="secundario" className="h-11 px-4 text-sm" onClick={aoFechar}>
                        Cancelar
                      </Botao>
                      <Botao type="submit" carregando={isSubmitting} className="h-11 px-5 text-sm">
                        <Check className="size-4" />
                        {modo === "remarcar" ? "Confirmar remarcação" : modo === "editar" ? "Salvar" : "Agendar"}
                      </Botao>
                    </div>
                  </div>
                </form>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}