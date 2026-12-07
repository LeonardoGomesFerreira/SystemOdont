import { useId, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { Popover } from "radix-ui";
import { motion } from "motion/react";
import { CircleAlert, Phone, Repeat, Search, UserPlus, X } from "lucide-react";
import { Link } from "react-router";
import { AvatarPaciente } from "@/pages/pacientes/components/AvatarPaciente";
import type { Paciente } from "@/services/pacientes.service";
import { apenasNumeros } from "@/utils/brasil";
import { cn } from "@/utils/classes";
import { calcularIdade } from "@/utils/tempo";

function semAcento(texto: string): string {
  return texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();
}

interface SeletorPacienteProps {
  pacientes: Paciente[];
  valor: string;
  aoEscolher: (paciente: Paciente | null) => void;
  erro?: string;
  /** Na remarcação o paciente não muda. */
  travado?: boolean;
}

/** Campo de busca de paciente com sugestões (setas ↑ ↓ e Enter funcionam). */
export function SeletorPaciente({ pacientes, valor, aoEscolher, erro, travado = false }: SeletorPacienteProps) {
  const id = useId();
  const [busca, setBusca] = useState("");
  const [aberto, setAberto] = useState(false);
  const [destacado, setDestacado] = useState(0);
  const campo = useRef<HTMLInputElement>(null);

  const escolhido = pacientes.find((paciente) => paciente.id === valor) ?? null;

  const resultados = useMemo(() => {
    const ativos = pacientes.filter((paciente) => paciente.ativo);
    const termo = semAcento(busca.trim());
    const digitos = apenasNumeros(busca);
    if (!termo) return ativos.slice(0, 8);
    return pacientes
      .filter(
        (paciente) =>
          semAcento(paciente.nome).includes(termo) ||
          (digitos.length >= 3 && apenasNumeros(`${paciente.cpf} ${paciente.telefone}`).includes(digitos)),
      )
      .slice(0, 8);
  }, [busca, pacientes]);

  function escolher(paciente: Paciente) {
    aoEscolher(paciente);
    setBusca("");
    setAberto(false);
  }

  function aoTeclar(evento: KeyboardEvent<HTMLInputElement>) {
    if (evento.key === "ArrowDown") {
      evento.preventDefault();
      setAberto(true);
      setDestacado((atual) => Math.min(atual + 1, resultados.length - 1));
    } else if (evento.key === "ArrowUp") {
      evento.preventDefault();
      setDestacado((atual) => Math.max(atual - 1, 0));
    } else if (evento.key === "Enter" && aberto && resultados[destacado]) {
      evento.preventDefault();
      escolher(resultados[destacado]);
    } else if (evento.key === "Escape" && aberto) {
      evento.stopPropagation();
      setAberto(false);
    }
  }

  /* ---------- Paciente já escolhido: mostra o cartão ---------- */
  if (escolhido) {
    const idade = calcularIdade(escolhido.nascimento);
    return (
      <div>
        <p className="mb-1.5 text-[13px] font-medium text-texto-suave">Paciente</p>
        <motion.div
          initial={{ opacity: 0, scale: 0.98 }}
          animate={{ opacity: 1, scale: 1 }}
          className="flex items-center gap-3 rounded-xl border border-ouro/30 bg-ouro/6 px-3 py-2.5"
        >
          <AvatarPaciente nome={escolhido.nome} />
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold">{escolhido.nome}</p>
            <p className="flex items-center gap-1.5 truncate text-xs text-texto-suave">
              {idade !== null && <span>{idade} anos</span>}
              {escolhido.telefone && (
                <>
                  <span className="text-texto-apagado">·</span>
                  <Phone className="size-3" /> {escolhido.telefone}
                </>
              )}
            </p>
            {!escolhido.ativo && <p className="mt-0.5 text-[11px] font-semibold text-aviso">Este paciente está marcado como inativo.</p>}
          </div>
          {!travado && (
            <button
              type="button"
              onClick={() => {
                aoEscolher(null);
                setTimeout(() => campo.current?.focus(), 30);
              }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-borda-forte px-2.5 py-1.5 text-xs font-semibold text-texto-suave transition hover:border-ouro/40 hover:text-ouro"
            >
              <Repeat className="size-3.5" /> Trocar
            </button>
          )}
        </motion.div>
      </div>
    );
  }

  /* ---------- Busca ---------- */
  return (
    <div>
      <label htmlFor={id} className="mb-1.5 block text-[13px] font-medium text-texto-suave">
        Paciente
      </label>
      <Popover.Root open={aberto} onOpenChange={setAberto}>
        <Popover.Anchor asChild>
          <div
            className={cn(
              "group relative flex h-[clamp(2.6rem,5.6dvh,3rem)] items-center rounded-xl border bg-white/3 transition-all focus-within:bg-white/5 focus-within:ring-4",
              erro ? "border-perigo/70 focus-within:ring-perigo/15" : "border-borda-forte focus-within:border-ciano/70 focus-within:ring-ciano/12",
            )}
          >
            <Search className={cn("ml-3.5 size-4.5 shrink-0", erro ? "text-perigo" : "text-texto-apagado group-focus-within:text-ciano")} />
            <input
              ref={campo}
              id={id}
              value={busca}
              autoFocus
              autoComplete="off"
              role="combobox"
              aria-expanded={aberto}
              aria-invalid={Boolean(erro)}
              placeholder="Digite o nome, CPF ou telefone..."
              onChange={(evento) => {
                setBusca(evento.target.value);
                setDestacado(0);
                setAberto(true);
              }}
              onFocus={() => setAberto(true)}
              onKeyDown={aoTeclar}
              className="h-full min-w-0 flex-1 bg-transparent px-3 text-[15px] text-texto outline-none placeholder:text-texto-apagado"
            />
            {busca && (
              <button
                type="button"
                aria-label="Limpar"
                onClick={() => setBusca("")}
                className="mr-2 grid size-7 place-items-center rounded-lg text-texto-apagado transition hover:bg-white/8 hover:text-texto"
              >
                <X className="size-4" />
              </button>
            )}
          </div>
        </Popover.Anchor>
        <Popover.Portal>
          <Popover.Content
            align="start"
            sideOffset={6}
            onOpenAutoFocus={(evento) => evento.preventDefault()}
            onInteractOutside={(evento) => {
              if (evento.target instanceof Node && campo.current?.parentElement?.contains(evento.target)) evento.preventDefault();
            }}
            // Mesma largura do campo (o Radix mede o "Anchor" e coloca nesta variável)
            className="z-60 w-(--radix-popover-trigger-width) min-w-72 outline-none"
          >
            <motion.div
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.14 }}
              className="overflow-hidden rounded-2xl border border-borda-forte bg-elevado/95 shadow-2xl shadow-black/60 backdrop-blur-xl"
            >
              <p className="border-b border-borda px-3.5 py-2 text-[10px] font-bold tracking-widest text-texto-apagado uppercase">
                {busca.trim() ? `${resultados.length} encontrado${resultados.length === 1 ? "" : "s"}` : "Pacientes ativos"}
              </p>
              {resultados.length === 0 ? (
                <div className="flex flex-col items-center gap-2 px-4 py-5 text-center">
                  <CircleAlert className="size-5 text-texto-apagado" />
                  <p className="text-sm text-texto-suave">
                    {pacientes.length === 0 ? "Nenhum paciente cadastrado ainda." : `Ninguém encontrado para "${busca}".`}
                  </p>
                  <Link
                    to="/pacientes"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-borda-forte px-3 py-1.5 text-xs font-semibold text-texto-suave transition hover:border-ouro/40 hover:text-ouro"
                  >
                    <UserPlus className="size-3.5" /> Ir para o cadastro de pacientes
                  </Link>
                </div>
              ) : (
                <ul className="barra-fina max-h-72 overflow-y-auto p-1.5" role="listbox">
                  {resultados.map((paciente, indice) => {
                    const idade = calcularIdade(paciente.nascimento);
                    return (
                      <li key={paciente.id} role="option" aria-selected={indice === destacado}>
                        <button
                          type="button"
                          onMouseEnter={() => setDestacado(indice)}
                          onClick={() => escolher(paciente)}
                          className={cn(
                            "flex w-full items-center gap-3 rounded-xl px-2.5 py-2 text-left transition",
                            indice === destacado ? "bg-ouro/10" : "hover:bg-white/5",
                          )}
                        >
                          <AvatarPaciente nome={paciente.nome} tamanho="p" inativo={!paciente.ativo} />
                          <span className="min-w-0 flex-1">
                            <span className="block truncate text-[13.5px] font-semibold">{paciente.nome}</span>
                            <span className="block truncate text-[11.5px] text-texto-apagado">
                              {[idade !== null ? `${idade} anos` : null, paciente.telefone || null, paciente.cpf || null].filter(Boolean).join(" · ")}
                            </span>
                          </span>
                          {indice === destacado && (
                            <kbd className="rounded border border-borda bg-white/4 px-1.5 py-px text-[10px] font-bold text-texto-apagado">Enter</kbd>
                          )}
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </motion.div>
          </Popover.Content>
        </Popover.Portal>
      </Popover.Root>
      {erro && (
        <p className="mt-1.5 flex items-center gap-1.5 text-[12.5px] text-perigo" role="alert">
          <CircleAlert className="size-3.5" /> {erro}
        </p>
      )}
    </div>
  );
}
