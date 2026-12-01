import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { MessageCirclePlus, PhoneOff, Search } from "lucide-react";
import { AvatarPaciente } from "@/pages/pacientes/components/AvatarPaciente";
import type { Paciente } from "@/services/pacientes.service";
import { apenasNumeros, mascaraTelefone } from "@/utils/brasil";
import { cn } from "@/utils/classes";
import { ModalChat } from "./ModalChat";

const semAcento = (texto: string) => texto.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

interface NovaConversaProps {
  aberto: boolean;
  pacientes: Paciente[];
  /** Pacientes que já têm conversa (aparecem com a etiqueta "Já conversou"). */
  comConversa: Set<string>;
  aoFechar: () => void;
  aoEscolher: (paciente: Paciente) => void;
}

/** Escolher o paciente para começar (ou retomar) uma conversa. */
export function NovaConversa({ aberto, pacientes, comConversa, aoFechar, aoEscolher }: NovaConversaProps) {
  const [busca, setBusca] = useState("");
  const [destacado, setDestacado] = useState(0);
  const campo = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!aberto) return;
    setBusca("");
    setDestacado(0);
    const espera = window.setTimeout(() => campo.current?.focus(), 60);
    return () => window.clearTimeout(espera);
  }, [aberto]);

  const lista = useMemo(() => {
    const termo = semAcento(busca.trim());
    const digitos = apenasNumeros(busca);
    return pacientes
      .filter((paciente) => paciente.ativo || termo)
      .filter((paciente) => !termo || semAcento(paciente.nome).includes(termo) || (digitos.length >= 3 && apenasNumeros(paciente.telefone).includes(digitos)))
      .sort((a, b) => Number(!a.telefone) - Number(!b.telefone) || a.nome.localeCompare(b.nome, "pt-BR"))
      .slice(0, 40);
  }, [busca, pacientes]);

  useEffect(() => setDestacado(0), [busca]);

  function teclar(evento: KeyboardEvent<HTMLInputElement>) {
    if (evento.key === "ArrowDown" || evento.key === "ArrowUp") {
      evento.preventDefault();
      setDestacado((atual) => Math.min(Math.max(atual + (evento.key === "ArrowDown" ? 1 : -1), 0), lista.length - 1));
    } else if (evento.key === "Enter") {
      evento.preventDefault();
      const paciente = lista[destacado];
      if (paciente?.telefone) aoEscolher(paciente);
    }
  }

  return (
    <ModalChat aberto={aberto} aoFechar={aoFechar} icone={MessageCirclePlus} titulo="Nova conversa" subtitulo="Escolha o paciente para mandar mensagem.">
      <label className="flex h-11 items-center gap-2.5 rounded-xl border border-borda-forte bg-white/4 px-3.5 transition focus-within:border-sucesso/50 focus-within:ring-4 focus-within:ring-sucesso/10">
        <Search className="size-4 text-texto-apagado" />
        <input
          ref={campo}
          value={busca}
          onChange={(evento) => setBusca(evento.target.value)}
          onKeyDown={teclar}
          placeholder="Nome ou telefone"
          aria-label="Buscar paciente"
          className="h-full min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-texto-apagado"
        />
      </label>

      <ul className="mt-3 -mx-2 space-y-0.5">
        {lista.length === 0 && <li className="px-2 py-10 text-center text-[13px] text-texto-apagado">Nenhum paciente encontrado.</li>}
        {lista.map((paciente, indice) => {
          const semTelefone = !apenasNumeros(paciente.telefone);
          return (
            <li key={paciente.id}>
              <button
                type="button"
                disabled={semTelefone}
                onMouseEnter={() => setDestacado(indice)}
                onClick={() => aoEscolher(paciente)}
                className={cn("flex w-full items-center gap-3 rounded-xl px-2 py-2 text-left transition-colors disabled:cursor-not-allowed disabled:opacity-50", indice === destacado && !semTelefone ? "bg-white/7" : "hover:bg-white/4")}
              >
                <AvatarPaciente nome={paciente.nome} inativo={!paciente.ativo} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-[13.5px] font-semibold">{paciente.nome}</span>
                  <span className="flex items-center gap-1 truncate text-[12px] text-texto-apagado">
                    {semTelefone ? (
                      <>
                        <PhoneOff className="size-3" /> Sem telefone no cadastro
                      </>
                    ) : (
                      mascaraTelefone(paciente.telefone)
                    )}
                  </span>
                </span>
                {comConversa.has(paciente.id) && <span className="shrink-0 rounded-full bg-sucesso/12 px-2 py-0.5 text-[10.5px] font-semibold text-sucesso">Já conversou</span>}
              </button>
            </li>
          );
        })}
      </ul>
    </ModalChat>
  );
}
