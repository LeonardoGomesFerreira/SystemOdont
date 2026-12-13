import { collection, onSnapshot, type Unsubscribe } from "firebase/firestore";
import { create } from "zustand";
import { lerConsentimento, type Consentimento } from "@/services/consentimentos.service";
import { db } from "@/services/firebase/conexao";
import { useAuthStore } from "@/stores/auth.store";

/** Termos LGPD dos pacientes (tempo real), por id do paciente. */
interface EstadoConsentimentos {
  carregando: boolean;
  porPaciente: Map<string, Consentimento>;
}

export const useConsentimentos = create<EstadoConsentimentos>(() => ({ carregando: true, porPaciente: new Map() }));

let pararDeOuvir: Unsubscribe | null = null;
let idAtual: string | null = null;

function acompanhar(id: string | null) {
  pararDeOuvir?.();
  pararDeOuvir = null;
  useConsentimentos.setState({ carregando: true, porPaciente: new Map() });
  if (!id) return;

  pararDeOuvir = onSnapshot(
    collection(db, "consultorios", id, "consentimentos"),
    (instantaneo) => {
      const mapa = new Map<string, Consentimento>();
      for (const documento of instantaneo.docs) {
        const item = lerConsentimento(documento.id, documento.data());
        mapa.set(item.pacienteId, item);
      }
      useConsentimentos.setState({ carregando: false, porPaciente: mapa });
    },
    (erro) => {
      console.warn("Não consegui ler os termos LGPD:", erro);
      useConsentimentos.setState({ carregando: false });
    },
  );
}

useAuthStore.subscribe((estado) => {
  const id = estado.consultorio?.id ?? null;
  if (id === idAtual) return;
  idAtual = id;
  acompanhar(id);
});

idAtual = useAuthStore.getState().consultorio?.id ?? null;
if (idAtual) acompanhar(idAtual);
