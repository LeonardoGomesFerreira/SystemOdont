import { useEffect, useState } from "react";
import { Popover } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import { CloudCheck, CloudOff, CloudUpload, HardDrive, LoaderCircle, RefreshCw, Wifi, WifiOff, type LucideIcon } from "lucide-react";
import { sincronizarAgora, useSincronizacao } from "@/stores/sincronizacao.store";
import { cn } from "@/utils/classes";

const SUAVE = [0.22, 1, 0.36, 1] as const;

type Situacao = "sincronizado" | "enviando" | "offline";

const VISUAL: Record<Situacao, { icone: LucideIcon; cor: string; titulo: string }> = {
  sincronizado: { icone: CloudCheck, cor: "border-sucesso/25 bg-sucesso/10 text-sucesso", titulo: "Tudo salvo na nuvem" },
  enviando: { icone: CloudUpload, cor: "border-ciano/30 bg-ciano/10 text-ciano", titulo: "Enviando para a nuvem" },
  offline: { icone: CloudOff, cor: "border-aviso/30 bg-aviso/10 text-aviso", titulo: "Trabalhando sem internet" },
};

function haQuantoTempo(momento: number | null, agora: number): string {
  if (momento === null) return "—";
  const segundos = Math.max(0, Math.round((agora - momento) / 1000));
  if (segundos < 45) return "agora mesmo";
  const minutos = Math.round(segundos / 60);
  if (minutos < 60) return `há ${minutos} min`;
  const horas = Math.round(minutos / 60);
  if (horas < 24) return `há ${horas} h`;
  return new Date(momento).toLocaleString("pt-BR", { day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });
}

/**
 * Selo no topo da tela: "Sincronizado", "Enviando 3..." ou "Offline · 3 no PC".
 * Clicando, mostra os detalhes e o botão "Sincronizar agora".
 */
export function IndicadorSincronizacao() {
  const online = useSincronizacao((estado) => estado.online);
  const pendentes = useSincronizacao((estado) => estado.pendentes);
  const feitasOffline = useSincronizacao((estado) => estado.feitasOffline);
  const filaAntiga = useSincronizacao((estado) => estado.filaAntiga);
  const ultima = useSincronizacao((estado) => estado.ultimaSincronizacao);
  const [agora, setAgora] = useState(() => Date.now());
  const [tentando, setTentando] = useState(false);

  // Atualiza o "há X min"
  useEffect(() => {
    const relogio = window.setInterval(() => setAgora(Date.now()), 30_000);
    return () => window.clearInterval(relogio);
  }, []);

  const situacao: Situacao = !online ? "offline" : pendentes > 0 || filaAntiga ? "enviando" : "sincronizado";
  const { icone: Icone, cor, titulo } = VISUAL[situacao];
  const naFila = Math.max(pendentes, feitasOffline);

  const rotulo = situacao === "offline" ? (naFila > 0 ? `Offline · ${naFila} no PC` : "Offline") : situacao === "enviando" ? (pendentes > 0 ? `Enviando ${pendentes}...` : "Enviando...") : "Sincronizado";

  const explicacao =
    situacao === "offline"
      ? "Pode continuar usando normalmente. Tudo que você fizer fica salvo neste computador e vai sozinho para a nuvem quando a internet voltar — mesmo se fechar o app."
      : situacao === "enviando"
        ? "A internet voltou e o que foi feito sem ela está subindo para a nuvem. Não precisa fazer nada."
        : "Tudo que está na tela também está guardado na nuvem e neste computador.";

  async function tentarAgora() {
    setTentando(true);
    await sincronizarAgora();
    window.setTimeout(() => setTentando(false), 800);
  }

  return (
    <Popover.Root>
      <Popover.Trigger asChild>
        <button
          type="button"
          aria-label={`${titulo}. Ver detalhes`}
          className={cn("hidden h-7 items-center gap-1.5 rounded-full border px-2.5 text-xs font-medium transition outline-none hover:brightness-110 focus-visible:ring-2 focus-visible:ring-ciano/40 sm:inline-flex", cor)}
        >
          <AnimatePresence mode="wait" initial={false}>
            <motion.span
              key={situacao}
              initial={{ opacity: 0, scale: 0.6, y: 4 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.6, y: -4 }}
              transition={{ duration: 0.2, ease: SUAVE }}
              className="relative flex"
            >
              {situacao === "enviando" ? (
                <motion.span animate={{ y: [0, -2, 0] }} transition={{ duration: 1.1, repeat: Infinity, ease: "easeInOut" }} className="flex">
                  <Icone className="size-3.5" />
                </motion.span>
              ) : (
                <Icone className="size-3.5" />
              )}
              {situacao === "offline" && naFila > 0 && (
                <span className="absolute -top-0.5 -right-0.5 flex size-1.5">
                  <span className="absolute inline-flex size-full animate-ping rounded-full bg-aviso opacity-70" />
                  <span className="relative inline-flex size-1.5 rounded-full bg-aviso" />
                </span>
              )}
            </motion.span>
          </AnimatePresence>
          <span className="tabular-nums">{rotulo}</span>
        </button>
      </Popover.Trigger>

      <Popover.Portal>
        <Popover.Content align="end" sideOffset={8} collisionPadding={12} className="z-60 outline-none">
          <motion.div
            initial={{ opacity: 0, y: -6, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            transition={{ duration: 0.18, ease: SUAVE }}
            className="w-80 overflow-hidden rounded-2xl border border-borda-forte bg-elevado/95 shadow-2xl shadow-black/60 backdrop-blur-xl"
          >
            <div className="flex items-start gap-3 p-4">
              <span className={cn("grid size-10 shrink-0 place-items-center rounded-xl border", cor)}>
                <Icone className="size-5" />
              </span>
              <div className="min-w-0">
                <p className="text-sm font-semibold text-texto">{titulo}</p>
                <p className="mt-0.5 text-xs leading-relaxed text-texto-suave">{explicacao}</p>
              </div>
            </div>

            <dl className="space-y-2 border-t border-borda px-4 py-3 text-[12.5px]">
              <div className="flex items-center gap-2">
                {online ? <Wifi className="size-3.5 text-sucesso" /> : <WifiOff className="size-3.5 text-aviso" />}
                <dt className="text-texto-suave">Internet</dt>
                <dd className={cn("ml-auto font-semibold", online ? "text-sucesso" : "text-aviso")}>{online ? "Conectada" : "Sem conexão"}</dd>
              </div>
              <div className="flex items-center gap-2">
                <HardDrive className="size-3.5 text-texto-apagado" />
                <dt className="text-texto-suave">Aguardando envio</dt>
                <dd className="ml-auto font-semibold text-texto tabular-nums">
                  {naFila > 0 ? `${naFila} ${naFila === 1 ? "alteração" : "alterações"}` : filaAntiga ? "de antes" : "nada"}
                </dd>
              </div>
              <div className="flex items-center gap-2">
                <CloudCheck className="size-3.5 text-texto-apagado" />
                <dt className="text-texto-suave">Última sincronização</dt>
                <dd className="ml-auto font-semibold text-texto">{haQuantoTempo(ultima, agora)}</dd>
              </div>
            </dl>

            {online && situacao !== "sincronizado" && (
              <div className="border-t border-borda p-3">
                <button
                  type="button"
                  onClick={() => void tentarAgora()}
                  disabled={tentando}
                  className="inline-flex h-9 w-full items-center justify-center gap-2 rounded-xl bg-ciano/15 text-[13px] font-semibold text-ciano transition hover:bg-ciano/25 disabled:opacity-60"
                >
                  {tentando ? <LoaderCircle className="size-4 animate-spin" /> : <RefreshCw className="size-4" />}
                  Sincronizar agora
                </button>
              </div>
            )}
          </motion.div>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
