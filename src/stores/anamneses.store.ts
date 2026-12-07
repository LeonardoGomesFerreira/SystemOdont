import { collection, onSnapshot, type Unsubscribe } from "firebase/firestore";
import { create } from "zustand";
import { lerAnamnese, type Anamnese } from "@/services/anamneses.service";
import { db } from "@/services/firebase/conexao";
import { useAuthStore } from "@/stores/auth.store";

/**
 * Todas as anamneses da conta, sempre atualizadas (tempo real).
 * Usadas na tela de Anamnese, na ficha do paciente e (depois) na agenda.
 */
interface EstadoAnamneses {
  carregando: boolean;
  anamneses: Anamnese[];
  /** Atalho: id do paciente → anamnese dele. */
  porPaciente: Map<string, Anamnese>;
}

export const useAnamneses = create<EstadoAnamneses>(() => ({ carregando: true, anamneses: [], porPaciente: new Map() }));

let pararDeOuvir: Unsubscribe | null = null;
let uidAtual: string | null = null;

function acompanhar(uid: string | null) {
  pararDeOuvir?.();
  pararDeOuvir = null;
  useAnamneses.setState({ carregando: true, anamneses: [], porPaciente: new Map() });
  if (!uid) return;

  pararDeOuvir = onSnapshot(
    collection(db, "consultorios", uid, "anamneses"),
    (instantaneo) => {
      const lista = instantaneo.docs.map((documento) => lerAnamnese(documento.id, documento.data()));
      // Mais recentes primeiro
      lista.sort((a, b) => (b.atualizadaEm?.getTime() ?? Infinity) - (a.atualizadaEm?.getTime() ?? Infinity));
      const porPaciente = new Map<string, Anamnese>();
      for (const anamnese of lista) if (!porPaciente.has(anamnese.pacienteId)) porPaciente.set(anamnese.pacienteId, anamnese);
      useAnamneses.setState({ carregando: false, anamneses: lista, porPaciente });
    },
    (erro) => {
      console.warn("Não consegui ler as anamneses:", erro);
      useAnamneses.setState({ carregando: false });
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
