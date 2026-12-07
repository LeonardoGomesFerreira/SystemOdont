import { collection, onSnapshot, type Unsubscribe } from "firebase/firestore";
import { create } from "zustand";
import { lerAgendamento, type Agendamento } from "@/services/agendamentos.service";
import { db } from "@/services/firebase/conexao";
import { useAuthStore } from "@/stores/auth.store";

/**
 * Todos os agendamentos da conta, sempre atualizados (tempo real),
 * em ordem de data e hora. Usado na Agenda, no Calendário e no Painel.
 */
interface EstadoAgendamentos {
  carregando: boolean;
  agendamentos: Agendamento[];
}

export const useAgendamentos = create<EstadoAgendamentos>(() => ({ carregando: true, agendamentos: [] }));

let pararDeOuvir: Unsubscribe | null = null;
let uidAtual: string | null = null;

function acompanhar(uid: string | null) {
  pararDeOuvir?.();
  pararDeOuvir = null;
  useAgendamentos.setState({ carregando: true, agendamentos: [] });
  if (!uid) return;

  pararDeOuvir = onSnapshot(
    collection(db, "consultorios", uid, "agendamentos"),
    (instantaneo) => {
      const lista = instantaneo.docs.map((documento) => lerAgendamento(documento.id, documento.data()));
      lista.sort((a, b) => `${a.data} ${a.hora}`.localeCompare(`${b.data} ${b.hora}`));
      useAgendamentos.setState({ carregando: false, agendamentos: lista });
    },
    (erro) => {
      console.warn("Não consegui ler os agendamentos:", erro);
      useAgendamentos.setState({ carregando: false });
    },
  );
}

useAuthStore.subscribe((estado) => {
  const uid = estado.consultorio?.id ?? null;
  if (uid === uidAtual) return;
  uidAtual = uid;
  acompanhar(uid);
});

uidAtual = useAuthStore.getState().consultorio?.id ?? null;
if (uidAtual) acompanhar(uidAtual);
