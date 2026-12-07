import { useState, type ReactNode } from "react";
import { MotionConfig, motion } from "motion/react";
import { DatabaseZap, LoaderCircle, LockKeyhole, LogOut, RefreshCw, TriangleAlert, WifiOff, type LucideIcon } from "lucide-react";
import { TelaCarregando } from "@/components/layout/TelaCarregando";
import { IMAGENS } from "@/constants/imagens";
import { sair } from "@/services/auth.service";
import { carregarConsultorio, useAuthStore } from "@/stores/auth.store";
import { cn } from "@/utils/classes";

interface PropsCartao {
  icone: LucideIcon;
  tom: "ouro" | "perigo" | "aviso";
  titulo: string;
  texto: string;
  children?: ReactNode;
}

const TONS = {
  ouro: "border-ouro/35 bg-ouro/12 text-ouro",
  perigo: "border-perigo/35 bg-perigo/12 text-perigo",
  aviso: "border-aviso/35 bg-aviso/12 text-aviso",
};

/** Cartão central das telas de "portão" (antes de entrar no sistema). */
function CartaoPortao({ icone: Icone, tom, titulo, texto, children }: PropsCartao) {
  return (
    <div className="relative grid min-h-dvh place-items-center overflow-hidden bg-fundo px-6 py-10 text-texto">
      <div aria-hidden className="pointer-events-none absolute top-1/2 left-1/2 size-140 -translate-1/2 rounded-full bg-ouro/6 blur-3xl" />
      <motion.div
        initial={{ opacity: 0, y: 18, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        transition={{ type: "spring", stiffness: 260, damping: 26 }}
        className="relative w-full max-w-md rounded-3xl border border-borda bg-superficie/85 p-8 text-center shadow-2xl shadow-black/30 backdrop-blur-xl"
      >
        <img src={IMAGENS.logo} alt="" className="mx-auto size-14 object-contain drop-shadow-[0_0_14px_rgb(245_196_81/0.4)]" />
        <span className={cn("mx-auto mt-5 grid size-14 place-items-center rounded-2xl border", TONS[tom])}>
          <Icone className="size-7" strokeWidth={1.8} />
        </span>
        <h1 className="mt-5 text-[22px] font-extrabold tracking-tight">{titulo}</h1>
        <p className="mx-auto mt-2 max-w-sm text-[14px] leading-relaxed text-texto-suave">{texto}</p>
        {children}
      </motion.div>
    </div>
  );
}

function BotaoSair() {
  const [saindo, setSaindo] = useState(false);
  return (
    <button
      type="button"
      disabled={saindo}
      onClick={() => {
        setSaindo(true);
        void sair().finally(() => setSaindo(false));
      }}
      className="inline-flex h-11 items-center gap-2 rounded-xl border border-borda-forte bg-white/4 px-5 text-[14px] font-semibold text-texto transition hover:bg-white/8 disabled:opacity-60"
    >
      {saindo ? <LoaderCircle className="size-4 animate-spin" /> : <LogOut className="size-4" />} Sair e entrar com outra conta
    </button>
  );
}

/**
 * Entre o login e o sistema: enquanto descobre o consultório, move os
 * dados antigos, ou quando a pessoa não tem mais acesso.
 */
export function PortaoConsultorio() {
  const situacao = useAuthStore((estado) => estado.situacao);
  const progresso = useAuthStore((estado) => estado.progresso);
  const motivo = useAuthStore((estado) => estado.motivoSemAcesso);
  const erro = useAuthStore((estado) => estado.erro);

  return (
    <MotionConfig reducedMotion="user">
      {situacao === "preparando" && !progresso && <TelaCarregando />}

      {situacao === "preparando" && progresso && (
        <CartaoPortao
          icone={DatabaseZap}
          tom="ouro"
          titulo="Atualizando seu consultório"
          texto="O SystemOdont agora tem equipe: você, seus administradores e funcionários no mesmo consultório. Estamos organizando seus dados no novo formato. Isso acontece uma vez só."
        >
          <div className="mt-6 text-left">
            <div className="mb-1.5 flex justify-between text-[12px] font-semibold text-texto-suave">
              <span>Movendo pacientes, agenda, orçamentos...</span>
              <span className="tabular-nums">{Math.round((progresso.feitas / progresso.total) * 100)}%</span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-white/8">
              <motion.div
                className="h-full rounded-full bg-linear-to-r from-ouro to-ouro-escuro"
                animate={{ width: `${Math.max(4, (progresso.feitas / progresso.total) * 100)}%` }}
                transition={{ duration: 0.4 }}
              />
            </div>
            <p className="mt-3 text-center text-[12px] text-texto-apagado">Não feche o SystemOdont. Nada é apagado: seus dados são copiados.</p>
          </div>
        </CartaoPortao>
      )}

      {situacao === "sem-acesso" && (
        <CartaoPortao
          icone={LockKeyhole}
          tom="perigo"
          titulo={motivo === "bloqueado" ? "Acesso bloqueado" : "Você não faz mais parte da equipe"}
          texto={
            motivo === "bloqueado"
              ? "O administrador do consultório bloqueou o seu acesso por enquanto. Fale com ele para liberar."
              : "O administrador do consultório removeu o seu acesso. Se foi um engano, fale com ele."
          }
        >
          <div className="mt-6 flex justify-center">
            <BotaoSair />
          </div>
        </CartaoPortao>
      )}

      {situacao === "offline" && (
        <CartaoPortao
          icone={WifiOff}
          tom="aviso"
          titulo="Conecte-se à internet"
          texto="Na primeira vez neste computador, o SystemOdont precisa de internet para encontrar o seu consultório. Assim que a conexão voltar, ele continua sozinho."
        >
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => void carregarConsultorio()}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-5 text-[14px] font-bold text-fundo shadow-lg shadow-ouro/25 transition hover:brightness-110"
            >
              <RefreshCw className="size-4" /> Tentar de novo
            </button>
            <BotaoSair />
          </div>
        </CartaoPortao>
      )}

      {situacao === "erro" && (
        <CartaoPortao icone={TriangleAlert} tom="perigo" titulo="Não consegui abrir o consultório" texto="Algo deu errado ao carregar o seu consultório. Tente de novo; se continuar, envie o detalhe abaixo para o suporte.">
          <p className="mx-auto mt-4 max-w-sm rounded-xl border border-borda bg-black/20 px-3 py-2 font-mono text-[11.5px] break-words text-texto-apagado">{erro}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => void carregarConsultorio()}
              className="inline-flex h-11 items-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro px-5 text-[14px] font-bold text-fundo shadow-lg shadow-ouro/25 transition hover:brightness-110"
            >
              <RefreshCw className="size-4" /> Tentar de novo
            </button>
            <BotaoSair />
          </div>
        </CartaoPortao>
      )}
    </MotionConfig>
  );
}
