import { onAuthStateChanged, type User } from "firebase/auth";
import { create } from "zustand";
import { auth } from "@/services/firebase/conexao";

interface EstadoAuth {
  /** Usuário logado, ou null se ninguém entrou. */
  usuario: User | null;
  /** true até o Firebase responder se existe um login salvo. */
  verificando: boolean;
}

/**
 * Estado global do login.
 * Qualquer tela lê assim: const usuario = useAuthStore((s) => s.usuario);
 */
export const useAuthStore = create<EstadoAuth>(() => ({
  usuario: null,
  verificando: true,
}));

/**
 * Começa a "escutar" o Firebase: toda vez que alguém entra ou sai,
 * o estado acima é atualizado e as telas reagem sozinhas.
 * Retorna uma Promise que resolve na PRIMEIRA resposta (login salvo ou não).
 */
export function iniciarObservadorDeLogin(): Promise<void> {
  return new Promise((resolver) => {
    onAuthStateChanged(auth, (usuario) => {
      useAuthStore.setState({ usuario, verificando: false });
      resolver();
    });
  });
}