import { collection, onSnapshot, type Unsubscribe } from "firebase/firestore";
import { create } from "zustand";
import { db } from "@/services/firebase/conexao";
import { lerDocumento, type DocumentoEmitido } from "@/services/documentos.service";
import { useAuthStore } from "@/stores/auth.store";

/**
 * Documentos emitidos (tempo real), do mais recente para o mais antigo.
 */
interface EstadoDocumentos {
  carregando: boolean;
  documentos: DocumentoEmitido[];
}

export const useDocumentos = create<EstadoDocumentos>(() => ({ carregando: true, documentos: [] }));

let pararDeOuvir: Unsubscribe | null = null;
let uidAtual: string | null = null;

function acompanhar(uid: string | null) {
  pararDeOuvir?.();
  pararDeOuvir = null;
  useDocumentos.setState({ carregando: true, documentos: [] });
  if (!uid) return;

  pararDeOuvir = onSnapshot(
    collection(db, "consultorios", uid, "documentos"),
    (instantaneo) => {
      const documentos = instantaneo.docs.map((documento) => lerDocumento(documento.id, documento.data({ serverTimestamps: "estimate" })));
      documentos.sort((a, b) => (b.criadoEm?.getTime() ?? Date.now()) - (a.criadoEm?.getTime() ?? Date.now()));
      useDocumentos.setState({ carregando: false, documentos });
    },
    (erro) => {
      console.warn("Não consegui ler os documentos:", erro);
      useDocumentos.setState({ carregando: false });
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
