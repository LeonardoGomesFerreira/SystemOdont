import { create } from "zustand";
import { getAuth, onAuthStateChanged } from "firebase/auth";
import { disableNetwork, enableNetwork, waitForPendingWrites } from "firebase/firestore";
import { CloudOff, CloudUpload } from "lucide-react";
import { db } from "@/services/firebase/conexao";
import { notificar } from "@/utils/notificar";

/**
 * Acompanha a internet e as gravações que ainda não chegaram na nuvem.
 *
 * - online: o sistema consegue falar com a nuvem (testado de verdade, não só
 *   o que o Windows diz).
 * - pendentes: gravações desta sessão ainda não confirmadas pela nuvem.
 * - filaAntiga: ao abrir o app havia gravações de antes (feitas offline e
 *   não enviadas antes de fechar). O Firestore envia sozinho; aqui só
 *   avisamos enquanto isso acontece.
 */
interface EstadoSincronizacao {
  online: boolean;
  pendentes: number;
  /** Quantas gravações foram feitas sem internet desde a última sincronização. */
  feitasOffline: number;
  filaAntiga: boolean;
  /** Quando a nuvem confirmou tudo pela última vez (ms). */
  ultimaSincronizacao: number | null;
}

const ID_AVISO = "sincronizacao";

export const useSincronizacao = create<EstadoSincronizacao>()(() => ({
  online: typeof navigator === "undefined" ? true : navigator.onLine,
  pendentes: 0,
  feitasOffline: 0,
  filaAntiga: false,
  ultimaSincronizacao: null,
}));

const definir = useSincronizacao.setState;
const ler = useSincronizacao.getState;

/* ---------- Chamado por src/services/firebase/gravacao.ts ---------- */

export function gravacaoComecou() {
  definir((estado) => ({ pendentes: estado.pendentes + 1, feitasOffline: estado.online ? estado.feitasOffline : estado.feitasOffline + 1 }));
}

export function gravacaoTerminou() {
  definir((estado) => {
    const pendentes = Math.max(0, estado.pendentes - 1);
    return pendentes === 0 && estado.online && !estado.filaAntiga ? { pendentes, ultimaSincronizacao: Date.now() } : { pendentes };
  });
}

/* ---------- Esperar a nuvem confirmar tudo ---------- */

let esperando = false;

async function esperarEnvio(avisarNoFim: boolean) {
  if (esperando) return;
  esperando = true;
  try {
    await waitForPendingWrites(db);
    const { feitasOffline } = ler();
    definir({ filaAntiga: false, feitasOffline: 0, ultimaSincronizacao: Date.now() });
    if (avisarNoFim) {
      notificar.sucesso("Tudo sincronizado", {
        id: ID_AVISO,
        descricao:
          feitasOffline > 0
            ? `${feitasOffline === 1 ? "A alteração feita" : `As ${feitasOffline} alterações feitas`} sem internet ${feitasOffline === 1 ? "foi enviada" : "foram enviadas"} para a nuvem.`
            : "O que ficou guardado no computador já está na nuvem.",
      });
    }
  } catch {
    // Saiu da conta no meio do envio: o Firestore guarda e manda no próximo login
  } finally {
    esperando = false;
  }
}

/* ---------- Internet caiu / voltou ---------- */

function aoFicarOffline() {
  if (!ler().online) return;
  definir({ online: false });
  notificar.aviso("Sem internet", {
    id: ID_AVISO,
    icone: CloudOff,
    duracao: 7000,
    descricao: "Pode continuar usando normalmente: tudo fica salvo neste computador e vai para a nuvem quando a internet voltar.",
  });
}

function aoFicarOnline() {
  if (ler().online) return;
  definir({ online: true });
  const { pendentes, filaAntiga, feitasOffline } = ler();
  if (pendentes > 0 || filaAntiga || feitasOffline > 0) {
    notificar.info("Internet de volta", {
      id: ID_AVISO,
      icone: CloudUpload,
      descricao: "Enviando para a nuvem o que foi feito sem internet...",
    });
    void esperarEnvio(true);
  } else {
    notificar.sucesso("Internet de volta", { id: ID_AVISO, duracao: 3000 });
  }
}

/** Força uma nova tentativa de conexão com a nuvem (botão "Sincronizar agora"). */
export async function sincronizarAgora() {
  try {
    await disableNetwork(db);
    await enableNetwork(db);
  } catch {
    // Sem problema: o Firestore tenta de novo sozinho
  }
  void esperarEnvio(true);
}

/* ---------- Teste de verdade: consegue falar com a nuvem? ----------
 * O Windows diz "conectado" se QUALQUER placa de rede estiver ligada (WSL,
 * Docker, VPN, VirtualBox...), mesmo sem internet. Por isso, de tempos em
 * tempos, o sistema tenta alcançar o servidor do Firebase de verdade.
 */

const ENDERECO_TESTE = "https://firestore.googleapis.com/";
const A_CADA_ONLINE = 10_000;
const A_CADA_OFFLINE = 4_000;
const ESPERA_MAXIMA = 6_000;

async function alcancaNuvem(): Promise<boolean> {
  if (!navigator.onLine) return false;
  const controle = new AbortController();
  const tempo = window.setTimeout(() => controle.abort(), ESPERA_MAXIMA);
  try {
    // "no-cors": não precisa ler a resposta; só saber se o servidor respondeu
    await fetch(`${ENDERECO_TESTE}?t=${Date.now()}`, { method: "HEAD", mode: "no-cors", cache: "no-store", signal: controle.signal });
    return true;
  } catch {
    return false;
  } finally {
    window.clearTimeout(tempo);
  }
}

let testando = false;
let proximoTeste: number | undefined;

async function testarConexao() {
  if (testando) return;
  testando = true;
  window.clearTimeout(proximoTeste);
  try {
    if (await alcancaNuvem()) aoFicarOnline();
    else if (ler().online) {
      // Confirma antes de avisar (evita alarme falso por uma falha passageira)
      await new Promise((resolver) => window.setTimeout(resolver, 1500));
      if (!(await alcancaNuvem())) aoFicarOffline();
    }
  } finally {
    testando = false;
    agendarTeste();
  }
}

function agendarTeste() {
  window.clearTimeout(proximoTeste);
  const online = ler().online;
  // Com a janela minimizada e tudo bem, testa bem menos
  const intervalo = online ? (document.hidden ? A_CADA_ONLINE * 4 : A_CADA_ONLINE) : A_CADA_OFFLINE;
  proximoTeste = window.setTimeout(() => void testarConexao(), intervalo);
}

if (typeof window !== "undefined") {
  // Caiu: o Windows costuma avisar na hora
  window.addEventListener("offline", () => {
    aoFicarOffline();
    agendarTeste();
  });
  // "Voltou": confere de verdade antes de dizer que voltou
  window.addEventListener("online", () => void testarConexao());
  // Voltou para a janela: confere na hora
  window.addEventListener("focus", () => void testarConexao());
  document.addEventListener("visibilitychange", () => {
    if (!document.hidden) void testarConexao();
  });
  window.setTimeout(() => void testarConexao(), 3000);

  // Ao entrar na conta: sobrou algo de antes (feito offline e não enviado)?
  // A fila do Firestore é por usuário, então conferimos a cada login.
  onAuthStateChanged(getAuth(db.app), (usuario) => {
    if (!usuario) return;
    let resolveu = false;
    void waitForPendingWrites(db)
      .then(() => {
        resolveu = true;
        if (ler().filaAntiga) definir({ filaAntiga: false, ultimaSincronizacao: Date.now() });
        else if (ler().ultimaSincronizacao === null) definir({ ultimaSincronizacao: Date.now() });
      })
      .catch(() => undefined);
    window.setTimeout(() => {
      if (!resolveu) {
        definir({ filaAntiga: true });
        void esperarEnvio(ler().online);
      }
    }, 1500);
  });
}
