import { useEffect } from "react";
import { AnimatePresence, motion } from "motion/react";
import { Building2, DatabaseBackup, Headphones, Info, Palette, ShieldCheck, UserRound, type LucideIcon } from "lucide-react";
import { useSearchParams } from "react-router";
import { usePerfil } from "@/stores/perfil.store";
import { cn } from "@/utils/classes";
import { AbaAparencia } from "./components/AbaAparencia";
import { AbaClinica } from "./components/AbaClinica";
import { AbaConta } from "./components/AbaConta";
import { AbaDados } from "./components/AbaDados";
import { AbaPerfil } from "./components/AbaPerfil";
import { AbaSobre, carregarVersao } from "./components/AbaSobre";
import { AbaSuporte } from "./components/AbaSuporte";

const SUAVE = [0.22, 1, 0.36, 1] as const;

type Aba = "perfil" | "clinica" | "aparencia" | "conta" | "dados" | "suporte" | "sobre";

const ABAS: { id: Aba; rotulo: string; detalhe: string; icone: LucideIcon }[] = [
  { id: "perfil", rotulo: "Meu perfil", detalhe: "Nome, foto e CRO", icone: UserRound },
  { id: "clinica", rotulo: "Clínica", detalhe: "Logo, contato e endereço", icone: Building2 },
  { id: "aparencia", rotulo: "Aparência", detalhe: "Tema claro, escuro ou automático", icone: Palette },
  { id: "conta", rotulo: "Conta e segurança", detalhe: "E-mail, senha e sair", icone: ShieldCheck },
  { id: "dados", rotulo: "Dados e cópia", detalhe: "Backup e planilhas", icone: DatabaseBackup },
  { id: "suporte", rotulo: "Suporte", detalhe: "Fale com a gente", icone: Headphones },
  { id: "sobre", rotulo: "Sobre", detalhe: "Versão e recursos", icone: Info },
];

/** Configurações: cada seção num endereço (?aba=clinica) para dar para voltar com o botão do navegador. */
export function ConfiguracoesPage() {
  const [parametros, setParametros] = useSearchParams();
  const pedida = parametros.get("aba");
  const aba: Aba = ABAS.some((item) => item.id === pedida) ? (pedida as Aba) : "perfil";
  const clinicaSemNome = usePerfil((estado) => !estado.carregando && !estado.clinica);

  useEffect(() => {
    void carregarVersao();
  }, []);

  function escolher(nova: Aba) {
    setParametros({ aba: nova }, { replace: true });
  }

  return (
    <div className="space-y-5 pb-16">
      <motion.div initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.4, ease: SUAVE }}>
        <h2 className="text-2xl font-bold tracking-tight">Configurações</h2>
        <p className="mt-1 text-sm text-texto-suave">Seu perfil, a clínica, a conta e os seus dados.</p>
      </motion.div>

      <div className="flex flex-col gap-5 lg:flex-row lg:items-start">
        {/* Menu das seções */}
        <nav aria-label="Seções" className="sem-barra -mx-1 flex gap-1.5 overflow-x-auto px-1 pb-1 lg:sticky lg:top-4 lg:mx-0 lg:w-64 lg:shrink-0 lg:flex-col lg:overflow-visible lg:px-0 lg:pb-0">
          {ABAS.map(({ id, rotulo, detalhe, icone: Icone }) => {
            const ativa = aba === id;
            const avisar = id === "clinica" && clinicaSemNome;
            return (
              <button
                key={id}
                type="button"
                onClick={() => escolher(id)}
                aria-current={ativa ? "page" : undefined}
                className={cn("group relative flex shrink-0 items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors", ativa ? "text-ouro-claro" : "text-texto-suave hover:bg-white/4 hover:text-texto")}
              >
                {ativa && <motion.span layoutId="aba-configuracoes" transition={{ duration: 0.3, ease: SUAVE }} className="absolute inset-0 rounded-2xl border border-ouro/25 bg-linear-to-r from-ouro/14 to-ouro/4" />}
                <span className={cn("relative grid size-9 shrink-0 place-items-center rounded-xl border transition", ativa ? "border-ouro/30 bg-ouro/12 text-ouro" : "border-borda bg-white/3 group-hover:border-borda-forte")}>
                  <Icone className="size-4.5" />
                  {avisar && <span className="absolute -top-0.5 -right-0.5 size-2.5 rounded-full border-2 border-fundo bg-aviso" aria-label="Falta preencher" />}
                </span>
                <span className="relative min-w-0">
                  <span className="block text-[13.5px] font-semibold whitespace-nowrap">{rotulo}</span>
                  <span className="hidden truncate text-[11.5px] text-texto-apagado lg:block">{detalhe}</span>
                </span>
              </button>
            );
          })}
        </nav>

        {/* Conteúdo */}
        <div className="min-w-0 flex-1">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div key={aba} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }} transition={{ duration: 0.22, ease: SUAVE }}>
              {aba === "perfil" && <AbaPerfil />}
              {aba === "clinica" && <AbaClinica />}
              {aba === "aparencia" && <AbaAparencia />}
              {aba === "conta" && <AbaConta />}
              {aba === "dados" && <AbaDados />}
              {aba === "suporte" && <AbaSuporte />}
              {aba === "sobre" && <AbaSobre />}
            </motion.div>
          </AnimatePresence>
        </div>
      </div>
    </div>
  );
}
