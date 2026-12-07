import { useEffect, useId, useMemo, useRef, useState, type ChangeEvent, type FocusEvent, type KeyboardEvent } from "react";
import { Popover } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import { CalendarDays, ChevronDown, ChevronLeft, ChevronRight, CircleAlert, CircleCheck, type LucideIcon } from "lucide-react";
import { dataBrParaIso, isoParaDataBr, mascaraData } from "@/utils/brasil";
import { cn } from "@/utils/classes";
import { hojeIso } from "@/utils/datas";

const SUAVE = [0.22, 1, 0.36, 1] as const;
const MESES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const SEMANA = ["S", "T", "Q", "Q", "S", "S", "D"];
const SEMANA_COMPLETA = ["segunda", "terça", "quarta", "quinta", "sexta", "sábado", "domingo"];

type Modo = "dias" | "meses" | "anos";

const doisDigitos = (numero: number) => String(numero).padStart(2, "0");
const montarIso = (ano: number, mes: number, dia: number) => `${ano}-${doisDigitos(mes + 1)}-${doisDigitos(dia)}`;
const diasNoMes = (ano: number, mes: number) => new Date(ano, mes + 1, 0).getDate();
/** 0 = segunda ... 6 = domingo */
const diaDaSemana = (iso: string) => (new Date(`${iso}T12:00`).getDay() + 6) % 7;

/** Soma dias a uma data "AAAA-MM-DD" (sem problema de fuso). */
function moverDia(iso: string, dias: number): string {
  const [ano, mes, dia] = iso.split("-").map(Number);
  const data = new Date(ano!, mes! - 1, dia! + dias);
  return montarIso(data.getFullYear(), data.getMonth(), data.getDate());
}

/** Casas do mês (só as semanas necessárias), começando na segunda-feira. */
function casasDoMes(ano: number, mes: number): string[] {
  const inicio = montarIso(ano, mes, 1);
  const recuo = diaDaSemana(inicio);
  const semanas = Math.ceil((recuo + diasNoMes(ano, mes)) / 7);
  return Array.from({ length: semanas * 7 }, (_, indice) => moverDia(inicio, indice - recuo));
}

interface CampoDataProps {
  /** Texto acima do campo. Sem ele, use `aria-label` (quando a tela já tem o próprio título). */
  rotulo?: string;
  "aria-label"?: string;
  /**
   * Valor do campo. Por padrão "dd/mm/aaaa" (como aparece);
   * com `formato="iso"`, "AAAA-MM-DD" (como fica salvo).
   */
  valor: string;
  /** Com `formato="iso"`, só avisa quando a data está completa e válida ("" se apagar tudo). */
  aoMudar: (valor: string) => void;
  formato?: "br" | "iso";
  aoSair?: () => void;
  erro?: string;
  /** Mostra o ✓ verde. */
  valido?: boolean;
  opcional?: boolean;
  autoFocus?: boolean;
  icone?: LucideIcon;
  /** Primeira e última data aceitas ("AAAA-MM-DD"). */
  min?: string;
  max?: string;
  /** Quantas consultas (ou itens) cada dia já tem: vira bolinhas no calendário. */
  marcados?: Record<string, number>;
  legendaMarcados?: string;
  /** Como o calendário abre quando o campo está vazio ("anos" é bom para nascimento). */
  abrirEm?: Modo;
  /** Atalhos do rodapé do calendário. Padrão: Hoje e Amanhã. */
  atalhos?: { rotulo: string; data: string }[];
  className?: string;
}

/**
 * Campo de data do SystemOdont: dá para digitar (dd/mm/aaaa) ou escolher
 * num calendário que abre ao clicar. Clique no mês para escolher mês e ano.
 * Teclado: ↓ entra no calendário, setas andam, PageUp/PageDown trocam o mês,
 * Enter escolhe, Esc fecha.
 */
export function CampoData({
  rotulo,
  "aria-label": rotuloAcessivel,
  valor,
  aoMudar,
  formato = "br",
  aoSair,
  erro,
  valido,
  opcional,
  autoFocus,
  icone: Icone = CalendarDays,
  min,
  max,
  marcados,
  legendaMarcados = "dias com consultas",
  abrirEm = "dias",
  atalhos,
  className,
}: CampoDataProps) {
  const id = useId();
  const campo = useRef<HTMLInputElement>(null);
  const grade = useRef<HTMLDivElement>(null);
  const conteudo = useRef<HTMLDivElement>(null);
  const [aberto, setAberto] = useState(false);
  const [modo, setModo] = useState<Modo>("dias");
  const [direcao, setDirecao] = useState(0);
  /** Abaixo do campo; ao lado quando não cabe nem embaixo nem em cima (janela baixa). */
  const [lado, setLado] = useState<"bottom" | "right">("bottom");

  /* ---------- Texto do campo (no formato ISO guardamos o que está sendo digitado) ---------- */
  const valorBr = formato === "iso" ? isoParaDataBr(valor) : valor;
  const [digitando, setDigitando] = useState(valorBr);
  useEffect(() => setDigitando(valorBr), [valorBr]);
  const texto = formato === "iso" ? digitando : valor;

  const hoje = hojeIso();
  const escolhido = dataBrParaIso(texto);
  const referencia = escolhido ?? (max && hoje > max ? max : min && hoje < min ? min : hoje);

  const [mostrado, setMostrado] = useState(() => referencia.slice(0, 7));
  const [foco, setFoco] = useState(referencia);
  const [anoDosMeses, setAnoDosMeses] = useState(() => Number(referencia.slice(0, 4)));

  const ano = Number(mostrado.slice(0, 4));
  const mes = Number(mostrado.slice(5, 7)) - 1;
  const casas = useMemo(() => casasDoMes(ano, mes), [ano, mes]);
  const inicioDecada = Math.floor(anoDosMeses / 12) * 12;

  const foraDoLimite = (iso: string) => Boolean((min && iso < min) || (max && iso > max));
  const mesForaDoLimite = (chave: string) => Boolean((min && chave < min.slice(0, 7)) || (max && chave > max.slice(0, 7)));
  const anoForaDoLimite = (numero: number) => Boolean((min && numero < Number(min.slice(0, 4))) || (max && numero > Number(max.slice(0, 4))));

  // Ao abrir (ou digitar uma data completa), o calendário vai até ela
  useEffect(() => {
    if (!aberto) return;
    setMostrado(referencia.slice(0, 7));
    setFoco(referencia);
    setAnoDosMeses(Number(referencia.slice(0, 4)));
  }, [aberto, referencia]);

  function abrir() {
    const caixa = campo.current?.parentElement?.getBoundingClientRect();
    if (caixa) {
      const precisa = 370;
      const cabeEmPeAlgumLado = window.innerHeight - caixa.bottom >= precisa || caixa.top >= precisa;
      setLado(cabeEmPeAlgumLado || window.innerWidth - caixa.right < 300 ? "bottom" : "right");
    }
    setModo(escolhido ? "dias" : abrirEm);
    setAberto(true);
  }

  function irParaMes(alvo: string, sentido: number) {
    setDirecao(sentido);
    setMostrado(alvo);
  }

  function trocarMes(passo: number) {
    const data = new Date(ano, mes + passo, 1);
    irParaMes(`${data.getFullYear()}-${doisDigitos(data.getMonth() + 1)}`, passo);
  }

  function emitir(br: string) {
    if (formato === "iso") {
      setDigitando(br);
      const iso = dataBrParaIso(br);
      if (iso) aoMudar(iso);
      else if (!br) aoMudar("");
    } else aoMudar(br);
  }

  function escolher(iso: string) {
    if (foraDoLimite(iso)) return;
    emitir(isoParaDataBr(iso));
    setAberto(false);
    // Volta o cursor para o campo (dá para seguir com Tab)
    setTimeout(() => campo.current?.focus({ preventScroll: true }), 0);
  }

  /** Teclado dentro do calendário. */
  function aoTeclarGrade(evento: KeyboardEvent<HTMLDivElement>) {
    const saltos: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -7, ArrowDown: 7 };
    let novo: string | null = null;
    if (evento.key in saltos) novo = moverDia(foco, saltos[evento.key]!);
    else if (evento.key === "PageUp" || evento.key === "PageDown") {
      const passo = (evento.key === "PageUp" ? -1 : 1) * (evento.shiftKey ? 12 : 1);
      const [a, m, d] = foco.split("-").map(Number);
      const destino = new Date(a!, m! - 1 + passo, 1);
      novo = montarIso(destino.getFullYear(), destino.getMonth(), Math.min(d!, diasNoMes(destino.getFullYear(), destino.getMonth())));
    } else if (evento.key === "Home") novo = moverDia(foco, -diaDaSemana(foco));
    else if (evento.key === "End") novo = moverDia(foco, 6 - diaDaSemana(foco));
    else if (evento.key === "Enter" || evento.key === " ") {
      evento.preventDefault();
      escolher(foco);
      return;
    }
    if (!novo) return;
    evento.preventDefault();
    setFoco(novo);
    if (novo.slice(0, 7) !== mostrado) irParaMes(novo.slice(0, 7), novo > foco ? 1 : -1);
    requestAnimationFrame(() => grade.current?.querySelector<HTMLButtonElement>(`[data-dia="${novo}"]`)?.focus());
  }

  function aoDigitar(evento: ChangeEvent<HTMLInputElement>) {
    emitir(mascaraData(evento.target.value));
  }

  function aoTeclarCampo(evento: KeyboardEvent<HTMLInputElement>) {
    if (evento.key === "ArrowDown") {
      // Seta para baixo abre o calendário e entra nele
      evento.preventDefault();
      setModo("dias");
      setAberto(true);
      setTimeout(() => grade.current?.querySelector<HTMLButtonElement>('[tabindex="0"]')?.focus(), 60);
    } else if (evento.key === "Escape" && aberto) {
      evento.stopPropagation();
      setAberto(false);
    } else if (evento.key === "Tab") setAberto(false);
  }

  function aoSairDoCampo(evento: FocusEvent<HTMLInputElement>) {
    // Indo para o calendário não conta como "sair"
    if (evento.relatedTarget instanceof Node && conteudo.current?.contains(evento.relatedTarget)) return;
    // No formato ISO, um texto incompleto volta para a última data válida
    if (formato === "iso" && !dataBrParaIso(digitando) && digitando) setDigitando(valorBr);
    if (evento.target.value.trim() && document.hasFocus()) aoSair?.();
  }

  const tituloMes = `${MESES[mes]} ${ano}`;
  const tituloCabecalho = modo === "dias" ? tituloMes : modo === "meses" ? String(anoDosMeses) : `${inicioDecada} – ${inicioDecada + 11}`;
  const opcoesRodape = atalhos ?? [
    { rotulo: "Hoje", data: hoje },
    { rotulo: "Amanhã", data: moverDia(hoje, 1) },
  ];

  function voltarCabecalho(passo: number) {
    if (modo === "dias") trocarMes(passo);
    else if (modo === "meses") setAnoDosMeses((atual) => atual + passo);
    else setAnoDosMeses((atual) => atual + passo * 12);
  }

  const classeCelula = "outline-none focus-visible:ring-2 focus-visible:ring-ciano/60 disabled:pointer-events-none disabled:opacity-25";

  return (
    <div className={cn("flex flex-col gap-[clamp(0.25rem,0.8dvh,0.375rem)]", className)}>
      {rotulo && (
        <div className="flex items-center justify-between">
          <label htmlFor={id} className="text-[13px] font-medium text-texto-suave">
            {rotulo}
          </label>
          {opcional && <span className="rounded-full bg-white/6 px-2 py-0.5 text-[10.5px] font-medium tracking-wide text-texto-apagado">Opcional</span>}
        </div>
      )}

      <Popover.Root open={aberto} onOpenChange={(valorAberto) => (valorAberto ? abrir() : setAberto(false))}>
        <Popover.Anchor asChild>
          <div
            className={cn(
              "group relative flex h-[clamp(2.6rem,5.6dvh,3rem)] items-center rounded-xl border bg-white/3 transition-all duration-200 focus-within:bg-white/5 focus-within:ring-4",
              erro ? "border-perigo/70 focus-within:ring-perigo/15" : aberto ? "border-ciano/70 ring-4 ring-ciano/12" : "border-borda-forte focus-within:border-ciano/70 focus-within:ring-ciano/12",
            )}
          >
            <Icone className={cn("ml-3.5 size-4.5 shrink-0 transition-colors", erro ? "text-perigo" : aberto ? "text-ciano" : "text-texto-apagado group-focus-within:text-ciano")} aria-hidden />
            <input
              ref={campo}
              id={id}
              value={texto}
              autoFocus={autoFocus}
              inputMode="numeric"
              autoComplete="off"
              placeholder="dd/mm/aaaa"
              aria-label={rotulo ? undefined : rotuloAcessivel}
              aria-invalid={Boolean(erro)}
              aria-haspopup="dialog"
              aria-expanded={aberto}
              onChange={aoDigitar}
              onClick={abrir}
              onKeyDown={aoTeclarCampo}
              onBlur={aoSairDoCampo}
              className="h-full w-0 min-w-0 flex-1 bg-transparent px-3 text-[15px] text-texto tabular-nums outline-none placeholder:text-texto-apagado"
            />
            <AnimatePresence>
              {valido && !erro && (
                <motion.span initial={{ scale: 0, rotate: -90 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={{ type: "spring", stiffness: 500, damping: 22 }}>
                  <CircleCheck className="size-4.5 text-sucesso" aria-hidden />
                </motion.span>
              )}
            </AnimatePresence>
            <button
              type="button"
              tabIndex={-1}
              aria-label={aberto ? "Fechar calendário" : "Abrir calendário"}
              onClick={() => (aberto ? setAberto(false) : abrir())}
              className={cn("mx-1.5 grid size-8 shrink-0 place-items-center rounded-lg transition", aberto ? "bg-ciano/15 text-ciano" : "text-texto-apagado hover:bg-white/8 hover:text-texto")}
            >
              <motion.span animate={{ rotate: aberto ? 180 : 0 }} transition={{ duration: 0.25, ease: SUAVE }} className="block">
                <ChevronDown className="size-4" />
              </motion.span>
            </button>
          </div>
        </Popover.Anchor>

        <Popover.Portal>
          <Popover.Content
            ref={conteudo}
            side={lado}
            align={lado === "right" ? "center" : "start"}
            sideOffset={lado === "right" ? 10 : 6}
            collisionPadding={10}
            onOpenAutoFocus={(evento) => evento.preventDefault()}
            onCloseAutoFocus={(evento) => evento.preventDefault()}
            onInteractOutside={(evento) => {
              // Clicar no próprio campo não fecha (é para digitar)
              if (evento.target instanceof Node && campo.current?.parentElement?.contains(evento.target)) evento.preventDefault();
            }}
            // Nunca passa da janela: se faltar espaço, o calendário rola por dentro
            className="z-60 max-h-(--radix-popover-content-available-height) outline-none"
          >
            <motion.div
              initial={{ opacity: 0, y: -6, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ duration: 0.18, ease: SUAVE }}
              className="barra-fina max-h-(--radix-popover-content-available-height) w-70 overflow-y-auto rounded-2xl border border-borda-forte bg-elevado/95 p-2.5 shadow-2xl shadow-black/60 backdrop-blur-xl"
            >
              {/* Cabeçalho: título (clique para subir: dias → meses → anos) e setas */}
              <div className="mb-1.5 flex items-center gap-0.5">
                <button
                  type="button"
                  onClick={() => {
                    if (modo === "dias") {
                      setAnoDosMeses(ano);
                      setModo("meses");
                    } else if (modo === "meses") setModo("anos");
                    else setModo("meses");
                  }}
                  aria-label={modo === "dias" ? "Escolher mês" : modo === "meses" ? "Escolher ano" : "Voltar para os meses"}
                  className="mr-auto inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[14px] font-semibold text-texto transition hover:bg-white/6"
                >
                  {tituloCabecalho}
                  <ChevronDown className={cn("size-3.5 text-texto-apagado transition-transform", modo === "anos" && "rotate-180")} />
                </button>
                <button
                  type="button"
                  aria-label={modo === "dias" ? "Mês anterior" : modo === "meses" ? "Ano anterior" : "Anos anteriores"}
                  onClick={() => voltarCabecalho(-1)}
                  className="grid size-8 place-items-center rounded-lg text-texto-suave transition hover:bg-white/8 hover:text-texto"
                >
                  <ChevronLeft className="size-4" />
                </button>
                <button
                  type="button"
                  aria-label={modo === "dias" ? "Próximo mês" : modo === "meses" ? "Próximo ano" : "Próximos anos"}
                  onClick={() => voltarCabecalho(1)}
                  className="grid size-8 place-items-center rounded-lg text-texto-suave transition hover:bg-white/8 hover:text-texto"
                >
                  <ChevronRight className="size-4" />
                </button>
              </div>

              <AnimatePresence mode="wait" initial={false}>
                {modo === "anos" && (
                  <motion.div
                    key="anos"
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ duration: 0.15 }}
                    className="grid grid-cols-3 gap-1.5 py-0.5"
                  >
                    {Array.from({ length: 12 }, (_, indice) => inicioDecada + indice).map((numero) => {
                      const atual = numero === ano;
                      const deHoje = numero === Number(hoje.slice(0, 4));
                      return (
                        <button
                          key={numero}
                          type="button"
                          disabled={anoForaDoLimite(numero)}
                          onClick={() => {
                            setAnoDosMeses(numero);
                            setModo("meses");
                          }}
                          className={cn(
                            "h-10 rounded-xl text-[13px] font-semibold tabular-nums transition",
                            classeCelula,
                            atual ? "bg-ouro text-fundo shadow-lg shadow-ouro/25" : deHoje ? "text-ciano ring-1 ring-ciano/40 hover:bg-ciano/10" : "text-texto-suave hover:bg-white/6 hover:text-texto",
                          )}
                        >
                          {numero}
                        </button>
                      );
                    })}
                  </motion.div>
                )}

                {modo === "meses" && (
                  <motion.div
                    key="meses"
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ duration: 0.15 }}
                    className="grid grid-cols-3 gap-1.5 py-0.5"
                  >
                    {MESES.map((nome, indice) => {
                      const chave = `${anoDosMeses}-${doisDigitos(indice + 1)}`;
                      const atual = chave === mostrado;
                      const deHoje = chave === hoje.slice(0, 7);
                      return (
                        <button
                          key={nome}
                          type="button"
                          disabled={mesForaDoLimite(chave)}
                          onClick={() => {
                            irParaMes(chave, chave > mostrado ? 1 : -1);
                            setModo("dias");
                          }}
                          className={cn(
                            "h-10 rounded-xl text-[13px] font-semibold transition",
                            classeCelula,
                            atual ? "bg-ouro text-fundo shadow-lg shadow-ouro/25" : deHoje ? "text-ciano ring-1 ring-ciano/40 hover:bg-ciano/10" : "text-texto-suave hover:bg-white/6 hover:text-texto",
                          )}
                        >
                          {nome.slice(0, 3)}
                        </button>
                      );
                    })}
                  </motion.div>
                )}

                {modo === "dias" && (
                  <motion.div key="dias" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.12 }}>
                    <div className="grid grid-cols-7">
                      {SEMANA.map((letra, indice) => (
                        <abbr key={indice} title={SEMANA_COMPLETA[indice]} className={cn("grid h-6 place-items-center text-[10.5px] font-bold no-underline", indice >= 5 ? "text-texto-apagado/70" : "text-texto-apagado")}>
                          {letra}
                        </abbr>
                      ))}
                    </div>

                    <div className="relative overflow-hidden">
                      <AnimatePresence mode="popLayout" initial={false}>
                        <motion.div
                          key={mostrado}
                          ref={grade}
                          role="grid"
                          aria-label={tituloMes}
                          onKeyDown={aoTeclarGrade}
                          initial={{ opacity: 0, x: direcao * 24 }}
                          animate={{ opacity: 1, x: 0 }}
                          exit={{ opacity: 0, x: direcao * -24 }}
                          transition={{ duration: 0.2, ease: SUAVE }}
                          className="grid grid-cols-7 gap-y-0.5"
                        >
                          {casas.map((dia) => {
                            const doMes = dia.slice(0, 7) === mostrado;
                            const ehHoje = dia === hoje;
                            const selecionado = dia === escolhido;
                            const quantidade = marcados?.[dia] ?? 0;
                            const fimDeSemana = diaDaSemana(dia) >= 5;
                            return (
                              <button
                                key={dia}
                                type="button"
                                data-dia={dia}
                                disabled={foraDoLimite(dia)}
                                tabIndex={dia === foco ? 0 : -1}
                                aria-selected={selecionado}
                                aria-current={ehHoje ? "date" : undefined}
                                aria-label={`${Number(dia.slice(8))} de ${MESES[Number(dia.slice(5, 7)) - 1]}${quantidade ? `, ${quantidade} ${quantidade === 1 ? "consulta" : "consultas"}` : ""}`}
                                onClick={() => escolher(dia)}
                                onFocus={() => setFoco(dia)}
                                className={cn(
                                  "relative mx-auto grid size-9 place-items-center rounded-xl text-[13px] font-semibold tabular-nums transition",
                                  classeCelula,
                                  selecionado
                                    ? "bg-linear-to-br from-ouro to-ouro-escuro text-fundo shadow-md shadow-ouro/30"
                                    : ehHoje
                                      ? "text-ciano ring-1 ring-ciano/50 hover:bg-ciano/10"
                                      : doMes
                                        ? cn("hover:bg-white/8", fimDeSemana ? "text-texto-suave" : "text-texto")
                                        : "text-texto-apagado/45 hover:bg-white/5 hover:text-texto-apagado",
                                )}
                              >
                                {Number(dia.slice(8))}
                                {quantidade > 0 && (
                                  <span className="absolute bottom-0.5 left-1/2 flex -translate-x-1/2 gap-0.5" aria-hidden>
                                    {Array.from({ length: Math.min(quantidade, 3) }, (_, indice) => (
                                      <span key={indice} className={cn("size-1 rounded-full", selecionado ? "bg-fundo/70" : doMes ? "bg-ciano" : "bg-ciano/40")} />
                                    ))}
                                  </span>
                                )}
                              </button>
                            );
                          })}
                        </motion.div>
                      </AnimatePresence>
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>

              {/* Rodapé */}
              {(marcados || opcoesRodape.length > 0) && (
                <div className="mt-1.5 flex flex-wrap items-center justify-end gap-1.5 border-t border-borda pt-2">
                  {marcados && (
                    <span className="mr-auto flex items-center gap-1.5 text-[11px] text-texto-apagado">
                      <span className="size-1.5 rounded-full bg-ciano" /> {legendaMarcados}
                    </span>
                  )}
                  {opcoesRodape.map((atalho) => (
                    <button
                      key={atalho.rotulo}
                      type="button"
                      disabled={foraDoLimite(atalho.data)}
                      onClick={() => escolher(atalho.data)}
                      className="rounded-lg border border-borda-forte px-2.5 py-1 text-[12px] font-semibold text-texto-suave transition hover:border-ciano/50 hover:text-ciano disabled:opacity-30"
                    >
                      {atalho.rotulo}
                    </button>
                  ))}
                </div>
              )}
            </motion.div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>

      <AnimatePresence initial={false}>
        {erro && (
          <motion.p
            key="erro"
            initial={{ opacity: 0, height: 0, y: -4 }}
            animate={{ opacity: 1, height: "auto", y: 0 }}
            exit={{ opacity: 0, height: 0, y: -4 }}
            transition={{ duration: 0.2 }}
            className="flex items-center gap-1.5 text-[12.5px] text-perigo"
            role="alert"
          >
            <CircleAlert className="size-3.5 shrink-0" aria-hidden />
            {erro}
          </motion.p>
        )}
      </AnimatePresence>
    </div>
  );
}