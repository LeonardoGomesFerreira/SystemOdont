import { collection, onSnapshot, type Unsubscribe } from "firebase/firestore";
import { create } from "zustand";
import { db } from "@/services/firebase/conexao";
import { lerLancamento, type Lancamento } from "@/services/lancamentos.service";
import { useAuthStore } from "@/stores/auth.store";

/**
 * Todos os lançamentos feitos à mão (tempo real), do mais recente para o mais antigo.
 */
interface EstadoLancamentos {
  carregando: boolean;
  lancamentos: Lancamento[];
}

export const useLancamentos = create<EstadoLancamentos>(() => ({ carregando: true, lancamentos: [] }));

let pararDeOuvir: Unsubscribe | null = null;
let uidAtual: string | null = null;

function acompanhar(uid: string | null) {
  pararDeOuvir?.();
  pararDeOuvir = null;
  // Sem permissão (funcionário) ou ninguém logado: lista vazia e já "carregada"
  useLancamentos.setState({ carregando: Boolean(uid), lancamentos: [] });
  if (!uid) return;

  pararDeOuvir = onSnapshot(
    collection(db, "consultorios", uid, "lancamentos"),
    (instantaneo) => {
      const lancamentos = instantaneo.docs.map((documento) => lerLancamento(documento.id, documento.data({ serverTimestamps: "estimate" })));
      lancamentos.sort((a, b) => b.data.localeCompare(a.data) || (b.criadoEm?.getTime() ?? 0) - (a.criadoEm?.getTime() ?? 0));
      useLancamentos.setState({ carregando: false, lancamentos });
    },
    (erro) => {
      console.warn("Não consegui ler os lançamentos:", erro);
      useLancamentos.setState({ carregando: false });
    },
  );
}

/** O financeiro só abre para dono e administradores (funcionário não lê nem o banco deixa). */
function idFinanceiro(estado: { consultorio: { id: string; papel: string } | null }): string | null {
  return estado.consultorio && estado.consultorio.papel !== "funcionario" ? estado.consultorio.id : null;
}

useAuthStore.subscribe((estado) => {
  const uid = idFinanceiro(estado);
  if (uid === uidAtual) return;
  uidAtual = uid;
  acompanhar(uid);
});

// Se alguém já estiver logado quando este arquivo carregar, começa já.
uidAtual = idFinanceiro(useAuthStore.getState());
if (uidAtual) acompanhar(uidAtual);
