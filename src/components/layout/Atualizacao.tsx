import { useEffect } from "react";
import { Dialog } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import { CircleAlert, Download, LoaderCircle, RotateCw, Sparkles, X } from "lucide-react";
import { IMAGENS } from "@/constants/imagens";
import { iniciarProcuraDeAtualizacoes, useAtualizacao } from "@/stores/atualizacao.store";
import { cn } from "@/utils/classes";

const SUAVE = [0.22, 1, 0.36, 1] as const;
const RAIO = 21;
const VOLTA = 2 * Math.PI * RAIO;

/* ------------------------------------------------------------------ */
/* Botão no topo (ao lado do "Sincronizado")                           */
/* ------------------------------------------------------------------ */

/** Só aparece quando tem versão nova. Clicou: vira a barra "Atualizando 46%". */
export function BotaoAtualizacao() {
  const situacao = useAtualizacao((estado) => estado.situacao);
  const versaoNova = useAtualizacao((estado) => estado.versaoNova);
  const progresso = useAtualizacao((estado) => estado.progresso);
  const baixar = useAtualizacao((estado) => estado.baixar);
  const reiniciar = useAtualizacao((estado) => estado.reiniciar);

  useEffect(() => iniciarProcuraDeAtualizacoes(), []);

  const visivel = situacao === "disponivel" || situacao === "baixando" || situacao === "instalando" || situacao === "pronto" || (situacao === "erro" && Boolean(versaoNova));
  const porcentagem = progresso === null ? null : Math.round(progresso * 100);

  return (
    <AnimatePresence initial={false}>
      {visivel && (
        <motion.div key="atualizacao" initial={{ opacity: 0, scale: 0.9, x: 8 }} animate={{ opacity: 1, scale: 1, x: 0 }} exit={{ opacity: 0, scale: 0.9 }} transition={{ duration: 0.25, ease: SUAVE }} className="flex">
          {situacao === "baixando" || situacao === "instalando" ? (
            <div
              role="progressbar"
              aria-label="Atualizando o SystemOdont"
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={porcentagem ?? undefined}
              className="relative inline-flex h-7 w-40 items-center gap-1.5 overflow-hidden rounded-full border border-ciano/30 bg-ciano/10 px-2.5 text-xs font-semibold text-ciano"
            >
              <motion.span
                aria-hidden
                className="absolute inset-y-0 left-0 bg-ciano/18"
                initial={false}
                animate={{ width: situacao === "instalando" ? "100%" : `${porcentagem ?? 8}%` }}
                transition={{ duration: 0.3, ease: "easeOut" }}
              />
              <RotateCw className="relative size-3.5 animate-spin [animation-duration:1.4s]" />
              <span className="relative tabular-nums">{situacao === "instalando" ? "Instalando..." : porcentagem === null ? "Atualizando..." : `Atualizando ${porcentagem}%`}</span>
            </div>
          ) : situacao === "pronto" ? (
            <button
              type="button"
              onClick={() => void reiniciar()}
              className="inline-flex h-7 items-center gap-1.5 rounded-full bg-linear-to-r from-ouro to-ouro-escuro px-3 text-xs font-bold text-fundo shadow-md shadow-ouro/25 transition hover:brightness-110"
            >
              <RotateCw className="size-3.5" /> Reiniciar e atualizar
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void baixar()}
              title={situacao === "erro" ? "Não deu certo da última vez. Clique para tentar de novo." : `Baixar a versão ${versaoNova}`}
              className={cn(
                "group relative inline-flex h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-semibold transition hover:brightness-110",
                situacao === "erro" ? "border-aviso/30 bg-aviso/10 text-aviso" : "border-ouro/40 bg-ouro/12 text-ouro-claro",
              )}
            >
              {situacao !== "erro" && (
                <span aria-hidden className="absolute -top-0.5 -right-0.5 flex size-2">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-ouro opacity-70" />
                  <span className="relative inline-flex size-2 rounded-full bg-ouro" />
                </span>
              )}
              {situacao === "erro" ? <CircleAlert className="size-3.5" /> : <Download className="size-3.5 transition group-hover:translate-y-px" />}
              {situacao === "erro" ? "Tentar atualizar de novo" : `Atualizar · v${versaoNova}`}
            </button>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ------------------------------------------------------------------ */
/* No meio do topo: logo com o anel girando                            */
/* ------------------------------------------------------------------ */

/** Logo do SystemOdont com um anel girando em volta, enquanto baixa/instala. */
export function CentroAtualizacao() {
  const situacao = useAtualizacao((estado) => estado.situacao);
  const versaoNova = useAtualizacao((estado) => estado.versaoNova);
  const progresso = useAtualizacao((estado) => estado.progresso);
  const ativo = situacao === "baixando" || situacao === "instalando";
  const fracao = situacao === "instalando" ? 1 : (progresso ?? 0);

  return (
    <AnimatePresence>
      {ativo && (
        <motion.div
          key="centro-atualizacao"
          initial={{ opacity: 0, y: -6, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: -6, scale: 0.95 }}
          transition={{ duration: 0.3, ease: SUAVE }}
          className="pointer-events-none absolute top-1/2 left-1/2 hidden -translate-x-1/2 -translate-y-1/2 items-center gap-3 min-[1340px]:flex"
          aria-hidden
        >
          <span className="relative grid size-12 place-items-center">
            {/* trilho + quanto já baixou */}
            <svg viewBox="0 0 48 48" className="absolute inset-0 size-full -rotate-90">
              <circle cx="24" cy="24" r={RAIO} fill="none" className="stroke-white/8" strokeWidth="3" />
              <motion.circle
                cx="24"
                cy="24"
                r={RAIO}
                fill="none"
                className="stroke-ciano"
                strokeWidth="3"
                strokeLinecap="round"
                strokeDasharray={VOLTA}
                initial={false}
                animate={{ strokeDashoffset: VOLTA * (1 - fracao) }}
                transition={{ duration: 0.35, ease: "easeOut" }}
              />
            </svg>
            {/* o pedaço dourado que fica girando (efeito "carregando") */}
            <svg viewBox="0 0 48 48" className="absolute inset-0 size-full animate-spin [animation-duration:1.1s]">
              <circle cx="24" cy="24" r={RAIO} fill="none" className="stroke-ouro" strokeWidth="3" strokeLinecap="round" strokeDasharray={`${VOLTA * 0.14} ${VOLTA}`} />
            </svg>
            <motion.img src={IMAGENS.logo} alt="" className="relative size-8 object-contain drop-shadow-[0_4px_12px_rgb(212_175_55/0.35)]" animate={{ scale: [1, 1.06, 1] }} transition={{ duration: 1.6, repeat: Infinity, ease: "easeInOut" }} />
          </span>
          {/* O texto só cabe em tela bem larga; nas outras fica só o logo girando */}
          <span className="hidden leading-tight 2xl:block">
            <motion.span className="block text-[13px] font-semibold text-texto" animate={{ opacity: [0.65, 1, 0.65] }} transition={{ duration: 1.8, repeat: Infinity, ease: "easeInOut" }}>
              {situacao === "instalando" ? "Instalando a atualização" : "Atualizando o SystemOdont"}
            </motion.span>
            <span className="block text-[11.5px] text-texto-apagado tabular-nums">
              {situacao === "instalando" ? "O app vai reiniciar sozinho" : `Versão ${versaoNova}${progresso !== null ? ` · ${Math.round(progresso * 100)}%` : ""}`}
            </span>
          </span>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

/* ------------------------------------------------------------------ */
/* Janela "Saiu versão nova" (ao abrir o app)                          */
/* ------------------------------------------------------------------ */

export function AvisoAtualizacao() {
  const aberto = useAtualizacao((estado) => estado.avisoAberto);
  const versaoNova = useAtualizacao((estado) => estado.versaoNova);
  const versaoAtual = useAtualizacao((estado) => estado.versaoAtual);
  const notas = useAtualizacao((estado) => estado.notas);
  const baixar = useAtualizacao((estado) => estado.baixar);
  const adiar = useAtualizacao((estado) => estado.adiar);

  const linhas = notas
    .split(/\r?\n/)
    .map((linha) => linha.replace(/^[-*#\s]+/, "").trim())
    // "SystemOdont 1.0.4" (o texto padrão da publicação) não diz nada: some
    .filter((linha) => linha && !/^SystemOdont\s+v?\d/i.test(linha))
    .slice(0, 8);

  return (
    <Dialog.Root open={aberto} onOpenChange={(valor) => !valor && adiar()}>
      <AnimatePresence>
        {aberto && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm" />
            </Dialog.Overlay>
            <Dialog.Content asChild onOpenAutoFocus={(evento) => evento.preventDefault()}>
              <motion.div
                initial={{ opacity: 0, scale: 0.94, y: 14 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 8 }}
                transition={{ duration: 0.28, ease: SUAVE }}
                className="fixed top-1/2 left-1/2 z-50 w-[min(28rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-3xl border border-ouro/25 bg-elevado shadow-2xl shadow-black/60"
              >
                <div aria-hidden className="pointer-events-none absolute -top-24 -right-16 size-64 rounded-full bg-ouro/15 blur-3xl" />
                <div className="relative p-6">
                  <Dialog.Close className="absolute top-4 right-4 grid size-8 place-items-center rounded-xl text-texto-apagado transition hover:bg-white/6 hover:text-texto" aria-label="Fechar">
                    <X className="size-4.5" />
                  </Dialog.Close>
                  <motion.img src={IMAGENS.logo} alt="" className="size-14 object-contain drop-shadow-[0_8px_24px_rgb(212_175_55/0.35)]" animate={{ y: [0, -4, 0] }} transition={{ duration: 3, repeat: Infinity, ease: "easeInOut" }} />
                  <p className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-ouro/35 bg-ouro/10 px-2.5 py-0.5 text-[11.5px] font-semibold text-ouro-claro">
                    <Sparkles className="size-3" /> Versão {versaoNova}
                  </p>
                  <Dialog.Title className="mt-2 text-xl font-bold tracking-tight">Saiu uma versão nova!</Dialog.Title>
                  <Dialog.Description className="mt-1 text-[13.5px] leading-relaxed text-texto-suave">
                    Atualiza aqui mesmo, sem baixar instalador. {versaoAtual && <>Você está na {versaoAtual}. </>}Seus dados não são afetados.
                  </Dialog.Description>
                  {linhas.length > 0 && (
                    <ul className="mt-4 space-y-1.5 rounded-2xl border border-borda bg-white/3 p-3.5">
                      {linhas.map((linha, indice) => (
                        <li key={indice} className="flex items-start gap-2 text-[13px] text-texto-suave">
                          <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-ouro" /> {linha}
                        </li>
                      ))}
                    </ul>
                  )}
                  <div className="mt-6 flex gap-3">
                    <button type="button" onClick={adiar} className="h-11 flex-1 rounded-xl border border-borda-forte bg-white/3 text-[13.5px] font-semibold transition hover:bg-white/6">
                      Mais tarde
                    </button>
                    <button
                      type="button"
                      onClick={() => void baixar()}
                      className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro text-[13.5px] font-bold text-fundo shadow-lg shadow-ouro/25 transition hover:brightness-110"
                    >
                      <Download className="size-4" /> Atualizar agora
                    </button>
                  </div>
                  <p className="mt-3 text-center text-[11.5px] text-texto-apagado">Dá para continuar usando enquanto baixa. No fim, é só reiniciar.</p>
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
/* Configurações → Sobre                                               */
/* ------------------------------------------------------------------ */

/** Botão "Procurar atualizações" e a situação atual. */
export function ProcurarAtualizacoes() {
  const situacao = useAtualizacao((estado) => estado.situacao);
  const versaoNova = useAtualizacao((estado) => estado.versaoNova);
  const erro = useAtualizacao((estado) => estado.erro);
  const progresso = useAtualizacao((estado) => estado.progresso);
  const procurar = useAtualizacao((estado) => estado.procurar);
  const baixar = useAtualizacao((estado) => estado.baixar);
  const reiniciar = useAtualizacao((estado) => estado.reiniciar);

  const texto =
    situacao === "procurando"
      ? "Procurando..."
      : situacao === "em-dia"
        ? "Você já está na versão mais nova."
        : situacao === "disponivel"
          ? `Versão ${versaoNova} disponível.`
          : situacao === "baixando"
            ? `Baixando a versão ${versaoNova}${progresso !== null ? ` · ${Math.round(progresso * 100)}%` : "..."}`
            : situacao === "instalando"
              ? "Instalando... o app vai reiniciar."
              : situacao === "pronto"
                ? `Versão ${versaoNova} baixada. Falta reiniciar.`
                : situacao === "erro"
                  ? erro
                  : "O app procura sozinho ao abrir e a cada 6 horas.";

  const ocupado = situacao === "procurando" || situacao === "baixando" || situacao === "instalando";

  return (
    <div className="flex flex-wrap items-center gap-3 border-t border-borda pt-4">
      <p className={cn("min-w-48 flex-1 text-[12.5px]", situacao === "erro" ? "text-aviso" : situacao === "em-dia" ? "text-sucesso" : "text-texto-suave")}>{texto}</p>
      {situacao === "pronto" ? (
        <button type="button" onClick={() => void reiniciar()} className="inline-flex h-10 items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-4 text-[13px] font-bold text-fundo shadow-md shadow-ouro/20 transition hover:brightness-110">
          <RotateCw className="size-4" /> Reiniciar e atualizar
        </button>
      ) : situacao === "disponivel" ? (
        <button type="button" onClick={() => void baixar()} className="inline-flex h-10 items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-4 text-[13px] font-bold text-fundo shadow-md shadow-ouro/20 transition hover:brightness-110">
          <Download className="size-4" /> Atualizar agora
        </button>
      ) : (
        <button
          type="button"
          disabled={ocupado}
          onClick={() => void procurar(true)}
          className="inline-flex h-10 items-center gap-2 rounded-xl border border-borda-forte bg-white/4 px-4 text-[13px] font-semibold transition hover:bg-white/8 disabled:cursor-wait disabled:opacity-60"
        >
          {ocupado ? <LoaderCircle className="size-4 animate-spin" /> : <RotateCw className="size-4" />} Procurar atualizações
        </button>
      )}
    </div>
  );
}
