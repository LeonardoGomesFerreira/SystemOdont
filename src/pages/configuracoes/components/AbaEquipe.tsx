import { useEffect, useId, useState, type FormEvent, type ReactNode } from "react";
import { Dialog, DropdownMenu } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import {
  Check,
  CircleAlert,
  Copy,
  Crown,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  Lock,
  LockOpen,
  Mail,
  MoreHorizontal,
  ShieldCheck,
  ShieldMinus,
  Sparkles,
  UserMinus,
  UserPlus,
  UserRound,
  Users,
  X,
} from "lucide-react";
import {
  criarMembro,
  definirAcesso,
  enviarRedefinicaoDeSenha,
  gerarSenha,
  mensagemDeErroEquipe,
  mudarPapel,
  NOME_PAPEL,
  ouvirEquipe,
  removerDaEquipe,
  type MembroEquipe,
  type NovoMembro,
  type Papel,
} from "@/services/consultorio.service";
import { BotaoGerarPdf } from "@/components/ui/BotaoGerarPdf";
import { assinaturaDoPerfil } from "@/pages/orcamentos/documento";
import { auth } from "@/services/firebase/conexao";
import { useAuthStore } from "@/stores/auth.store";
import { usePerfil } from "@/stores/perfil.store";
import { cn } from "@/utils/classes";
import { notificar } from "@/utils/notificar";
import { obterIniciais } from "@/utils/texto";
import { CabecalhoAba, Secao } from "./Pecas";

const SUAVE = [0.22, 1, 0.36, 1] as const;

const ESTILO_PAPEL: Record<Papel, string> = {
  dono: "border-ouro/35 bg-ouro/12 text-ouro",
  adm: "border-ciano/35 bg-ciano/12 text-ciano",
  funcionario: "border-borda-forte bg-white/5 text-texto-suave",
};

const ITEM_MENU =
  "flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 text-[13px] text-texto transition outline-none data-highlighted:bg-white/6";

/* ------------------------------------------------------------------ */
/* Peças                                                               */
/* ------------------------------------------------------------------ */

function SeloPapel({ papel }: { papel: Papel }) {
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold", ESTILO_PAPEL[papel])}>
      {papel === "dono" && <Crown className="size-3" />}
      {papel === "adm" && <ShieldCheck className="size-3" />}
      {NOME_PAPEL[papel]}
    </span>
  );
}

interface PropsCampo {
  rotulo: string;
  valor: string;
  aoMudar: (valor: string) => void;
  tipo?: string;
  placeholder?: string;
  icone: typeof Mail;
  autoFocus?: boolean;
  extra?: ReactNode;
}

function CampoEquipe({ rotulo, valor, aoMudar, tipo = "text", placeholder, icone: Icone, autoFocus, extra }: PropsCampo) {
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-texto-suave">
        {rotulo}
      </label>
      <span className="flex h-11 items-center rounded-xl border border-borda-forte bg-white/3 transition focus-within:border-ouro/60 focus-within:ring-4 focus-within:ring-ouro/10">
        <Icone className="ml-3.5 size-4 shrink-0 text-texto-apagado" />
        <input
          id={id}
          type={tipo}
          value={valor}
          onChange={(evento) => aoMudar(evento.target.value)}
          placeholder={placeholder}
          autoFocus={autoFocus}
          autoComplete="off"
          spellCheck={false}
          className="h-full min-w-0 flex-1 bg-transparent px-3 text-[14px] outline-none placeholder:text-texto-apagado"
        />
        {extra}
      </span>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Janela "Novo membro"                                                */
/* ------------------------------------------------------------------ */

interface PropsJanelaNovo {
  aberta: boolean;
  aoFechar: () => void;
  consultorioId: string;
  podeCriarAdm: boolean;
}

function JanelaNovoMembro({ aberta, aoFechar, consultorioId, podeCriarAdm }: PropsJanelaNovo) {
  const [dados, setDados] = useState<NovoMembro>({ nome: "", email: "", senha: "", papel: "funcionario" });
  const [verSenha, setVerSenha] = useState(true);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");
  const [criado, setCriado] = useState<NovoMembro | null>(null);
  const [copiado, setCopiado] = useState(false);

  useEffect(() => {
    if (!aberta) return;
    setDados({ nome: "", email: "", senha: gerarSenha(), papel: "funcionario" });
    setErro("");
    setCriado(null);
    setCopiado(false);
    setVerSenha(true);
  }, [aberta]);

  const mudar = (parte: Partial<NovoMembro>) => {
    setDados((atual) => ({ ...atual, ...parte }));
    setErro("");
  };
  const emailValido = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(dados.email.trim());
  const podeSalvar = dados.nome.trim().length >= 2 && emailValido && dados.senha.length >= 6 && !salvando;

  async function salvar(evento: FormEvent) {
    evento.preventDefault();
    if (!podeSalvar) return;
    setSalvando(true);
    try {
      await criarMembro(consultorioId, dados);
      setCriado(dados);
      notificar.sucesso(`${dados.nome.trim().split(" ")[0]} entrou na equipe`, { descricao: `Como ${NOME_PAPEL[dados.papel].toLowerCase()}.`, icone: UserPlus });
    } catch (falha) {
      setErro(mensagemDeErroEquipe(falha));
    } finally {
      setSalvando(false);
    }
  }

  async function copiarAcesso() {
    if (!criado) return;
    const texto = `Seu acesso ao SystemOdont\nE-mail: ${criado.email.trim()}\nSenha: ${criado.senha}\n\nNo primeiro acesso, troque a senha em Configurações → Conta e segurança.`;
    try {
      await navigator.clipboard.writeText(texto);
      setCopiado(true);
      window.setTimeout(() => setCopiado(false), 2000);
    } catch {
      notificar.aviso("Não consegui copiar", { descricao: "Anote o e-mail e a senha que aparecem na tela." });
    }
  }

  return (
    <Dialog.Root open={aberta} onOpenChange={(valor) => !valor && !salvando && aoFechar()}>
      <AnimatePresence>
        {aberta && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" />
            </Dialog.Overlay>
            <Dialog.Content asChild>
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={{ duration: 0.22, ease: SUAVE }}
                className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[min(30rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-3xl border border-borda-forte bg-elevado shadow-2xl shadow-black/60"
              >
                <div className="flex items-start gap-4 border-b border-borda px-6 pt-6 pb-5">
                  <span className="grid size-12 shrink-0 place-items-center rounded-2xl border border-ouro/30 bg-ouro/12 text-ouro">
                    {criado ? <Check className="size-6" /> : <UserPlus className="size-6" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <Dialog.Title className="text-lg font-bold tracking-tight">{criado ? "Pronto! Entregue o acesso" : "Novo membro da equipe"}</Dialog.Title>
                    <Dialog.Description className="mt-0.5 text-[13px] text-texto-suave">
                      {criado ? "Passe o e-mail e a senha para a pessoa entrar no SystemOdont." : "Você cria o login e a senha; a pessoa entra no seu consultório."}
                    </Dialog.Description>
                  </div>
                  {!salvando && (
                    <Dialog.Close className="grid size-8 shrink-0 place-items-center rounded-xl text-texto-apagado transition hover:bg-white/6 hover:text-texto" aria-label="Fechar">
                      <X className="size-4.5" />
                    </Dialog.Close>
                  )}
                </div>

                {criado ? (
                  <div className="space-y-4 px-6 py-5">
                    <div className="rounded-2xl border border-sucesso/30 bg-sucesso/8 p-4">
                      <p className="text-[13px] text-texto-suave">
                        <b className="text-texto">{criado.nome.trim()}</b> já faz parte da equipe como <b className="text-texto">{NOME_PAPEL[criado.papel].toLowerCase()}</b>.
                      </p>
                      <dl className="mt-3 space-y-2 rounded-xl border border-borda bg-black/15 p-3 font-mono text-[13px]">
                        <div className="flex gap-2">
                          <dt className="w-14 text-texto-apagado">E-mail</dt>
                          <dd className="min-w-0 truncate select-all">{criado.email.trim()}</dd>
                        </div>
                        <div className="flex gap-2">
                          <dt className="w-14 text-texto-apagado">Senha</dt>
                          <dd className="font-bold tracking-wider select-all">{criado.senha}</dd>
                        </div>
                      </dl>
                    </div>
                    <p className="flex items-start gap-2 text-[12.5px] text-texto-apagado">
                      <KeyRound className="mt-0.5 size-3.5 shrink-0" /> Oriente a pessoa a trocar a senha no primeiro acesso, em Configurações → Conta e segurança.
                    </p>
                    <div className="flex justify-end gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => void copiarAcesso()}
                        className="inline-flex h-11 items-center gap-2 rounded-xl border border-borda-forte bg-white/4 px-4 text-[13.5px] font-semibold transition hover:bg-white/8"
                      >
                        {copiado ? <Check className="size-4 text-sucesso" /> : <Copy className="size-4" />} {copiado ? "Copiado!" : "Copiar acesso"}
                      </button>
                      <Dialog.Close className="inline-flex h-11 items-center rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-5 text-[13.5px] font-bold text-fundo shadow-lg shadow-ouro/25 transition hover:brightness-110">
                        Concluir
                      </Dialog.Close>
                    </div>
                  </div>
                ) : (
                  <form onSubmit={(evento) => void salvar(evento)} className="flex min-h-0 flex-1 flex-col">
                    <div className="barra-fina min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
                      <CampoEquipe rotulo="Nome" valor={dados.nome} aoMudar={(nome) => mudar({ nome })} placeholder="Ex.: Ana Souza" icone={UserRound} autoFocus />
                      <CampoEquipe rotulo="E-mail de acesso" tipo="email" valor={dados.email} aoMudar={(email) => mudar({ email })} placeholder="ana@exemplo.com" icone={Mail} />
                      <CampoEquipe
                        rotulo="Senha inicial"
                        tipo={verSenha ? "text" : "password"}
                        valor={dados.senha}
                        aoMudar={(senha) => mudar({ senha })}
                        icone={KeyRound}
                        extra={
                          <span className="mr-1.5 flex items-center gap-1">
                            <button type="button" onClick={() => setVerSenha((atual) => !atual)} aria-label={verSenha ? "Esconder senha" : "Mostrar senha"} className="grid size-8 place-items-center rounded-lg text-texto-apagado transition hover:text-texto">
                              {verSenha ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                            </button>
                            <button type="button" onClick={() => mudar({ senha: gerarSenha() })} className="inline-flex h-8 items-center gap-1 rounded-lg border border-borda bg-white/4 px-2.5 text-[12px] font-semibold text-texto-suave transition hover:text-texto">
                              <Sparkles className="size-3.5" /> Gerar
                            </button>
                          </span>
                        }
                      />

                      <div>
                        <p className="mb-1.5 text-[13px] font-medium text-texto-suave">Papel</p>
                        <div className="grid gap-2 sm:grid-cols-2">
                          {(["funcionario", "adm"] as const).map((papel) => {
                            const bloqueado = papel === "adm" && !podeCriarAdm;
                            const ativo = dados.papel === papel;
                            return (
                              <button
                                key={papel}
                                type="button"
                                disabled={bloqueado}
                                onClick={() => mudar({ papel })}
                                className={cn(
                                  "rounded-2xl border p-3 text-left transition disabled:cursor-not-allowed disabled:opacity-45",
                                  ativo ? "border-ouro/50 bg-ouro/10" : "border-borda bg-white/3 hover:border-borda-forte",
                                )}
                              >
                                <span className="flex items-center gap-2 text-[13.5px] font-bold">
                                  {papel === "adm" ? <ShieldCheck className="size-4 text-ciano" /> : <UserRound className="size-4 text-texto-suave" />}
                                  {NOME_PAPEL[papel]}
                                  {ativo && <Check className="ml-auto size-4 text-ouro" />}
                                </span>
                                <span className="mt-1 block text-[11.5px] leading-snug text-texto-apagado">
                                  {papel === "adm" ? (bloqueado ? "Só o dono cadastra administradores." : "Acesso a tudo, inclusive financeiro e equipe.") : "Tudo, menos financeiro e administração."}
                                </span>
                              </button>
                            );
                          })}
                        </div>
                      </div>

                      {erro && (
                        <p role="alert" className="flex items-start gap-2 rounded-xl border border-perigo/30 bg-perigo/10 px-3.5 py-2.5 text-[13px] text-perigo">
                          <CircleAlert className="mt-0.5 size-4 shrink-0" /> {erro}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center justify-end gap-3 border-t border-borda bg-black/10 px-6 py-4">
                      <Dialog.Close disabled={salvando} className="h-11 rounded-xl px-4 text-[13.5px] font-semibold text-texto-suave transition hover:bg-white/6 hover:text-texto disabled:opacity-50">
                        Cancelar
                      </Dialog.Close>
                      <button
                        type="submit"
                        disabled={!podeSalvar}
                        className="inline-flex h-11 items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-5 text-[13.5px] font-bold text-fundo shadow-lg shadow-ouro/25 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
                      >
                        {salvando ? <LoaderCircle className="size-4 animate-spin" /> : <UserPlus className="size-4" />} {salvando ? "Cadastrando..." : "Cadastrar na equipe"}
                      </button>
                    </div>
                  </form>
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
/* Linha de um membro                                                  */
/* ------------------------------------------------------------------ */

interface PropsLinha {
  membro: MembroEquipe;
  eu: boolean;
  meuPapel: Papel;
  aoAgir: (acao: "promover" | "rebaixar" | "bloquear" | "liberar" | "senha" | "remover", membro: MembroEquipe) => void;
  ocupado: boolean;
}

function LinhaMembro({ membro, eu, meuPapel, aoAgir, ocupado }: PropsLinha) {
  const souDono = meuPapel === "dono";
  // Dono mexe em todos (menos nele mesmo); adm só mexe em funcionário
  const possoMexer = !eu && membro.papel !== "dono" && (souDono || membro.papel === "funcionario");

  return (
    <div className={cn("flex items-center gap-3 px-4 py-3 transition sm:px-5", !membro.ativo && "opacity-60")}>
      <span
        className={cn(
          "grid size-10 shrink-0 place-items-center rounded-xl text-[13px] font-bold",
          membro.papel === "dono" ? "bg-linear-to-br from-ouro to-ouro-escuro text-fundo" : "border border-borda bg-white/5 text-texto-suave",
        )}
      >
        {obterIniciais(membro.nome || membro.email)}
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[14px] font-semibold">
          <span className="truncate">{membro.nome || "Sem nome"}</span>
          {eu && <span className="rounded-full bg-white/8 px-1.5 py-0.5 text-[10.5px] font-semibold text-texto-suave">você</span>}
          <SeloPapel papel={membro.papel} />
          {!membro.ativo && (
            <span className="inline-flex items-center gap-1 rounded-full border border-perigo/35 bg-perigo/10 px-2 py-0.5 text-[11px] font-semibold text-perigo">
              <Lock className="size-3" /> Bloqueado
            </span>
          )}
        </p>
        <p className="truncate text-[12.5px] text-texto-apagado">{membro.email}</p>
      </div>

      {possoMexer && (
        <DropdownMenu.Root>
          <DropdownMenu.Trigger
            disabled={ocupado}
            aria-label={`Ações para ${membro.nome}`}
            className="grid size-9 shrink-0 place-items-center rounded-xl border border-borda bg-white/3 text-texto-suave transition hover:border-borda-forte hover:text-texto disabled:opacity-50"
          >
            {ocupado ? <LoaderCircle className="size-4 animate-spin" /> : <MoreHorizontal className="size-4" />}
          </DropdownMenu.Trigger>
          <DropdownMenu.Portal>
            <DropdownMenu.Content align="end" sideOffset={6} className="z-50 w-60 rounded-2xl border border-borda-forte bg-elevado/95 p-1.5 shadow-2xl shadow-black/50 backdrop-blur-xl">
              {souDono && membro.papel === "funcionario" && (
                <DropdownMenu.Item onSelect={() => aoAgir("promover", membro)} className={ITEM_MENU}>
                  <ShieldCheck className="size-4 text-ciano" /> Tornar administrador
                </DropdownMenu.Item>
              )}
              {souDono && membro.papel === "adm" && (
                <DropdownMenu.Item onSelect={() => aoAgir("rebaixar", membro)} className={ITEM_MENU}>
                  <ShieldMinus className="size-4 text-texto-suave" /> Tornar funcionário
                </DropdownMenu.Item>
              )}
              <DropdownMenu.Item onSelect={() => aoAgir(membro.ativo ? "bloquear" : "liberar", membro)} className={ITEM_MENU}>
                {membro.ativo ? <Lock className="size-4 text-aviso" /> : <LockOpen className="size-4 text-sucesso" />}
                {membro.ativo ? "Bloquear acesso" : "Liberar acesso"}
              </DropdownMenu.Item>
              <DropdownMenu.Item onSelect={() => aoAgir("senha", membro)} className={ITEM_MENU}>
                <KeyRound className="size-4 text-texto-suave" /> Redefinir senha por e-mail
              </DropdownMenu.Item>
              <div className="my-1 h-px bg-borda" />
              <DropdownMenu.Item onSelect={() => aoAgir("remover", membro)} className={cn(ITEM_MENU, "text-perigo data-highlighted:bg-perigo/10")}>
                <UserMinus className="size-4" /> Remover da equipe
              </DropdownMenu.Item>
            </DropdownMenu.Content>
          </DropdownMenu.Portal>
        </DropdownMenu.Root>
      )}
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Confirmação de remoção                                              */
/* ------------------------------------------------------------------ */

interface PropsConfirmar {
  membro: MembroEquipe | null;
  aoFechar: () => void;
  aoConfirmar: () => void;
  removendo: boolean;
}

function ConfirmarRemocao({ membro, aoFechar, aoConfirmar, removendo }: PropsConfirmar) {
  return (
    <Dialog.Root open={membro !== null} onOpenChange={(valor) => !valor && !removendo && aoFechar()}>
      <AnimatePresence>
        {membro && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" />
            </Dialog.Overlay>
            <Dialog.Content asChild>
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={{ duration: 0.22, ease: SUAVE }}
                className="fixed top-1/2 left-1/2 z-50 w-[min(26rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 rounded-3xl border border-borda-forte bg-elevado p-6 shadow-2xl shadow-black/60"
              >
                <div className="grid size-12 place-items-center rounded-2xl border border-perigo/25 bg-perigo/10 text-perigo">
                  <UserMinus className="size-5.5" />
                </div>
                <Dialog.Title className="mt-4 text-lg font-semibold tracking-tight">Remover {membro.nome.split(" ")[0]} da equipe?</Dialog.Title>
                <Dialog.Description className="mt-1 text-sm leading-relaxed text-texto-suave">
                  A pessoa não vai mais conseguir entrar no consultório. Os pacientes e registros que ela cadastrou continuam aqui. Se for só por um tempo, prefira <b className="text-texto">Bloquear acesso</b>.
                </Dialog.Description>
                <div className="mt-6 flex gap-3">
                  <button type="button" onClick={aoFechar} disabled={removendo} className="h-11 flex-1 rounded-xl border border-borda-forte bg-white/3 font-semibold transition hover:bg-white/6 disabled:opacity-60">
                    Cancelar
                  </button>
                  <button
                    type="button"
                    onClick={aoConfirmar}
                    disabled={removendo}
                    className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-perigo font-semibold text-white shadow-lg shadow-perigo/25 transition hover:brightness-110 disabled:opacity-70"
                  >
                    {removendo && <LoaderCircle className="size-4 animate-spin" />} Remover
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
/* Aba                                                                 */
/* ------------------------------------------------------------------ */

/** Configurações → Equipe: quem faz parte do consultório e o que cada um pode fazer. */
export function AbaEquipe() {
  const consultorio = useAuthStore((estado) => estado.consultorio);
  const perfil = usePerfil();
  const [membros, setMembros] = useState<MembroEquipe[] | null>(null);
  const [erroLista, setErroLista] = useState("");
  const [novoAberto, setNovoAberto] = useState(false);
  const [ocupado, setOcupado] = useState<string | null>(null);
  const [remover, setRemover] = useState<MembroEquipe | null>(null);
  const meuId = auth.currentUser?.uid ?? "";

  useEffect(() => {
    if (!consultorio) return;
    return ouvirEquipe(consultorio.id, setMembros, (falha) => setErroLista(mensagemDeErroEquipe(falha)));
  }, [consultorio]);

  if (!consultorio) return null;
  const meuPapel = consultorio.papel;
  const funcionarios = membros?.filter((membro) => membro.papel === "funcionario").length ?? 0;
  const administradores = membros?.filter((membro) => membro.papel !== "funcionario").length ?? 0;

  async function agir(acao: Parameters<PropsLinha["aoAgir"]>[0], membro: MembroEquipe) {
    if (!consultorio) return;
    if (acao === "remover") {
      setRemover(membro);
      return;
    }
    setOcupado(membro.id);
    const primeiro = membro.nome.split(" ")[0] || "A pessoa";
    try {
      if (acao === "promover") {
        await mudarPapel(consultorio.id, membro.id, "adm");
        notificar.sucesso(`${primeiro} agora é administrador`, { icone: ShieldCheck });
      } else if (acao === "rebaixar") {
        await mudarPapel(consultorio.id, membro.id, "funcionario");
        notificar.sucesso(`${primeiro} agora é funcionário`, { icone: ShieldMinus });
      } else if (acao === "bloquear") {
        await definirAcesso(consultorio.id, membro.id, false);
        notificar.sucesso(`Acesso de ${primeiro} bloqueado`, { descricao: "Vale na hora, mesmo se estiver com o sistema aberto.", icone: Lock });
      } else if (acao === "liberar") {
        await definirAcesso(consultorio.id, membro.id, true);
        notificar.sucesso(`Acesso de ${primeiro} liberado`, { icone: LockOpen });
      } else if (acao === "senha") {
        await enviarRedefinicaoDeSenha(membro.email);
        notificar.sucesso("E-mail enviado", { descricao: `${membro.email} recebeu um link para criar uma senha nova.`, icone: Mail });
      }
    } catch (falha) {
      notificar.erro("Não deu certo", { descricao: mensagemDeErroEquipe(falha) });
    } finally {
      setOcupado(null);
    }
  }

  async function confirmarRemocao() {
    if (!consultorio || !remover) return;
    setOcupado(remover.id);
    try {
      await removerDaEquipe(consultorio.id, remover.id);
      notificar.sucesso(`${remover.nome.split(" ")[0]} saiu da equipe`, { icone: UserMinus });
      setRemover(null);
    } catch (falha) {
      notificar.erro("Não deu certo", { descricao: mensagemDeErroEquipe(falha) });
    } finally {
      setOcupado(null);
    }
  }

  return (
    <div className="space-y-5">
      <CabecalhoAba titulo="Equipe" texto="Quem trabalha no consultório com você. Todos usam os mesmos pacientes, agenda e documentos." />

      <Secao
        icone={Users}
        titulo="Membros do consultório"
        texto={membros ? `${administradores} ${administradores === 1 ? "administrador" : "administradores"} · ${funcionarios} ${funcionarios === 1 ? "funcionário" : "funcionários"}` : "Carregando..."}
        extra={
          <div className="flex flex-wrap justify-end gap-2">
            <BotaoGerarPdf
              tamanho="p"
              opcoes={[
                {
                  id: "equipe",
                  rotulo: "Lista da equipe",
                  descricao: membros ? `${membros.length} ${membros.length === 1 ? "pessoa" : "pessoas"} · papéis e acesso` : undefined,
                  icone: Users,
                  bloqueio: membros ? undefined : "Carregando a equipe...",
                  gerar: async () => (await import("@/utils/pdf/relatorios/equipe")).pdfEquipe(membros ?? [], assinaturaDoPerfil(perfil)),
                },
              ]}
            />
            <button
              type="button"
              onClick={() => setNovoAberto(true)}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-4 text-[13px] font-bold text-fundo shadow-lg shadow-ouro/25 transition hover:brightness-110"
            >
              <UserPlus className="size-4" /> Novo membro
            </button>
          </div>
        }
      >
        {erroLista ? (
          <p className="flex items-center gap-2 p-5 text-[13px] text-perigo">
            <CircleAlert className="size-4" /> {erroLista}
          </p>
        ) : !membros ? (
          <p className="flex items-center gap-2 p-5 text-[13px] text-texto-suave">
            <LoaderCircle className="size-4 animate-spin text-ouro" /> Carregando a equipe...
          </p>
        ) : (
          <ul className="-m-4 divide-y divide-borda sm:-m-5">
            <AnimatePresence initial={false}>
              {membros.map((membro) => (
                <motion.li key={membro.id} layout initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, x: -16 }} transition={{ duration: 0.2, ease: SUAVE }}>
                  <LinhaMembro membro={membro} eu={membro.id === meuId} meuPapel={meuPapel} aoAgir={(acao, alvo) => void agir(acao, alvo)} ocupado={ocupado === membro.id} />
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
        {membros && membros.length === 1 && (
          <p className="mt-6 text-center text-[13px] text-texto-apagado">Só você por aqui. Clique em <b className="text-texto-suave">Novo membro</b> para cadastrar sua equipe.</p>
        )}
      </Secao>

      <Secao icone={ShieldCheck} titulo="O que cada um pode fazer">
        <ul className="grid gap-3 sm:grid-cols-3">
          {(
            [
              ["dono", "Tudo. É o único que promove administradores e que pode excluir o consultório."],
              ["adm", "Tudo: financeiro, dados da clínica, cópia dos dados e cadastro de funcionários."],
              ["funcionario", "Dashboard, pacientes, agenda, calendário, chat, orçamentos, documentos, serviços e o próprio perfil. Não vê o financeiro."],
            ] as [Papel, string][]
          ).map(([papel, texto]) => (
            <li key={papel} className="rounded-2xl border border-borda bg-white/3 p-3.5">
              <SeloPapel papel={papel} />
              <p className="mt-2 text-[12.5px] leading-relaxed text-texto-suave">{texto}</p>
            </li>
          ))}
        </ul>
      </Secao>

      <JanelaNovoMembro aberta={novoAberto} aoFechar={() => setNovoAberto(false)} consultorioId={consultorio.id} podeCriarAdm={meuPapel === "dono"} />
      <ConfirmarRemocao membro={remover} aoFechar={() => setRemover(null)} aoConfirmar={() => void confirmarRemocao()} removendo={ocupado !== null && ocupado === remover?.id} />
    </div>
  );
}
