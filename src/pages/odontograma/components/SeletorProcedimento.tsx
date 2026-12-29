/**
 * Escolher um procedimento para lançar no odontograma: qualquer serviço do
 * catálogo (Serviços) ou um nome digitado na hora.
 *
 * Teclado: digite para buscar, ↑ ↓ para andar, Enter escolhe, Esc fecha.
 */
import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Popover } from "radix-ui";
import { Plus, Search, Stethoscope } from "lucide-react";
import { Link } from "react-router";
import { useServicos } from "@/stores/servicos.store";
import { cn } from "@/utils/classes";
import { formatarReais } from "@/utils/dinheiro";
import type { ProcedimentoEscolhido } from "../marcacoes";

const semAcento = (texto: string) => texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim();

interface SeletorProcedimentoProps {
  aberto: boolean;
  aoAbrir: (aberto: boolean) => void;
  aoEscolher: (procedimento: ProcedimentoEscolhido) => void;
  /** O botão que abre (fica como âncora do menu). */
  children: ReactNode;
  titulo?: string;
  align?: "start" | "center" | "end";
}

export function SeletorProcedimento({ aberto, aoAbrir, aoEscolher, children, titulo = "Lançar procedimento", align = "start" }: SeletorProcedimentoProps) {
  const { servicos, carregando } = useServicos();
  const [busca, setBusca] = useState("");
  const [ativo, setAtivo] = useState(0);
  const lista = useRef<HTMLUListElement>(null);

  const termo = semAcento(busca);
  const achados = useMemo(
    () => servicos.filter((servico) => !termo || semAcento(servico.nome).includes(termo) || semAcento(servico.categoria).includes(termo)).slice(0, 60),
    [servicos, termo],
  );
  const podeDigitar = busca.trim().length > 1 && !servicos.some((servico) => semAcento(servico.nome) === termo);
  const total = achados.length + (podeDigitar ? 1 : 0);

  function escolher(procedimento: ProcedimentoEscolhido) {
    aoEscolher(procedimento);
    setBusca("");
    setAtivo(0);
    aoAbrir(false);
  }

  function escolherIndice(indice: number) {
    const servico = achados[indice];
    if (servico) escolher({ nome: servico.nome, servicoId: servico.id });
    else if (podeDigitar) escolher({ nome: busca.trim(), servicoId: null });
  }

  function aoTeclar(evento: KeyboardEvent<HTMLInputElement>) {
    if (evento.key === "ArrowDown" || evento.key === "ArrowUp") {
      evento.preventDefault();
      if (total === 0) return;
      const proximo = (ativo + (evento.key === "ArrowDown" ? 1 : -1) + total) % total;
      setAtivo(proximo);
      lista.current?.querySelector(`[data-indice="${proximo}"]`)?.scrollIntoView({ block: "nearest" });
    } else if (evento.key === "Enter") {
      evento.preventDefault();
      escolherIndice(ativo);
    }
  }

  return (
    <Popover.Root
      open={aberto}
      onOpenChange={(valor) => {
        aoAbrir(valor);
        if (!valor) setBusca("");
      }}
    >
      <Popover.Trigger asChild>{children}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align={align}
          sideOffset={6}
          collisionPadding={12}
          className="z-60 w-[min(24rem,calc(100vw-1.5rem))] overflow-hidden rounded-2xl border border-borda-forte bg-elevado/95 shadow-2xl shadow-black/50 backdrop-blur-xl"
        >
          <div className="border-b border-borda p-3">
            <p className="mb-2 flex items-center gap-1.5 text-[11px] font-bold tracking-[0.14em] text-texto-apagado uppercase">
              <Stethoscope className="size-3.5" /> {titulo}
            </p>
            <label className="relative flex items-center">
              <Search className="pointer-events-none absolute left-3 size-4 text-texto-apagado" />
              <input
                autoFocus
                value={busca}
                onChange={(evento) => {
                  setBusca(evento.target.value);
                  setAtivo(0);
                }}
                onKeyDown={aoTeclar}
                placeholder="Buscar nos Serviços ou digitar um novo"
                className="h-10 w-full rounded-xl border border-borda-forte bg-white/3 pr-3 pl-9 text-[13.5px] text-texto transition outline-none placeholder:text-texto-apagado focus:border-ciano/60 focus:ring-4 focus:ring-ciano/10"
              />
            </label>
          </div>

          <ul ref={lista} className="barra-fina max-h-72 overflow-y-auto p-1.5" role="listbox">
            {carregando && <li className="px-3 py-6 text-center text-[12.5px] text-texto-apagado">Carregando os serviços...</li>}
            {!carregando && achados.length === 0 && !podeDigitar && (
              <li className="px-3 py-6 text-center text-[12.5px] text-texto-suave">
                {servicos.length === 0 ? (
                  <>
                    Nenhum serviço cadastrado ainda. Digite o nome do procedimento ou cadastre em{" "}
                    <Link to="/servicos" className="font-semibold text-ouro hover:underline">
                      Serviços
                    </Link>
                    .
                  </>
                ) : (
                  "Nada encontrado. Digite o nome completo para usar mesmo assim."
                )}
              </li>
            )}
            {achados.map((servico, indice) => (
              <li key={servico.id}>
                <button
                  type="button"
                  data-indice={indice}
                  role="option"
                  aria-selected={ativo === indice}
                  onMouseEnter={() => setAtivo(indice)}
                  onClick={() => escolherIndice(indice)}
                  className={cn("flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors", ativo === indice ? "bg-white/7" : "hover:bg-white/4")}
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-ouro/10 text-ouro">
                    <Stethoscope className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[13px] font-semibold text-texto">{servico.nome}</span>
                    {servico.categoria && <span className="block truncate text-[11px] text-texto-apagado">{servico.categoria}</span>}
                  </span>
                  {servico.valorCentavos > 0 && <span className="shrink-0 text-[11.5px] font-semibold text-texto-suave tabular-nums">{formatarReais(servico.valorCentavos)}</span>}
                </button>
              </li>
            ))}
            {podeDigitar && (
              <li>
                <button
                  type="button"
                  data-indice={achados.length}
                  role="option"
                  aria-selected={ativo === achados.length}
                  onMouseEnter={() => setAtivo(achados.length)}
                  onClick={() => escolherIndice(achados.length)}
                  className={cn(
                    "flex w-full items-center gap-2.5 rounded-xl border border-dashed border-ouro/35 px-2.5 py-2 text-left transition-colors",
                    ativo === achados.length ? "bg-ouro/10" : "hover:bg-ouro/6",
                  )}
                >
                  <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-ouro/12 text-ouro">
                    <Plus className="size-4" />
                  </span>
                  <span className="min-w-0 flex-1 text-[13px] text-texto-suave">
                    Usar <b className="font-semibold text-ouro">“{busca.trim()}”</b>
                  </span>
                </button>
              </li>
            )}
          </ul>
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}
