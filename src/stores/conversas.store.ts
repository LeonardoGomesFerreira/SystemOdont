import { collection, doc, onSnapshot, type Unsubscribe } from "firebase/firestore";
import { create } from "zustand";
import { db } from "@/services/firebase/conexao";
import { lerConversa, lerIntegracao, type Conversa, type IntegracaoWhatsApp } from "@/services/whatsapp.service";
import { useAuthStore } from "@/stores/auth.store";

/**
 * Conversas do WhatsApp (tempo real), as mais recentes primeiro,
 * e o número conectado (se houver).
 */
interface EstadoConversas {
  carregando: boolean;
  conversas: Conversa[];
  integracao: IntegracaoWhatsApp;
  /** Total de mensagens não lidas (para o menu). */
  naoLidas: number;
}

const SEM_INTEGRACAO: IntegracaoWhatsApp = { conectado: false, numero: "", nomeVerificado: "", phoneNumberId: "", wabaId: "" };

export const useConversas = create<EstadoConversas>(() => ({ carregando: true, conversas: [], integracao: SEM_INTEGRACAO, naoLidas: 0 }));

let pararConversas: Unsubscribe | null = null;
let pararIntegracao: Unsubscribe | null = null;
let uidAtual: string | null = null;

function acompanhar(uid: string | null) {
  pararConversas?.();
  pararIntegracao?.();
  pararConversas = pararIntegracao = null;
  useConversas.setState({ carregando: true, conversas: [], integracao: SEM_INTEGRACAO, naoLidas: 0 });
  if (!uid) return;

  pararConversas = onSnapshot(
    collection(db, "consultorios", uid, "conversas"),
    (instantaneo) => {
      const lista = instantaneo.docs.map((documento) => lerConversa(documento.id, documento.data({ serverTimestamps: "estimate" })));
      lista.sort((a, b) => (b.atualizadaEm?.getTime() ?? 0) - (a.atualizadaEm?.getTime() ?? 0));
      useConversas.setState({ carregando: false, conversas: lista, naoLidas: lista.reduce((soma, conversa) => soma + conversa.naoLidas, 0) });
    },
    (erro) => {
      console.warn("Não consegui ler as conversas:", erro);
      useConversas.setState({ carregando: false });
    },
  );

  pararIntegracao = onSnapshot(
    doc(db, "consultorios", uid, "integracoes", "whatsapp"),
    (documento) => useConversas.setState({ integracao: lerIntegracao(documento.data()) }),
    () => useConversas.setState({ integracao: SEM_INTEGRACAO }),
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
