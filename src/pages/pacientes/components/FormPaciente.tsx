import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { AlertDialog, Dialog } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  BadgeCheck,
  Building2,
  Cake,
  Check,
  CircleAlert,
  CircleCheck,
  Contact,
  Eye,
  Hash,
  Home,
  IdCard,
  LoaderCircle,
  Mail,
  MapPin,
  Mars,
  PencilLine,
  Phone,
  ShieldUser,
  UserRound,
  UserRoundPlus,
  Users,
  Venus,
  X,
  type LucideIcon,
} from "lucide-react";
import { useForm, useWatch } from "react-hook-form";
import { notificar } from "@/utils/notificar";
import { Botao } from "@/components/ui/Botao";
import { Campo } from "@/components/ui/Campo";
import { CampoData } from "@/components/ui/CampoData";
import { CampoTexto } from "@/components/ui/CampoTexto";
import { CAMPOS_ETAPA_PACIENTE, pacienteSchema, type DadosFormPaciente } from "@/schemas/paciente.schema";
import { buscarCep } from "@/services/cep.service";
import { atualizarPaciente, criarPaciente, type DadosPaciente, type Paciente, type Sexo } from "@/services/pacientes.service";
import {
  apenasNumeros,
  dataBrParaIso,
  isoParaDataBr,
  mascaraCep,
  mascaraCpf,
  mascaraRg,
  mascaraTelefone,
  UFS,
} from "@/utils/brasil";
import { cn } from "@/utils/classes";
import { hojeIso } from "@/utils/datas";
import { calcularIdade } from "@/utils/tempo";
import { AvatarPaciente } from "./AvatarPaciente";

const SUAVE = [0.22, 1, 0.36, 1] as const;

const ETAPAS: { rotulo: string; icone: LucideIcon; dica: string }[] = [
  { rotulo: "Pessoal", icone: UserRound, dica: "Quem é o paciente" },
  { rotulo: "Contato", icone: Phone, dica: "Como falar com ele" },
  { rotulo: "Endereço", icone: MapPin, dica: "Digite o CEP e o resto vem sozinho" },
  { rotulo: "Revisão", icone: Eye, dica: "Confira antes de salvar" },
];

const SEXOS: { valor: Sexo; rotulo: string; icone: LucideIcon }[] = [
  { valor: "feminino", rotulo: "Feminino", icone: Venus },
  { valor: "masculino", rotulo: "Masculino", icone: Mars },
  { valor: "outro", rotulo: "Outro", icone: Users },
];

const VAZIO: DadosFormPaciente = {
  nome: "",
  nascimento: "",
  sexo: "feminino",
  cpf: "",
  rg: "",
  ativo: true,
  telefone: "",
  email: "",
  responsavelNome: "",
  responsavelTelefone: "",
  observacoes: "",
  cep: "",
  logradouro: "",
  numero: "",
  complemento: "",
  bairro: "",
  cidade: "",
  uf: "",
};

function paraFormulario(paciente: Paciente | null): DadosFormPaciente {
  if (!paciente) return VAZIO;
  return {
    nome: paciente.nome,
    nascimento: isoParaDataBr(paciente.nascimento),
    sexo: paciente.sexo,
    cpf: paciente.cpf,
    rg: paciente.rg,
    ativo: paciente.ativo,
    telefone: paciente.telefone,
    email: paciente.email,
    responsavelNome: paciente.responsavelNome,
    responsavelTelefone: paciente.responsavelTelefone,
    observacoes: paciente.observacoes,
    ...paciente.endereco,
  };
}

function paraBanco(dados: DadosFormPaciente): DadosPaciente {
  const limpar = (texto: string) => texto.trim().replace(/\s+/g, " ");
  return {
    nome: limpar(dados.nome),
    nascimento: dataBrParaIso(dados.nascimento) ?? "",
    sexo: dados.sexo,
    cpf: dados.cpf,
    rg: limpar(dados.rg),
    ativo: dados.ativo,
    telefone: dados.telefone,
    email: dados.email.trim().toLowerCase(),
    responsavelNome: limpar(dados.responsavelNome),
    responsavelTelefone: dados.responsavelTelefone,
    observacoes: dados.observacoes.trim(),
    endereco: {
      cep: dados.cep,
      logradouro: limpar(dados.logradouro),
      numero: limpar(dados.numero),
      complemento: limpar(dados.complemento),
      bairro: limpar(dados.bairro),
      cidade: limpar(dados.cidade),
      uf: dados.uf.toUpperCase(),
    },
  };
}

type EstadoCep = "parado" | "buscando" | "achou" | "nao-achou" | "sem-conexao";

interface FormPacienteProps {
  aberto: boolean;
  /** null = novo paciente */
  paciente: Paciente | null;
  /** Todos os pacientes (para avisar CPF repetido). */
  todos: Paciente[];
  aoFechar: () => void;
  aoSalvar: (id: string) => void;
}

/** Cadastro/edição de paciente em 4 etapas. */
export function FormPaciente({ aberto, paciente, todos, aoFechar, aoSalvar }: FormPacienteProps) {
  const editando = paciente !== null;
  const [etapa, setEtapa] = useState(0);
  const [sentido, setSentido] = useState(1);
  const [estadoCep, setEstadoCep] = useState<EstadoCep>("parado");
  const [confirmandoDescarte, setConfirmandoDescarte] = useState(false);
  const ultimoCepBuscado = useRef("");

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    setError,
    setFocus,
    trigger,
    getValues,
    formState: { errors, touchedFields, isDirty },
  } = useForm<DadosFormPaciente>({
    resolver: zodResolver(pacienteSchema),
    mode: "onTouched",
    defaultValues: VAZIO,
  });

  useEffect(() => {
    if (!aberto) return;
    reset(paraFormulario(paciente));
    setEtapa(0);
    setSentido(1);
    setEstadoCep(paciente?.endereco.cep ? "achou" : "parado");
    ultimoCepBuscado.current = paciente?.endereco.cep ? apenasNumeros(paciente.endereco.cep) : "";
  }, [aberto, paciente, reset]);

  const valores = useWatch({ control });
  const iso = dataBrParaIso(valores.nascimento ?? "");
  const idade = iso ? calcularIdade(iso) : null;
  const menor = idade !== null && idade < 18;
  const ultima = etapa === ETAPAS.length - 1;

  /* ---------- Máscaras ---------- */
  function comMascara(campo: "cpf" | "rg" | "telefone" | "responsavelTelefone" | "cep", mascara: (valor: string) => string) {
    const registro = register(campo);
    return {
      ...registro,
      onChange(evento: ChangeEvent<HTMLInputElement>) {
        evento.target.value = mascara(evento.target.value);
        return registro.onChange(evento);
      },
    };
  }

  /* ---------- CEP: busca sozinho quando completa os 8 números ---------- */
  const cepDigitado = apenasNumeros(valores.cep ?? "");
  useEffect(() => {
    if (cepDigitado.length !== 8 || cepDigitado === ultimoCepBuscado.current) return;
    ultimoCepBuscado.current = cepDigitado;
    setEstadoCep("buscando");
    let cancelado = false;
    void buscarCep(cepDigitado).then((resultado) => {
      if (cancelado) return;
      if (!resultado.ok) {
        setEstadoCep(resultado.motivo === "nao-encontrado" ? "nao-achou" : "sem-conexao");
        return;
      }
      const opcoes = { shouldValidate: true, shouldDirty: true };
      setValue("logradouro", resultado.endereco.logradouro, opcoes);
      setValue("bairro", resultado.endereco.bairro, opcoes);
      setValue("cidade", resultado.endereco.cidade, opcoes);
      setValue("uf", resultado.endereco.uf, opcoes);
      setEstadoCep("achou");
      setTimeout(() => setFocus(resultado.endereco.logradouro ? "numero" : "logradouro"), 60);
    });
    return () => {
      cancelado = true;
    };
  }, [cepDigitado, setValue, setFocus]);

  /* ---------- CPF repetido ---------- */
  function cpfRepetido(cpf: string): Paciente | undefined {
    const numeros = apenasNumeros(cpf);
    if (numeros.length !== 11) return undefined;
    return todos.find((outro) => outro.id !== paciente?.id && apenasNumeros(outro.cpf) === numeros);
  }
  const repetido = cpfRepetido(valores.cpf ?? "");

  /* ---------- Navegação entre etapas ---------- */
  async function etapaValida(indice: number): Promise<boolean> {
    const campos = CAMPOS_ETAPA_PACIENTE[indice] ?? [];
    const ok = campos.length === 0 || (await trigger(campos));
    if (indice === 0 && repetido) {
      setError("cpf", { message: `Este CPF já é de ${repetido.nome}.` });
      setFocus("cpf");
      return false;
    }
    if (!ok) {
      const primeiro = campos.find((campo) => errors[campo] || getValues(campo) === "");
      if (primeiro) setTimeout(() => setFocus(primeiro), 30);
    }
    return ok;
  }

  async function irPara(destino: number) {
    if (destino === etapa) return;
    if (destino > etapa) {
      // Só avança se as etapas do caminho estiverem certas
      for (let indice = etapa; indice < destino; indice += 1) {
        if (!(await etapaValida(indice))) {
          setSentido(1);
          setEtapa(indice);
          return;
        }
      }
    }
    setSentido(destino > etapa ? 1 : -1);
    setEtapa(destino);
  }

  /* ---------- Salvar ---------- */
  function salvar(dados: DadosFormPaciente) {
    if (cpfRepetido(dados.cpf)) {
      setEtapa(0);
      setError("cpf", { message: `Este CPF já é de ${cpfRepetido(dados.cpf)?.nome}.` });
      return;
    }
    const paraSalvar = paraBanco(dados);
    try {
      if (editando) {
        atualizarPaciente(paciente.id, paraSalvar).catch((erro: unknown) => notificar.falha(erro, "Não consegui salvar o paciente"));
        notificar.sucesso("Ficha atualizada", { descricao: paraSalvar.nome });
        aoSalvar(paciente.id);
      } else {
        const { id, gravacao } = criarPaciente(paraSalvar);
        gravacao.catch((erro: unknown) => notificar.falha(erro, "Não consegui salvar o paciente"));
        notificar.sucesso("Paciente cadastrado", { descricao: `${paraSalvar.nome} já aparece na agenda e na anamnese.` });
        aoSalvar(id);
      }
      aoFechar();
    } catch (erro) {
      notificar.falha(erro, "Não consegui salvar o paciente");
    }
  }

  /** Se algo deu errado em outra etapa, vai até ela e mostra. */
  function aoFalhar(falhas: Partial<Record<keyof DadosFormPaciente, unknown>>) {
    const indice = CAMPOS_ETAPA_PACIENTE.findIndex((campos) => campos.some((campo) => campo in falhas));
    if (indice >= 0 && indice !== etapa) {
      setSentido(indice > etapa ? 1 : -1);
      setEtapa(indice);
    }
    notificar.aviso("Faltou corrigir alguns campos", { descricao: "Levei você até a etapa com problema." });
  }

  function aoEnviar(evento: FormEvent) {
    evento.preventDefault();
    // Enter nas etapas = Próximo. Na revisão (ou editando) = salvar.
    if (!ultima && !editando) {
      void irPara(etapa + 1);
      return;
    }
    void handleSubmit(salvar, aoFalhar)();
  }

  /** Fechar: se mexeu em algo, pergunta antes de jogar fora. */
  function pedirParaFechar() {
    if (isDirty) setConfirmandoDescarte(true);
    else aoFechar();
  }

  const IconeEtapa = ETAPAS[etapa]!.icone;
  const nomeDigitado = (valores.nome ?? "").trim();

  return (
    <Dialog.Root open={aberto} onOpenChange={(valor) => !valor && pedirParaFechar()}>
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
                className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[min(44rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-clip rounded-3xl border border-borda-forte bg-elevado shadow-2xl shadow-black/60"
              >
                <div aria-hidden className="pointer-events-none absolute -top-24 -right-16 size-64 rounded-full bg-ouro/10 blur-3xl" />
                <div aria-hidden className="pointer-events-none absolute -bottom-28 -left-16 size-64 rounded-full bg-ciano/8 blur-3xl" />

                {/* ---------- Cabeçalho ---------- */}
                <div className="relative flex items-center gap-3.5 px-6 pt-5 pb-4">
                  {nomeDigitado.length >= 2 ? (
                    <AvatarPaciente nome={nomeDigitado} />
                  ) : (
                    <span className="grid size-10 place-items-center rounded-xl border border-ouro/30 bg-ouro/12 text-ouro">
                      {editando ? <PencilLine className="size-5" /> : <UserRoundPlus className="size-5" />}
                    </span>
                  )}
                  <div className="min-w-0 flex-1">
                    <Dialog.Title className="truncate text-lg font-semibold tracking-tight">
                      {editando ? `Editar ${paciente.nome.split(" ")[0]}` : nomeDigitado || "Novo paciente"}
                    </Dialog.Title>
                    <p className="truncate text-xs text-texto-suave">
                      Etapa {etapa + 1} de {ETAPAS.length} · {ETAPAS[etapa]!.dica}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={pedirParaFechar}
                    aria-label="Fechar"
                    className="grid size-9 place-items-center rounded-xl border border-borda bg-white/3 text-texto-suave transition hover:bg-white/8 hover:text-texto"
                  >
                    <X className="size-4" />
                  </button>
                </div>

                {/* ---------- Etapas (clique para pular) ---------- */}
                <ol className="relative flex items-center gap-2 px-6 pb-4">
                  {ETAPAS.map((item, indice) => {
                    const Icone = item.icone;
                    const feita = indice < etapa;
                    const atual = indice === etapa;
                    return (
                      <li key={item.rotulo} className="flex flex-1 items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void irPara(indice)}
                          className={cn(
                            "group flex items-center gap-2 rounded-xl py-1 pr-2 text-xs font-semibold transition-colors",
                            atual ? "text-ouro-claro" : feita ? "text-sucesso" : "text-texto-apagado hover:text-texto-suave",
                          )}
                        >
                          <span
                            className={cn(
                              "relative grid size-8 shrink-0 place-items-center rounded-full border transition-all",
                              atual && "border-ouro/60 bg-ouro/15 shadow-[0_0_18px_-4px_rgb(245_196_81/0.7)]",
                              feita && "border-sucesso/40 bg-sucesso/12",
                              !atual && !feita && "border-borda bg-white/3 group-hover:border-borda-forte",
                            )}
                          >
                            {feita ? <Check className="size-4" strokeWidth={3} /> : <Icone className="size-4" />}
                          </span>
                          <span className="hidden sm:inline">{item.rotulo}</span>
                        </button>
                        {indice < ETAPAS.length - 1 && (
                          <span className="relative h-0.5 flex-1 overflow-hidden rounded-full bg-white/6">
                            <motion.span
                              className="absolute inset-y-0 left-0 rounded-full bg-linear-to-r from-sucesso to-ciano"
                              initial={false}
                              animate={{ width: feita ? "100%" : "0%" }}
                              transition={{ duration: 0.4, ease: SUAVE }}
                            />
                          </span>
                        )}
                      </li>
                    );
                  })}
                </ol>

                <div className="h-px bg-borda" />

                <form onSubmit={aoEnviar} noValidate className="relative flex min-h-0 flex-1 flex-col">
                  <div className="barra-fina min-h-0 flex-1 overflow-x-hidden overflow-y-auto px-6 py-5">
                    <AnimatePresence mode="wait" initial={false} custom={sentido}>
                      <motion.div
                        key={etapa}
                        initial={{ opacity: 0, x: sentido * 26 }}
                        animate={{ opacity: 1, x: 0 }}
                        exit={{ opacity: 0, x: sentido * -26 }}
                        transition={{ duration: 0.22, ease: SUAVE }}
                        className="grid gap-x-4 gap-y-3.5 sm:grid-cols-2"
                      >
                        {/* ================= 1. PESSOAL ================= */}
                        {etapa === 0 && (
                          <>
                            <Campo
                              className="sm:col-span-2"
                              rotulo="Nome completo"
                              icone={UserRound}
                              placeholder="Ex.: Maria Aparecida da Silva"
                              autoComplete="off"
                              autoFocus
                              erro={errors.nome?.message}
                              valido={touchedFields.nome}
                              {...register("nome")}
                            />

                            <div>
                              <CampoData
                                rotulo="Data de nascimento"
                                icone={Cake}
                                valor={valores.nascimento ?? ""}
                                erro={errors.nascimento?.message}
                                valido={idade !== null && !errors.nascimento}
                                max={hojeIso()}
                                abrirEm="anos"
                                atalhos={[]}
                                aoMudar={(texto) => setValue("nascimento", texto, { shouldDirty: true, shouldValidate: texto.length === 10 || Boolean(errors.nascimento) })}
                                aoSair={() => void trigger("nascimento")}
                              />
                              <AnimatePresence>
                                {idade !== null && !errors.nascimento && (
                                  <motion.p
                                    initial={{ opacity: 0, y: -4 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    exit={{ opacity: 0 }}
                                    className="mt-1.5 flex items-center gap-1.5 text-[11.5px] text-texto-suave"
                                  >
                                    <span className="font-semibold text-ciano">{idade === 0 ? "Menos de 1 ano" : `${idade} ${idade === 1 ? "ano" : "anos"}`}</span>
                                    {menor && <span className="rounded-full bg-aviso/12 px-2 py-px text-[10.5px] font-semibold text-aviso">Menor de idade</span>}
                                  </motion.p>
                                )}
                              </AnimatePresence>
                            </div>

                            {/* Sexo em botões (mais rápido que uma lista) */}
                            <fieldset>
                              <legend className="mb-1.5 text-[13px] font-medium text-texto-suave">Sexo</legend>
                              <div className="grid h-[clamp(2.6rem,5.6dvh,3rem)] grid-cols-3 gap-1 rounded-xl border border-borda-forte bg-white/3 p-1">
                                {SEXOS.map(({ valor, rotulo, icone: Icone }) => {
                                  const ativo = valores.sexo === valor;
                                  return (
                                    <button
                                      key={valor}
                                      type="button"
                                      aria-pressed={ativo}
                                      onClick={() => setValue("sexo", valor, { shouldDirty: true })}
                                      className={cn(
                                        "relative flex items-center justify-center gap-1.5 rounded-lg text-[12.5px] font-semibold transition-colors",
                                        ativo ? "text-fundo" : "text-texto-suave hover:text-texto",
                                      )}
                                    >
                                      {ativo && (
                                        <motion.span
                                          layoutId="sexo-paciente"
                                          transition={{ duration: 0.22, ease: SUAVE }}
                                          className="absolute inset-0 rounded-lg bg-ouro"
                                        />
                                      )}
                                      <Icone className="relative size-3.5" />
                                      <span className="relative">{rotulo}</span>
                                    </button>
                                  );
                                })}
                              </div>
                            </fieldset>

                            <div>
                              <Campo
                                rotulo="CPF"
                                icone={IdCard}
                                opcional={menor || idade === null}
                                placeholder="000.000.000-00"
                                inputMode="numeric"
                                autoComplete="off"
                                erro={errors.cpf?.message}
                                valido={(valores.cpf ?? "").length === 14 && !errors.cpf && !repetido}
                                {...comMascara("cpf", mascaraCpf)}
                              />
                              {repetido && !errors.cpf && (
                                <p className="mt-1.5 flex items-center gap-1.5 text-[11.5px] text-aviso">
                                  <CircleAlert className="size-3.5" /> Já cadastrado para {repetido.nome}.
                                </p>
                              )}
                            </div>

                            <Campo
                              rotulo="RG"
                              icone={BadgeCheck}
                              opcional
                              placeholder="00.000.000-0"
                              autoComplete="off"
                              erro={errors.rg?.message}
                              valido={(valores.rg ?? "").replace(/\D/g, "").length >= 7 && !errors.rg}
                              {...comMascara("rg", mascaraRg)}
                            />

                            {/* Situação */}
                            <div className="flex items-center justify-between gap-4 rounded-xl border border-borda bg-white/2 px-4 py-3 sm:col-span-2">
                              <div>
                                <p className="text-sm font-semibold">Paciente ativo</p>
                                <p className="text-xs text-texto-suave">Desligue quando ele parar de frequentar a clínica.</p>
                              </div>
                              <button
                                type="button"
                                role="switch"
                                aria-checked={valores.ativo}
                                aria-label="Paciente ativo"
                                onClick={() => setValue("ativo", !valores.ativo, { shouldDirty: true })}
                                className={cn(
                                  "relative h-7 w-12 shrink-0 rounded-full border transition-colors",
                                  valores.ativo ? "border-sucesso/50 bg-sucesso/30" : "border-borda-forte bg-white/6",
                                )}
                              >
                                <motion.span
                                  animate={{ x: valores.ativo ? 22 : 2 }}
                                  transition={{ type: "spring", stiffness: 500, damping: 32 }}
                                  className={cn("absolute top-0.5 left-0 size-5.5 rounded-full shadow", valores.ativo ? "bg-sucesso" : "bg-texto-apagado")}
                                />
                              </button>
                            </div>
                          </>
                        )}

                        {/* ================= 2. CONTATO ================= */}
                        {etapa === 1 && (
                          <>
                            <Campo
                              rotulo="Telefone / WhatsApp"
                              icone={Phone}
                              placeholder="(44) 98411-8855"
                              inputMode="tel"
                              autoComplete="off"
                              autoFocus
                              erro={errors.telefone?.message}
                              valido={touchedFields.telefone}
                              {...comMascara("telefone", mascaraTelefone)}
                            />
                            <Campo
                              rotulo="E-mail"
                              icone={Mail}
                              opcional
                              type="email"
                              placeholder="paciente@email.com"
                              autoComplete="off"
                              erro={errors.email?.message}
                              valido={touchedFields.email && Boolean(valores.email)}
                              {...register("email")}
                            />

                            {/* Responsável: obrigatório para menor de idade */}
                            <div
                              className={cn(
                                "grid gap-x-4 gap-y-3.5 rounded-2xl border p-4 sm:col-span-2 sm:grid-cols-2",
                                menor ? "border-aviso/30 bg-aviso/5" : "border-borda bg-white/2",
                              )}
                            >
                              <div className="flex items-center gap-2 sm:col-span-2">
                                <ShieldUser className={cn("size-4", menor ? "text-aviso" : "text-texto-apagado")} />
                                <p className="text-sm font-semibold">Responsável</p>
                                <span
                                  className={cn(
                                    "rounded-full px-2 py-0.5 text-[10.5px] font-semibold",
                                    menor ? "bg-aviso/15 text-aviso" : "bg-white/6 text-texto-apagado",
                                  )}
                                >
                                  {menor ? `Obrigatório · paciente com ${idade} ${idade === 1 ? "ano" : "anos"}` : "Opcional"}
                                </span>
                              </div>
                              <Campo
                                rotulo="Nome do responsável"
                                icone={Contact}
                                placeholder="Mãe, pai ou responsável legal"
                                autoComplete="off"
                                erro={errors.responsavelNome?.message}
                                {...register("responsavelNome")}
                              />
                              <Campo
                                rotulo="Telefone do responsável"
                                icone={Phone}
                                placeholder="(44) 99999-9999"
                                inputMode="tel"
                                autoComplete="off"
                                erro={errors.responsavelTelefone?.message}
                                {...comMascara("responsavelTelefone", mascaraTelefone)}
                              />
                            </div>

                            <CampoTexto
                              className="sm:col-span-2"
                              rotulo="Observações"
                              opcional
                              rows={3}
                              limite={500}
                              tamanho={(valores.observacoes ?? "").length}
                              maxLength={500}
                              placeholder="Alergias, medicamentos em uso, cuidados especiais..."
                              erro={errors.observacoes?.message}
                              {...register("observacoes")}
                            />
                          </>
                        )}

                        {/* ================= 3. ENDEREÇO ================= */}
                        {etapa === 2 && (
                          <>
                            <div className="sm:col-span-2">
                              <div className="grid gap-x-4 sm:grid-cols-[minmax(0,14rem)_1fr]">
                                <Campo
                                  rotulo="CEP"
                                  icone={MapPin}
                                  opcional
                                  placeholder="00000-000"
                                  inputMode="numeric"
                                  autoComplete="off"
                                  autoFocus
                                  erro={errors.cep?.message}
                                  {...comMascara("cep", mascaraCep)}
                                />
                                <div className="flex items-end pb-3 sm:pb-3.5">
                                  <AnimatePresence mode="wait" initial={false}>
                                    <motion.p
                                      key={estadoCep}
                                      initial={{ opacity: 0, x: -6 }}
                                      animate={{ opacity: 1, x: 0 }}
                                      exit={{ opacity: 0 }}
                                      className={cn(
                                        "flex items-center gap-1.5 text-[12.5px]",
                                        estadoCep === "achou" && "text-sucesso",
                                        estadoCep === "buscando" && "text-ciano",
                                        (estadoCep === "nao-achou" || estadoCep === "sem-conexao") && "text-aviso",
                                        estadoCep === "parado" && "text-texto-apagado",
                                      )}
                                    >
                                      {estadoCep === "buscando" && (
                                        <>
                                          <LoaderCircle className="size-4 animate-spin" /> Buscando endereço...
                                        </>
                                      )}
                                      {estadoCep === "achou" && (
                                        <>
                                          <CircleCheck className="size-4" /> Endereço encontrado
                                        </>
                                      )}
                                      {estadoCep === "nao-achou" && (
                                        <>
                                          <CircleAlert className="size-4" /> CEP não encontrado — preencha à mão
                                        </>
                                      )}
                                      {estadoCep === "sem-conexao" && (
                                        <>
                                          <CircleAlert className="size-4" /> Sem conexão — preencha à mão
                                        </>
                                      )}
                                      {estadoCep === "parado" && "Digite o CEP: rua, bairro e cidade vêm sozinhos."}
                                    </motion.p>
                                  </AnimatePresence>
                                </div>
                              </div>
                            </div>

                            <Campo
                              className="sm:col-span-2"
                              rotulo="Rua / Avenida"
                              icone={Home}
                              placeholder="Rua, avenida, travessa..."
                              autoComplete="off"
                              erro={errors.logradouro?.message}
                              {...register("logradouro")}
                            />
                            <Campo
                              rotulo="Número"
                              icone={Hash}
                              placeholder="Nº ou s/n"
                              autoComplete="off"
                              erro={errors.numero?.message}
                              {...register("numero")}
                            />
                            <Campo
                              rotulo="Complemento"
                              icone={Building2}
                              opcional
                              placeholder="Apto, bloco, casa..."
                              autoComplete="off"
                              erro={errors.complemento?.message}
                              {...register("complemento")}
                            />
                            <Campo
                              rotulo="Bairro"
                              icone={MapPin}
                              placeholder="Bairro"
                              autoComplete="off"
                              erro={errors.bairro?.message}
                              {...register("bairro")}
                            />
                            <div className="grid grid-cols-[minmax(0,1fr)_5.5rem] gap-3">
                              <Campo
                                rotulo="Cidade"
                                icone={Building2}
                                placeholder="Cidade"
                                autoComplete="off"
                                erro={errors.cidade?.message}
                                {...register("cidade")}
                              />
                              <div className="flex flex-col gap-1.5">
                                <label htmlFor="uf-paciente" className="text-[13px] font-medium text-texto-suave">
                                  UF
                                </label>
                                <select
                                  id="uf-paciente"
                                  className={cn(
                                    "h-[clamp(2.6rem,5.6dvh,3rem)] w-full min-w-0 rounded-xl border bg-white/3 px-3 text-[15px] text-texto outline-none focus:border-ciano/70 focus:ring-4 focus:ring-ciano/12",
                                    errors.uf ? "border-perigo/70" : "border-borda-forte",
                                  )}
                                  {...register("uf")}
                                >
                                  <option value="" className="bg-elevado">
                                    —
                                  </option>
                                  {UFS.map((uf) => (
                                    <option key={uf} value={uf} className="bg-elevado">
                                      {uf}
                                    </option>
                                  ))}
                                </select>
                              </div>
                            </div>
                          </>
                        )}

                        {/* ================= 4. REVISÃO ================= */}
                        {etapa === 3 && <Revisao valores={valores as DadosFormPaciente} idade={idade} aoEditar={(indice) => void irPara(indice)} />}
                      </motion.div>
                    </AnimatePresence>
                  </div>

                  {/* ---------- Rodapé ---------- */}
                  <div className="flex items-center justify-between gap-3 border-t border-borda bg-black/15 px-6 py-4">
                    <Botao
                      type="button"
                      variante="secundario"
                      className="h-11 px-4 text-sm"
                      onClick={() => (etapa === 0 ? pedirParaFechar() : void irPara(etapa - 1))}
                    >
                      {etapa === 0 ? (
                        "Cancelar"
                      ) : (
                        <>
                          <ArrowLeft className="size-4" /> Voltar
                        </>
                      )}
                    </Botao>

                    <div className="flex items-center gap-2.5">
                      <span className="hidden items-center gap-1.5 text-[11px] text-texto-apagado md:flex">
                        <IconeEtapa className="size-3.5" />
                        <kbd className="rounded border border-borda bg-white/4 px-1.5 py-px font-sans font-bold">Enter</kbd>
                        {ultima || editando ? "salva" : "avança"}
                      </span>
                      {editando && !ultima && (
                        <Botao type="button" variante="secundario" className="h-11 px-4 text-sm" onClick={() => void irPara(etapa + 1)}>
                          Próximo <ArrowRight className="size-4" />
                        </Botao>
                      )}
                      {ultima || editando ? (
                        // Na revisão o botão já vem focado: Enter salva direto
                        <Botao key={`salvar-${etapa}`} type="submit" autoFocus={ultima} className="h-11 px-5 text-sm">
                          <Check className="size-4" />
                          {editando ? "Salvar alterações" : "Cadastrar paciente"}
                        </Botao>
                      ) : (
                        <Botao type="submit" className="group/proximo h-11 px-5 text-sm">
                          Próximo
                          <ArrowRight className="size-4 transition-transform group-hover/proximo:translate-x-0.5" />
                        </Botao>
                      )}
                    </div>
                  </div>
                </form>

                {/* ---------- Confirmar descarte ---------- */}
                <AlertDialog.Root open={confirmandoDescarte} onOpenChange={setConfirmandoDescarte}>
                  <AlertDialog.Portal>
                    <AlertDialog.Overlay className="fixed inset-0 z-60 bg-black/50" />
                    <AlertDialog.Content className="fixed top-1/2 left-1/2 z-60 w-[min(22rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-borda-forte bg-elevado p-6 shadow-2xl shadow-black/60">
                      <AlertDialog.Title className="text-lg font-semibold tracking-tight">Descartar o que foi digitado?</AlertDialog.Title>
                      <AlertDialog.Description className="mt-1 text-sm text-texto-suave">
                        As informações desta ficha ainda não foram salvas.
                      </AlertDialog.Description>
                      <div className="mt-6 flex gap-3">
                        <AlertDialog.Cancel className="h-11 flex-1 rounded-xl border border-borda-forte bg-white/3 text-sm font-semibold transition hover:bg-white/6">
                          Continuar editando
                        </AlertDialog.Cancel>
                        <AlertDialog.Action
                          onClick={aoFechar}
                          className="h-11 flex-1 rounded-xl bg-perigo text-sm font-semibold text-white transition hover:brightness-110"
                        >
                          Descartar
                        </AlertDialog.Action>
                      </div>
                    </AlertDialog.Content>
                  </AlertDialog.Portal>
                </AlertDialog.Root>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

/* ------------------------------------------------------------------ */
/* Revisão                                                             */
/* ------------------------------------------------------------------ */

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex items-start justify-between gap-4 py-1.5">
      <span className="shrink-0 text-xs text-texto-apagado">{rotulo}</span>
      <span className={cn("min-w-0 text-right text-[13px] wrap-break-word", valor ? "text-texto" : "text-texto-apagado")}>{valor || "—"}</span>
    </div>
  );
}

interface PropriedadesRevisao {
  valores: DadosFormPaciente;
  idade: number | null;
  aoEditar: (etapa: number) => void;
}

function Revisao({ valores, idade, aoEditar }: PropriedadesRevisao) {
  const sexo = SEXOS.find((item) => item.valor === valores.sexo)?.rotulo ?? "";
  const rua = [valores.logradouro, valores.numero].filter(Boolean).join(", ");
  const cidade = [valores.cidade, valores.uf].filter(Boolean).join(" — ");

  const secoes = [
    {
      titulo: "Dados pessoais",
      icone: UserRound,
      etapa: 0,
      linhas: [
        ["Nome", valores.nome],
        ["Nascimento", valores.nascimento ? `${valores.nascimento}${idade !== null ? ` (${idade} anos)` : ""}` : ""],
        ["Sexo", sexo],
        ["CPF", valores.cpf],
        ["RG", valores.rg],
        ["Situação", valores.ativo ? "Ativo" : "Inativo"],
      ],
    },
    {
      titulo: "Contato",
      icone: Phone,
      etapa: 1,
      linhas: [
        ["Telefone", valores.telefone],
        ["E-mail", valores.email],
        ["Responsável", [valores.responsavelNome, valores.responsavelTelefone].filter(Boolean).join(" · ")],
        ["Observações", valores.observacoes],
      ],
    },
    {
      titulo: "Endereço",
      icone: MapPin,
      etapa: 2,
      linhas: [
        ["CEP", valores.cep],
        ["Rua", rua],
        ["Complemento", valores.complemento],
        ["Bairro", valores.bairro],
        ["Cidade", cidade],
      ],
    },
  ] as const;

  return (
    <div className="space-y-3 sm:col-span-2">
      {/* Cartão de apresentação */}
      <div className="flex items-center gap-4 rounded-2xl border border-ouro/20 bg-linear-to-r from-ouro/10 to-transparent p-4">
        <AvatarPaciente nome={valores.nome || "?"} tamanho="g" inativo={!valores.ativo} />
        <div className="min-w-0">
          <p className="truncate text-lg font-bold tracking-tight">{valores.nome}</p>
          <p className="text-sm text-texto-suave">
            {[idade !== null ? `${idade} anos` : null, sexo, valores.telefone].filter(Boolean).join(" · ")}
          </p>
        </div>
      </div>

      {secoes.map((secao) => {
        const Icone = secao.icone;
        return (
          <section key={secao.titulo} className="rounded-2xl border border-borda bg-white/2 px-4 py-3">
            <div className="mb-1 flex items-center justify-between">
              <p className="flex items-center gap-2 text-[11px] font-bold tracking-[0.14em] text-texto-apagado uppercase">
                <Icone className="size-3.5" /> {secao.titulo}
              </p>
              <button
                type="button"
                onClick={() => aoEditar(secao.etapa)}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-ciano transition hover:bg-ciano/10"
              >
                <PencilLine className="size-3.5" /> Editar
              </button>
            </div>
            <div className="divide-y divide-borda">
              {secao.linhas.map(([rotulo, valor]) => (
                <Linha key={rotulo} rotulo={rotulo} valor={valor} />
              ))}
            </div>
          </section>
        );
      })}
    </div>
  );
}