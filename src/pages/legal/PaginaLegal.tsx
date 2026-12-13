import { motion } from "motion/react";
import { ArrowLeft, FileText, ShieldCheck } from "lucide-react";
import { IMAGENS } from "@/constants/imagens";
import { POLITICA_PRIVACIDADE, TERMOS_DE_USO, VERSAO_TERMOS_SISTEMA } from "@/constants/lgpd";

export type TipoPaginaLegal = "privacidade" | "termos";

/** Endereço → página legal (ou null se não for uma). */
export function paginaLegalDoEndereco(caminho: string): TipoPaginaLegal | null {
  const limpo = caminho.replace(/\/+$/, "");
  if (limpo === "/privacidade") return "privacidade";
  if (limpo === "/termos") return "termos";
  return null;
}

function voltar() {
  if (window.history.length > 1) window.history.back();
  else window.location.href = "/";
}

/** Política de Privacidade e Termos de Uso (abrem com ou sem login). */
export function PaginaLegal({ tipo }: { tipo: TipoPaginaLegal }) {
  const privacidade = tipo === "privacidade";
  const secoes = privacidade ? POLITICA_PRIVACIDADE : TERMOS_DE_USO;
  const Icone = privacidade ? ShieldCheck : FileText;

  return (
    <div className="barra-fina h-dvh overflow-y-auto bg-fundo text-texto">
      <div aria-hidden className="pointer-events-none fixed -top-40 left-1/2 size-[36rem] -translate-x-1/2 rounded-full bg-ouro/8 blur-3xl" />
      <div className="relative mx-auto w-full max-w-3xl px-5 py-8 sm:py-12">
        <div className="flex items-center justify-between gap-4">
          <button type="button" onClick={voltar} className="inline-flex h-10 items-center gap-2 rounded-xl border border-borda-forte bg-white/4 px-4 text-[13px] font-semibold transition hover:bg-white/8">
            <ArrowLeft className="size-4" /> Voltar
          </button>
          <span className="flex items-center gap-2 text-[13px] font-bold">
            <img src={IMAGENS.logo} alt="" className="size-7 object-contain" /> SystemOdont
          </span>
        </div>

        <motion.header initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4 }} className="mt-10">
          <span className="grid size-12 place-items-center rounded-2xl border border-ouro/30 bg-ouro/10 text-ouro">
            <Icone className="size-6" />
          </span>
          <h1 className="mt-4 text-3xl font-extrabold tracking-tight">{privacidade ? "Política de Privacidade" : "Termos de Uso"}</h1>
          <p className="mt-2 text-[14px] text-texto-suave">
            Versão {VERSAO_TERMOS_SISTEMA} · de acordo com a Lei Geral de Proteção de Dados (Lei 13.709/2018)
          </p>
          <nav className="mt-5 flex gap-2 text-[13px]">
            <a href="/privacidade" className={privacidade ? "rounded-full bg-ouro px-3 py-1 font-semibold text-fundo" : "rounded-full border border-borda px-3 py-1 text-texto-suave hover:text-texto"}>
              Privacidade
            </a>
            <a href="/termos" className={!privacidade ? "rounded-full bg-ouro px-3 py-1 font-semibold text-fundo" : "rounded-full border border-borda px-3 py-1 text-texto-suave hover:text-texto"}>
              Termos de uso
            </a>
          </nav>
        </motion.header>

        <div className="mt-8 space-y-4">
          {secoes.map((secao, indice) => (
            <motion.section
              key={secao.titulo}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: Math.min(indice, 8) * 0.04 }}
              className="rounded-2xl border border-borda bg-superficie/70 p-5"
            >
              <h2 className="text-[15px] font-bold">{secao.titulo}</h2>
              {secao.paragrafos.map((paragrafo) => (
                <p key={paragrafo.slice(0, 40)} className="mt-2 text-[14px] leading-relaxed text-texto-suave">
                  {paragrafo}
                </p>
              ))}
            </motion.section>
          ))}
        </div>

        <p className="mt-8 text-center text-[12px] text-texto-apagado">© {new Date().getFullYear()} SystemOdont</p>
      </div>
    </div>
  );
}
