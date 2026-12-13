import { useState } from "react";
import { AnimatePresence, motion, useAnimate } from "motion/react";
import { IMAGENS } from "@/constants/imagens";
import { useCaberNaTela } from "@/hooks/useCaberNaTela";
import { CartaoInterativo } from "./components/CartaoInterativo";
import { FormCadastro } from "./components/FormCadastro";
import { FormEntrar } from "./components/FormEntrar";
import { FormRecuperarSenha } from "./components/FormRecuperarSenha";
import { PainelApresentacao } from "./components/PainelApresentacao";

export type ModoLogin = "entrar" | "cadastro" | "recuperar";

const SUAVE = [0.22, 1, 0.36, 1] as const;

/** Animação de troca entre "entrar", "cadastro" e "recuperar senha". */
const TRANSICAO_MODO = {
  initial: { opacity: 0, y: 14, filter: "blur(6px)" },
  animate: { opacity: 1, y: 0, filter: "blur(0px)" },
  exit: { opacity: 0, y: -14, filter: "blur(6px)" },
  transition: { duration: 0.3, ease: SUAVE },
};

/**
 * Tela de login do SystemOdont (desktop e web).
 * Ocupa exatamente a altura da tela: nada de barra de rolagem.
 */
export function LoginPage() {
  const [modo, setModo] = useState<ModoLogin>("entrar");
  const [cartao, animar] = useAnimate<HTMLDivElement>();
  // Se a janela for baixa (navegador, zoom...), o cartão diminui para caber inteiro
  const { area, conteudo } = useCaberNaTela<HTMLElement, HTMLDivElement>();

  /** Balança o cartão quando algo dá errado (senha incorreta etc.). */
  function tremer() {
    void animar(cartao.current, { x: [0, -12, 12, -8, 8, -4, 0] }, { duration: 0.5 });
  }

  return (
    <div className="relative h-dvh overflow-hidden bg-fundo">
      {/* ---------- Fundo: foto com zoom lento ---------- */}
      <motion.img
        src={IMAGENS.fundoLogin}
        alt=""
        className="absolute inset-0 size-full object-cover object-[46%_center]"
        initial={{ scale: 1.12, opacity: 0 }}
        animate={{ scale: 1, opacity: 1 }}
        transition={{ scale: { duration: 16, ease: "easeOut" }, opacity: { duration: 1.4 } }}
      />
      {/* Escurece mais embaixo (texto) e à direita (formulário) */}
      <div className="absolute inset-0 bg-fundo/70 lg:bg-transparent lg:bg-linear-to-r lg:from-fundo/55 lg:via-fundo/25 lg:to-fundo/90" />
      <div className="absolute inset-0 bg-linear-to-t from-fundo via-fundo/30 to-fundo/50" />
      <div className="absolute inset-0 bg-[radial-gradient(120%_90%_at_40%_40%,transparent_45%,rgb(5_10_20/0.65)_100%)]" />
      {/* Luzes da marca */}
      <div className="pointer-events-none absolute -top-48 right-[10%] size-136 rounded-full bg-ciano/10 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-56 left-[20%] size-136 rounded-full bg-ouro/10 blur-3xl" />

      {/* ---------- Conteúdo ---------- */}
      <div className="relative mx-auto grid h-full max-w-370 grid-cols-1 gap-[clamp(2rem,4vw,5rem)] px-[clamp(1rem,4vw,4rem)] py-[clamp(1rem,4.5dvh,3.5rem)] lg:grid-cols-[minmax(0,1fr)_minmax(400px,460px)]">
        <PainelApresentacao />

        <section ref={area} className="flex min-h-0 flex-col items-center justify-center-safe overflow-hidden">
          <div
            ref={conteudo}
            className="flex w-full origin-top scale-(--escala,1) flex-col items-center transition-[scale] duration-300 ease-out"
          >
            {/* Marca no topo (só em telas pequenas, onde o painel da esquerda some) */}
            <motion.div
              className="mb-[clamp(1rem,3dvh,1.75rem)] flex shrink-0 items-center gap-3 lg:hidden"
              initial={{ opacity: 0, y: -10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.7, ease: SUAVE }}
            >
              <img
                src={IMAGENS.logo}
                alt=""
                className="size-[clamp(3.25rem,8dvh,4.5rem)] object-contain drop-shadow-[0_0_16px_rgb(245_196_81/0.5)]"
              />
              <span className="text-2xl font-bold tracking-tight">
                System<span className="bg-linear-to-r from-ouro to-ciano bg-clip-text text-transparent">Odont</span>
              </span>
            </motion.div>

            <motion.div
              className="w-full max-w-115 shrink-0"
              initial={{ opacity: 0, y: 28 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.15, duration: 0.8, ease: SUAVE }}
            >
              <div ref={cartao}>
                <CartaoInterativo>
                  <div className="px-[clamp(1.25rem,3vw,2.25rem)] py-[clamp(1.25rem,3.6dvh,2.25rem)]">
                    <AnimatePresence mode="wait" initial={false}>
                      <motion.div key={modo} {...TRANSICAO_MODO}>
                        {modo === "entrar" && <FormEntrar aoTrocarModo={setModo} aoErrar={tremer} />}
                        {modo === "cadastro" && <FormCadastro aoTrocarModo={setModo} aoErrar={tremer} />}
                        {modo === "recuperar" && <FormRecuperarSenha aoTrocarModo={setModo} aoErrar={tremer} />}
                      </motion.div>
                    </AnimatePresence>
                  </div>
                </CartaoInterativo>
              </div>
            </motion.div>

            <p className="mt-[clamp(0.75rem,2.4dvh,1.5rem)] shrink-0 text-center text-xs text-texto-apagado">
              © {new Date().getFullYear()} SystemOdont · Dados protegidos ·{" "}
              <a href="/privacidade" className="underline-offset-2 transition hover:text-texto-suave hover:underline">
                Privacidade
              </a>{" "}
              ·{" "}
              <a href="/termos" className="underline-offset-2 transition hover:text-texto-suave hover:underline">
                Termos de uso
              </a>
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}