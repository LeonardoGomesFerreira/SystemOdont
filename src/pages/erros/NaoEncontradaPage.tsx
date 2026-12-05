import { useMemo, useState, type KeyboardEvent } from "react";
import { AnimatePresence, MotionConfig, motion } from "motion/react";
import { ArrowLeft, ArrowRight, CornerDownLeft, LayoutDashboard, Search, Sparkles, X } from "lucide-react";
import { Link, useLocation, useNavigate } from "react-router";
import { buscarTelas, sugerirTela, TELAS } from "@/pages/erros/telas";
import { cn } from "@/utils/classes";

const MAXIMO_RESULTADOS = 6;
const MOVIMENTO_LUPA = { duration: 3.4, repeat: Infinity, ease: "easeInOut" } as const;

/** Dente procurando a página com uma lupa (os olhos acompanham a lupa). */
function DenteComLupa() {
  return (
    <div className="relative">
      <motion.svg
        viewBox="0 0 24 24"
        aria-hidden
        className="relative z-10 size-24 sm:size-28"
        animate={{ y: [0, -7, 0], rotate: [-3, 3, -3] }}
        transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut" }}
      >
        <path
          d="M7.5 2C5 2 3 4 3 6.8c0 2.2.8 3.6 1.4 5 .6 1.5.8 3.2 1 5.2.2 2 .8 4 2.2 4 1.6 0 1.8-2.6 2.2-4.4.3-1.3.9-2 2.2-2s1.9.7 2.2 2c.4 1.8.6 4.4 2.2 4.4 1.4 0 2-2 2.2-4 .2-2 .4-3.7 1-5.2.6-1.4 1.4-2.8 1.4-5C21 4 19 2 16.5 2c-1.9 0-3 1-4.5 1S9.4 2 7.5 2Z"
          className="fill-[#f8fafc] stroke-ouro"
          strokeWidth={0.9}
          strokeLinejoin="round"
        />
        {/* brilho do esmalte */}
        <path d="M6.2 5.2c.4-1 1.2-1.6 2.2-1.7" className="stroke-[#cbd5e1]" strokeWidth={0.7} strokeLinecap="round" fill="none" />
        <motion.g animate={{ x: [-1.1, 1.1, -1.1] }} transition={MOVIMENTO_LUPA}>
          <circle cx="9.2" cy="8.4" r="1.05" className="fill-[#10292b]" />
          <circle cx="14.8" cy="8.4" r="1.05" className="fill-[#10292b]" />
          <circle cx="9.55" cy="8.05" r="0.32" className="fill-[#f8fafc]" />
          <circle cx="15.15" cy="8.05" r="0.32" className="fill-[#f8fafc]" />
        </motion.g>
        <ellipse cx="12" cy="12" rx="1" ry="0.75" className="fill-[#10292b]" />
      </motion.svg>

      {/* lupa passando na frente do dente */}
      <motion.svg
        viewBox="0 0 24 24"
        aria-hidden
        className="absolute -right-5 -bottom-2 z-20 size-12 drop-shadow-lg sm:size-14"
        animate={{ x: [-26, 6, -26], y: [0, -6, 0], rotate: [-12, 8, -12] }}
        transition={MOVIMENTO_LUPA}
      >
        <circle cx="10" cy="10" r="6.2" className="fill-[#bae6fd]/35 stroke-ouro" strokeWidth={2} />
        <path d="M7.3 8.2a3.2 3.2 0 0 1 2.4-2" className="stroke-[#f8fafc]" strokeWidth={1.2} strokeLinecap="round" fill="none" />
        <path d="m14.6 14.6 5.6 5.6" className="stroke-ouro-escuro" strokeWidth={3} strokeLinecap="round" />
      </motion.svg>

      {/* sombra no chão */}
      <motion.div
        aria-hidden
        className="mx-auto -mt-1 h-2.5 w-16 rounded-full bg-black/25 blur-[3px]"
        animate={{ scaleX: [1, 0.78, 1], opacity: [0.55, 0.3, 0.55] }}
        transition={{ duration: 3.4, repeat: Infinity, ease: "easeInOut" }}
      />
    </div>
  );
}

/** Página 404: o endereço aberto não existe no sistema. */
export default function NaoEncontradaPage() {
  const { pathname } = useLocation();
  const navegar = useNavigate();
  const [busca, setBusca] = useState("");
  const [selecionado, setSelecionado] = useState(0);

  const sugestao = useMemo(() => sugerirTela(pathname), [pathname]);
  const resultados = useMemo(() => buscarTelas(busca).slice(0, MAXIMO_RESULTADOS), [busca]);

  const aoDigitar = (valor: string) => {
    setBusca(valor);
    setSelecionado(0);
  };

  const aoTeclar = (evento: KeyboardEvent<HTMLInputElement>) => {
    if (evento.key === "ArrowDown" || evento.key === "ArrowUp") {
      evento.preventDefault();
      const passo = evento.key === "ArrowDown" ? 1 : -1;
      setSelecionado((atual) => (atual + passo + resultados.length) % Math.max(resultados.length, 1));
    } else if (evento.key === "Enter" && resultados[selecionado]) {
      navegar(resultados[selecionado].rota);
    } else if (evento.key === "Escape") {
      aoDigitar("");
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="relative min-h-[75vh] overflow-hidden px-6 py-10 sm:py-14">
        <div aria-hidden className="pointer-events-none absolute top-24 left-1/2 size-140 -translate-x-1/2 rounded-full bg-ouro/8 blur-3xl" />

        <div className="relative mx-auto w-full max-w-2xl text-center">
          {/* 4 🦷 4 */}
          <motion.div
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ type: "spring", stiffness: 220, damping: 22 }}
            className="flex items-center justify-center gap-3 sm:gap-5"
          >
            <span className="bg-linear-to-b from-ouro-claro to-ouro-escuro bg-clip-text text-[92px] leading-none font-black tracking-tighter text-transparent sm:text-[128px]">4</span>
            <DenteComLupa />
            <span className="bg-linear-to-b from-ouro-claro to-ouro-escuro bg-clip-text text-[92px] leading-none font-black tracking-tighter text-transparent sm:text-[128px]">4</span>
          </motion.div>

          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.1 }}>
            <h1 className="mt-5 text-[26px] font-extrabold tracking-tight sm:text-[30px]">Página não encontrada</h1>
            <p className="mx-auto mt-2 max-w-md text-[14.5px] leading-relaxed text-texto-suave">
              Procuramos em todos os dentes e não achamos <span className="rounded-md bg-white/6 px-1.5 py-0.5 font-mono text-[13px] text-texto">{pathname}</span>.
              O endereço pode ter mudado ou ter sido digitado errado.
            </p>
          </motion.div>

          {/* Você quis dizer? */}
          {sugestao && (
            <motion.div
              initial={{ opacity: 0, y: 12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              transition={{ delay: 0.18, type: "spring", stiffness: 260, damping: 24 }}
              className="mx-auto mt-6 max-w-md"
            >
              <Link
                to={sugestao.rota}
                className="group flex items-center gap-4 rounded-2xl border border-ouro/40 bg-ouro/10 p-4 text-left shadow-lg shadow-ouro/10 transition hover:-translate-y-0.5 hover:border-ouro/60 hover:shadow-ouro/20"
              >
                <span className="grid size-12 shrink-0 place-items-center rounded-xl bg-linear-to-br from-ouro to-ouro-escuro text-fundo shadow-md shadow-ouro/30">
                  <sugestao.icone className="size-6" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-1.5 text-[11px] font-bold tracking-[0.12em] text-ouro-claro uppercase">
                    <Sparkles className="size-3.5" /> Você quis dizer
                  </span>
                  <span className="block text-[17px] font-extrabold">{sugestao.rotulo}?</span>
                  <span className="block truncate text-[12.5px] text-texto-suave">{sugestao.descricao}</span>
                </span>
                <ArrowRight className="size-5 shrink-0 text-ouro transition group-hover:translate-x-1" />
              </Link>
            </motion.div>
          )}

          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: 0.24 }}
            className="mt-6 flex flex-wrap items-center justify-center gap-3"
          >
            <Link
              to="/"
              className={cn(
                "inline-flex h-11 items-center gap-2 rounded-xl px-5 text-[14px] font-bold transition active:scale-[0.98]",
                sugestao
                  ? "border border-borda-forte bg-white/4 text-texto hover:bg-white/8"
                  : "bg-linear-to-r from-ouro to-ouro-escuro text-fundo shadow-lg shadow-ouro/25 hover:brightness-110",
              )}
            >
              <LayoutDashboard className="size-4" /> Ir para o Dashboard
            </Link>
            <button
              type="button"
              onClick={() => navegar(-1)}
              className="inline-flex h-11 items-center gap-2 rounded-xl border border-borda-forte bg-white/4 px-5 text-[14px] font-semibold text-texto transition hover:bg-white/8 active:scale-[0.98]"
            >
              <ArrowLeft className="size-4" /> Voltar
            </button>
          </motion.div>

          {/* Busca de telas */}
          <motion.div initial={{ opacity: 0, y: 12 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.32 }} className="mx-auto mt-10 max-w-xl text-left">
            <label htmlFor="busca-telas" className="block text-center text-[11px] font-bold tracking-[0.14em] text-texto-apagado uppercase">
              Ou procure a tela que você queria
            </label>
            <div className="relative mt-3">
              <Search className="pointer-events-none absolute top-1/2 left-4 size-4.5 -translate-y-1/2 text-texto-apagado" />
              <input
                id="busca-telas"
                type="search"
                value={busca}
                onChange={(evento) => aoDigitar(evento.target.value)}
                onKeyDown={aoTeclar}
                placeholder="Ex.: receita, agenda, financeiro..."
                autoComplete="off"
                aria-controls="resultados-telas"
                aria-activedescendant={resultados[selecionado] ? `tela-${selecionado}` : undefined}
                className="h-12 w-full rounded-2xl border border-borda-forte bg-white/4 pr-32 pl-11 text-[14.5px] text-texto shadow-inner transition outline-none placeholder:text-texto-apagado focus:border-ouro/60 focus:bg-white/6 focus:ring-4 focus:ring-ouro/10 [&::-webkit-search-cancel-button]:appearance-none"
              />
              <div className="absolute top-1/2 right-3 flex -translate-y-1/2 items-center gap-1.5">
                {busca && (
                  <button
                    type="button"
                    onClick={() => aoDigitar("")}
                    aria-label="Limpar busca"
                    className="grid size-7 place-items-center rounded-lg text-texto-apagado transition hover:bg-white/8 hover:text-texto"
                  >
                    <X className="size-4" />
                  </button>
                )}
                <span className="pointer-events-none hidden items-center gap-1 rounded-lg border border-borda bg-white/4 px-2 py-1 text-[11px] text-texto-apagado sm:inline-flex">
                  <CornerDownLeft className="size-3" /> abrir
                </span>
              </div>
            </div>

            <ul id="resultados-telas" role="listbox" aria-label="Telas do sistema" className="mt-3 grid gap-2 sm:grid-cols-2">
              <AnimatePresence initial={false} mode="popLayout">
                {resultados.map((tela, indice) => (
                  <motion.li
                    key={tela.rota}
                    id={`tela-${indice}`}
                    role="option"
                    aria-selected={indice === selecionado}
                    layout
                    initial={{ opacity: 0, scale: 0.96 }}
                    animate={{ opacity: 1, scale: 1 }}
                    exit={{ opacity: 0, scale: 0.96 }}
                    transition={{ duration: 0.16 }}
                  >
                    <Link
                      to={tela.rota}
                      onMouseEnter={() => setSelecionado(indice)}
                      className={cn(
                        "group flex items-center gap-3 rounded-2xl border px-3.5 py-3 transition",
                        indice === selecionado && busca ? "border-ouro/50 bg-ouro/8" : "border-borda bg-superficie/60 hover:border-ouro/40",
                      )}
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-xl bg-ouro/10 text-ouro transition group-hover:scale-110">
                        <tela.icone className="size-5" />
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block text-[14px] font-bold text-texto">{tela.rotulo}</span>
                        <span className="block truncate text-[12px] text-texto-apagado">{tela.descricao}</span>
                      </span>
                      <ArrowRight className="size-4 shrink-0 text-texto-apagado opacity-0 transition group-hover:translate-x-0.5 group-hover:opacity-100" />
                    </Link>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
            {resultados.length === 0 && (
              <p className="mt-4 text-center text-[13px] text-texto-apagado">Nenhuma tela com “{busca}”. Tente outra palavra.</p>
            )}
            {!busca && <p className="mt-3 text-center text-[12px] text-texto-apagado">{TELAS.length} telas no sistema · use ↑ ↓ e Enter</p>}
          </motion.div>
        </div>
      </div>
    </MotionConfig>
  );
}
