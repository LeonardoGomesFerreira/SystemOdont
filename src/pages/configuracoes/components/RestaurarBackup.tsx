import { useEffect, useState } from "react";
import { Dialog } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import { ArchiveRestore, Check, CircleAlert, FileArchive, LoaderCircle, Merge, Replace, TriangleAlert, Users, X } from "lucide-react";
import {
  abrirArquivoDeBackup,
  COLECOES_BACKUP,
  restaurarBackup,
  totalDeRegistros,
  type BackupAberto,
  type ProgressoBackup,
  type ResultadoRestauracao,
} from "@/services/backup.service";
import { meuConsultorio } from "@/services/firebase/dados";
import { cn } from "@/utils/classes";
import { notificar } from "@/utils/notificar";

const SUAVE = [0.22, 1, 0.36, 1] as const;
const DOIS = (numero: number) => String(numero).padStart(2, "0");
const dataHora = (iso: string) => {
  const data = new Date(iso);
  return `${DOIS(data.getDate())}/${DOIS(data.getMonth() + 1)}/${data.getFullYear()} às ${DOIS(data.getHours())}:${DOIS(data.getMinutes())}`;
};

type Etapa = "lendo" | "revisar" | "restaurando" | "pronto" | "erro";

function Opcao({ ativa, aoEscolher, icone: Icone, titulo, texto, perigo }: { ativa: boolean; aoEscolher: () => void; icone: typeof Merge; titulo: string; texto: string; perigo?: boolean }) {
  return (
    <button
      type="button"
      onClick={aoEscolher}
      className={cn(
        "flex w-full items-start gap-3 rounded-2xl border p-3.5 text-left transition",
        ativa ? (perigo ? "border-perigo/45 bg-perigo/8" : "border-ouro/45 bg-ouro/8") : "border-borda bg-white/3 hover:border-borda-forte",
      )}
    >
      <span className={cn("mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border-2", ativa ? (perigo ? "border-perigo bg-perigo" : "border-ouro bg-ouro") : "border-borda-forte")}>
        {ativa && <Check className="size-3 text-fundo" strokeWidth={3.5} />}
      </span>
      <span className="min-w-0 flex-1">
        <span className="flex items-center gap-2 text-[13.5px] font-bold">
          <Icone className={cn("size-4", perigo ? "text-perigo" : "text-ouro")} /> {titulo}
        </span>
        <span className="mt-0.5 block text-[12px] leading-snug text-texto-suave">{texto}</span>
      </span>
    </button>
  );
}

function Marcar({ marcada, aoMudar, texto }: { marcada: boolean; aoMudar: (valor: boolean) => void; texto: string }) {
  return (
    <label className="flex cursor-pointer items-start gap-2.5 text-[13px] text-texto-suave">
      <input type="checkbox" checked={marcada} onChange={(evento) => aoMudar(evento.target.checked)} className="peer sr-only" />
      <span aria-hidden className={cn("mt-px grid size-4.5 shrink-0 place-items-center rounded-md border-2 transition peer-focus-visible:ring-2 peer-focus-visible:ring-ouro/40", marcada ? "border-ouro bg-ouro text-fundo" : "border-borda-forte")}>
        {marcada && <Check className="size-3" strokeWidth={3.5} />}
      </span>
      {texto}
    </label>
  );
}

/** Janela que lê o arquivo, mostra o que tem nele e devolve os dados. */
export function RestaurarBackup({ arquivo, aoFechar }: { arquivo: File | null; aoFechar: () => void }) {
  const [etapa, setEtapa] = useState<Etapa>("lendo");
  const [aberto, setAberto] = useState<BackupAberto | null>(null);
  const [erro, setErro] = useState("");
  const [substituir, setSubstituir] = useState(false);
  const [clinica, setClinica] = useState(true);
  const [equipe, setEquipe] = useState(false);
  const [ciente, setCiente] = useState(false);
  const [progresso, setProgresso] = useState<ProgressoBackup | null>(null);
  const [resultado, setResultado] = useState<ResultadoRestauracao | null>(null);

  useEffect(() => {
    if (!arquivo) return;
    setEtapa("lendo");
    setAberto(null);
    setErro("");
    setSubstituir(false);
    setClinica(true);
    setEquipe(false);
    setCiente(false);
    setProgresso(null);
    setResultado(null);
    let ativo = true;
    abrirArquivoDeBackup(arquivo)
      .then((lido) => {
        if (!ativo) return;
        setAberto(lido);
        setEtapa("revisar");
      })
      .catch((falha: unknown) => {
        if (!ativo) return;
        setErro(falha instanceof Error ? falha.message : "Não consegui abrir o arquivo.");
        setEtapa("erro");
      });
    return () => {
      ativo = false;
    };
  }, [arquivo]);

  const restaurando = etapa === "restaurando";
  const mesmoConsultorio = aberto ? aberto.backup.consultorio.id === meuConsultorio().id : false;
  const temEquipe = Boolean(aberto && mesmoConsultorio && aberto.backup.equipe.some((membro) => membro.papel !== "dono"));
  const temClinica = Boolean(aberto && Object.keys(aberto.backup.consultorio.dados).length > 0);

  async function restaurar() {
    if (!aberto) return;
    setEtapa("restaurando");
    try {
      const feito = await restaurarBackup(aberto, { substituir, clinica: clinica && temClinica, equipe: equipe && temEquipe }, setProgresso);
      setResultado(feito);
      setEtapa("pronto");
      notificar.sucesso("Backup restaurado", { descricao: `${feito.gravados.toLocaleString("pt-BR")} registros devolvidos.`, icone: ArchiveRestore });
    } catch (falha) {
      const codigo = (falha as { code?: string })?.code ?? "";
      setErro(
        codigo.includes("permission-denied")
          ? "O servidor recusou. Só o dono e os administradores podem restaurar."
          : codigo.includes("unavailable") || !navigator.onLine
            ? "Sem internet. Conecte e tente de novo: o que já foi devolvido continua lá."
            : falha instanceof Error
              ? falha.message
              : "Não deu certo.",
      );
      setEtapa("erro");
    }
  }

  const porcentagem = progresso ? Math.round((progresso.feitas / progresso.total) * 100) : 0;

  return (
    <Dialog.Root open={arquivo !== null} onOpenChange={(valor) => !valor && !restaurando && aoFechar()}>
      <AnimatePresence>
        {arquivo && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" />
            </Dialog.Overlay>
            <Dialog.Content asChild onEscapeKeyDown={(evento) => restaurando && evento.preventDefault()}>
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={{ duration: 0.22, ease: SUAVE }}
                className="fixed top-1/2 left-1/2 z-50 flex max-h-[calc(100dvh-2rem)] w-[min(34rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 flex-col overflow-hidden rounded-3xl border border-borda-forte bg-elevado shadow-2xl shadow-black/60"
              >
                <div className="flex items-start gap-4 border-b border-borda px-6 pt-6 pb-5">
                  <span className="grid size-12 shrink-0 place-items-center rounded-2xl border border-ciano/30 bg-ciano/12 text-ciano">
                    {etapa === "pronto" ? <Check className="size-6" /> : etapa === "lendo" || restaurando ? <LoaderCircle className="size-6 animate-spin" /> : <ArchiveRestore className="size-6" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <Dialog.Title className="text-lg font-bold tracking-tight">
                      {etapa === "lendo" && "Lendo o arquivo..."}
                      {etapa === "revisar" && "Restaurar este backup?"}
                      {restaurando && "Restaurando..."}
                      {etapa === "pronto" && "Dados devolvidos"}
                      {etapa === "erro" && "Não deu certo"}
                    </Dialog.Title>
                    <Dialog.Description className="mt-0.5 flex items-center gap-1.5 truncate text-[13px] text-texto-suave">
                      <FileArchive className="size-3.5 shrink-0" /> <span className="truncate">{arquivo.name}</span>
                    </Dialog.Description>
                  </div>
                  {!restaurando && (
                    <Dialog.Close className="grid size-8 shrink-0 place-items-center rounded-xl text-texto-apagado transition hover:bg-white/6 hover:text-texto" aria-label="Fechar">
                      <X className="size-4.5" />
                    </Dialog.Close>
                  )}
                </div>

                <div className="barra-fina min-h-0 flex-1 space-y-4 overflow-y-auto px-6 py-5">
                  {etapa === "erro" && (
                    <p role="alert" className="flex items-start gap-2 rounded-xl border border-perigo/30 bg-perigo/10 px-3.5 py-3 text-[13px] text-perigo">
                      <CircleAlert className="mt-0.5 size-4 shrink-0" /> {erro}
                    </p>
                  )}

                  {aberto && etapa === "revisar" && (
                    <>
                      <div className="rounded-2xl border border-borda bg-white/3 p-4">
                        <p className="text-[13px] text-texto-suave">
                          {aberto.backup.consultorio.nome ? <b className="text-texto">{aberto.backup.consultorio.nome}</b> : "Backup"} · feito em <b className="text-texto">{dataHora(aberto.backup.geradoEm)}</b>
                          {aberto.backup.geradoPor && <> por {aberto.backup.geradoPor}</>}
                        </p>
                        <ul className="mt-3 grid grid-cols-2 gap-x-4 gap-y-1.5 sm:grid-cols-3">
                          {COLECOES_BACKUP.filter(({ id }) => aberto.backup.totais[id] > 0).map(({ id, rotulo }) => (
                            <li key={id} className="text-[12.5px] text-texto-suave">
                              <b className="text-texto tabular-nums">{aberto.backup.totais[id].toLocaleString("pt-BR")}</b> {rotulo.toLowerCase()}
                            </li>
                          ))}
                        </ul>
                        {totalDeRegistros(aberto.backup) === 0 && <p className="mt-2 text-[12.5px] text-aviso">Este backup não tem registros.</p>}
                        {aberto.antigo && <p className="mt-3 text-[12px] text-texto-apagado">Cópia antiga (.json): traz os dados, mas não a equipe nem os dados da clínica.</p>}
                        {!aberto.antigo && !mesmoConsultorio && <p className="mt-3 text-[12px] text-texto-apagado">Este backup é de outro consultório (ou de uma conta excluída): os dados vêm para este, a equipe não.</p>}
                      </div>

                      <div className="space-y-2">
                        <Opcao ativa={!substituir} aoEscolher={() => setSubstituir(false)} icone={Merge} titulo="Juntar (recomendado)" texto="Devolve tudo o que está no backup. O que foi cadastrado depois dele continua aqui." />
                        <Opcao ativa={substituir} aoEscolher={() => setSubstituir(true)} perigo icone={Replace} titulo="Deixar igual ao backup" texto="Devolve o backup e APAGA o que foi cadastrado depois dele. Use se os dados atuais estiverem errados." />
                      </div>

                      <div className="space-y-2.5 rounded-2xl border border-borda bg-white/2 p-3.5">
                        {temClinica && <Marcar marcada={clinica} aoMudar={setClinica} texto="Devolver também os dados da clínica (nome, logo, contato e endereço)" />}
                        {temEquipe && <Marcar marcada={equipe} aoMudar={setEquipe} texto="Recolocar na equipe quem estava no backup e foi removido depois" />}
                        <Marcar
                          marcada={ciente}
                          aoMudar={setCiente}
                          texto={substituir ? "Entendo que o que foi cadastrado depois do backup será apagado." : "Entendo que os registros do backup vão substituir as versões atuais deles."}
                        />
                      </div>

                      {substituir && (
                        <p className="flex items-start gap-2 text-[12.5px] text-aviso">
                          <TriangleAlert className="mt-0.5 size-4 shrink-0" /> Dica: faça um backup de agora antes, para poder voltar se precisar.
                        </p>
                      )}
                    </>
                  )}

                  {restaurando && (
                    <div className="space-y-2 py-2">
                      <div className="flex items-center justify-between text-[13px]">
                        <span className="text-texto-suave">{progresso?.rotulo ?? "Começando"}...</span>
                        <b className="tabular-nums">{porcentagem}%</b>
                      </div>
                      <div className="h-2 overflow-hidden rounded-full bg-white/6">
                        <motion.div className="h-full rounded-full bg-linear-to-r from-ciano to-ouro" animate={{ width: `${porcentagem}%` }} transition={{ duration: 0.3 }} />
                      </div>
                      <p className="text-[12px] text-texto-apagado">Não feche o SystemOdont até terminar.</p>
                    </div>
                  )}

                  {etapa === "pronto" && resultado && (
                    <div className="space-y-2 rounded-2xl border border-sucesso/30 bg-sucesso/8 p-4 text-[13px] text-texto-suave">
                      <p>
                        <b className="text-texto">{resultado.gravados.toLocaleString("pt-BR")}</b> registros devolvidos.
                      </p>
                      {resultado.apagados > 0 && (
                        <p>
                          <b className="text-texto">{resultado.apagados.toLocaleString("pt-BR")}</b> registros que não estavam no backup foram apagados.
                        </p>
                      )}
                      {resultado.equipeDevolvida > 0 && (
                        <p className="flex items-center gap-1.5">
                          <Users className="size-3.5" /> {resultado.equipeDevolvida} {resultado.equipeDevolvida === 1 ? "pessoa voltou" : "pessoas voltaram"} para a equipe.
                        </p>
                      )}
                      <p className="text-[12px]">As telas já mostram os dados devolvidos.</p>
                    </div>
                  )}
                </div>

                <div className="flex items-center justify-end gap-3 border-t border-borda bg-black/10 px-6 py-4">
                  {etapa === "revisar" ? (
                    <>
                      <Dialog.Close className="h-11 rounded-xl px-4 text-[13.5px] font-semibold text-texto-suave transition hover:bg-white/6 hover:text-texto">Cancelar</Dialog.Close>
                      <button
                        type="button"
                        disabled={!ciente || !aberto || totalDeRegistros(aberto.backup) === 0}
                        onClick={() => void restaurar()}
                        className={cn(
                          "inline-flex h-11 items-center gap-2 rounded-xl px-5 text-[13.5px] font-bold shadow-lg transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none",
                          substituir ? "bg-perigo text-white shadow-perigo/25" : "bg-linear-to-r from-ouro to-ouro-escuro text-fundo shadow-ouro/25",
                        )}
                      >
                        <ArchiveRestore className="size-4" /> Restaurar
                      </button>
                    </>
                  ) : (
                    !restaurando && (
                      <Dialog.Close className="inline-flex h-11 items-center rounded-xl border border-borda-forte bg-white/4 px-5 text-[13.5px] font-semibold transition hover:bg-white/8">
                        {etapa === "pronto" ? "Concluir" : "Fechar"}
                      </Dialog.Close>
                    )
                  )}
                </div>
              </motion.div>
            </Dialog.Content>
          </Dialog.Portal>
        )}
      </AnimatePresence>
    </Dialog.Root>
  );
}
