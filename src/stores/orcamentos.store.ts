import { collection, onSnapshot, type Unsubscribe } from "firebase/firestore";
import { create } from "zustand";
import { db } from "@/services/firebase/conexao";
import { lerOrcamento, type Orcamento } from "@/services/orcamentos.service";
import { useAuthStore } from "@/stores/auth.store";

/**
 * Todos os orçamentos da conta, sempre atualizados (tempo real),
 * os mais novos primeiro.
 */
interface EstadoOrcamentos {
  carregando: boolean;
  orcamentos: Orcamento[];
}

export const useOrcamentos = create<EstadoOrcamentos>(() => ({ carregando: true, orcamentos: [] }));

let pararDeOuvir: Unsubscribe | null = null;
let uidAtual: string | null = null;

function acompanhar(uid: string | null) {
  pararDeOuvir?.();
  pararDeOuvir = null;
  useOrcamentos.setState({ carregando: true, orcamentos: [] });
  if (!uid) return;

  pararDeOuvir = onSnapshot(
    collection(db, "consultorios", uid, "orcamentos"),
    (instantaneo) => {
      const orcamentos = instantaneo.docs.map((documento) => lerOrcamento(documento.id, documento.data({ serverTimestamps: "estimate" })));
      orcamentos.sort((a, b) => (b.criadoEm?.getTime() ?? Date.now()) - (a.criadoEm?.getTime() ?? Date.now()));
      useOrcamentos.setState({ carregando: false, orcamentos });
    },
    (erro) => {
      console.warn("Não consegui ler os orçamentos:", erro);
      useOrcamentos.setState({ carregando: false });
    },
  );
}

useAuthStore.subscribe((estado) => {
  const uid = estado.consultorio?.id ?? null;
  if (uid === uidAtual) return;
  uidAtual = uid;
  acompanhar(uid);
});

// Se alguém já estiver logado quando este arquivo carregar, começa já.
uidAtual = useAuthStore.getState().consultorio?.id ?? null;
if (uidAtual) acompanhar(uidAtual);
