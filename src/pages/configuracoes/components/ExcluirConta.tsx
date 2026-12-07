import { useEffect, useId, useState } from "react";
import { Dialog } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  CircleAlert,
  DatabaseBackup,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  ShieldCheck,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
import { confirmarIdentidade, type ConfirmacaoIdentidade } from "@/services/auth.service";
import { fazerBackup } from "@/services/backup.service";
import { infoDaConta } from "@/services/configuracoes.service";
import { contarMeusDados, DADOS_DA_CONTA, excluirMinhaConta, mensagemDeErroExclusao, type IdDado } from "@/services/excluirConta.service";
import { cn } from "@/utils/classes";
import { notificar } from "@/utils/notificar";

const SUAVE = [0.22, 1, 0.36, 1] as const;
const PALAVRA = "EXCLUIR";
/** O Firebase aceita a confirmação do Google/Facebook por alguns minutos. */
const VALIDADE_CONFIRMACAO = 4 * 60 * 1000;

type Etapa = "aviso" | "confirmar" | "excluindo";
type Metodo = "senha" | "google" | "facebook";

const NOME_METODO: Record<Exclude<Metodo, "senha">, string> = { google: "Google", facebook: "Facebook" };

const CIENCIAS = [
  "Entendo que todos os pacientes, agendamentos, prontuários, orçamentos, documentos e o financeiro do consultório serão apagados, e a equipe perde o acesso.",
  "Entendo que a exclusão é permanente: nem eu nem o suporte conseguiremos recuperar nada depois.",
  "Fiz uma cópia dos meus dados ou tenho certeza de que não vou precisar deles.",
];

/** Como esta conta confirma quem é: senha, se tiver; senão Google ou Facebook. */
function metodoDaConta(): Metodo {
  const provedores = infoDaConta()?.provedores ?? [];
  if (provedores.includes("password")) return "senha";
  if (provedores.includes("google.com")) return "google";
  if (provedores.includes("facebook.com")) return "facebook";
  return "senha";
}

const formatarNumero = (valor: number) => valor.toLocaleString("pt-BR");

/* ------------------------------------------------------------------ */
/* Peças                                                               */
/* ------------------------------------------------------------------ */

interface PropsCaixaCiencia {
  marcada: boolean;
  aoMudar: (valor: boolean) => void;
  texto: string;
}

function CaixaCiencia({ marcada, aoMudar, texto }: PropsCaixaCiencia) {
  return (
    <label
      className={cn(
        "flex cursor-pointer items-start gap-3 rounded-2xl border px-3.5 py-3 text-[13px] leading-snug transition",
        marcada ? "border-perigo/40 bg-perigo/8 text-texto" : "border-borda bg-white/3 text-texto-suave hover:border-borda-forte",
      )}
    >
      <input type="checkbox" checked={marcada} onChange={(evento) => aoMudar(evento.target.checked)} className="peer sr-only" />
      <span
        aria-hidden
        className={cn(
          "mt-px grid size-5 shrink-0 place-items-center rounded-md border-2 transition peer-focus-visible:ring-2 peer-focus-visible:ring-perigo/40",
          marcada ? "border-perigo bg-perigo text-white" : "border-borda-forte",
        )}
      >
        {marcada && <Check className="size-3.5" strokeWidth={3} />}
      </span>
      {texto}
    </label>
  );
}

interface PropsCampoSenha {
  valor: string;
  aoMudar: (valor: string) => void;
  erro?: string;
}

function CampoSenhaConfirmacao({ valor, aoMudar, erro }: PropsCampoSenha) {
  const [ver, setVer] = useState(false);
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-texto-suave">
        Sua senha
      </label>
      <span
        className={cn(
          "flex h-11 items-center rounded-xl border bg-white/3 transition focus-within:ring-4",
          erro ? "border-perigo/70 focus-within:ring-perigo/15" : "border-borda-forte focus-within:border-perigo/60 focus-within:ring-perigo/10",
        )}
      >
        <KeyRound className="ml-3.5 size-4 shrink-0 text-texto-apagado" />
        <input
          id={id}
          type={ver ? "text" : "password"}
          value={valor}
          onChange={(evento) => aoMudar(evento.target.value)}
          autoComplete="current-password"
          aria-invalid={erro ? true : undefined}
          className="h-full min-w-0 flex-1 bg-transparent px-3 text-[14px] outline-none"
        />
        <button
          type="button"
          onClick={() => setVer((atual) => !atual)}
          aria-label={ver ? "Esconder senha" : "Mostrar senha"}
          className="mr-1.5 grid size-8 place-items-center rounded-lg text-texto-apagado transition hover:text-texto"
        >
          {ver ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </span>
      {erro && <span className="mt-1.5 block text-[12px] font-medium text-perigo">{erro}</span>}
    </div>
  );
}

interface PropsLinhaProgresso {
  rotulo: string;
  estado: "feito" | "agora" | "falta";
}

function LinhaProgresso({ rotulo, estado }: PropsLinhaProgresso) {
  return (
    <li className={cn("flex items-center gap-2.5 text-[13px] transition", estado === "falta" ? "text-texto-apagado" : "text-texto")}>
      <span
        className={cn(
          "grid size-5 shrink-0 place-items-center rounded-full border",
          estado === "feito" && "border-sucesso/40 bg-sucesso/15 text-sucesso",
          estado === "agora" && "border-perigo/40 bg-perigo/12 text-perigo",
          estado === "falta" && "border-borda",
        )}
      >
        {estado === "feito" && <Check className="size-3" strokeWidth={3} />}
        {estado === "agora" && <LoaderCircle className="size-3 animate-spin" />}
      </span>
      {rotulo}
    </li>
  );
}

/* ------------------------------------------------------------------ */
/* Janela de exclusão                                                  */
/* ------------------------------------------------------------------ */

interface PropsJanela {
  aberta: boolean;
  aoFechar: () => void;
}

function JanelaExcluir({ aberta, aoFechar }: PropsJanela) {
  const [etapa, setEtapa] = useState<Etapa>("aviso");
  const [contagem, setContagem] = useState<Record<IdDado, number> | null>(null);
  const [ciencias, setCiencias] = useState<boolean[]>(() => CIENCIAS.map(() => false));
  const [palavra, setPalavra] = useState("");
  const [senha, setSenha] = useState("");
  const [erroSenha, setErroSenha] = useState("");
  const [confirmadoEm, setConfirmadoEm] = useState<number | null>(null);
  const [confirmando, setConfirmando] = useState(false);
  const [progresso, setProgresso] = useState(0);
  const [erro, setErro] = useState("");
  const [backup, setBackup] = useState<"parado" | "baixando" | "feito">("parado");
  const metodo = metodoDaConta();

  // Ao abrir: volta ao começo e conta o que a conta tem
  useEffect(() => {
    if (!aberta) return;
    setEtapa("aviso");
    setBackup("parado");
    setCiencias(CIENCIAS.map(() => false));
    setPalavra("");
    setSenha("");
    setErroSenha("");
    setConfirmadoEm(null);
    setErro("");
    setProgresso(0);
    setContagem(null);
    let ativo = true;
    void contarMeusDados().then((valores) => ativo && setContagem(valores));
    return () => {
      ativo = false;
    };
  }, [aberta]);

  const excluindo = etapa === "excluindo";
  const palavraCerta = palavra.trim().toUpperCase() === PALAVRA;
  const identidadeOk = metodo === "senha" ? senha.length > 0 : confirmadoEm !== null && Date.now() - confirmadoEm < VALIDADE_CONFIRMACAO;
  const podeExcluir = ciencias.every(Boolean) && palavraCerta && identidadeOk && !confirmando;

  const destaques = contagem
    ? DADOS_DA_CONTA.filter(({ id }) => id !== "integracoes" && contagem[id] > 0)
    : [];
  const totalItens = contagem ? Object.values(contagem).reduce((soma, valor) => soma + valor, 0) : 0;

  async function confirmarComProvedor() {
    if (metodo === "senha") return;
    setConfirmando(true);
    setErro("");
    try {
      await confirmarIdentidade({ tipo: metodo });
      setConfirmadoEm(Date.now());
    } catch (falha) {
      setErro(mensagemDeErroExclusao(falha));
    } finally {
      setConfirmando(false);
    }
  }

  async function excluir() {
    if (!podeExcluir) return;
    setErro("");
    setErroSenha("");
    // Confirmação do Google/Facebook vencida: pede de novo ANTES de apagar qualquer coisa
    if (metodo !== "senha" && (confirmadoEm === null || Date.now() - confirmadoEm >= VALIDADE_CONFIRMACAO)) {
      setConfirmadoEm(null);
      setErro(`A confirmação expirou. Confirme com o ${NOME_METODO[metodo]} de novo.`);
      return;
    }
    // Com senha, a confirmação acontece aqui (e um erro de senha não apaga nada)
    if (metodo === "senha") {
      setConfirmando(true);
      try {
        const confirmacao: ConfirmacaoIdentidade = { tipo: "senha", senha };
        await confirmarIdentidade(confirmacao);
      } catch (falha) {
        setErroSenha(mensagemDeErroExclusao(falha));
        setConfirmando(false);
        return;
      }
      setConfirmando(false);
    }

    setEtapa("excluindo");
    try {
      await excluirMinhaConta(({ etapa: indice }) => setProgresso(indice));
      // A tela de login aparece sozinha; o aviso fica por cima
      notificar.sucesso("Conta excluída", {
        descricao: "Todos os seus dados foram apagados. Obrigado por ter usado o SystemOdont.",
        icone: Trash2,
      });
    } catch (falha) {
      setErro(mensagemDeErroExclusao(falha));
      setConfirmadoEm(null);
      setSenha("");
      setEtapa("confirmar");
    }
  }

  const passosExclusao = [...DADOS_DA_CONTA.map(({ rotulo }) => rotulo), "Equipe, clínica e perfil", "Login da conta"];
  const porcentagem = Math.round((progresso / passosExclusao.length) * 100);

  return (
    <Dialog.Root open={aberta} onOpenChange={(valor) => !valor && !excluindo && aoFechar()}>
      <AnimatePresence>
        {aberta && (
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
            <Dialog.Content asChild onEscapeKeyDown={(evento) => excluindo && evento.preventDefault()}>
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={{ duration: 0.22, ease: SUAVE }}
                className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[min(34rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-3xl border border-perigo/30 bg-elevado shadow-2xl shadow-black/60"
              >
                {/* Topo */}
                <div className="flex items-start gap-4 border-b border-borda px-6 pt-6 pb-5">
                  <motion.span
                    initial={{ rotate: -10, scale: 0.7 }}
                    animate={{ rotate: 0, scale: 1 }}
                    transition={{ type: "spring", stiffness: 320, damping: 16 }}
                    className="grid size-12 shrink-0 place-items-center rounded-2xl border border-perigo/30 bg-perigo/12 text-perigo"
                  >
                    {excluindo ? <LoaderCircle className="size-6 animate-spin" /> : <TriangleAlert className="size-6" />}
                  </motion.span>
                  <div className="min-w-0 flex-1">
                    <Dialog.Title className="text-lg font-bold tracking-tight">
                      {etapa === "aviso" && "Excluir sua conta?"}
                      {etapa === "confirmar" && "Confirme a exclusão"}
                      {etapa === "excluindo" && "Excluindo sua conta..."}
                    </Dialog.Title>
                    <Dialog.Description className="mt-0.5 text-[13px] text-texto-suave">
                      {etapa === "aviso" && "Leia com atenção: isto apaga tudo e não tem volta."}
                      {etapa === "confirmar" && "Última etapa. Depois daqui não dá para voltar atrás."}
                      {etapa === "excluindo" && "Não feche o SystemOdont até terminar."}
                    </Dialog.Description>
                  </div>
                  {!excluindo && (
                    <Dialog.Close className="grid size-8 shrink-0 place-items-center rounded-xl text-texto-apagado transition hover:bg-white/6 hover:text-texto" aria-label="Fechar">
                      <X className="size-4.5" />
                    </Dialog.Close>
                  )}
                </div>

                {/* Etapas: 1 · 2 */}
                {!excluindo && (
                  <div className="flex items-center gap-2 px-6 pt-4 text-[11.5px] font-semibold">
                    {["O que será apagado", "Confirmação"].map((nome, indice) => {
                      const ativo = (etapa === "aviso" ? 0 : 1) >= indice;
                      return (
                        <span key={nome} className={cn("flex flex-1 items-center gap-2", ativo ? "text-perigo" : "text-texto-apagado")}>
                          <span className={cn("grid size-5 place-items-center rounded-full border text-[10.5px]", ativo ? "border-perigo/50 bg-perigo/12" : "border-borda")}>{indice + 1}</span>
                          {nome}
                          {indice === 0 && <span className={cn("h-px flex-1", etapa === "confirmar" ? "bg-perigo/40" : "bg-borda")} />}
                        </span>
                      );
                    })}
                  </div>
                )}

                <div className="min-h-0 flex-1 overflow-y-auto px-6 py-5">
                  <AnimatePresence mode="wait" initial={false}>
                    {/* 1. O que será apagado */}
                    {etapa === "aviso" && (
                      <motion.div key="aviso" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.2, ease: SUAVE }} className="space-y-4">
                        <p className="text-[13.5px] leading-relaxed text-texto-suave">
                          Ao excluir a conta, <b className="text-texto">tudo o que você cadastrou no SystemOdont é apagado para sempre</b>, no computador e na nuvem:
                        </p>

                        <div className="rounded-2xl border border-perigo/25 bg-perigo/6 p-4">
                          {contagem === null ? (
                            <p className="flex items-center gap-2 text-[13px] text-texto-suave">
                              <LoaderCircle className="size-4 animate-spin text-perigo" /> Contando seus dados...
                            </p>
                          ) : destaques.length > 0 ? (
                            <ul className="grid gap-x-4 gap-y-2 sm:grid-cols-2">
                              {destaques.map(({ id, singular, plural }) => (
                                <li key={id} className="flex items-center gap-2 text-[13px]">
                                  <Trash2 className="size-3.5 shrink-0 text-perigo" />
                                  <b className="font-bold tabular-nums">{formatarNumero(contagem[id])}</b>
                                  <span className="text-texto-suave">{contagem[id] === 1 ? singular : plural}</span>
                                </li>
                              ))}
                            </ul>
                          ) : (
                            <p className="text-[13px] text-texto-suave">Sua conta ainda não tem pacientes nem registros cadastrados.</p>
                          )}
                          <p className="mt-3 flex items-center gap-2 border-t border-perigo/15 pt-3 text-[12.5px] text-texto-suave">
                            <Trash2 className="size-3.5 shrink-0 text-perigo" /> Seu perfil, os dados da clínica, a logo, o seu login e o acesso de <b className="text-texto">toda a equipe</b>.
                          </p>
                        </div>

                        <div className="flex items-start gap-3 rounded-2xl border border-perigo/30 bg-perigo/10 px-4 py-3">
                          <CircleAlert className="mt-0.5 size-4.5 shrink-0 text-perigo" />
                          <p className="text-[13px] leading-snug">
                            <b>Não tem como desfazer.</b> <span className="text-texto-suave">Nem o suporte consegue recuperar uma conta excluída.</span>
                          </p>
                        </div>

                        <div className="flex items-center gap-3 rounded-2xl border border-ciano/25 bg-ciano/8 px-4 py-3">
                          <DatabaseBackup className="size-5 shrink-0 text-ciano" />
                          <p className="flex-1 text-[13px] leading-snug text-texto-suave">
                            <b className="text-texto">Quer guardar uma cópia?</b> Baixe o backup (.zip) com tudo antes de excluir.
                          </p>
                          <button
                            type="button"
                            disabled={backup === "baixando"}
                            onClick={() => {
                              setBackup("baixando");
                              fazerBackup()
                                .then(() => {
                                  setBackup("feito");
                                  notificar.sucesso("Backup baixado", { descricao: "O .zip está na pasta Downloads. Guarde num lugar seguro.", icone: DatabaseBackup });
                                })
                                .catch((falha: unknown) => {
                                  setBackup("parado");
                                  notificar.falha(falha, "Não consegui gerar o backup");
                                });
                            }}
                            className="inline-flex shrink-0 items-center gap-1.5 rounded-xl border border-ciano/35 bg-ciano/10 px-3 py-2 text-[12.5px] font-semibold text-ciano transition hover:bg-ciano/18 disabled:cursor-wait"
                          >
                            {backup === "baixando" ? <LoaderCircle className="size-3.5 animate-spin" /> : backup === "feito" ? <Check className="size-3.5" /> : null}
                            {backup === "baixando" ? "Baixando..." : backup === "feito" ? "Baixado" : "Baixar backup"}
                          </button>
                        </div>
                      </motion.div>
                    )}

                    {/* 2. Confirmação */}
                    {etapa === "confirmar" && (
                      <motion.div key="confirmar" initial={{ opacity: 0, x: 16 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.2, ease: SUAVE }} className="space-y-4">
                        <div className="space-y-2">
                          {CIENCIAS.map((texto, indice) => (
                            <CaixaCiencia
                              key={texto}
                              texto={texto}
                              marcada={ciencias[indice] ?? false}
                              aoMudar={(valor) => setCiencias((atuais) => atuais.map((atual, posicao) => (posicao === indice ? valor : atual)))}
                            />
                          ))}
                        </div>

                        <div>
                          <label htmlFor="palavra-excluir" className="mb-1.5 block text-[13px] font-medium text-texto-suave">
                            Para confirmar, digite <b className="font-mono font-bold tracking-wider text-perigo">{PALAVRA}</b>
                          </label>
                          <input
                            id="palavra-excluir"
                            value={palavra}
                            onChange={(evento) => setPalavra(evento.target.value)}
                            autoComplete="off"
                            spellCheck={false}
                            placeholder={PALAVRA}
                            className={cn(
                              "h-11 w-full rounded-xl border bg-white/3 px-3.5 font-mono text-[14px] tracking-wider uppercase transition outline-none placeholder:text-texto-apagado/50 focus:ring-4",
                              palavraCerta ? "border-perigo/60 focus:ring-perigo/10" : "border-borda-forte focus:border-perigo/50 focus:ring-perigo/10",
                            )}
                          />
                        </div>

                        {metodo === "senha" ? (
                          <CampoSenhaConfirmacao valor={senha} aoMudar={(valor) => { setSenha(valor); setErroSenha(""); }} erro={erroSenha} />
                        ) : (
                          <div className="flex items-center gap-3 rounded-2xl border border-borda bg-white/3 px-4 py-3">
                            <ShieldCheck className={cn("size-5 shrink-0", identidadeOk ? "text-sucesso" : "text-texto-apagado")} />
                            <p className="flex-1 text-[13px] leading-snug text-texto-suave">
                              {identidadeOk ? (
                                <b className="text-sucesso">Identidade confirmada</b>
                              ) : (
                                <>Por segurança, confirme que é você escolhendo sua conta {NOME_METODO[metodo]} de novo.</>
                              )}
                            </p>
                            {!identidadeOk && (
                              <button
                                type="button"
                                onClick={() => void confirmarComProvedor()}
                                disabled={confirmando}
                                className="inline-flex shrink-0 items-center gap-2 rounded-xl border border-borda-forte bg-white/5 px-3 py-2 text-[12.5px] font-semibold transition hover:bg-white/10 disabled:opacity-60"
                              >
                                {confirmando && <LoaderCircle className="size-3.5 animate-spin" />} Confirmar com {NOME_METODO[metodo]}
                              </button>
                            )}
                          </div>
                        )}

                        {erro && (
                          <p role="alert" className="flex items-start gap-2 rounded-xl border border-perigo/30 bg-perigo/10 px-3.5 py-2.5 text-[13px] text-perigo">
                            <CircleAlert className="mt-0.5 size-4 shrink-0" /> {erro}
                          </p>
                        )}
                      </motion.div>
                    )}

                    {/* 3. Excluindo */}
                    {etapa === "excluindo" && (
                      <motion.div key="excluindo" initial={{ opacity: 0 }} animate={{ opacity: 1 }} className="space-y-4">
                        <div>
                          <div className="mb-1.5 flex justify-between text-[12px] font-semibold text-texto-suave">
                            <span>Apagando {passosExclusao[progresso]?.toLowerCase()}...</span>
                            <span className="tabular-nums">{porcentagem}%</span>
                          </div>
                          <div className="h-2 overflow-hidden rounded-full bg-white/8">
                            <motion.div className="h-full rounded-full bg-linear-to-r from-perigo/70 to-perigo" animate={{ width: `${Math.max(porcentagem, 4)}%` }} transition={{ duration: 0.4, ease: SUAVE }} />
                          </div>
                        </div>
                        <ul className="grid gap-2 sm:grid-cols-2">
                          {passosExclusao.map((rotulo, indice) => (
                            <LinhaProgresso key={rotulo} rotulo={rotulo} estado={indice < progresso ? "feito" : indice === progresso ? "agora" : "falta"} />
                          ))}
                        </ul>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>

                {/* Botões */}
                {!excluindo && (
                  <div className="flex flex-wrap items-center justify-between gap-3 border-t border-borda bg-black/10 px-6 py-4">
                    {etapa === "aviso" ? (
                      <Dialog.Close className="h-11 rounded-xl px-4 text-[13.5px] font-semibold text-texto-suave transition hover:bg-white/6 hover:text-texto">Cancelar</Dialog.Close>
                    ) : (
                      <button type="button" onClick={() => setEtapa("aviso")} className="inline-flex h-11 items-center gap-1.5 rounded-xl px-3 text-[13.5px] font-semibold text-texto-suave transition hover:bg-white/6 hover:text-texto">
                        <ArrowLeft className="size-4" /> Voltar
                      </button>
                    )}

                    {etapa === "aviso" ? (
                      <button
                        type="button"
                        onClick={() => setEtapa("confirmar")}
                        disabled={contagem === null}
                        className="inline-flex h-11 items-center gap-2 rounded-xl border border-perigo/40 bg-perigo/10 px-4 text-[13.5px] font-semibold text-perigo transition hover:bg-perigo/18 disabled:opacity-50"
                      >
                        Entendi{totalItens > 0 ? `, apagar ${formatarNumero(totalItens)} ${totalItens === 1 ? "item" : "itens"}` : ""} <ArrowRight className="size-4" />
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => void excluir()}
                        disabled={!podeExcluir}
                        className="inline-flex h-11 items-center gap-2 rounded-xl bg-perigo px-5 text-[13.5px] font-bold text-white shadow-lg shadow-perigo/25 transition hover:brightness-110 active:scale-[0.98] disabled:cursor-not-allowed disabled:opacity-40 disabled:shadow-none"
                      >
                        {confirmando ? <LoaderCircle className="size-4 animate-spin" /> : <Trash2 className="size-4" />} Excluir minha conta para sempre
                      </button>
                    )}
                  </div>
                )}
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}

/* ------------------------------------------------------------------ */
/* Cartão "Zona de perigo" da aba Conta                                */
/* ------------------------------------------------------------------ */

/** Fica no fim da aba Conta e segurança. */
export function ExcluirConta() {
  const [aberta, setAberta] = useState(false);
  return (
    <section className="overflow-hidden rounded-3xl border border-perigo/30 bg-perigo/4">
      <div className="flex items-center gap-3 border-b border-perigo/20 px-4 py-3.5 sm:px-5">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-perigo/12 text-perigo">
          <TriangleAlert className="size-4.5" />
        </span>
        <div className="min-w-0 flex-1">
          <h4 className="text-sm font-semibold text-perigo">Zona de perigo</h4>
          <p className="text-xs text-texto-suave">Ações que não podem ser desfeitas.</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-4 p-4 sm:p-5">
        <div className="min-w-0 flex-1">
          <p className="text-[14px] font-semibold">Excluir conta</p>
          <p className="mt-0.5 text-[12.5px] leading-snug text-texto-suave">
            Apaga para sempre o consultório: pacientes, agenda, prontuários, orçamentos, documentos, financeiro, o acesso da equipe e o seu login.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAberta(true)}
          className="inline-flex h-11 shrink-0 items-center gap-2 rounded-xl border border-perigo/40 bg-perigo/10 px-4 text-[13px] font-semibold text-perigo transition hover:bg-perigo hover:text-white"
        >
          <Trash2 className="size-4" /> Excluir minha conta
        </button>
      </div>
      <JanelaExcluir aberta={aberta} aoFechar={() => setAberta(false)} />
    </section>
  );
}
