import { collection, onSnapshot, type Unsubscribe } from "firebase/firestore";
import { create } from "zustand";
import { db } from "@/services/firebase/conexao";
import { lerOdontograma, type Odontograma } from "@/services/odontogramas.service";
import { useAuthStore } from "@/stores/auth.store";

/**
 * Todos os odontogramas da conta, sempre atualizados (tempo real).
 * Usados no Odontograma, na ficha do paciente e (depois) nos orçamentos.
 */
interface EstadoOdontogramas {
  carregando: boolean;
  odontogramas: Odontograma[];
  /** Atalho: id do paciente → odontograma dele. */
  porPaciente: Map<string, Odontograma>;
}

export const useOdontogramas = create<EstadoOdontogramas>(() => ({ carregando: true, odontogramas: [], porPaciente: new Map() }));

let pararDeOuvir: Unsubscribe | null = null;
let uidAtual: string | null = null;

function acompanhar(uid: string | null) {
  pararDeOuvir?.();
  pararDeOuvir = null;
  useOdontogramas.setState({ carregando: true, odontogramas: [], porPaciente: new Map() });
  if (!uid) return;

  pararDeOuvir = onSnapshot(
    collection(db, "consultorios", uid, "odontogramas"),
    (instantaneo) => {
      const lista = instantaneo.docs.map((documento) => lerOdontograma(documento.id, documento.data()));
      lista.sort((a, b) => (b.atualizadoEm?.getTime() ?? Infinity) - (a.atualizadoEm?.getTime() ?? Infinity));
      useOdontogramas.setState({ carregando: false, odontogramas: lista, porPaciente: new Map(lista.map((item) => [item.pacienteId, item])) });
    },
    (erro) => {
      console.warn("Não consegui ler os odontogramas:", erro);
      useOdontogramas.setState({ carregando: false });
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
