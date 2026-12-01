import { AnimatePresence, motion } from "motion/react";
import { Check, Info, Monitor, Moon, Sun, type LucideIcon } from "lucide-react";
import { definirTema, useTema, type Tema } from "@/stores/tema.store";
import { cn } from "@/utils/classes";
import { CabecalhoAba } from "./Pecas";

const SUAVE = [0.22, 1, 0.36, 1] as const;

/** Janelinha de exemplo de cada tema (cores fixas: mostram o tema, não seguem ele). */
function Previa({ variante }: { variante: "claro" | "escuro" }) {
  const claro = variante === "claro";
  return (
    <span className={cn("flex h-full w-full", claro ? "bg-[#e2eae8]" : "bg-[#0b1018]")}>
      <span className={cn("flex h-full w-8 flex-col gap-1.5 border-r p-1.5", claro ? "border-[#d3dfdc] bg-[#f2f7f5]" : "border-[#1f2b3b] bg-[#101621]")}>
        <span className="block h-1.5 w-full rounded-full bg-[#d5b038]" />
        <span className={cn("block h-1.5 w-4/5 rounded-full", claro ? "bg-[#bccbc8]" : "bg-[#2c3b51]")} />
        <span className={cn("block h-1.5 w-3/5 rounded-full", claro ? "bg-[#d3dfdc]" : "bg-[#1f2b3b]")} />
      </span>
      <span className="flex flex-1 flex-col gap-1.5 p-2">
        <span className={cn("block h-2 w-14 rounded-full", claro ? "bg-[#10292a]" : "bg-[#edf1f6]")} />
        <span className="flex gap-1.5">
          <span className={cn("block h-6 flex-1 rounded-md border", claro ? "border-[#d3dfdc] bg-[#f2f7f5]" : "border-[#1f2b3b] bg-[#101621]")} />
          <span className={cn("block h-6 flex-1 rounded-md border", claro ? "border-[#d3dfdc] bg-[#f2f7f5]" : "border-[#1f2b3b] bg-[#101621]")} />
        </span>
        <span className="block h-1.5 w-10 rounded-full bg-[#d5b038]" />
      </span>
    </span>
  );
}

const OPCOES: { valor: Tema; titulo: string; texto: string; icone: LucideIcon }[] = [
  { valor: "claro", titulo: "Claro", texto: "Melhor com muita luz no consultório.", icone: Sun },
  { valor: "escuro", titulo: "Escuro", texto: "Descansa a vista à noite. O de sempre.", icone: Moon },
  { valor: "sistema", titulo: "Automático", texto: "Acompanha o tema do Windows sozinho.", icone: Monitor },
];

/** Claro, escuro ou o do computador. */
export function AbaAparencia() {
  const tema = useTema((estado) => estado.tema);
  const escuro = useTema((estado) => estado.escuro);

  return (
    <div className="space-y-5">
      <CabecalhoAba titulo="Aparência" texto="Escolha como o SystemOdont aparece neste computador." />

      <div className="grid gap-3 sm:grid-cols-3" role="radiogroup" aria-label="Tema">
        {OPCOES.map(({ valor, titulo, texto, icone: Icone }, indice) => {
          const escolhido = tema === valor;
          return (
            <motion.button
              key={valor}
              type="button"
              role="radio"
              aria-checked={escolhido}
              onClick={() => definirTema(valor)}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.35, delay: indice * 0.05, ease: SUAVE }}
              whileHover={{ y: -3 }}
              whileTap={{ scale: 0.98 }}
              className={cn(
                "group relative rounded-2xl border p-3 text-left transition-colors focus-visible:ring-4 focus-visible:ring-ouro/25 focus-visible:outline-none",
                escolhido ? "border-ouro/60 bg-ouro/8 shadow-lg shadow-ouro/10" : "border-borda bg-superficie/60 hover:border-borda-forte",
              )}
            >
              <span className="block h-20 overflow-hidden rounded-xl border border-borda">
                {valor === "sistema" ? (
                  <span className="flex h-full">
                    <span className="h-full w-1/2 overflow-hidden">
                      <Previa variante="claro" />
                    </span>
                    <span className="h-full w-1/2 overflow-hidden">
                      <Previa variante="escuro" />
                    </span>
                  </span>
                ) : (
                  <Previa variante={valor} />
                )}
              </span>

              <span className="mt-3 flex items-center gap-2">
                <Icone className={cn("size-4 shrink-0", escolhido ? "text-ouro" : "text-texto-suave")} />
                <span className={cn("flex-1 text-[14px] font-semibold", escolhido ? "text-ouro-claro" : "text-texto")}>{titulo}</span>
                <AnimatePresence initial={false}>
                  {escolhido && (
                    <motion.span initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0, opacity: 0 }} transition={{ duration: 0.18, ease: SUAVE }} className="grid size-5 shrink-0 place-items-center rounded-full bg-ouro text-fundo">
                      <Check className="size-3" strokeWidth={3} />
                    </motion.span>
                  )}
                </AnimatePresence>
              </span>
              <span className="mt-1 block text-[12px] text-texto-apagado">{texto}</span>
            </motion.button>
          );
        })}
      </div>

      <p className="flex items-start gap-2.5 rounded-2xl border border-borda bg-white/2 px-4 py-3 text-[13px] text-texto-suave">
        <Info className="mt-0.5 size-4 shrink-0 text-ouro" />
        <span>
          Agora está valendo o tema <b className="text-texto">{escuro ? "escuro" : "claro"}</b>.{tema === "sistema" ? " No automático, o app troca sozinho quando o Windows troca." : ""} A escolha fica guardada neste computador. Também dá para trocar rápido pelo botão de sol/lua no topo da tela.
        </span>
      </p>
    </div>
  );
}