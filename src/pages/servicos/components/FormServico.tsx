import { useEffect, useState, type ChangeEvent } from "react";
import { zodResolver } from "@hookform/resolvers/zod";
import { Dialog, Popover } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import { Banknote, Check, Lightbulb, PencilLine, Plus, Stethoscope, Tag, X } from "lucide-react";
import { IconeDente } from "@/components/ui/IconeDente";
import { NOME_GRUPO } from "@/constants/odontograma";
import { useForm, useWatch } from "react-hook-form";
import { notificar } from "@/utils/notificar";
import { Botao } from "@/components/ui/Botao";
import { CaixaSelecao } from "@/components/ui/CaixaSelecao";
import { Campo } from "@/components/ui/Campo";
import { CampoDuracao } from "@/components/ui/CampoDuracao";
import { CampoTexto } from "@/components/ui/CampoTexto";
import { servicoSchema, type DadosFormServico } from "@/schemas/servico.schema";
import { atualizarServico, criarServico, type DadosServico, type Servico } from "@/services/servicos.service";
import { cn } from "@/utils/classes";
import { centavosDoTexto, formatarReais, mascaraReais, textoDosCentavos } from "@/utils/dinheiro";
import { formatarDuracao } from "@/utils/tempo";

const SUAVE = [0.22, 1, 0.36, 1] as const;

/** Exemplos de categoria (aparecem no botão "Ver exemplos"). Dá para digitar qualquer outra. */
export const CATEGORIAS_EXEMPLO: { nome: string; exemplo: string }[] = [
  { nome: "Clínico geral", exemplo: "Restauração, consulta" },
  { nome: "Prevenção", exemplo: "Limpeza, flúor, selante" },
  { nome: "Estética", exemplo: "Clareamento, facetas" },
  { nome: "Ortodontia", exemplo: "Aparelho, manutenção" },
  { nome: "Endodontia", exemplo: "Tratamento de canal" },
  { nome: "Periodontia", exemplo: "Gengiva, raspagem" },
  { nome: "Cirurgia", exemplo: "Extração, siso" },
  { nome: "Prótese", exemplo: "Coroa, ponte, dentadura" },
  { nome: "Implante", exemplo: "Implante, enxerto" },
  { nome: "Odontopediatria", exemplo: "Atendimento infantil" },
];

const VAZIO: DadosFormServico = { nome: "", valor: "", categoria: "", duracao: "", descricao: "", dentes: "todos" };

/** Para quais dentes: o odontograma sugere o serviço certo para cada dente. */
const OPCOES_DENTES: { valor: DadosFormServico["dentes"]; rotulo: string; dica: string }[] = [
  { valor: "todos", rotulo: "Todos os dentes", dica: "Qualquer dente ou boca toda" },
  { valor: "anteriores", rotulo: NOME_GRUPO.anteriores.plural, dica: NOME_GRUPO.anteriores.dentes },
  { valor: "posteriores", rotulo: NOME_GRUPO.posteriores.plural, dica: NOME_GRUPO.posteriores.dentes },
];

function paraFormulario(servico: Servico | null): DadosFormServico {
  if (!servico) return VAZIO;
  return {
    nome: servico.nome,
    valor: textoDosCentavos(servico.valorCentavos),
    categoria: servico.categoria,
    duracao: servico.duracaoMinutos ? String(servico.duracaoMinutos) : "",
    descricao: servico.descricao,
    dentes: servico.dentes,
  };
}

function paraBanco(dados: DadosFormServico): DadosServico {
  return {
    nome: dados.nome.trim().replace(/\s+/g, " "),
    valorCentavos: centavosDoTexto(dados.valor),
    categoria: dados.categoria.trim(),
    duracaoMinutos: dados.duracao ? Number(dados.duracao) : null,
    descricao: dados.descricao.trim(),
    dentes: dados.dentes,
  };
}

interface FormServicoProps {
  aberto: boolean;
  /** null = novo serviço; um serviço = editar (ou duplicar, com `duplicando`). */
  servico: Servico | null;
  duplicando?: boolean;
  /** Categorias que a clínica já usa (aparecem primeiro nas sugestões). */
  categoriasEmUso: string[];
  aoFechar: () => void;
  /** Avisado depois de salvar, com o id (para destacar a linha). */
  aoSalvar: (id: string) => void;
}

/** Janela de cadastro/edição de serviço. */
export function FormServico({ aberto, servico, duplicando = false, categoriasEmUso, aoFechar, aoSalvar }: FormServicoProps) {
  const editando = servico !== null && !duplicando;
  const [cadastrarOutro, setCadastrarOutro] = useState(false);

  const {
    register,
    control,
    handleSubmit,
    reset,
    setValue,
    setFocus,
    formState: { errors, touchedFields, isSubmitting },
  } = useForm<DadosFormServico>({
    resolver: zodResolver(servicoSchema),
    mode: "onTouched",
    defaultValues: VAZIO,
  });

  // Sempre que abrir, carrega os dados certos (vazio, editar ou duplicar)
  useEffect(() => {
    if (!aberto) return;
    const dados = paraFormulario(servico);
    reset(duplicando ? { ...dados, nome: `${dados.nome} (cópia)` } : dados);
  }, [aberto, servico, duplicando, reset]);

  const [nome, valor, categoria, duracao, descricao, dentes] = useWatch({
    control,
    name: ["nome", "valor", "categoria", "duracao", "descricao", "dentes"],
  });

  const [exemplosAbertos, setExemplosAbertos] = useState(false);
  // As que a clínica já usa aparecem primeiro, sem repetir os exemplos
  const jaUsadas = categoriasEmUso.filter(
    (usada) => !CATEGORIAS_EXEMPLO.some((exemplo) => exemplo.nome.toLowerCase() === usada.toLowerCase()),
  );

  function escolherCategoria(nomeCategoria: string) {
    setValue("categoria", nomeCategoria, { shouldValidate: true, shouldTouch: true });
    setExemplosAbertos(false);
  }

  const registroValor = register("valor");
  function aoDigitarValor(evento: ChangeEvent<HTMLInputElement>) {
    evento.target.value = mascaraReais(evento.target.value);
    return registroValor.onChange(evento);
  }

  function salvar(dados: DadosFormServico) {
    const paraSalvar = paraBanco(dados);
    try {
      if (editando) {
        atualizarServico(servico.id, paraSalvar).catch((erro: unknown) => notificar.falha(erro, "Não consegui salvar o serviço"));
        notificar.sucesso("Serviço atualizado", { descricao: paraSalvar.nome });
        aoSalvar(servico.id);
        aoFechar();
        return;
      }

      const { id, gravacao } = criarServico(paraSalvar);
      gravacao.catch((erro: unknown) => notificar.falha(erro, "Não consegui salvar o serviço"));
      notificar.sucesso("Serviço cadastrado", { descricao: paraSalvar.nome });
      aoSalvar(id);

      if (cadastrarOutro) {
        // Mantém a categoria e a duração: quem cadastra vários costuma repetir
        reset({ ...VAZIO, categoria: dados.categoria, duracao: dados.duracao, dentes: dados.dentes });
        setTimeout(() => setFocus("nome"), 50);
      } else {
        aoFechar();
      }
    } catch (erro) {
      notificar.falha(erro, "Não consegui salvar o serviço");
    }
  }

  const titulo = editando ? "Editar serviço" : duplicando ? "Duplicar serviço" : "Novo serviço";
  const centavos = centavosDoTexto(valor);

  return (
    <Dialog.Root open={aberto} onOpenChange={(valorAberto) => !valorAberto && aoFechar()}>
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
                className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[min(36rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-clip rounded-3xl border border-borda-forte bg-elevado shadow-2xl shadow-black/60"
              >
                <div aria-hidden className="pointer-events-none absolute -top-24 -right-16 size-64 rounded-full bg-ouro/10 blur-3xl" />

                {/* Cabeçalho */}
                <div className="relative flex items-center gap-3 border-b border-borda px-6 py-4">
                  <span className="grid size-10 place-items-center rounded-2xl border border-ouro/30 bg-ouro/12 text-ouro">
                    {editando ? <PencilLine className="size-5" /> : <Plus className="size-5" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <Dialog.Title className="text-lg font-semibold tracking-tight">{titulo}</Dialog.Title>
                    <p className="truncate text-xs text-texto-suave">
                      {editando ? "As mudanças valem para os próximos atendimentos." : "Procedimento oferecido pela clínica."}
                    </p>
                  </div>
                  <Dialog.Close
                    aria-label="Fechar"
                    className="grid size-9 place-items-center rounded-xl border border-borda bg-white/3 text-texto-suave transition hover:bg-white/8 hover:text-texto"
                  >
                    <X className="size-4" />
                  </Dialog.Close>
                </div>

                <form onSubmit={handleSubmit(salvar)} noValidate className="relative flex min-h-0 flex-1 flex-col">
                  <div className="barra-fina flex-1 space-y-4 overflow-y-auto px-6 py-5">
                    <Campo
                      rotulo="Nome do procedimento"
                      icone={Stethoscope}
                      placeholder="Ex.: Limpeza, Restauração, Clareamento..."
                      autoComplete="off"
                      autoFocus
                      erro={errors.nome?.message}
                      valido={touchedFields.nome}
                      {...register("nome")}
                    />

                    <div className="grid gap-4 sm:grid-cols-2">
                      <div>
                        <Campo
                          rotulo="Valor (R$)"
                          icone={Banknote}
                          inputMode="numeric"
                          placeholder="0,00"
                          autoComplete="off"
                          erro={errors.valor?.message}
                          {...registroValor}
                          onChange={aoDigitarValor}
                        />
                        <p className="mt-1 h-4 text-[11.5px] text-texto-apagado">{valor ? formatarReais(centavos) : "Digite só os números"}</p>
                      </div>

                      <div>
                        <Campo
                          rotulo="Categoria"
                          icone={Tag}
                          opcional
                          placeholder="Ex.: Estética"
                          autoComplete="off"
                          erro={errors.categoria?.message}
                          {...register("categoria")}
                        />
                        {/* Exemplos de categoria (só aparecem se a pessoa quiser) */}
                        <Popover.Root open={exemplosAbertos} onOpenChange={setExemplosAbertos}>
                          <Popover.Trigger className="mt-1 inline-flex h-4 items-center gap-1 text-[11.5px] font-medium text-ciano/90 transition hover:text-ciano">
                            <Lightbulb className="size-3.5" />
                            Ver exemplos de categoria
                          </Popover.Trigger>
                          <Popover.Portal>
                            <Popover.Content side="bottom" align="start" sideOffset={8} className="z-60 w-72 outline-none">
                              <motion.div
                                initial={{ opacity: 0, y: -6, scale: 0.97 }}
                                animate={{ opacity: 1, y: 0, scale: 1 }}
                                transition={{ duration: 0.16, ease: SUAVE }}
                                className="overflow-hidden rounded-2xl border border-borda-forte bg-elevado/95 p-1.5 shadow-2xl shadow-black/60 backdrop-blur-xl"
                              >
                                <p className="px-2.5 pt-1.5 pb-1 text-[10px] font-bold tracking-widest text-texto-apagado uppercase">
                                  Clique para usar
                                </p>
                                <div className="barra-fina max-h-64 overflow-y-auto">
                                  {jaUsadas.map((usada) => (
                                    <button
                                      key={usada}
                                      type="button"
                                      onClick={() => escolherCategoria(usada)}
                                      className="flex w-full items-center justify-between gap-2 rounded-xl px-2.5 py-2 text-left text-[13px] font-semibold transition hover:bg-white/6"
                                    >
                                      {usada}
                                      <span className="text-[10.5px] font-medium text-ouro">já usada</span>
                                    </button>
                                  ))}
                                  {CATEGORIAS_EXEMPLO.map((exemplo) => {
                                    const ativa = categoria.trim().toLowerCase() === exemplo.nome.toLowerCase();
                                    return (
                                      <button
                                        key={exemplo.nome}
                                        type="button"
                                        onClick={() => escolherCategoria(exemplo.nome)}
                                        className={cn(
                                          "flex w-full flex-col rounded-xl px-2.5 py-2 text-left transition",
                                          ativa ? "bg-ouro/12" : "hover:bg-white/6",
                                        )}
                                      >
                                        <span className={cn("text-[13px] font-semibold", ativa && "text-ouro-claro")}>{exemplo.nome}</span>
                                        <span className="text-[11px] text-texto-apagado">{exemplo.exemplo}</span>
                                      </button>
                                    );
                                  })}
                                </div>
                              </motion.div>
                            </Popover.Content>
                          </Popover.Portal>
                        </Popover.Root>
                      </div>
                    </div>

                    <CampoDuracao
                      rotulo="Duração estimada"
                      opcional
                      valor={duracao ? Number(duracao) : null}
                      aoMudar={(minutos) => setValue("duracao", minutos ? String(minutos) : "", { shouldValidate: true })}
                      erro={errors.duracao?.message}
                    />

                    {/* Para quais dentes */}
                    <div>
                      <p className="mb-1.5 flex items-center gap-1.5 text-[13px] font-medium text-texto-suave">
                        <IconeDente className="size-3.5" /> Para quais dentes
                      </p>
                      <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Para quais dentes">
                        {OPCOES_DENTES.map((opcao) => {
                          const ativa = dentes === opcao.valor;
                          return (
                            <button
                              key={opcao.valor}
                              type="button"
                              role="radio"
                              aria-checked={ativa}
                              onClick={() => setValue("dentes", opcao.valor, { shouldDirty: true })}
                              className={cn(
                                "rounded-xl border px-3 py-2 text-left transition",
                                ativa ? "border-ouro/45 bg-ouro/10" : "border-borda-forte bg-white/3 hover:border-ouro/30",
                              )}
                            >
                              <span className={cn("flex items-center gap-1.5 text-[13px] font-semibold", ativa ? "text-ouro" : "text-texto")}>
                                {ativa && <Check className="size-3.5" strokeWidth={3} />}
                                {opcao.rotulo}
                              </span>
                              <span className="block truncate text-[11px] text-texto-apagado">{opcao.dica}</span>
                            </button>
                          );
                        })}
                      </div>
                      <p className="mt-1.5 text-[11.5px] text-texto-apagado">
                        Preço diferente para anteriores e posteriores? Cadastre dois serviços (ex.: “Restauração anterior” e “Restauração posterior”) — o odontograma escolhe o certo pelo dente.
                      </p>
                    </div>

                    <CampoTexto
                      rotulo="Descrição"
                      opcional
                      rows={2}
                      limite={300}
                      tamanho={descricao.length}
                      maxLength={300}
                      placeholder="O que está incluído, cuidados, observações..."
                      erro={errors.descricao?.message}
                      {...register("descricao")}
                    />

                    {/* Prévia de como vai aparecer na lista */}
                    <div className="flex items-center gap-3 rounded-2xl border border-dashed border-borda-forte bg-white/2 px-4 py-3">
                      <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-ouro/12 text-ouro">
                        <Stethoscope className="size-4.5" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold">{nome.trim() || "Nome do procedimento"}</p>
                        <p className="truncate text-xs text-texto-suave">
                          {[categoria.trim() || "Sem categoria", formatarDuracao(Number(duracao)) || null, dentes !== "todos" ? NOME_GRUPO[dentes].plural : null].filter(Boolean).join(" · ")}
                        </p>
                      </div>
                      <p className="shrink-0 text-base font-bold text-ouro-claro tabular-nums">{formatarReais(centavos)}</p>
                    </div>
                  </div>

                  {/* Rodapé */}
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-borda bg-black/15 px-6 py-4">
                    {editando ? (
                      <span />
                    ) : (
                      <CaixaSelecao
                        rotulo="Cadastrar outro em seguida"
                        checked={cadastrarOutro}
                        onChange={(evento) => setCadastrarOutro(evento.target.checked)}
                      />
                    )}
                    <div className="flex gap-2.5">
                      <Botao type="button" variante="secundario" className="h-11 px-4 text-sm" onClick={aoFechar}>
                        Cancelar
                      </Botao>
                      <Botao type="submit" carregando={isSubmitting} className="h-11 px-5 text-sm">
                        {!isSubmitting && <Check className="size-4" />}
                        {editando ? "Salvar alterações" : "Cadastrar"}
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
