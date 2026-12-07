import { collection, onSnapshot, type Unsubscribe } from "firebase/firestore";
import { create } from "zustand";
import { lerEvolucao, type Evolucao } from "@/services/evolucoes.service";
import { db } from "@/services/firebase/conexao";
import { useAuthStore } from "@/stores/auth.store";

/** Todas as evoluções clínicas da conta (tempo real), das mais novas para as mais antigas. */
interface EstadoEvolucoes {
  carregando: boolean;
  evolucoes: Evolucao[];
}

export const useEvolucoes = create<EstadoEvolucoes>(() => ({ carregando: true, evolucoes: [] }));

let pararDeOuvir: Unsubscribe | null = null;
let uidAtual: string | null = null;

function acompanhar(uid: string | null) {
  pararDeOuvir?.();
  pararDeOuvir = null;
  useEvolucoes.setState({ carregando: true, evolucoes: [] });
  if (!uid) return;

  pararDeOuvir = onSnapshot(
    collection(db, "consultorios", uid, "evolucoes"),
    (instantaneo) => {
      const lista = instantaneo.docs.map((documento) => lerEvolucao(documento.id, documento.data()));
      lista.sort((a, b) => b.data.localeCompare(a.data) || (b.criadoEm?.getTime() ?? Infinity) - (a.criadoEm?.getTime() ?? Infinity));
      useEvolucoes.setState({ carregando: false, evolucoes: lista });
    },
    (erro) => {
      console.warn("Não consegui ler as evoluções:", erro);
      useEvolucoes.setState({ carregando: false });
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
