/**
 * Escolher um procedimento para lançar no odontograma: qualquer serviço do
 * catálogo (Serviços) ou um nome digitado na hora.
 *
 * Anteriores x posteriores: com um dente escolhido, os serviços daquele grupo
 * aparecem primeiro (com o preço cadastrado); os do outro grupo ficam recolhidos.
 *
 * Teclado: digite para buscar, ↑ ↓ para andar, Enter escolhe, Esc fecha.
 */
import { useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import { Popover } from "radix-ui";
import { ChevronDown, Plus, Search, Stethoscope } from "lucide-react";
import { grupoDoDente, NOME_GRUPO, type GrupoDente } from "@/constants/odontograma";
import type { Servico } from "@/services/servicos.service";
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
  /** Dente onde vai ser lançado (separa anteriores de posteriores). 0 = boca toda. */
  dente?: number;
}

type Linha = { tipo: "titulo"; rotulo: string; apoio?: string } | { tipo: "servico"; servico: Servico; indice: number; fora: boolean };

const ORDEM_GRUPO: Record<Servico["dentes"], number> = { anteriores: 0, posteriores: 1, todos: 2 };

export function SeletorProcedimento({ aberto, aoAbrir, aoEscolher, children, titulo = "Lançar procedimento", align = "start", dente }: SeletorProcedimentoProps) {
  const { servicos, carregando } = useServicos();
  const [busca, setBusca] = useState("");
  const [ativo, setAtivo] = useState(0);
  const [verOutros, setVerOutros] = useState(false);
  const lista = useRef<HTMLUListElement>(null);

  const termo = semAcento(busca);
  const grupo: GrupoDente | null = dente && dente > 0 ? grupoDoDente(dente) : null;
  const temGrupos = servicos.some((servico) => servico.dentes !== "todos");

  /** Linhas do menu: títulos de seção + serviços (só os serviços têm índice de teclado). */
  const { linhas, achados, escondidos } = useMemo(() => {
    const filtrados = servicos.filter((servico) => !termo || semAcento(servico.nome).includes(termo) || semAcento(servico.categoria).includes(termo));
    const linhas: Linha[] = [];
    const achados: Servico[] = [];
    const por = (servico: Servico, fora = false) => {
      if (achados.length >= 80) return;
      linhas.push({ tipo: "servico", servico, indice: achados.length, fora });
      achados.push(servico);
    };

    if (!temGrupos) {
      filtrados.forEach((servico) => por(servico));
      return { linhas, achados, escondidos: 0 };
    }

    if (grupo) {
      // Dente escolhido: primeiro os do grupo dele, depois "todos os dentes", e os do outro grupo recolhidos
      const doGrupo = filtrados.filter((servico) => servico.dentes === grupo);
      const gerais = filtrados.filter((servico) => servico.dentes === "todos");
      const outros = filtrados.filter((servico) => servico.dentes !== grupo && servico.dentes !== "todos");
      if (doGrupo.length) {
        linhas.push({ tipo: "titulo", rotulo: `Para dentes ${NOME_GRUPO[grupo].plural.toLowerCase()}`, apoio: `dente ${dente}` });
        doGrupo.forEach((servico) => por(servico));
      }
      if (gerais.length) {
        linhas.push({ tipo: "titulo", rotulo: "Todos os dentes" });
        gerais.forEach((servico) => por(servico));
      }
      // Buscando, mostra tudo; sem busca, o outro grupo fica num "ver mais"
      if (outros.length && (verOutros || termo)) {
        linhas.push({ tipo: "titulo", rotulo: `Só para ${grupo === "anteriores" ? "posteriores" : "anteriores"}`, apoio: "não é o grupo deste dente" });
        outros.forEach((servico) => por(servico, true));
      }
      return { linhas, achados, escondidos: verOutros || termo ? 0 : outros.length };
    }

    // Sem dente (barra de ferramentas / boca toda): separado por grupo
    const ordenados = [...filtrados].sort((a, b) => ORDEM_GRUPO[a.dentes] - ORDEM_GRUPO[b.dentes]);
    let atual: Servico["dentes"] | null = null;
    for (const servico of ordenados) {
      if (servico.dentes !== atual) {
        atual = servico.dentes;
        linhas.push(
          atual === "todos"
            ? { tipo: "titulo", rotulo: "Todos os dentes" }
            : { tipo: "titulo", rotulo: NOME_GRUPO[atual].plural, apoio: NOME_GRUPO[atual].dentes },
        );
      }
      por(servico, dente === 0 && servico.dentes !== "todos");
    }
    return { linhas, achados, escondidos: 0 };
  }, [servicos, termo, grupo, dente, temGrupos, verOutros]);
  const podeDigitar = busca.trim().length > 1 && !servicos.some((servico) => semAcento(servico.nome) === termo);
  const total = achados.length + (podeDigitar ? 1 : 0);

  function escolher(procedimento: ProcedimentoEscolhido) {
    aoEscolher(procedimento);
    setBusca("");
    setAtivo(0);
    setVerOutros(false);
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
        if (!valor) {
          setBusca("");
          setVerOutros(false);
        }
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
            {linhas.map((linha, posicao) => {
              if (linha.tipo === "titulo")
                return (
                  <li key={`t${posicao}`} className={cn("flex items-baseline gap-2 px-2.5 pb-1 text-[10.5px] font-bold tracking-[0.12em] text-texto-apagado uppercase", posicao > 0 ? "mt-1.5 border-t border-borda pt-2.5" : "pt-1")}>
                    <span>{linha.rotulo}</span>
                    {linha.apoio && <span className="truncate font-medium tracking-normal normal-case">{linha.apoio}</span>}
                  </li>
                );
              const { servico, indice, fora } = linha;
              return (
                <li key={servico.id}>
                  <button
                    type="button"
                    data-indice={indice}
                    role="option"
                    aria-selected={ativo === indice}
                    onMouseEnter={() => setAtivo(indice)}
                    onClick={() => escolherIndice(indice)}
                    className={cn("flex w-full items-center gap-2.5 rounded-xl px-2.5 py-2 text-left transition-colors", ativo === indice ? "bg-white/7" : "hover:bg-white/4", fora && "opacity-60")}
                  >
                    <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-ouro/10 text-ouro">
                      <Stethoscope className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="flex items-center gap-1.5">
                        <span className="truncate text-[13px] font-semibold text-texto">{servico.nome}</span>
                        {servico.dentes !== "todos" && (
                          <span className="shrink-0 rounded-full border border-ciano/30 bg-ciano/10 px-1.5 text-[9.5px] font-bold tracking-wide text-ciano uppercase">
                            {servico.dentes === "anteriores" ? "Ant." : "Post."}
                          </span>
                        )}
                      </span>
                      {servico.categoria && <span className="block truncate text-[11px] text-texto-apagado">{servico.categoria}</span>}
                    </span>
                    <span className={cn("shrink-0 text-[12px] font-semibold tabular-nums", servico.valorCentavos > 0 ? "text-ouro-claro" : "text-texto-apagado")}>
                      {servico.valorCentavos > 0 ? formatarReais(servico.valorCentavos) : "sem valor"}
                    </span>
                  </button>
                </li>
              );
            })}
            {escondidos > 0 && (
              <li>
                <button
                  type="button"
                  onClick={() => setVerOutros(true)}
                  className="mt-1 flex w-full items-center justify-center gap-1.5 rounded-xl px-2.5 py-2 text-[12px] font-semibold text-texto-suave transition hover:bg-white/4 hover:text-texto"
                >
                  <ChevronDown className="size-3.5" /> Ver {escondidos} {escondidos === 1 ? "serviço" : "serviços"} só para {grupo === "anteriores" ? "posteriores" : "anteriores"}
                </button>
              </li>
            )}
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
