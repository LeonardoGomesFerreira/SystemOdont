import type { ReactNode } from "react";
import { motion } from "motion/react";
import { CalendarClock, CalendarPlus, ClipboardList, HeartPulse, Mail, Phone, ShieldCheck, X } from "lucide-react";
import { useNavigate } from "react-router";
import { alertasDe } from "@/constants/anamnese";
import { ListaAlertas } from "@/pages/anamnese/components/AlertasAnamnese";
import { PilulaStatus } from "@/pages/agenda/components/StatusAgendamento";
import { AvatarPaciente } from "@/pages/pacientes/components/AvatarPaciente";
import type { Agendamento } from "@/services/agendamentos.service";
import type { Paciente } from "@/services/pacientes.service";
import type { Conversa } from "@/services/whatsapp.service";
import { useAnamneses } from "@/stores/anamneses.store";
import { mascaraTelefone } from "@/utils/brasil";
import { dataAmigavel, hojeIso } from "@/utils/datas";
import { calcularIdade } from "@/utils/tempo";

const SUAVE = [0.22, 1, 0.36, 1] as const;

interface PainelContatoProps {
  conversa: Conversa;
  paciente: Paciente | null;
  proxima: Agendamento | null;
  totalConsultas: number;
  aoFechar: () => void;
}

/** Coluna da direita: quem é o paciente, próxima consulta e alertas de saúde. */
export function PainelContato({ conversa, paciente, proxima, totalConsultas, aoFechar }: PainelContatoProps) {
  const navegar = useNavigate();
  const anamnese = useAnamneses((estado) => (paciente ? estado.porPaciente.get(paciente.id) : undefined));
  const alertas = anamnese ? alertasDe(anamnese.respostas, anamnese.detalhes).filter((alerta) => alerta.nivel !== "info") : [];
  const idade = paciente ? calcularIdade(paciente.nascimento) : null;

  return (
    <motion.aside
      initial={{ opacity: 0, x: 24 }}
      animate={{ opacity: 1, x: 0 }}
      exit={{ opacity: 0, x: 24 }}
      transition={{ duration: 0.25, ease: SUAVE }}
      className="barra-fina flex h-full w-80 shrink-0 flex-col overflow-y-auto border-l border-borda bg-elevado/40"
    >
      <div className="flex items-center justify-between px-4 pt-3">
        <p className="text-[11px] font-bold tracking-[0.14em] text-texto-apagado uppercase">Detalhes</p>
        <button type="button" onClick={aoFechar} aria-label="Esconder detalhes" className="grid size-8 place-items-center rounded-lg text-texto-apagado transition hover:bg-white/6 hover:text-texto">
          <X className="size-4" />
        </button>
      </div>

      <div className="flex flex-col items-center px-5 pt-2 pb-5 text-center">
        <AvatarPaciente nome={conversa.nome} tamanho="g" />
        <p className="mt-3 text-[15.5px] font-semibold">{conversa.nome}</p>
        <p className="text-[12px] text-texto-apagado">{paciente ? (idade !== null ? `${idade} ${idade === 1 ? "ano" : "anos"}` : "Paciente") : "Contato fora do cadastro"}</p>
      </div>

      <div className="space-y-4 px-4 pb-6">
        {/* Contato */}
        <Bloco>
          <Linha icone={Phone} texto={conversa.telefone.startsWith("55") ? mascaraTelefone(conversa.telefone.slice(2)) : conversa.telefone || "Sem telefone"} />
          {paciente?.email && <Linha icone={Mail} texto={paciente.email} />}
          {paciente && <Linha icone={ClipboardList} texto={totalConsultas === 0 ? "Nenhuma consulta ainda" : `${totalConsultas} ${totalConsultas === 1 ? "consulta" : "consultas"} no histórico`} />}
        </Bloco>

        {paciente && (
          <>
            {/* Próxima consulta */}
            <div>
              <Titulo>Próxima consulta</Titulo>
              {proxima ? (
                <button
                  type="button"
                  onClick={() => navegar(`/agenda?data=${proxima.data}&consulta=${proxima.id}`)}
                  className="group w-full rounded-2xl border border-ciano/25 bg-ciano/6 p-3 text-left transition hover:border-ciano/45"
                >
                  <span className="flex items-center gap-2">
                    <CalendarClock className="size-4 text-ciano" />
                    <span className="text-[13.5px] font-semibold first-letter:uppercase">
                      {dataAmigavel(proxima.data)} · {proxima.hora}
                    </span>
                    <PilulaStatus status={proxima.status} className="ml-auto" />
                  </span>
                  <span className="mt-1 block truncate text-[12px] text-texto-suave">{proxima.servicos.map((servico) => servico.nome).join(", ") || "Consulta"}</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => navegar(`/agenda?data=${hojeIso()}&novo=1`)}
                  className="flex w-full items-center gap-2 rounded-2xl border border-dashed border-borda-forte p-3 text-[12.5px] font-semibold text-texto-suave transition hover:border-ouro/40 hover:text-ouro"
                >
                  <CalendarPlus className="size-4" /> Nada marcado. Agendar consulta
                </button>
              )}
            </div>

            {/* Saúde */}
            <div>
              <Titulo>Atenção na anamnese</Titulo>
              {!anamnese ? (
                <p className="rounded-2xl border border-borda bg-white/2 p-3 text-[12px] text-texto-apagado">Anamnese ainda não preenchida.</p>
              ) : alertas.length > 0 ? (
                <ListaAlertas alertas={alertas} compacta />
              ) : (
                <p className="flex items-center gap-2 rounded-2xl border border-sucesso/25 bg-sucesso/6 p-3 text-[12px] text-sucesso">
                  <ShieldCheck className="size-4" /> Nenhum alerta de saúde.
                </p>
              )}
            </div>

            <div className="grid grid-cols-2 gap-2">
              <Atalho icone={HeartPulse} rotulo="Prontuário" aoClicar={() => navegar(`/prontuario?paciente=${paciente.id}`)} />
              <Atalho icone={ClipboardList} rotulo="Anamnese" aoClicar={() => navegar(`/prontuario?paciente=${paciente.id}&aba=anamnese`)} />
            </div>
          </>
        )}
      </div>
    </motion.aside>
  );
}

function Titulo({ children }: { children: string }) {
  return <p className="mb-1.5 px-1 text-[11px] font-bold tracking-[0.12em] text-texto-apagado uppercase">{children}</p>;
}

function Bloco({ children }: { children: ReactNode }) {
  return <div className="space-y-2 rounded-2xl border border-borda bg-white/2 p-3">{children}</div>;
}

function Linha({ icone: Icone, texto }: { icone: typeof Phone; texto: string }) {
  return (
    <p className="flex items-center gap-2.5 text-[12.5px] text-texto-suave">
      <Icone className="size-4 shrink-0 text-texto-apagado" />
      <span className="min-w-0 truncate">{texto}</span>
    </p>
  );
}

function Atalho({ icone: Icone, rotulo, aoClicar }: { icone: typeof Phone; rotulo: string; aoClicar: () => void }) {
  return (
    <button type="button" onClick={aoClicar} className="flex h-10 items-center justify-center gap-2 rounded-xl border border-borda bg-white/3 text-[12.5px] font-semibold text-texto-suave transition hover:border-borda-forte hover:text-texto">
      <Icone className="size-4" /> {rotulo}
    </button>
  );
}
