import { useEffect, useState } from "react";
import { Dialog } from "radix-ui";
import { AnimatePresence, motion } from "motion/react";
import { getDoc, serverTimestamp } from "firebase/firestore";
import { ExternalLink, LoaderCircle, LogOut, ShieldCheck } from "lucide-react";
import { IMAGENS } from "@/constants/imagens";
import { VERSAO_TERMOS_SISTEMA } from "@/constants/lgpd";
import { sair } from "@/services/auth.service";
import { meuPerfil } from "@/services/firebase/dados";
import { setDoc } from "@/services/firebase/gravacao";
import { useAuthStore } from "@/stores/auth.store";
import { notificar } from "@/utils/notificar";
import { ehWeb } from "@/utils/plataforma";

const SUAVE = [0.22, 1, 0.36, 1] as const;
const chaveLocal = (uid: string) => `systemodont:aceite-termos:${uid}`;

/**
 * Pede o aceite da Política de Privacidade e dos Termos de Uso no primeiro
 * acesso (e de novo quando a versão dos termos muda). Fica salvo no perfil.
 */
export function AceiteTermos() {
  const uid = useAuthStore((estado) => estado.usuario?.uid);
  const [precisa, setPrecisa] = useState(false);
  const [marcado, setMarcado] = useState(false);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    if (!uid) return;
    // Já aceitou esta versão neste computador: nem consulta
    try {
      if (localStorage.getItem(chaveLocal(uid)) === VERSAO_TERMOS_SISTEMA) return;
    } catch {
      /* segue */
    }
    let ativo = true;
    getDoc(meuPerfil())
      .then((foto) => {
        if (!ativo) return;
        const aceite = foto.data()?.aceiteTermos as { versao?: string } | undefined;
        if (aceite?.versao === VERSAO_TERMOS_SISTEMA) {
          try {
            localStorage.setItem(chaveLocal(uid), VERSAO_TERMOS_SISTEMA);
          } catch {
            /* segue */
          }
        } else setPrecisa(true);
      })
      .catch(() => undefined);
    return () => {
      ativo = false;
    };
  }, [uid]);

  async function aceitar() {
    if (!uid || !marcado) return;
    setSalvando(true);
    try {
      await setDoc(meuPerfil(), { aceiteTermos: { versao: VERSAO_TERMOS_SISTEMA, em: serverTimestamp() } }, { merge: true });
      try {
        localStorage.setItem(chaveLocal(uid), VERSAO_TERMOS_SISTEMA);
      } catch {
        /* segue */
      }
      setPrecisa(false);
    } catch (erro) {
      notificar.falha(erro, "Não consegui salvar o aceite");
    } finally {
      setSalvando(false);
    }
  }

  return (
    <Dialog.Root open={precisa}>
      <AnimatePresence>
        {precisa && (
          <Dialog.Portal forceMount>
            <Dialog.Overlay asChild>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="fixed inset-0 z-[70] bg-black/70 backdrop-blur-sm" />
            </Dialog.Overlay>
            <Dialog.Content asChild onEscapeKeyDown={(evento) => evento.preventDefault()} onPointerDownOutside={(evento) => evento.preventDefault()} onOpenAutoFocus={(evento) => evento.preventDefault()}>
              <motion.div
                initial={{ opacity: 0, scale: 0.95, y: 14 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.97 }}
                transition={{ duration: 0.28, ease: SUAVE }}
                className="fixed top-1/2 left-1/2 z-[70] outline-none w-[min(30rem,calc(100vw-2rem))] -translate-x-1/2 -translate-y-1/2 overflow-hidden rounded-3xl border border-borda-forte bg-elevado p-6 shadow-2xl shadow-black/60"
              >
                <div className="flex items-center gap-3">
                  <img src={IMAGENS.logo} alt="" className="size-11 object-contain" />
                  <span className="grid size-11 place-items-center rounded-2xl border border-sucesso/30 bg-sucesso/10 text-sucesso">
                    <ShieldCheck className="size-5.5" />
                  </span>
                </div>
                <Dialog.Title className="mt-4 text-xl font-bold tracking-tight">Privacidade e termos de uso</Dialog.Title>
                <Dialog.Description className="mt-1.5 text-[13.5px] leading-relaxed text-texto-suave">
                  O SystemOdont guarda dados de saúde dos pacientes, que a LGPD trata como dados sensíveis. Antes de continuar, leia como os dados são protegidos e as regras de uso do sistema.
                </Dialog.Description>
                <div className="mt-4 grid gap-2 sm:grid-cols-2">
                  {(
                    [
                      ["/privacidade", "Política de Privacidade"],
                      ["/termos", "Termos de Uso"],
                    ] as const
                  ).map(([endereco, rotulo]) => (
                    <a key={endereco} href={endereco} target={ehWeb() ? "_blank" : undefined} rel="noreferrer" className="flex items-center justify-between gap-2 rounded-xl border border-borda bg-white/3 px-3.5 py-2.5 text-[13px] font-semibold transition hover:border-borda-forte hover:bg-white/6">
                      {rotulo} <ExternalLink className="size-3.5 text-texto-apagado" />
                    </a>
                  ))}
                </div>
                <label className="mt-5 flex cursor-pointer items-start gap-2.5 text-[13px] text-texto-suave">
                  <input type="checkbox" checked={marcado} onChange={(evento) => setMarcado(evento.target.checked)} className="mt-0.5 size-4 accent-ouro" />
                  Li e concordo com a Política de Privacidade e os Termos de Uso, e vou usar os dados dos pacientes de acordo com a LGPD.
                </label>
                <div className="mt-6 flex gap-3">
                  <button type="button" onClick={() => void sair()} className="inline-flex h-11 items-center gap-2 rounded-xl border border-borda-forte bg-white/3 px-4 text-[13.5px] font-semibold transition hover:bg-white/6">
                    <LogOut className="size-4" /> Sair
                  </button>
                  <button
                    type="button"
                    onClick={() => void aceitar()}
                    disabled={!marcado || salvando}
                    className="inline-flex h-11 flex-1 items-center justify-center gap-2 rounded-xl bg-linear-to-r from-ouro to-ouro-escuro text-[13.5px] font-bold text-fundo shadow-lg shadow-ouro/25 transition hover:brightness-110 disabled:cursor-not-allowed disabled:opacity-45 disabled:shadow-none"
                  >
                    {salvando && <LoaderCircle className="size-4 animate-spin" />} Aceitar e continuar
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
