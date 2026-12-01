import { useEffect, useState } from "react";
import { collection, limitToLast, onSnapshot, orderBy, query } from "firebase/firestore";
import { minhaColecao } from "@/services/firebase/dados";
import { lerMensagem, type Mensagem } from "@/services/whatsapp.service";

/** Mensagens de uma conversa (tempo real), da mais antiga para a mais nova. */
export function useMensagens(conversaId: string | null, limite = 300): { carregando: boolean; mensagens: Mensagem[] } {
  const [estado, setEstado] = useState<{ carregando: boolean; mensagens: Mensagem[] }>({ carregando: true, mensagens: [] });

  useEffect(() => {
    if (!conversaId) {
      setEstado({ carregando: false, mensagens: [] });
      return;
    }
    setEstado({ carregando: true, mensagens: [] });
    const consulta = query(collection(minhaColecao("conversas"), conversaId, "mensagens"), orderBy("criadaEm"), limitToLast(limite));
    return onSnapshot(
      consulta,
      (instantaneo) => setEstado({ carregando: false, mensagens: instantaneo.docs.map((documento) => lerMensagem(documento.id, documento.data({ serverTimestamps: "estimate" }))) }),
      (erro) => {
        console.warn("Não consegui ler as mensagens:", erro);
        setEstado({ carregando: false, mensagens: [] });
      },
    );
  }, [conversaId, limite]);

  return estado;
}
