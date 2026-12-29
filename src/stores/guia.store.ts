/**
 * Estado do assistente (guias passo a passo).
 *
 * Guarda, por usuário e neste computador/navegador:
 *   - os guias já vistos (para o "✓" na Ajuda e para não oferecer de novo)
 *   - as telas em que a dica "Primeira vez aqui?" já foi dispensada
 *   - se as dicas automáticas estão ligadas
 *   - se o passeio de boas-vindas já foi oferecido
 */
import { create } from "zustand";
import { GUIA_POR_ID } from "@/constants/guias";
import { useAuthStore } from "@/stores/auth.store";

interface Guardado {
  vistos: string[];
  dicasDispensadas: string[];
  dicas: boolean;
  boasVindasOferecida: boolean;
}

interface EstadoGuia extends Guardado {
  uid: string | null;
  /** Guia rodando agora (e o passo). */
  ativo: { id: string; passo: number } | null;
  /** Guia pedido que começa quando a tela dele abrir. */
  pendente: string | null;
}

const PADRAO: Guardado = { vistos: [], dicasDispensadas: [], dicas: true, boasVindasOferecida: false };
const chave = (uid: string) => `systemodont:guia:${uid}`;

function ler(uid: string): Guardado {
  try {
    const bruto = JSON.parse(localStorage.getItem(chave(uid)) ?? "null") as Partial<Guardado> | null;
    return { ...PADRAO, ...(bruto ?? {}) };
  } catch {
    return { ...PADRAO };
  }
}

export const useGuia = create<EstadoGuia>(() => ({ ...PADRAO, uid: null, ativo: null, pendente: null }));

function guardar() {
  const { uid, vistos, dicasDispensadas, dicas, boasVindasOferecida } = useGuia.getState();
  if (!uid) return;
  try {
    localStorage.setItem(chave(uid), JSON.stringify({ vistos, dicasDispensadas, dicas, boasVindasOferecida }));
  } catch {
    /* sem armazenamento: só não lembra */
  }
}

function mudar(parcial: Partial<EstadoGuia>) {
  useGuia.setState(parcial);
  guardar();
}

/** Pede um guia: começa agora se já estiver na tela certa, ou quando ela abrir. */
export function pedirGuia(id: string) {
  if (!GUIA_POR_ID.has(id)) return;
  useGuia.setState({ pendente: id, ativo: null });
}

/** Chamado pelo assistente quando a tela do guia está pronta. */
export function iniciarGuia(id: string) {
  useGuia.setState({ ativo: { id, passo: 0 }, pendente: null });
}

export function irParaPasso(passo: number) {
  const { ativo } = useGuia.getState();
  if (ativo) useGuia.setState({ ativo: { ...ativo, passo } });
}

/** Fecha o guia. Concluído ou não, conta como visto (não oferece de novo). */
export function encerrarGuia() {
  const { ativo, vistos } = useGuia.getState();
  if (!ativo) return;
  mudar({ ativo: null, vistos: vistos.includes(ativo.id) ? vistos : [...vistos, ativo.id] });
}

export function marcarBoasVindasOferecida() {
  mudar({ boasVindasOferecida: true });
}

export function dispensarDica(rota: string) {
  const { dicasDispensadas } = useGuia.getState();
  if (!dicasDispensadas.includes(rota)) mudar({ dicasDispensadas: [...dicasDispensadas, rota] });
}

export function definirDicas(ligadas: boolean) {
  mudar({ dicas: ligadas });
}

/** Esquece tudo: os guias voltam a aparecer como novos. */
export function reiniciarGuias() {
  mudar({ vistos: [], dicasDispensadas: [], boasVindasOferecida: false });
}

// Trocou de usuário: carrega o que ele já viu
function carregar(uid: string | null) {
  if (uid === useGuia.getState().uid) return;
  useGuia.setState({ ...(uid ? ler(uid) : PADRAO), uid, ativo: null, pendente: null });
}
useAuthStore.subscribe((estado) => carregar(estado.usuario?.uid ?? null));
carregar(useAuthStore.getState().usuario?.uid ?? null);
