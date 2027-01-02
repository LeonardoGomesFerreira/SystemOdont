import { collection, onSnapshot, type Unsubscribe } from "firebase/firestore";
import { create } from "zustand";
import { db } from "@/services/firebase/conexao";
import type { Servico } from "@/services/servicos.service";
import { useAuthStore } from "@/stores/auth.store";

/**
 * Lista de serviços da conta logada, sempre atualizada (tempo real).
 * Usada na tela de Serviços e, depois, na Agenda e nos Orçamentos.
 */
interface EstadoServicos {
  carregando: boolean;
  servicos: Servico[];
}

export const useServicos = create<EstadoServicos>(() => ({ carregando: true, servicos: [] }));

const ordenarPorNome = new Intl.Collator("pt-BR", { sensitivity: "base", numeric: true });

function numero(valor: unknown): number {
  return typeof valor === "number" && Number.isFinite(valor) ? valor : 0;
}

let pararDeOuvir: Unsubscribe | null = null;
let uidAtual: string | null = null;

function acompanhar(uid: string | null) {
  pararDeOuvir?.();
  pararDeOuvir = null;
  useServicos.setState({ carregando: true, servicos: [] });
  if (!uid) return;

  pararDeOuvir = onSnapshot(
    collection(db, "consultorios", uid, "servicos"),
    (instantaneo) => {
      const servicos: Servico[] = instantaneo.docs.map((documento) => {
        const dados = documento.data();
        return {
          id: documento.id,
          nome: typeof dados.nome === "string" ? dados.nome : "Sem nome",
          valorCentavos: Math.round(numero(dados.valorCentavos)),
          categoria: typeof dados.categoria === "string" ? dados.categoria : "",
          duracaoMinutos: numero(dados.duracaoMinutos) || null,
          descricao: typeof dados.descricao === "string" ? dados.descricao : "",
          dentes: dados.dentes === "anteriores" || dados.dentes === "posteriores" ? dados.dentes : "todos",
        };
      });
      servicos.sort((a, b) => ordenarPorNome.compare(a.nome, b.nome));
      useServicos.setState({ carregando: false, servicos });
    },
    (erro) => {
      console.warn("Não consegui ler os serviços:", erro);
      useServicos.setState({ carregando: false });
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
