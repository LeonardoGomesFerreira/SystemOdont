import { useId, useState, type FormEvent } from "react";
import { AnimatePresence, motion } from "motion/react";
import { CalendarDays, Clock, Eye, EyeOff, KeyRound, LoaderCircle, LogOut, Mail, MailCheck, Send, ShieldCheck, ShieldAlert } from "lucide-react";
import { sair } from "@/services/auth.service";
import { infoDaConta, mensagemDeErroAuth, reenviarConfirmacao, trocarEmail, trocarSenha } from "@/services/configuracoes.service";
import { cn } from "@/utils/classes";
import { notificar } from "@/utils/notificar";
import { useAuthStore } from "@/stores/auth.store";
import { ExcluirConta } from "./ExcluirConta";
import { CabecalhoAba, LinhaInfo, Secao } from "./Pecas";

const PROVEDOR: Record<string, string> = { password: "E-mail e senha", "google.com": "Google", "facebook.com": "Facebook", "apple.com": "Apple" };

/** Força da senha de 0 a 4 (só para orientar, não bloqueia). */
function forcaDaSenha(senha: string): number {
  if (!senha) return 0;
  let pontos = senha.length >= 8 ? 1 : 0;
  if (senha.length >= 12) pontos += 1;
  if (/[a-z]/.test(senha) && /[A-Z]/.test(senha)) pontos += 1;
  if (/\d/.test(senha) && /[^\w\s]/.test(senha)) pontos += 1;
  return Math.max(senha.length >= 6 ? 1 : 0, pontos);
}
const NIVEIS = [
  { rotulo: "", cor: "bg-white/10" },
  { rotulo: "Fraca", cor: "bg-perigo" },
  { rotulo: "Razoável", cor: "bg-aviso" },
  { rotulo: "Boa", cor: "bg-ciano" },
  { rotulo: "Forte", cor: "bg-sucesso" },
];

const dataLonga = (iso: string | null) => (iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" }) : "—");

/** Acesso: e-mail, senha, sair e excluir a conta. */
export function AbaConta() {
  const ehDono = useAuthStore((estado) => estado.consultorio?.papel === "dono");
  const [info] = useState(infoDaConta);
  const comSenha = info?.provedores.includes("password") ?? false;
  const [enviando, setEnviando] = useState(false);
  const [saindo, setSaindo] = useState(false);

  async function confirmarEmail() {
    setEnviando(true);
    try {
      await reenviarConfirmacao();
      notificar.sucesso("E-mail de confirmação enviado", { descricao: `Abra a caixa de entrada de ${info?.email}.`, icone: MailCheck });
    } catch (erro) {
      notificar.erro("Não consegui enviar", { descricao: mensagemDeErroAuth(erro) });
    } finally {
      setEnviando(false);
    }
  }

  async function sairDaConta() {
    setSaindo(true);
    try {
      await sair();
    } catch (erro) {
      notificar.falha(erro, "Não consegui sair");
      setSaindo(false);
    }
  }

  return (
    <div className="space-y-5">
      <CabecalhoAba titulo="Conta e segurança" texto="Como você entra no SystemOdont." />

      <Secao icone={ShieldCheck} titulo="Seu acesso">
        <LinhaInfo
          icone={Mail}
          rotulo="E-mail"
          valor={info?.email || "—"}
          extra={
            info?.confirmado ? (
              <span className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-sucesso/12 px-2.5 py-1 text-[11.5px] font-semibold text-sucesso">
                <ShieldCheck className="size-3.5" /> Confirmado
              </span>
            ) : (
              <button
                type="button"
                onClick={() => void confirmarEmail()}
                disabled={enviando}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-full bg-aviso/12 px-2.5 py-1 text-[11.5px] font-semibold text-aviso transition hover:bg-aviso/20 disabled:opacity-60"
              >
                {enviando ? <LoaderCircle className="size-3.5 animate-spin" /> : <ShieldAlert className="size-3.5" />} Confirmar e-mail
              </button>
            )
          }
        />
        <LinhaInfo
          icone={KeyRound}
          rotulo="Entra com"
          valor={
            <span className="flex flex-wrap gap-1.5 pt-0.5">
              {(info?.provedores.length ? info.provedores : ["password"]).map((provedor) => (
                <span key={provedor} className="rounded-full border border-borda bg-white/4 px-2 py-0.5 text-[12px]">
                  {PROVEDOR[provedor] ?? provedor}
                </span>
              ))}
            </span>
          }
        />
        <LinhaInfo icone={CalendarDays} rotulo="Conta criada em" valor={dataLonga(info?.criadaEm ?? null)} />
        <LinhaInfo icone={Clock} rotulo="Último acesso" valor={dataLonga(info?.ultimoAcesso ?? null)} />
      </Secao>

      {comSenha ? (
        <div className="grid gap-5 xl:grid-cols-2">
          <TrocarSenha />
          <TrocarEmail emailAtual={info?.email ?? ""} />
        </div>
      ) : (
        <p className="flex items-start gap-3 rounded-2xl border border-borda bg-white/2 px-4 py-3 text-[13px] text-texto-suave">
          <KeyRound className="mt-0.5 size-4 shrink-0 text-ouro" />
          Você entra com {info?.provedores.map((provedor) => PROVEDOR[provedor] ?? provedor).join(" e ") || "uma conta externa"}. Senha e e-mail são cuidados por lá — não há senha para trocar aqui.
        </p>
      )}

      <Secao icone={LogOut} titulo="Sair deste computador" texto="Seus dados continuam salvos na nuvem.">
        <button
          type="button"
          onClick={() => void sairDaConta()}
          disabled={saindo}
          className="inline-flex h-11 items-center gap-2 rounded-xl border border-perigo/35 bg-perigo/8 px-4 text-[13px] font-semibold text-perigo transition hover:bg-perigo/14 disabled:opacity-60"
        >
          {saindo ? <LoaderCircle className="size-4 animate-spin" /> : <LogOut className="size-4" />} Sair da conta
        </button>
      </Secao>

      {/* Excluir apaga o consultório inteiro: só o dono */}
      {ehDono && <ExcluirConta />}
    </div>
  );
}

/* ------------------------------------------------------------------ */

function CampoSenha({ rotulo, valor, aoMudar, autoComplete, erro }: { rotulo: string; valor: string; aoMudar: (valor: string) => void; autoComplete: string; erro?: string }) {
  const [ver, setVer] = useState(false);
  const id = useId();
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-texto-suave">
        {rotulo}
      </label>
      <span className={cn("flex h-11 items-center rounded-xl border bg-white/3 transition focus-within:ring-4", erro ? "border-perigo/70 focus-within:ring-perigo/15" : "border-borda-forte focus-within:border-ciano/70 focus-within:ring-ciano/12")}>
        <KeyRound className="ml-3.5 size-4 shrink-0 text-texto-apagado" />
        <input id={id} type={ver ? "text" : "password"} aria-invalid={erro ? true : undefined} value={valor} onChange={(evento) => aoMudar(evento.target.value)} autoComplete={autoComplete} className="h-full min-w-0 flex-1 bg-transparent px-3 text-[14px] outline-none" />
        <button type="button" onClick={() => setVer((atual) => !atual)} aria-label={ver ? "Esconder senha" : "Mostrar senha"} className="mr-1.5 grid size-8 place-items-center rounded-lg text-texto-apagado transition hover:text-texto">
          {ver ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        </button>
      </span>
      {erro && <span className="mt-1.5 block text-[12px] font-medium text-perigo">{erro}</span>}
    </div>
  );
}

function TrocarSenha() {
  const [atual, setAtual] = useState("");
  const [nova, setNova] = useState("");
  const [repetir, setRepetir] = useState("");
  const [erros, setErros] = useState<{ atual?: string; nova?: string; repetir?: string }>({});
  const [salvando, setSalvando] = useState(false);
  const forca = forcaDaSenha(nova);

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    const novos: typeof erros = {};
    if (!atual) novos.atual = "Digite a senha que você usa hoje.";
    if (nova.length < 6) novos.nova = "Use pelo menos 6 caracteres.";
    else if (nova === atual) novos.nova = "A nova senha precisa ser diferente.";
    if (repetir !== nova) novos.repetir = "As senhas não são iguais.";
    setErros(novos);
    if (Object.keys(novos).length > 0) return;
    setSalvando(true);
    try {
      await trocarSenha(atual, nova);
      setAtual("");
      setNova("");
      setRepetir("");
      notificar.sucesso("Senha alterada", { descricao: "Use a nova senha no próximo acesso.", icone: ShieldCheck });
    } catch (erro) {
      const mensagem = mensagemDeErroAuth(erro);
      if (mensagem.includes("senha atual")) setErros({ atual: mensagem });
      else notificar.erro("Não consegui trocar a senha", { descricao: mensagem });
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Secao icone={KeyRound} titulo="Trocar senha">
      <form onSubmit={(evento) => void enviar(evento)} className="space-y-4">
        <CampoSenha rotulo="Senha atual" valor={atual} aoMudar={setAtual} autoComplete="current-password" erro={erros.atual} />
        <div>
          <CampoSenha rotulo="Nova senha" valor={nova} aoMudar={setNova} autoComplete="new-password" erro={erros.nova} />
          <AnimatePresence>
            {nova && (
              <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: "auto" }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
                <div className="mt-2 flex items-center gap-2">
                  <div className="grid flex-1 grid-cols-4 gap-1">
                    {[1, 2, 3, 4].map((nivel) => (
                      <span key={nivel} className={cn("h-1.5 rounded-full transition-colors duration-300", forca >= nivel ? NIVEIS[forca]!.cor : "bg-white/8")} />
                    ))}
                  </div>
                  <span className="w-16 text-right text-[11.5px] font-semibold text-texto-suave">{NIVEIS[forca]!.rotulo}</span>
                </div>
                <p className="mt-1 text-[11.5px] text-texto-apagado">Dica: 8+ caracteres misturando letras maiúsculas, números e símbolos.</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
        <CampoSenha rotulo="Repita a nova senha" valor={repetir} aoMudar={setRepetir} autoComplete="new-password" erro={erros.repetir} />
        <button type="submit" disabled={salvando} className="inline-flex h-11 items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-5 text-[13px] font-semibold text-fundo shadow-lg shadow-ouro/20 transition hover:brightness-110 disabled:opacity-60">
          {salvando ? <LoaderCircle className="size-4 animate-spin" /> : <ShieldCheck className="size-4" />} Alterar senha
        </button>
      </form>
    </Secao>
  );
}

function TrocarEmail({ emailAtual }: { emailAtual: string }) {
  const [novo, setNovo] = useState("");
  const [senha, setSenha] = useState("");
  const [erros, setErros] = useState<{ novo?: string; senha?: string }>({});
  const [enviando, setEnviando] = useState(false);
  const [enviadoPara, setEnviadoPara] = useState("");

  async function enviar(evento: FormEvent) {
    evento.preventDefault();
    const limpo = novo.trim().toLowerCase();
    const novos: typeof erros = {};
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(limpo)) novos.novo = "Digite um e-mail válido.";
    else if (limpo === emailAtual.toLowerCase()) novos.novo = "Esse já é o seu e-mail.";
    if (!senha) novos.senha = "Confirme com a sua senha.";
    setErros(novos);
    if (Object.keys(novos).length > 0) return;
    setEnviando(true);
    try {
      await trocarEmail(senha, limpo);
      setEnviadoPara(limpo);
      setNovo("");
      setSenha("");
    } catch (erro) {
      const mensagem = mensagemDeErroAuth(erro);
      if (mensagem.includes("senha atual")) setErros({ senha: mensagem });
      else setErros({ novo: mensagem });
    } finally {
      setEnviando(false);
    }
  }

  return (
    <Secao icone={Mail} titulo="Trocar e-mail" texto="A troca só vale depois que você confirmar no e-mail novo.">
      <AnimatePresence mode="wait" initial={false}>
        {enviadoPara ? (
          <motion.div key="ok" initial={{ opacity: 0, scale: 0.97 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }} className="rounded-2xl border border-sucesso/30 bg-sucesso/8 p-4 text-[13px]">
            <MailCheck className="mb-2 size-6 text-sucesso" />
            <p className="font-semibold">Link enviado para {enviadoPara}</p>
            <p className="mt-0.5 text-texto-suave">Abra esse e-mail e clique no link. Até lá, continue entrando com {emailAtual}.</p>
            <button type="button" onClick={() => setEnviadoPara("")} className="mt-3 text-[12.5px] font-semibold text-ouro hover:underline">
              Usar outro e-mail
            </button>
          </motion.div>
        ) : (
          <motion.form key="form" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} onSubmit={(evento) => void enviar(evento)} className="space-y-4">
            <label className="block">
              <span className="mb-1.5 block text-[13px] font-medium text-texto-suave">Novo e-mail</span>
              <span className={cn("flex h-11 items-center rounded-xl border bg-white/3 transition focus-within:ring-4", erros.novo ? "border-perigo/70 focus-within:ring-perigo/15" : "border-borda-forte focus-within:border-ciano/70 focus-within:ring-ciano/12")}>
                <Mail className="ml-3.5 size-4 shrink-0 text-texto-apagado" />
                <input type="email" value={novo} onChange={(evento) => setNovo(evento.target.value)} autoComplete="email" placeholder="novo@email.com" className="h-full min-w-0 flex-1 bg-transparent px-3 text-[14px] outline-none placeholder:text-texto-apagado" />
              </span>
              {erros.novo && <span className="mt-1.5 block text-[12px] font-medium text-perigo">{erros.novo}</span>}
            </label>
            <CampoSenha rotulo="Sua senha (para confirmar)" valor={senha} aoMudar={setSenha} autoComplete="current-password" erro={erros.senha} />
            <button type="submit" disabled={enviando} className="inline-flex h-11 items-center gap-2 rounded-xl border border-borda-forte bg-white/4 px-5 text-[13px] font-semibold transition hover:bg-white/8 disabled:opacity-60">
              {enviando ? <LoaderCircle className="size-4 animate-spin" /> : <Send className="size-4" />} Enviar link de confirmação
            </button>
          </motion.form>
        )}
      </AnimatePresence>
    </Secao>
  );
}
